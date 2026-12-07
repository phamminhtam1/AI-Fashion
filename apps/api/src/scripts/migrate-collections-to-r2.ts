import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { collections, createDb } from "@elane/db";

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

async function main() {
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

  const publicRoot = path.resolve(import.meta.dirname, "../../../storefront/public");
  const uploadedCache = new Map<string, string>();
  let totalOrigBytes = 0;
  let totalWebpBytes = 0;
  let uploadedCount = 0;
  let updatedRows = 0;

  async function migrateUrl(url: string | null): Promise<string | null> {
    if (!url || !url.startsWith("/pantio-collections/")) return url;
    const cached = uploadedCache.get(url);
    if (cached) return cached;

    const filePath = path.resolve(publicRoot, url.replace(/^\/+/, ""));
    if (!fs.existsSync(filePath)) {
      console.warn(`Missing local file: ${filePath}`);
      return url;
    }

    const origBuf = fs.readFileSync(filePath);
    const webpBuf = await sharp(origBuf).rotate().webp({ quality: 82, effort: 4 }).toBuffer();
    const hash = createHash("sha1").update(url).digest("hex").slice(0, 24);
    const r2Key = `collections/migrated/${hash}.webp`;

    await s3.send(
      new PutObjectCommand({
        Bucket: r2Bucket,
        Key: r2Key,
        Body: webpBuf,
        ContentType: "image/webp",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const publicUrl = `${r2PublicBaseUrl}/${r2Key}`;
    uploadedCache.set(url, publicUrl);
    totalOrigBytes += origBuf.byteLength;
    totalWebpBytes += webpBuf.byteLength;
    uploadedCount++;
    return publicUrl;
  }

  const rows = await db
    .select({
      id: collections.id,
      slug: collections.slug,
      coverImageUrl: collections.coverImageUrl,
      heroImageUrl: collections.heroImageUrl,
      galleryImages: collections.galleryImages,
    })
    .from(collections);

  for (const row of rows) {
    const nextCover = await migrateUrl(row.coverImageUrl);
    const nextHero = await migrateUrl(row.heroImageUrl);
    const nextGallery = await Promise.all(
      (row.galleryImages ?? []).map(async (g) => ({
        ...g,
        url: (await migrateUrl(g.url)) ?? g.url,
      })),
    );

    const changed =
      nextCover !== row.coverImageUrl ||
      nextHero !== row.heroImageUrl ||
      JSON.stringify(nextGallery) !== JSON.stringify(row.galleryImages ?? []);

    if (changed) {
      await db
        .update(collections)
        .set({
          coverImageUrl: nextCover,
          heroImageUrl: nextHero,
          galleryImages: nextGallery,
          updatedAt: new Date(),
        })
        .where(eq(collections.id, row.id));
      updatedRows++;
    }
  }

  const origMB = (totalOrigBytes / (1024 * 1024)).toFixed(2);
  const webpMB = (totalWebpBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `Migrated collections: updatedRows=${updatedRows}/${rows.length}, uploadedImages=${uploadedCount}, size=${origMB} MB -> ${webpMB} MB.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
