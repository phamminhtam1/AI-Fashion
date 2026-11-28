import { Hono } from "hono";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { banners, contentPages, contentRevisions, faqs, mediaAssets, settings } from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { env } from "../../env.js";
import { readStoreSettings, toPublicStoreSettings } from "../../lib/store-settings.js";
import { resolveBannerAssetUrl } from "../admin/banners.js";

export const publicContentRoutes = new Hono<AppVars>();

publicContentRoutes.get("/homepage", async (c) => {
  const db = c.get("db");
  const now = new Date();
  const [brand, activeBanners, page] = await Promise.all([
    db.select().from(settings).where(eq(settings.key, "brand")).limit(1),
    db
      .select()
      .from(banners)
      .where(
        and(
          eq(banners.status, "published"),
          or(isNull(banners.startsAt), sql`${banners.startsAt} <= ${now}`),
          or(isNull(banners.endsAt), sql`${banners.endsAt} >= ${now}`),
        ),
      )
      .orderBy(asc(banners.sortOrder), asc(banners.createdAt)),
    db.select().from(contentPages).where(eq(contentPages.slug, "home")).limit(1),
  ]);

  const assetIds = new Set<string>();
  for (const b of activeBanners) {
    if (b.desktopAssetId) assetIds.add(b.desktopAssetId);
    if (b.mobileAssetId) assetIds.add(b.mobileAssetId);
  }
  const assetMap = new Map<string, string>();
  if (assetIds.size > 0) {
    const assetRows = await db
      .select({ id: mediaAssets.id, objectKey: mediaAssets.objectKey })
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, Array.from(assetIds)));
    for (const asset of assetRows) {
      assetMap.set(asset.id, asset.objectKey);
    }
  }

  let blocks: unknown = {};
  if (page[0]?.publishedRevisionId) {
    const rev = await db
      .select()
      .from(contentRevisions)
      .where(eq(contentRevisions.id, page[0].publishedRevisionId))
      .limit(1);
    blocks = rev[0]?.blocks ?? {};
  }

  c.header("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  return c.json({
    brand: brand[0]?.value ?? { name: "ÉLANE" },
    blocks,
    banners: activeBanners.map((b) => ({
      id: b.id,
      title: b.title,
      cta_label: b.ctaLabel,
      target_url: b.targetUrl,
      placement: b.placement,
      sort_order: b.sortOrder,
      desktop_image_url: resolveBannerAssetUrl(
        b.desktopAssetId ? assetMap.get(b.desktopAssetId) : null,
      ),
      mobile_image_url: resolveBannerAssetUrl(
        b.mobileAssetId ? assetMap.get(b.mobileAssetId) : null,
      ),
    })),
  });
});

publicContentRoutes.get("/storefront-settings", async (c) => {
  const value = await readStoreSettings(
    c.get("db"),
    Boolean(env.sepayBankAccount && env.sepayBankBin),
  );
  c.header("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  return c.json(toPublicStoreSettings(value));
});

publicContentRoutes.get("/faqs", async (c) => {
  const db = c.get("db");
  const rows = await db
    .select()
    .from(faqs)
    .where(eq(faqs.status, "published"))
    .orderBy(faqs.groupName, faqs.sortOrder);
  c.header("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  return c.json({
    items: rows.map((f) => ({
      id: f.id,
      group: f.groupName,
      question: f.question,
      answer: f.answer,
    })),
  });
});
