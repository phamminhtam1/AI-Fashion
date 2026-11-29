import { Hono } from "hono";
import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { categories, categoryParents, productCategories, products, auditLogs, type Db } from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { requireAuth } from "../../middleware/auth.js";
import { ApiError, requestId } from "../../lib/errors.js";
import { requirePerm } from "../../lib/session.js";
import {
  collectDescendantIds,
  enrichTree,
  rollupProductCounts,
  sortTreeOrder,
  wouldCreateCycle,
  withAdditionalParents,
  type CatNode,
} from "../../lib/category-tree.js";

import { randomUUID } from "node:crypto";
import { mediaPublicUrl, uploadMediaObject } from "../../lib/media-storage.js";
import { optimizeImageForUpload } from "../../lib/image-optimize.js";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export const adminCategoryRoutes = new Hono<AppVars>();
adminCategoryRoutes.use("*", requireAuth);

/** Upload category thumbnail / avatar */
adminCategoryRoutes.post("/upload", async (c) => {
  const user = c.get("user")!;
  requirePerm(user, "category.write");

  const body = await c.req.parseBody();
  const file = body["file"];
  if (!file || typeof file === "string") {
    throw new ApiError(400, "validation_error", "Thiếu file ảnh (field: file)");
  }

  const mime = file.type || "application/octet-stream";
  if (!ALLOWED_MIME.has(mime)) {
    throw new ApiError(400, "invalid_mime", "Chỉ chấp nhận định dạng ảnh JPEG, PNG, WebP hoặc GIF");
  }

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) {
    throw new ApiError(400, "file_too_large", "Ảnh tối đa 10MB");
  }
  if (buf.byteLength < 32) {
    throw new ApiError(400, "validation_error", "File ảnh không hợp lệ");
  }

  const optimized = await optimizeImageForUpload(buf, mime);
  const objectKey = `categories/${randomUUID()}.${optimized.ext}`;
  await uploadMediaObject(objectKey, optimized.buffer, optimized.contentType);

  const url = mediaPublicUrl(objectKey);
  return c.json({ url, object_key: objectKey }, 201);
});

function siblingParentFilter(parentId: string | null) {
  return parentId === null ? isNull(categories.parentId) : eq(categories.parentId, parentId);
}

/** Dồn sort_order anh/em cùng cha về 0..n-1 (theo thứ tự hiện tại). */
async function repackSiblingSortOrders(db: CategoryDb, parentId: string | null) {
  const siblings = await db
    .select({ id: categories.id, sortOrder: categories.sortOrder, name: categories.name })
    .from(categories)
    .where(siblingParentFilter(parentId))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  for (let i = 0; i < siblings.length; i++) {
    if (siblings[i]!.sortOrder !== i) {
      await db.update(categories).set({ sortOrder: i, updatedAt: new Date() }).where(eq(categories.id, siblings[i]!.id));
    }
  }
  return siblings.length;
}

/** STT tiếp theo trong nhóm anh/em — luôn dồn lại trước để tái sử dụng số đã xóa. */
async function nextSiblingSortOrder(db: CategoryDb, parentId: string | null) {
  const n = await repackSiblingSortOrders(db, parentId);
  return n;
}

function slugify(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const upsertSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  sort_order: z.number().int().optional(),
  status: z.enum(["active", "archived"]).optional(),
  parent_id: z.string().uuid().nullable().optional(),
  linked_child_ids: z.array(z.string().uuid()).optional(),
  image_url: z.string().nullable().optional(),
  seo_title: z.string().nullable().optional(),
  seo_description: z.string().nullable().optional(),
});

type CategoryDb = Pick<Db, "select" | "update" | "insert" | "delete">;

async function categoryGraph(db: CategoryDb, rows: Array<typeof categories.$inferSelect>) {
  return withAdditionalParents(rows, await db.select().from(categoryParents));
}

function linkedChildren(nodes: CatNode[], parentId: string) {
  return nodes.filter((node) => node.additionalParentIds?.includes(parentId)).map((node) => node.id);
}

async function syncLinkedChildren(db: CategoryDb, parentId: string, childIds: string[]) {
  const rows = await db.select().from(categories);
  const current = await db.select().from(categoryParents);
  const graph = withAdditionalParents(rows, current.filter((link) => link.parentId !== parentId));
  const children = [];
  for (const childId of new Set(childIds)) {
    const child = rows.find((row) => row.id === childId);
    if (!child) throw new ApiError(400, "invalid_child", "Danh mục con không tồn tại");
    if (child.parentId === parentId) continue;
    if (wouldCreateCycle(graph, childId, parentId)) {
      throw new ApiError(400, "cycle", "Liên kết này sẽ tạo vòng lặp danh mục");
    }
    children.push({ parentId, childId });
  }
  await db.delete(categoryParents).where(eq(categoryParents.parentId, parentId));
  if (children.length) await db.insert(categoryParents).values(children);
}

async function assertValidParent(db: CategoryDb, nodeId: string | null, parentId: string | null, replacingChildren = false) {
  if (parentId === null) return;
  const parent = await db.select().from(categories).where(eq(categories.id, parentId)).limit(1);
  if (!parent[0]) throw new ApiError(400, "invalid_parent", "Danh mục cha không tồn tại");
  if (!nodeId) return;
  const all = await db.select().from(categories);
  const links = await db.select().from(categoryParents);
  const graph = withAdditionalParents(all, replacingChildren ? links.filter((link) => link.parentId !== nodeId) : links);
  if (wouldCreateCycle(graph, nodeId, parentId)) {
    throw new ApiError(400, "cycle", "Không thể chọn danh mục con làm cha (tạo chu kỳ)");
  }
}

async function getSubtreeProductCounts(
  db: CategoryDb,
  allCategories: CatNode[],
) {
  const [links, primary] = await Promise.all([db
    .select({
      categoryId: productCategories.categoryId,
      productId: productCategories.productId,
    })
    .from(productCategories),
  db.select({ categoryId: products.primaryCategoryId, productId: products.id }).from(products)]);

  const productIdsByCat = new Map<string, Set<string>>();
  for (const link of [...links, ...primary]) {
    let s = productIdsByCat.get(link.categoryId);
    if (!s) {
      s = new Set();
      productIdsByCat.set(link.categoryId, s);
    }
    s.add(link.productId);
  }

  return rollupProductCounts(allCategories, productIdsByCat);
}

function mapCategory(
  row: typeof categories.$inferSelect,
  meta: { depth: number; child_count: number; is_leaf: boolean },
  productCount: number,
  linkedChildIds: string[] = [],
) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sort_order: row.sortOrder,
    status: row.status,
    parent_id: row.parentId,
    linked_child_ids: linkedChildIds,
    image_url: row.imageUrl,
    seo_title: row.seoTitle,
    seo_description: row.seoDescription,
    product_count: productCount,
    depth: meta.depth,
    child_count: meta.child_count,
    is_leaf: meta.is_leaf,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

adminCategoryRoutes.get("/", async (c) => {
  requirePerm(c.get("user")!, "category.read");
  const db = c.get("db");
  const status = c.req.query("status"); // active|archived|all
  const all = await db.select().from(categories);
  const graph = await categoryGraph(db, all);
  const enrichedAll = enrichTree(graph);
  const enrichById = Object.fromEntries(enrichedAll.map((e) => [e.id, e]));
  const orderedAll = sortTreeOrder(enrichedAll);
  const filteredOrdered = orderedAll.filter((n) => {
    const row = all.find((r) => r.id === n.id)!;
    if (status && status !== "all" && row.status !== status) return false;
    return true;
  });

  const productCounts = await getSubtreeProductCounts(db, graph);

  const items = [];
  for (const n of filteredOrdered) {
    const row = all.find((r) => r.id === n.id)!;
    const meta = enrichById[n.id]!;
    items.push(mapCategory(row, meta, productCounts.get(row.id) ?? 0, linkedChildren(graph, row.id)));
  }
  return c.json({ items });
});

/** Category options used by product/order/promotion forms. This is not the category management API. */
adminCategoryRoutes.get("/options", async (c) => {
  requirePerm(c.get("user")!, "product.read");
  const db = c.get("db");
  const status = c.req.query("status");
  const all = await db.select().from(categories);
  const graph = await categoryGraph(db, all);
  const enrichedAll = enrichTree(graph);
  const enrichById = Object.fromEntries(enrichedAll.map((e) => [e.id, e]));
  const orderedAll = sortTreeOrder(enrichedAll);
  const productCounts = await getSubtreeProductCounts(db, graph);
  const items = orderedAll
    .filter((n) => {
      const row = all.find((r) => r.id === n.id)!;
      return !status || status === "all" || row.status === status;
    })
    .map((n) => {
      const row = all.find((r) => r.id === n.id)!;
      return mapCategory(row, enrichById[n.id]!, productCounts.get(row.id) ?? 0, linkedChildren(graph, row.id));
    });
  return c.json({ items });
});

adminCategoryRoutes.get("/:id", async (c) => {
  requirePerm(c.get("user")!, "category.read");
  const db = c.get("db");
  const rows = await db.select().from(categories).where(eq(categories.id, c.req.param("id"))).limit(1);
  if (!rows[0]) throw new ApiError(404, "not_found", "Không tìm thấy danh mục");
  const all = await db.select().from(categories);
  const graph = await categoryGraph(db, all);
  const enriched = enrichTree(graph);
  const meta = enriched.find((e) => e.id === rows[0]!.id)!;
  const productCounts = await getSubtreeProductCounts(db, graph);
  return c.json(mapCategory(rows[0], meta, productCounts.get(rows[0].id) ?? 0, linkedChildren(graph, rows[0].id)));
});

adminCategoryRoutes.post("/", async (c) => {
  const user = c.get("user")!;
  requirePerm(user, "category.write");
  const body = upsertSchema.safeParse(await c.req.json());
  if (!body.success) throw new ApiError(400, "validation_error", "Dữ liệu không hợp lệ");

  return c.get("db").transaction(async (db) => {
    await db.execute(sql`lock table categories in share row exclusive mode`);
    const slug = body.data.slug?.trim() || slugify(body.data.name);
    const existing = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
    if (existing[0]) throw new ApiError(409, "slug_taken", "Slug đã tồn tại");

    const parentId = body.data.parent_id ?? null;
    if (parentId) {
      await assertValidParent(db, null, parentId);
    }

    const sortOrder = body.data.sort_order ?? (await nextSiblingSortOrder(db, parentId));

    const [row] = await db
      .insert(categories)
      .values({
        name: body.data.name.trim(),
        slug,
        description: body.data.description ?? null,
        sortOrder,
        status: body.data.status ?? "active",
        parentId,
        imageUrl: body.data.image_url ?? null,
        seoTitle: body.data.seo_title ?? null,
        seoDescription: body.data.seo_description ?? null,
      })
      .returning();

    if (body.data.linked_child_ids) await syncLinkedChildren(db, row!.id, body.data.linked_child_ids);

    await db.insert(auditLogs).values({
      actorAccountId: user.accountId,
      action: "category.create",
      resourceType: "category",
      resourceId: row!.id,
      afterRedacted: { name: row!.name, slug: row!.slug, parent_id: parentId },
      requestId: requestId(c),
    });

    const all = await db.select().from(categories);
    const graph = await categoryGraph(db, all);
    const enriched = enrichTree(graph);
    const meta = enriched.find((e) => e.id === row!.id)!;
    const productCounts = await getSubtreeProductCounts(db, graph);
    return c.json(mapCategory(row!, meta, productCounts.get(row!.id) ?? 0, linkedChildren(graph, row!.id)), 201);
  });
});

adminCategoryRoutes.patch("/:id", async (c) => {
  const user = c.get("user")!;
  requirePerm(user, "category.write");
  const body = upsertSchema.partial().safeParse(await c.req.json());
  if (!body.success) throw new ApiError(400, "validation_error", "Dữ liệu không hợp lệ");

  return c.get("db").transaction(async (db) => {
    await db.execute(sql`lock table categories in share row exclusive mode`);
    const existing = await db.select().from(categories).where(eq(categories.id, c.req.param("id"))).limit(1);
    if (!existing[0]) throw new ApiError(404, "not_found", "Không tìm thấy danh mục");

    let slug = existing[0].slug;
    if (body.data.slug !== undefined || body.data.name !== undefined) {
      slug = (body.data.slug?.trim() || (body.data.name ? slugify(body.data.name) : existing[0].slug)).trim();
      const clash = await db
        .select()
        .from(categories)
        .where(and(eq(categories.slug, slug), ne(categories.id, existing[0].id)))
        .limit(1);
      if (clash[0]) throw new ApiError(409, "slug_taken", "Slug đã tồn tại");
    }

    const nextParent =
      body.data.parent_id !== undefined ? body.data.parent_id : existing[0].parentId;
    if (body.data.parent_id !== undefined && nextParent !== existing[0].parentId) {
      await assertValidParent(db, existing[0].id, nextParent, body.data.linked_child_ids !== undefined);
    }

    const [row] = await db
      .update(categories)
      .set({
        name: body.data.name?.trim() ?? existing[0].name,
        slug,
        description: body.data.description !== undefined ? body.data.description : existing[0].description,
        sortOrder: body.data.sort_order ?? existing[0].sortOrder,
        status: body.data.status ?? existing[0].status,
        parentId: nextParent,
        imageUrl: body.data.image_url !== undefined ? body.data.image_url : existing[0].imageUrl,
        seoTitle: body.data.seo_title !== undefined ? body.data.seo_title : existing[0].seoTitle,
        seoDescription: body.data.seo_description !== undefined ? body.data.seo_description : existing[0].seoDescription,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, existing[0].id))
      .returning();

    if (nextParent) {
      await db.delete(categoryParents).where(and(eq(categoryParents.parentId, nextParent), eq(categoryParents.childId, row!.id)));
    }
    if (body.data.linked_child_ids) await syncLinkedChildren(db, row!.id, body.data.linked_child_ids);

    await db.insert(auditLogs).values({
      actorAccountId: user.accountId,
      action: "category.update",
      resourceType: "category",
      resourceId: row!.id,
      beforeRedacted: { name: existing[0].name, slug: existing[0].slug, parent_id: existing[0].parentId },
      afterRedacted: { name: row!.name, slug: row!.slug, parent_id: row!.parentId },
      requestId: requestId(c),
    });

    const all = await db.select().from(categories);
    const graph = await categoryGraph(db, all);
    const enriched = enrichTree(graph);
    const meta = enriched.find((e) => e.id === row!.id)!;
    const productCounts = await getSubtreeProductCounts(db, graph);
    return c.json(mapCategory(row!, meta, productCounts.get(row!.id) ?? 0, linkedChildren(graph, row!.id)));
  });
});

adminCategoryRoutes.delete("/:id", async (c) => {
  const user = c.get("user")!;
  requirePerm(user, "category.write");
  return c.get("db").transaction(async (db) => {
    await db.execute(sql`lock table categories in share row exclusive mode`);
    const existing = await db.select().from(categories).where(eq(categories.id, c.req.param("id"))).limit(1);
    if (!existing[0]) throw new ApiError(404, "not_found", "Không tìm thấy danh mục");

    const hard = c.req.query("hard") === "1" || c.req.query("hard") === "true";

    const all = await db.select().from(categories);
    const graph = all.map((r) => ({ id: r.id, parentId: r.parentId }));
    const subtreeIds = [existing[0].id, ...collectDescendantIds(graph, existing[0].id)];

    const links = await db.select().from(categoryParents);
    if (links.some((link) => link.childId !== existing[0]!.id && subtreeIds.includes(link.childId) && !subtreeIds.includes(link.parentId))) {
      throw new ApiError(409, "shared_child", "Nhánh có danh mục con đang được dùng dưới một cha khác. Hãy gỡ liên kết trước.");
    }
    const productCounts = await getSubtreeProductCounts(db, graph);
    const subtreeProductCount = productCounts.get(existing[0].id) ?? 0;

    if (hard) {
      if (subtreeProductCount > 0) {
        throw new ApiError(
          409,
          "in_use",
          `Nhánh danh mục đang gắn ${subtreeProductCount} sản phẩm — hãy ẩn hoặc chuyển SP trước khi xóa`,
        );
      }
      const enriched = enrichTree(graph);
      const toDelete = enriched
        .filter((e) => subtreeIds.includes(e.id))
        .sort((a, b) => b.depth - a.depth);
      for (const n of toDelete) {
        await db.delete(categories).where(eq(categories.id, n.id));
      }
      // Dồn lại STT anh/em còn lại cùng cấp với mục vừa xóa
      await repackSiblingSortOrders(db, existing[0].parentId);
      await db.insert(auditLogs).values({
        actorAccountId: user.accountId,
        action: "category.delete",
        resourceType: "category",
        resourceId: existing[0].id,
        beforeRedacted: { name: existing[0].name, slug: existing[0].slug, deleted_ids: subtreeIds },
        requestId: requestId(c),
      });
      return c.json({ id: existing[0].id, deleted: true, deleted_ids: subtreeIds });
    }

    // Soft archive cascade
    await db
      .update(categories)
      .set({ status: "archived", updatedAt: new Date() })
      .where(inArray(categories.id, subtreeIds));

    await db.insert(auditLogs).values({
      actorAccountId: user.accountId,
      action: "category.archive",
      resourceType: "category",
      resourceId: existing[0].id,
      afterRedacted: { status: "archived", product_count: subtreeProductCount, archived_ids: subtreeIds },
      requestId: requestId(c),
    });
    return c.json({
      id: existing[0].id,
      status: "archived",
      archived: true,
      product_count: subtreeProductCount,
      archived_ids: subtreeIds,
    });
  });
});
