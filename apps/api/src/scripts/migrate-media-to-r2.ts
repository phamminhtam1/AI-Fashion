import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { eq, sql } from "drizzle-orm";
import { createDb, mediaAssets } from "@elane/db";

function loadWorkspaceEnv(): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === "string") merged[k] = v;
  }
  const envPath = path.resolve(import.meta.dirname, "../../../../.env");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m?.[1] && m[2] !== undefined && !merged[m[1]]) {
        merged[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    }
  }
  return merged;
}

function parseCliArgs() {
  let limit = 0;
  let concurrency = 25;
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--limit=")) {
      const val = Number(arg.slice("--limit=".length));
      if (Number.isFinite(val) && val > 0) limit = Math.trunc(val);
    } else if (arg.startsWith("--concurrency=")) {
      const val = Number(arg.slice("--concurrency=".length));
      if (Number.isFinite(val) && val > 0) concurrency = Math.min(60, Math.trunc(val));
    }
  }
  return { limit, concurrency };
}

function extFromMime(mime: string, originalUrl: string): string {
  const cleanMime = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (cleanMime === "image/png") return "png";
  if (cleanMime === "image/webp") return "webp";
  if (cleanMime === "image/gif") return "gif";
  if (cleanMime === "image/avif") return "avif";
  if (cleanMime === "image/jpeg" || cleanMime === "image/jpg") return "jpg";
  if (/\.png(\?|$)/i.test(originalUrl)) return "png";
  if (/\.webp(\?|$)/i.test(originalUrl)) return "webp";
  if (/\.gif(\?|$)/i.test(originalUrl)) return "gif";
  return "jpg";
}

function shopifyToMishowFallback(url: string): string | null {
  const m = url.match(/^https?:\/\/cdn\.shopify\.com\/s\/files\/\d+\/\d+\/\d+\/files\/(.+)$/i);
  if (!m?.[1]) return null;
  return `https://mishowstore.com/cdn/shop/files/${m[1]}`;
}

async function downloadImage(originalUrl: string): Promise<{
  buffer: Buffer;
  contentType: string;
}> {
  const mishowFallback = shopifyToMishowFallback(originalUrl);
  const candidates = mishowFallback
    ? [originalUrl, mishowFallback, originalUrl, mishowFallback]
    : [originalUrl, originalUrl, originalUrl, originalUrl];

  let lastError = "unknown_error";
  for (let attempt = 0; attempt < candidates.length; attempt++) {
    const targetUrl = candidates[attempt]!;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15_000);
    try {
      const res = await fetch(targetUrl, {
        signal: ctrl.signal,
        redirect: "follow",
        headers: {
          "User-Agent": "ELANE-Media-Migrator/1.0",
          Accept: "image/*,*/*;q=0.8",
        },
      });
      clearTimeout(timer);

      if (!res.ok) {
        lastError = `HTTP_${res.status}`;
        if ([403, 404, 410].includes(res.status) && !mishowFallback) {
          throw new Error(lastError);
        }
      } else {
        const contentType = (res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
        if (!contentType.startsWith("image/")) {
          lastError = `INVALID_MIME_${contentType || "empty"}`;
        } else {
          const arr = await res.arrayBuffer();
          const buffer = Buffer.from(arr);
          if (buffer.byteLength < 32) {
            lastError = `TOO_SMALL_${buffer.byteLength}`;
          } else {
            return { buffer, contentType };
          }
        }
      }
    } catch (err) {
      clearTimeout(timer);
      const msg = err instanceof Error ? err.message : String(err);
      lastError = msg;
    }

    if (attempt < candidates.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }

  throw new Error(lastError);
}

async function main() {
  const { limit, concurrency } = parseCliArgs();
  const env = loadWorkspaceEnv();

  const databaseUrl = env["DATABASE_URL"];
  const r2Endpoint = env["R2_ENDPOINT"];
  const r2Region = env["R2_REGION"] || "auto";
  const r2AccessKeyId = env["R2_ACCESS_KEY_ID"];
  const r2SecretAccessKey = env["R2_SECRET_ACCESS_KEY"];
  const r2Bucket = env["R2_MEDIA_BUCKET"];
  const r2PublicBaseUrl = (env["R2_PUBLIC_BASE_URL"] ?? "").replace(/\/$/, "");

  if (!databaseUrl || !r2Endpoint || !r2AccessKeyId || !r2SecretAccessKey || !r2Bucket || !r2PublicBaseUrl) {
    console.error("Missing required DATABASE_URL or R2_* environment variables.");
    process.exit(1);
  }

  const db = createDb(databaseUrl);
  const s3 = new S3Client({
    endpoint: r2Endpoint,
    region: r2Region,
    credentials: {
      accessKeyId: r2AccessKeyId,
      secretAccessKey: r2SecretAccessKey,
    },
  });

  const rows = await db
    .select({
      id: mediaAssets.id,
      objectKey: mediaAssets.objectKey,
    })
    .from(mediaAssets)
    .where(
      sql`(${mediaAssets.objectKey} LIKE 'http://%' OR ${mediaAssets.objectKey} LIKE 'https://%') AND ${mediaAssets.objectKey} NOT LIKE ${`${r2PublicBaseUrl}/%`}`,
    )
    .limit(limit > 0 ? limit : 1_000_000);

  console.log(
    `Found ${rows.length} external media_assets rows to migrate to R2 bucket "${r2Bucket}" (concurrency=${concurrency}${limit > 0 ? `, limit=${limit}` : ""}).`,
  );

  if (rows.length === 0) {
    process.exit(0);
  }

  let cursor = 0;
  let migrated = 0;
  let failed = 0;
  let totalBytes = 0;
  const startedAt = Date.now();
  const sampleUploadedKeys: string[] = [];
  const failedSamples: Array<{ id: string; url: string; reason: string }> = [];

  async function worker() {
    while (cursor < rows.length) {
      const idx = cursor++;
      const row = rows[idx]!;
      try {
        const { buffer, contentType } = await downloadImage(row.objectKey);
        const hash = createHash("sha256").update(row.objectKey).digest("hex").slice(0, 24);
        const ext = extFromMime(contentType, row.objectKey);
        const newKey = `migrated/${hash}.${ext}`;

        await s3.send(
          new PutObjectCommand({
            Bucket: r2Bucket,
            Key: newKey,
            Body: buffer,
            ContentType: contentType,
            CacheControl: "public, max-age=31536000, immutable",
          }),
        );

        await db
          .update(mediaAssets)
          .set({
            objectKey: newKey,
            mimeType: contentType,
            bytes: buffer.byteLength,
          })
          .where(eq(mediaAssets.id, row.id));

        migrated += 1;
        totalBytes += buffer.byteLength;
        if (sampleUploadedKeys.length < 5) sampleUploadedKeys.push(newKey);
      } catch (err) {
        failed += 1;
        if (failedSamples.length < 20) {
          failedSamples.push({
            id: row.id,
            url: row.objectKey,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      }

      const processed = migrated + failed;
      if (processed % 250 === 0 || processed === rows.length) {
        const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
        const rate = processed / elapsedSec;
        const remaining = rows.length - processed;
        const etaSec = Math.round(remaining / Math.max(0.1, rate));
        console.log(
          `Progress: ${processed}/${rows.length} | migrated=${migrated} | failed=${failed} | ${(totalBytes / 1024 / 1024).toFixed(1)}MB | ${rate.toFixed(1)} img/s | ETA ${etaSec}s`,
        );
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const remainingRows = await db.execute(sql`
    SELECT COUNT(*)::int AS cnt
    FROM media_assets
    WHERE object_key LIKE 'http://%' OR object_key LIKE 'https://%'
  `);
  const remainingCount = Number((remainingRows[0] as { cnt?: number } | undefined)?.cnt ?? 0);

  console.log(
    `DONE: migrated=${migrated}, failed=${failed}, remainingHttpInDb=${remainingCount}, totalMB=${(totalBytes / 1024 / 1024).toFixed(1)}`,
  );
  if (sampleUploadedKeys.length > 0) {
    console.log("SAMPLE_PUBLIC_URLS:");
    for (const key of sampleUploadedKeys) {
      console.log(`  ${r2PublicBaseUrl}/${key}`);
    }
  }
  if (failedSamples.length > 0) {
    console.log("FAILED_SAMPLES:");
    for (const f of failedSamples) {
      console.log(`  [${f.reason}] ${f.url}`);
    }
  }

  process.exit(failed > 0 && migrated === 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal migration error:", err);
  process.exit(1);
});
