import { Hono } from "hono";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  auditLogs,
  customers,
  employees,
  mediaAssets,
  orderItems,
  orders,
  productMedia,
  productReviews,
  products,
} from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { requireAuth } from "../../middleware/auth.js";
import { ApiError, requestId } from "../../lib/errors.js";
import { requirePerm } from "../../lib/session.js";
import { mediaPublicUrl } from "../../lib/media-storage.js";

export const adminReviewRoutes = new Hono<AppVars>();
adminReviewRoutes.use("*", requireAuth);

function parseDate(value: string | undefined, label: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, "validation_error", `${label} không hợp lệ`);
  return date;
}

adminReviewRoutes.get("/", async (c) => {
  requirePerm(c.get("user")!, "content.read");
  const db = c.get("db");
  const q = c.req.query("q")?.trim();
  const ratingParam = c.req.query("rating");
  const rating = ratingParam ? Number(ratingParam) : undefined;
  if (rating !== undefined && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    throw new ApiError(400, "validation_error", "Số sao phải từ 1 đến 5");
  }
  const status = c.req.query("status");
  if (status && !["published", "hidden"].includes(status)) {
    throw new ApiError(400, "validation_error", "Trạng thái đánh giá không hợp lệ");
  }
  const repliedParam = c.req.query("replied");
  if (repliedParam && !["true", "false"].includes(repliedParam)) {
    throw new ApiError(400, "validation_error", "Bộ lọc phản hồi không hợp lệ");
  }
  const productId = c.req.query("product_id");
  const dateFrom = parseDate(c.req.query("date_from"), "Ngày bắt đầu");
  const dateTo = parseDate(c.req.query("date_to"), "Ngày kết thúc");
  const page = Math.max(1, Number(c.req.query("page") ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 20) || 20));
  const offset = (page - 1) * limit;

  const filters = [];
  if (q) {
    const pattern = `%${q}%`;
    filters.push(or(
      ilike(customers.fullName, pattern),
      ilike(customers.email, pattern),
      ilike(products.name, pattern),
      ilike(productReviews.title, pattern),
      ilike(productReviews.comment, pattern),
    )!);
  }
  if (rating !== undefined) filters.push(eq(productReviews.rating, rating));
  if (status) filters.push(eq(productReviews.status, status));
  if (productId) filters.push(eq(productReviews.productId, productId));
  if (repliedParam === "true") filters.push(sql`nullif(btrim(${productReviews.reply}), '') is not null`);
  if (repliedParam === "false") filters.push(sql`nullif(btrim(${productReviews.reply}), '') is null`);
  if (dateFrom) filters.push(gte(productReviews.createdAt, dateFrom));
  if (dateTo) filters.push(lte(productReviews.createdAt, dateTo));
  const where = filters.length ? and(...filters) : undefined;

  const [countRows, statsRows, ratingRows, rows, productRows] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` })
      .from(productReviews)
      .innerJoin(customers, eq(customers.id, productReviews.customerId))
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(where),
    db.select({
      total: sql<number>`count(*)::int`,
      average: sql<number>`coalesce(avg(${productReviews.rating}), 0)::float`,
      replied: sql<number>`count(*) filter (where nullif(btrim(${productReviews.reply}), '') is not null)::int`,
      unanswered: sql<number>`count(*) filter (where nullif(btrim(${productReviews.reply}), '') is null)::int`,
      published: sql<number>`count(*) filter (where ${productReviews.status} = 'published')::int`,
      hidden: sql<number>`count(*) filter (where ${productReviews.status} = 'hidden')::int`,
    }).from(productReviews),
    db.select({ rating: productReviews.rating, count: sql<number>`count(*)::int` })
      .from(productReviews).groupBy(productReviews.rating),
    db.select({
      id: productReviews.id,
      rating: productReviews.rating,
      title: productReviews.title,
      comment: productReviews.comment,
      status: productReviews.status,
      created_at: productReviews.createdAt,
      reply: productReviews.reply,
      replied_at: productReviews.repliedAt,
      customer_id: customers.id,
      customer_name: customers.fullName,
      customer_email: customers.email,
      product_id: products.id,
      product_name: orderItems.productName,
      product_slug: products.slug,
      order_number: orders.orderNumber,
      sku: orderItems.sku,
      replied_by_name: employees.fullName,
    })
      .from(productReviews)
      .innerJoin(customers, eq(customers.id, productReviews.customerId))
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(orders, eq(orders.id, productReviews.orderId))
      .innerJoin(orderItems, eq(orderItems.id, productReviews.orderItemId))
      .leftJoin(employees, eq(employees.accountId, productReviews.repliedBy))
      .where(where)
      .orderBy(desc(productReviews.createdAt), desc(productReviews.id))
      .limit(limit)
      .offset(offset),
    db.selectDistinct({ id: products.id, name: products.name })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .orderBy(asc(products.name)),
  ]);

  const productIds = [...new Set(rows.map((row) => row.product_id))];
  const imageRows = productIds.length
    ? await db.select({ product_id: productMedia.productId, object_key: mediaAssets.objectKey })
        .from(productMedia)
        .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
        .where(inArray(productMedia.productId, productIds))
        .orderBy(desc(productMedia.isCover), asc(productMedia.sortOrder))
    : [];
  const productImage = new Map<string, string>();
  for (const image of imageRows) {
    if (!productImage.has(image.product_id)) productImage.set(image.product_id, mediaPublicUrl(image.object_key));
  }
  const countsByRating = Object.fromEntries([1, 2, 3, 4, 5].map((value) => [value, 0])) as Record<number, number>;
  for (const item of ratingRows) countsByRating[item.rating] = Number(item.count);
  const stats = statsRows[0];

  return c.json({
    items: rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      title: row.title,
      comment: row.comment,
      status: row.status,
      created_at: row.created_at,
      reply: row.reply,
      replied_at: row.replied_at,
      replied_by_name: row.replied_by_name,
      customer: { id: row.customer_id, name: row.customer_name, email: row.customer_email },
      product: {
        id: row.product_id,
        name: row.product_name,
        slug: row.product_slug,
        image_url: productImage.get(row.product_id) ?? null,
        sku: row.sku,
      },
      order_number: row.order_number,
    })),
    products: productRows,
    total: Number(countRows[0]?.count ?? 0),
    page,
    limit,
    summary: {
      total: Number(stats?.total ?? 0),
      average: Number(Number(stats?.average ?? 0).toFixed(1)),
      replied: Number(stats?.replied ?? 0),
      unanswered: Number(stats?.unanswered ?? 0),
      published: Number(stats?.published ?? 0),
      hidden: Number(stats?.hidden ?? 0),
      rating_counts: countsByRating,
    },
  });
});

const updateReviewSchema = z.object({
  status: z.enum(["published", "hidden"]).optional(),
  reply: z.string().trim().max(2000).nullable().optional(),
}).refine((value) => value.status !== undefined || value.reply !== undefined, {
  message: "Cần có nội dung cập nhật",
});

adminReviewRoutes.patch("/:id", async (c) => {
  const user = c.get("user")!;
  requirePerm(user, "content.write");
  const parsed = updateReviewSchema.safeParse(await c.req.json());
  if (!parsed.success) throw new ApiError(400, "validation_error", "Dữ liệu cập nhật đánh giá không hợp lệ");

  const db = c.get("db");
  const parsedId = z.string().uuid().safeParse(c.req.param("id"));
  if (!parsedId.success) throw new ApiError(400, "validation_error", "Mã đánh giá không hợp lệ");
  const id = parsedId.data;
  const existing = (await db.select().from(productReviews).where(eq(productReviews.id, id)).limit(1))[0];
  if (!existing) throw new ApiError(404, "not_found", "Không tìm thấy đánh giá");

  const update: Partial<typeof productReviews.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.status !== undefined) update.status = parsed.data.status;
  if (parsed.data.reply !== undefined) {
    const reply = parsed.data.reply?.trim() || null;
    update.reply = reply;
    update.repliedBy = reply ? user.accountId : null;
    update.repliedAt = reply ? new Date() : null;
  }
  const [updated] = await db.update(productReviews).set(update).where(eq(productReviews.id, id)).returning();

  await db.insert(auditLogs).values({
    actorAccountId: user.accountId,
    action: parsed.data.reply !== undefined ? "review.reply.update" : "review.status.update",
    resourceType: "product_review",
    resourceId: id,
    beforeRedacted: { status: existing.status, reply: existing.reply },
    afterRedacted: { status: updated!.status, reply: updated!.reply },
    requestId: requestId(c),
  });
  return c.json({
    id: updated!.id,
    status: updated!.status,
    reply: updated!.reply,
    replied_at: updated!.repliedAt,
    updated_at: updated!.updatedAt,
  });
});
