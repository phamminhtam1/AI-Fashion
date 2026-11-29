import fs from "node:fs";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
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
  let concurrency = 10;
  let apply = false;
  for (const arg of process.argv.slice(2)) {
    if (arg === "--apply") {
      apply = true;
    } else if (arg.startsWith("--limit=")) {
      const val = Number(arg.slice("--limit=".length));
      if (Number.isFinite(val) && val > 0) limit = Math.trunc(val);
    } else if (arg.startsWith("--concurrency=")) {
      const val = Number(arg.slice("--concurrency=".length));
      if (Number.isFinite(val) && val > 0) concurrency = Math.min(30, Math.trunc(val));
    }
  }
  return { limit, concurrency, apply };
}

function toR2KeyAndUrl(objectKey: string, r2PublicBaseUrl: string): { r2Key: string; publicUrl: string } | null {
  if (objectKey.startsWith(`${r2PublicBaseUrl}/`)) {
    const r2Key = objectKey.slice(r2PublicBaseUrl.length + 1);
    return { r2Key, publicUrl: objectKey };
  }
  if (!objectKey.startsWith("http://") && !objectKey.startsWith("https://")) {
    return { r2Key: objectKey, publicUrl: `${r2PublicBaseUrl}/${objectKey}` };
  }
  return null;
}

async function downloadPng(url: string): Promise<Buffer> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    if (buf.byteLength < 32) throw new Error(`TOO_SMALL_${buf.byteLength}`);
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const { limit, concurrency, apply } = parseCliArgs();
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
    .where(sql`LOWER(${mediaAssets.objectKey}) LIKE '%.png'`)
    .limit(limit > 0 ? limit : 1_000_000);

  console.log(
    `Found ${rows.length} .png media_assets rows (mode=${apply ? "APPLY" : "DRY-RUN"}, concurrency=${concurrency}${limit > 0 ? `, limit=${limit}` : ""}).`,
  );

  if (rows.length === 0) process.exit(0);

  let nextIdx = 0;
  let converted = 0;
  let skipped = 0;
  let failed = 0;
  let totalOrigBytes = 0;
  let totalWebpBytes = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= rows.length) return;
      const row = rows[idx]!;
      const resolved = toR2KeyAndUrl(row.objectKey, r2PublicBaseUrl);
      if (!resolved) {
        skipped++;
        continue;
      }

      try {
        const pngBuf = await downloadPng(resolved.publicUrl);
        const webpBuf = await sharp(pngBuf)
          .rotate()
          .webp({ quality: 82, effort: 4 })
          .toBuffer();

        if (webpBuf.byteLength >= pngBuf.byteLength) {
          skipped++;
          continue;
        }

        const newR2Key = resolved.r2Key.replace(/\.png$/i, ".webp");
        const newObjectKey = row.objectKey.replace(/\.png$/i, ".webp");

        if (apply) {
          await s3.send(
            new PutObjectCommand({
              Bucket: r2Bucket,
              Key: newR2Key,
              Body: webpBuf,
              ContentType: "image/webp",
              CacheControl: "public, max-age=31536000, immutable",
            }),
          );

          await db
            .update(mediaAssets)
            .set({
              objectKey: newObjectKey,
              mimeType: "image/webp",
              bytes: webpBuf.byteLength,
            })
            .where(eq(mediaAssets.id, row.id));
        }

        totalOrigBytes += pngBuf.byteLength;
        totalWebpBytes += webpBuf.byteLength;
        converted++;
      } catch (err) {
        failed++;
        if (failed <= 10) {
          console.error(`Failed ${row.id} (${row.objectKey}): ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, () => worker()));

  const origMB = (totalOrigBytes / (1024 * 1024)).toFixed(2);
  const webpMB = (totalWebpBytes / (1024 * 1024)).toFixed(2);
  const savedPct = totalOrigBytes > 0 ? ((1 - totalWebpBytes / totalOrigBytes) * 100).toFixed(1) : "0.0";

  console.log(
    `Done (${apply ? "APPLIED" : "DRY-RUN"}): converted=${converted}, skipped=${skipped}, failed=${failed}, size=${origMB} MB -> ${webpMB} MB (saved ${savedPct}%).`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
