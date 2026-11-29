import { Hono } from "hono";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { auditLogs, banners, mediaAssets } from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { requireAuth } from "../../middleware/auth.js";
import { ApiError, requestId } from "../../lib/errors.js";
import { mediaPublicUrl, uploadMediaObject } from "../../lib/media-storage.js";
import { optimizeImageForUpload } from "../../lib/image-optimize.js";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 10 * 1024 * 1024;

export const BANNER_PLACEMENTS = [
  "home_hero",
  "home_mid_campaign",
  "home_editorial",
] as const;

export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];
const ALLOWED_STATUSES = new Set(["draft", "published", "archived"]);

export const adminBannerRoutes = new Hono<AppVars>();
adminBannerRoutes.use("*", requireAuth);

function requireBannerRead(user: NonNullable<AppVars["Variables"]["user"]>) {
  if (!user.permissions.includes("*") && !user.permissions.includes("content.read")) {
    throw new ApiError(403, "forbidden", "Bạn không có quyền xem banner storefront");
  }
}

function requireBannerWrite(user: NonNullable<AppVars["Variables"]["user"]>) {
  if (!user.permissions.includes("*") && !user.permissions.includes("content.write")) {
    throw new ApiError(403, "forbidden", "Bạn không có quyền quản lý banner storefront");
  }
}

export function resolveBannerAssetUrl(objectKey: string | null | undefined): string | null {
  if (!objectKey) return null;
  if (objectKey.startsWith("/")) return objectKey;
  return mediaPublicUrl(objectKey);
}

function validateBannerUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const isLocalPath = trimmed.startsWith("/") && !trimmed.startsWith("//");
  let isWebUrl = false;
  try {
    const parsed = new URL(trimmed);
    isWebUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    // Local relative paths are validated above.
  }
  if (!trimmed || trimmed.length > 2048 || (!isLocalPath && !isWebUrl)) {
    throw new ApiError(400, "invalid_image_url", "Đường dẫn ảnh banner không hợp lệ");
  }
  return trimmed;
}

function validateTargetUrl(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const isLocalPath = trimmed.startsWith("/") && !trimmed.startsWith("//");
  let isWebUrl = false;
  try {
    const parsed = new URL(trimmed);
    isWebUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    // Local relative paths are validated above.
  }
  if (trimmed.length > 2048 || (!isLocalPath && !isWebUrl)) {
    throw new ApiError(400, "invalid_target_url", "Đường dẫn đích phải bắt đầu bằng / hoặc http(s)://");
  }
  return trimmed;
}

function parseOptionalDate(raw: unknown, fieldName: string): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return null;
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "invalid_date", `Thời gian ${fieldName} không hợp lệ`);
  }
  return date;
}

async function upsertUrlAsset(
  db: AppVars["Variables"]["db"],
  rawUrl: string,
  altText: string | null,
  uploadedBy: string,
): Promise<string> {
  const normalizedUrl = validateBannerUrl(rawUrl);
  const [existing] = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(eq(mediaAssets.objectKey, normalizedUrl))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(mediaAssets)
    .values({
      objectKey: normalizedUrl,
      mimeType: "image/jpeg",
      bytes: 0,
      altText,
      uploadedBy,
    })
    .returning({ id: mediaAssets.id });
  return created!.id;
}

async function verifyAssetExists(db: AppVars["Variables"]["db"], assetId: string): Promise<string> {
  const [asset] = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(eq(mediaAssets.id, assetId))
    .limit(1);
  if (!asset) {
    throw new ApiError(400, "invalid_asset", "Không tìm thấy tệp ảnh đã tải lên");
  }
  return asset.id;
}

export async function serializeBanners(
  db: AppVars["Variables"]["db"],
  rows: Array<typeof banners.$inferSelect>,
) {
  const assetIds = new Set<string>();
  for (const row of rows) {
    if (row.desktopAssetId) assetIds.add(row.desktopAssetId);
    if (row.mobileAssetId) assetIds.add(row.mobileAssetId);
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

  return rows.map((row) => ({
    id: row.id,
    placement: row.placement,
    title: row.title,
    cta_label: row.ctaLabel,
    target_url: row.targetUrl,
    desktop_asset_id: row.desktopAssetId,
    mobile_asset_id: row.mobileAssetId,
    desktop_image_url: resolveBannerAssetUrl(
      row.desktopAssetId ? assetMap.get(row.desktopAssetId) : null,
    ),
    mobile_image_url: resolveBannerAssetUrl(
      row.mobileAssetId ? assetMap.get(row.mobileAssetId) : null,
    ),
    sort_order: row.sortOrder,
    starts_at: row.startsAt,
    ends_at: row.endsAt,
    status: row.status,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }));
}

adminBannerRoutes.get("/", async (c) => {
  requireBannerRead(c.get("user")!);
  const db = c.get("db");
  const rows = await db
    .select()
    .from(banners)
    .orderBy(asc(banners.placement), asc(banners.sortOrder), desc(banners.createdAt));

  const items = await serializeBanners(db, rows);
  return c.json({ items, placements: BANNER_PLACEMENTS });
});

adminBannerRoutes.post("/upload", async (c) => {
  const user = c.get("user")!;
  requireBannerWrite(user);
  const db = c.get("db");
  const body = await c.req.parseBody();
  const file = body["file"];
  if (!file || typeof file === "string") {
    throw new ApiError(400, "validation_error", "Vui lòng chọn file ảnh banner");
  }

  const mime = file.type || "application/octet-stream";
  if (!ALLOWED_MIME.has(mime)) {
    throw new ApiError(400, "invalid_mime", "Chỉ chấp nhận ảnh JPEG, PNG, WebP hoặc GIF");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > MAX_BYTES) {
    throw new ApiError(400, "file_too_large", "Ảnh banner tối đa 10MB");
  }
  if (bytes.length < 32) {
    throw new ApiError(400, "validation_error", "File ảnh không hợp lệ");
  }

  const optimized = await optimizeImageForUpload(bytes, mime);
  const objectKey = `banners/${randomUUID()}.${optimized.ext}`;
  await uploadMediaObject(objectKey, optimized.buffer, optimized.contentType);

  const [asset] = await db
    .insert(mediaAssets)
    .values({
      objectKey,
      mimeType: optimized.contentType,
      bytes: optimized.buffer.byteLength,
      altText: typeof body["alt"] === "string" ? body["alt"] : "Storefront banner",
      uploadedBy: user.accountId,
    })
    .returning({ id: mediaAssets.id });

  return c.json(
    {
      asset_id: asset!.id,
      url: mediaPublicUrl(objectKey),
      object_key: objectKey,
    },
    201,
  );
});

adminBannerRoutes.post("/", async (c) => {
  const user = c.get("user")!;
  requireBannerWrite(user);
  const db = c.get("db");
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;

  const placement = String(body["placement"] ?? "home_hero").trim();
  if (!BANNER_PLACEMENTS.includes(placement as BannerPlacement)) {
    throw new ApiError(400, "invalid_placement", "Vị trí hiển thị banner không hợp lệ");
  }

  const status = String(body["status"] ?? "published").trim();
  if (!ALLOWED_STATUSES.has(status)) {
    throw new ApiError(400, "invalid_status", "Trạng thái banner không hợp lệ");
  }

  const title =
    body["title"] !== undefined && body["title"] !== null
      ? String(body["title"]).trim() || null
      : null;
  const ctaLabel =
    body["cta_label"] !== undefined && body["cta_label"] !== null
      ? String(body["cta_label"]).trim() || null
      : null;
  const targetUrl = validateTargetUrl(body["target_url"]);
  const sortOrder = Number.isFinite(Number(body["sort_order"]))
    ? Math.trunc(Number(body["sort_order"]))
    : 0;
  const startsAt = parseOptionalDate(body["starts_at"], "bắt đầu") ?? null;
  const endsAt = parseOptionalDate(body["ends_at"], "kết thúc") ?? null;
  if (startsAt && endsAt && endsAt < startsAt) {
    throw new ApiError(400, "invalid_schedule", "Thời gian kết thúc phải sau thời gian bắt đầu");
  }

  let desktopAssetId: string | null = null;
  if (typeof body["desktop_asset_id"] === "string" && body["desktop_asset_id"].trim()) {
    desktopAssetId = await verifyAssetExists(db, body["desktop_asset_id"].trim());
  } else if (typeof body["desktop_image_url"] === "string" && body["desktop_image_url"].trim()) {
    desktopAssetId = await upsertUrlAsset(db, body["desktop_image_url"], title, user.accountId);
  }
  if (!desktopAssetId) {
    throw new ApiError(400, "missing_desktop_image", "Vui lòng chọn ảnh banner desktop");
  }

  let mobileAssetId: string | null = null;
  if (typeof body["mobile_asset_id"] === "string" && body["mobile_asset_id"].trim()) {
    mobileAssetId = await verifyAssetExists(db, body["mobile_asset_id"].trim());
  } else if (typeof body["mobile_image_url"] === "string" && body["mobile_image_url"].trim()) {
    mobileAssetId = await upsertUrlAsset(db, body["mobile_image_url"], title, user.accountId);
  }

  const [created] = await db
    .insert(banners)
    .values({
      placement,
      desktopAssetId,
      mobileAssetId,
      title,
      ctaLabel,
      targetUrl,
      sortOrder,
      startsAt,
      endsAt,
      status,
    })
    .returning();

  await db.insert(auditLogs).values({
    actorAccountId: user.accountId,
    action: "banner.create",
    resourceType: "banner",
    resourceId: created!.id,
    afterRedacted: {
      placement,
      title,
      target_url: targetUrl,
      status,
      sort_order: sortOrder,
    },
    requestId: requestId(c),
  });

  const [serialized] = await serializeBanners(db, [created!]);
  return c.json(serialized, 201);
});

adminBannerRoutes.patch("/:id", async (c) => {
  const user = c.get("user")!;
  requireBannerWrite(user);
  const db = c.get("db");
  const id = c.req.param("id");

  const [existing] = await db.select().from(banners).where(eq(banners.id, id)).limit(1);
  if (!existing) {
    throw new ApiError(404, "not_found", "Không tìm thấy banner");
  }

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Partial<typeof banners.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (body["placement"] !== undefined) {
    const placement = String(body["placement"]).trim();
    if (!BANNER_PLACEMENTS.includes(placement as BannerPlacement)) {
      throw new ApiError(400, "invalid_placement", "Vị trí hiển thị banner không hợp lệ");
    }
    patch.placement = placement;
  }

  if (body["status"] !== undefined) {
    const status = String(body["status"]).trim();
    if (!ALLOWED_STATUSES.has(status)) {
      throw new ApiError(400, "invalid_status", "Trạng thái banner không hợp lệ");
    }
    patch.status = status;
  }

  if (body["title"] !== undefined) {
    patch.title = body["title"] === null ? null : String(body["title"]).trim() || null;
  }
  if (body["cta_label"] !== undefined) {
    patch.ctaLabel = body["cta_label"] === null ? null : String(body["cta_label"]).trim() || null;
  }
  if (body["target_url"] !== undefined) {
    patch.targetUrl = validateTargetUrl(body["target_url"]);
  }
  if (body["sort_order"] !== undefined && Number.isFinite(Number(body["sort_order"]))) {
    patch.sortOrder = Math.trunc(Number(body["sort_order"]));
  }

  const nextStartsAt = parseOptionalDate(body["starts_at"], "bắt đầu");
  const nextEndsAt = parseOptionalDate(body["ends_at"], "kết thúc");
  if (nextStartsAt !== undefined) patch.startsAt = nextStartsAt;
  if (nextEndsAt !== undefined) patch.endsAt = nextEndsAt;

  const effectiveStart = nextStartsAt !== undefined ? nextStartsAt : existing.startsAt;
  const effectiveEnd = nextEndsAt !== undefined ? nextEndsAt : existing.endsAt;
  if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) {
    throw new ApiError(400, "invalid_schedule", "Thời gian kết thúc phải sau thời gian bắt đầu");
  }

  const effectiveTitle = patch.title !== undefined ? patch.title : existing.title;

  if (body["desktop_asset_id"] !== undefined) {
    const rawId = body["desktop_asset_id"];
    if (typeof rawId !== "string" || !rawId.trim()) {
      throw new ApiError(400, "missing_desktop_image", "Banner bắt buộc phải có ảnh desktop");
    }
    patch.desktopAssetId = await verifyAssetExists(db, rawId.trim());
  } else if (body["desktop_image_url"] !== undefined) {
    const rawUrl = String(body["desktop_image_url"] ?? "").trim();
    if (!rawUrl) {
      throw new ApiError(400, "missing_desktop_image", "Banner bắt buộc phải có ảnh desktop");
    }
    patch.desktopAssetId = await upsertUrlAsset(db, rawUrl, effectiveTitle ?? null, user.accountId);
  }

  if (body["mobile_asset_id"] !== undefined) {
    const rawId = body["mobile_asset_id"];
    if (rawId === null || rawId === "") {
      patch.mobileAssetId = null;
    } else if (typeof rawId === "string") {
      patch.mobileAssetId = await verifyAssetExists(db, rawId.trim());
    }
  } else if (body["mobile_image_url"] !== undefined) {
    const rawUrl = String(body["mobile_image_url"] ?? "").trim();
    patch.mobileAssetId = rawUrl
      ? await upsertUrlAsset(db, rawUrl, effectiveTitle ?? null, user.accountId)
      : null;
  }

  const [updated] = await db
    .update(banners)
    .set(patch)
    .where(eq(banners.id, id))
    .returning();

  await db.insert(auditLogs).values({
    actorAccountId: user.accountId,
    action: "banner.update",
    resourceType: "banner",
    resourceId: id,
    beforeRedacted: { status: existing.status, placement: existing.placement, sort_order: existing.sortOrder },
    afterRedacted: {
      status: updated!.status,
      placement: updated!.placement,
      sort_order: updated!.sortOrder,
    },
    requestId: requestId(c),
  });

  const [serialized] = await serializeBanners(db, [updated!]);
  return c.json(serialized);
});

adminBannerRoutes.post("/reorder", async (c) => {
  const user = c.get("user")!;
  requireBannerWrite(user);
  const db = c.get("db");
  const body = (await c.req.json().catch(() => ({}))) as {
    items?: Array<{ id?: string; sort_order?: number }>;
  };

  const items = Array.isArray(body.items) ? body.items : [];
  let updatedCount = 0;
  for (const item of items) {
    if (!item.id || !Number.isFinite(Number(item.sort_order))) continue;
    await db
      .update(banners)
      .set({ sortOrder: Math.trunc(Number(item.sort_order)), updatedAt: new Date() })
      .where(eq(banners.id, item.id));
    updatedCount += 1;
  }

  return c.json({ success: true, count: updatedCount });
});

adminBannerRoutes.delete("/:id", async (c) => {
  const user = c.get("user")!;
  requireBannerWrite(user);
  const db = c.get("db");
  const id = c.req.param("id");

  const [existing] = await db.select().from(banners).where(eq(banners.id, id)).limit(1);
  if (!existing) {
    throw new ApiError(404, "not_found", "Không tìm thấy banner");
  }

  await db.delete(banners).where(eq(banners.id, id));

  await db.insert(auditLogs).values({
    actorAccountId: user.accountId,
    action: "banner.delete",
    resourceType: "banner",
    resourceId: id,
    beforeRedacted: {
      placement: existing.placement,
      title: existing.title,
      status: existing.status,
    },
    requestId: requestId(c),
  });

  return c.json({ id, success: true });
});
