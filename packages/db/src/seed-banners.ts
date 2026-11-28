import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { createDb } from "./client.js";
import { banners, mediaAssets } from "./schema.js";

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.resolve(import.meta.dirname, "../../.env");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
      if (match?.[1]) {
        return match[1].replace(/^['"]|['"]$/g, "");
      }
    }
  }
  return "postgres://elane:elane@localhost:5432/elane";
}

const db = createDb(loadDatabaseUrl());

type SeedBanner = {
  placement: "home_hero" | "home_mid_campaign" | "home_editorial";
  sortOrder: number;
  title: string;
  desktopImageUrl: string;
  mobileImageUrl: string | null;
  targetUrl: string;
};

const STOREFRONT_BANNERS: SeedBanner[] = [
  {
    placement: "home_hero",
    sortOrder: 0,
    title: "Bộ sưu tập Thu Đông 2026 — Banner 1",
    desktopImageUrl: "/banners/banner-desktop-1.jpg",
    mobileImageUrl: "/banners/banner-mobile-1.jpg",
    targetUrl: "/danh-muc/hang-moi",
  },
  {
    placement: "home_hero",
    sortOrder: 1,
    title: "Bộ sưu tập Thu Đông 2026 — Banner 2",
    desktopImageUrl: "/banners/banner-desktop-2.jpg",
    mobileImageUrl: "/banners/banner-mobile-2.jpg",
    targetUrl: "/danh-muc/hang-moi",
  },
  {
    placement: "home_hero",
    sortOrder: 2,
    title: "Bộ sưu tập Thu Đông 2026 — Banner 3",
    desktopImageUrl: "/banners/banner-desktop-3.jpg",
    mobileImageUrl: "/banners/banner-mobile-3.jpg",
    targetUrl: "/danh-muc/hang-moi",
  },
  {
    placement: "home_hero",
    sortOrder: 3,
    title: "Sản phẩm bán chạy nổi bật — Banner 4",
    desktopImageUrl: "/banners/banner-desktop-4.jpg",
    mobileImageUrl: "/banners/banner-mobile-4.jpg",
    targetUrl: "/danh-muc/ban-chay",
  },
  {
    placement: "home_mid_campaign",
    sortOrder: 0,
    title: "Ready Stock Items — Váy đầm có sẵn",
    desktopImageUrl:
      "https://mishowstore.com/cdn/shop/files/1_e876497e-4e5b-4873-8a29-fee92579f046.jpg?v=1784965137&width=2500",
    mobileImageUrl: null,
    targetUrl: "/danh-muc/vay-dam",
  },
  {
    placement: "home_editorial",
    sortOrder: 0,
    title: "ÉLANE Brand Story & Concept",
    desktopImageUrl: "/banners/elane-brand-editorial.jpg",
    mobileImageUrl: null,
    targetUrl: "/danh-muc/hang-moi",
  },
];

async function ensureAsset(objectKey: string, altText: string): Promise<string> {
  const [existing] = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(eq(mediaAssets.objectKey, objectKey))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(mediaAssets)
    .values({
      objectKey,
      mimeType: "image/jpeg",
      bytes: 0,
      altText,
    })
    .returning({ id: mediaAssets.id });
  return created!.id;
}

async function main() {
  let inserted = 0;
  let skipped = 0;

  for (const item of STOREFRONT_BANNERS) {
    const desktopAssetId = await ensureAsset(item.desktopImageUrl, item.title);
    const mobileAssetId = item.mobileImageUrl
      ? await ensureAsset(item.mobileImageUrl, `${item.title} (Mobile)`)
      : null;

    const [existing] = await db
      .select({ id: banners.id })
      .from(banners)
      .where(
        and(eq(banners.placement, item.placement), eq(banners.desktopAssetId, desktopAssetId)),
      )
      .limit(1);

    if (existing) {
      skipped += 1;
      continue;
    }

    await db.insert(banners).values({
      placement: item.placement,
      desktopAssetId,
      mobileAssetId,
      title: item.title,
      targetUrl: item.targetUrl,
      sortOrder: item.sortOrder,
      status: "published",
    });
    inserted += 1;
  }

  const allBanners = await db.select({ id: banners.id, placement: banners.placement }).from(banners);
  console.log(
    `Banner seed complete: inserted=${inserted}, skipped=${skipped}, totalInDb=${allBanners.length}`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("Failed to seed banners:", err);
  process.exit(1);
});
