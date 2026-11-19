import { Hono } from "hono";
import {
  and,
  desc,
  eq,
  sql,
  inArray,
  notInArray,
  or,
  ilike,
  gte,
} from "drizzle-orm";
import {
  categories,
  categoryParents,
  occasions,
  productCategories,
  productColorways,
  productMedia,
  productOccasions,
  productVariants,
  products,
  sizes,
  sizeCharts,
  mediaAssets,
  collections,
  collectionProducts,
  inventoryBalances,
  warehouses,
  productReviews,
  customers,
} from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { mediaPublicUrl } from "../../lib/media-storage.js";
import { buildPublicColorways } from "../../lib/colorways.js";
import { isAutoNew, weeklyTopSellerIds } from "../../lib/product-flags.js";
import { ApiError } from "../../lib/errors.js";
import { collectDescendantIds, withAdditionalParents } from "../../lib/category-tree.js";

export type ProductSpecification = {
  label: string;
  value: string;
};

export function parseProductSpecifications(html?: string | null): ProductSpecification[] {
  if (!html) return [];
  const specs: ProductSpecification[] = [];
  const trRegex = /<tr[^>]*>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<\/tr>/gi;
  let match;
  while ((match = trRegex.exec(html)) !== null) {
    const rawLabel = match[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    const rawValue = match[2].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    if (rawLabel && rawValue) {
      specs.push({ label: rawLabel, value: rawValue });
    }
  }
  return specs;
}

export const publicCatalogRoutes = new Hono<AppVars>();

async function mapProduct(
  db: AppVars["Variables"]["db"],
  p: typeof products.$inferSelect,
  includeCost = false,
) {
  const topSellers = await weeklyTopSellerIds(db);
  const variants = await db
    .select({
      id: productVariants.id,
      sku: productVariants.sku,
      price_vnd: productVariants.priceVnd,
      compare_at_price_vnd: productVariants.compareAtPriceVnd,
      cost_vnd: productVariants.costVnd,
      status: productVariants.status,
      colorway_id: productVariants.colorwayId,
      colorway_sort: productColorways.sortOrder,
      size_id: productVariants.sizeId,
      size_code: sizes.code,
      size_label: sizes.label,
    })
    .from(productVariants)
    .innerJoin(
      productColorways,
      eq(productColorways.id, productVariants.colorwayId),
    )
    .innerJoin(sizes, eq(sizes.id, productVariants.sizeId))
    .where(eq(productVariants.productId, p.id));

  const activeVariants = variants.filter((v) => v.status === "active");
  const sizeSource = activeVariants.length ? activeVariants : variants;

  const allColorways = await db
    .select()
    .from(productColorways)
    .where(eq(productColorways.productId, p.id))
    .orderBy(productColorways.sortOrder);

  const media = await db
    .select({
      asset_id: mediaAssets.id,
      object_key: mediaAssets.objectKey,
      alt_text: mediaAssets.altText,
      is_cover: productMedia.isCover,
      sort_order: productMedia.sortOrder,
      colorway_id: productMedia.colorwayId,
      colorway_sort: productColorways.sortOrder,
    })
    .from(productMedia)
    .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
    .leftJoin(
      productColorways,
      eq(productColorways.id, productMedia.colorwayId),
    )
    .where(eq(productMedia.productId, p.id))
    .orderBy(productMedia.sortOrder);

  media.sort(
    (a, b) =>
      Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order,
  );

  const publicCws = buildPublicColorways(
    media.map((m) => ({
      colorway_id: m.colorway_id,
      colorway_sort: m.colorway_sort ?? 0,
      url: mediaPublicUrl(m.object_key),
      sort_order: m.sort_order,
      is_cover: m.is_cover,
    })),
  );
  const publicById = new Map(publicCws.map((c) => [c.id, c]));

  const cat = p.primaryCategoryId
    ? await db
        .select()
        .from(categories)
        .where(eq(categories.id, p.primaryCategoryId))
        .limit(1)
    : [];
  const occIds = await db
    .select()
    .from(productOccasions)
    .where(eq(productOccasions.productId, p.id));
  let occasionSlug: string | null = null;
  if (occIds[0]) {
    const occ = await db
      .select()
      .from(occasions)
      .where(eq(occasions.id, occIds[0].occasionId))
      .limit(1);
    occasionSlug = occ[0]?.slug ?? null;
  }

  const prices = sizeSource.map((v) => v.price_vnd);
  const costs = sizeSource
    .map((v) => v.cost_vnd)
    .filter((x): x is number => x != null);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const priceVariant = sizeSource.find((v) => v.price_vnd === minPrice);
  const compareAt = priceVariant?.compare_at_price_vnd ?? null;
  const minCost = costs.length
    ? Math.min(...costs)
    : minPrice > 0
      ? Math.round(minPrice * 0.3)
      : null;

  let sizeChart: { id: string; name: string; unit: string } | null = null;
  if (p.sizeChartId) {
    const charts = await db
      .select()
      .from(sizeCharts)
      .where(eq(sizeCharts.id, p.sizeChartId))
      .limit(1);
    if (charts[0])
      sizeChart = {
        id: charts[0].id,
        name: charts[0].name,
        unit: charts[0].unit,
      };
  }

  const sizeStockMap = new Map<string, number>();
  const variantStockMap = new Map<
    string,
    {
      on_hand: number;
      reserved: number;
      available: number;
      reorder_point: number;
    }
  >();
  if (variants.length) {
    const wh = await db
      .select()
      .from(warehouses)
      .where(eq(warehouses.code, "MAIN"))
      .limit(1);
    if (wh[0]) {
      const bals = await db
        .select({
          variant_id: inventoryBalances.variantId,
          on_hand: inventoryBalances.onHand,
          reserved: inventoryBalances.reserved,
          reorder_point: inventoryBalances.reorderPoint,
        })
        .from(inventoryBalances)
        .where(eq(inventoryBalances.warehouseId, wh[0].id));
      for (const b of bals) {
        const available = b.on_hand - b.reserved;
        variantStockMap.set(b.variant_id, {
          on_hand: b.on_hand,
          reserved: b.reserved,
          available,
          reorder_point: b.reorder_point,
        });
      }
      for (const v of sizeSource) {
        const q = variantStockMap.get(v.id)?.on_hand ?? 0;
        sizeStockMap.set(v.size_id, (sizeStockMap.get(v.size_id) ?? 0) + q);
      }
    }
  }

  const sizeStocks = [
    ...new Map(sizeSource.map((v) => [v.size_id, v])).values(),
  ].map((v) => ({
    size_id: v.size_id,
    size_code: v.size_code,
    size_label: v.size_label,
    qty: sizeStockMap.get(v.size_id) ?? 0,
  }));

  const productMediaRows = media.filter((row) => row.colorway_id === null);
  const galleryRows = productMediaRows.some((row) => row.is_cover) ? productMediaRows : media;
  const images = [...new Set(galleryRows.map((row) => mediaPublicUrl(row.object_key)))];

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    specifications: parseProductSpecifications(p.description),
    material: p.material,
    status: p.status,
    created_at: p.createdAt ? p.createdAt.toISOString() : null,
    updated_at: p.updatedAt ? p.updatedAt.toISOString() : null,
    category: cat[0] ? { slug: cat[0].slug, name: cat[0].name } : null,
    occasion: occasionSlug,
    size_chart: sizeChart,
    is_new: isAutoNew(p.publishedAt, p.createdAt),
    best_seller: topSellers.has(p.id),
    price_vnd: minPrice,
    sale_compare_vnd: compareAt !== null && compareAt > minPrice ? compareAt : null,
    has_sale: sizeSource.some((v) => v.compare_at_price_vnd !== null && v.compare_at_price_vnd > v.price_vnd),
    ...(includeCost ? { cost_vnd: minCost } : {}),
    images,
    media: media.map((m) => ({
      asset_id: m.asset_id,
      url: mediaPublicUrl(m.object_key),
      alt: m.alt_text,
      is_cover: m.is_cover,
      colorway_id: m.colorway_id,
    })),
    // Admin gets all colorways (incl. empty); public list still has empty ones for admin mapProduct
    colorways: allColorways.map((cw, i) => {
      const pub = publicById.get(cw.id);
      return {
        id: cw.id,
        name: cw.name || `Màu ${i + 1}`,
        colorHex: cw.colorHex || null,
        color_id: cw.colorId,
        sort_order: cw.sortOrder,
        thumbnail: pub?.thumbnail ?? null,
        images: pub?.images ?? [],
      };
    }),
    colors: allColorways.map((cw, i) => ({
      name: cw.name || `Màu ${i + 1}`,
      hex: cw.colorHex || null,
      code: cw.id,
    })),
    sizes: [
      ...new Map(
        sizeSource.map((v) => [
          v.size_code,
          { code: v.size_code, label: v.size_label },
        ]),
      ).values(),
    ],
    size_stocks: sizeStocks,
    stock_total: sizeStocks.reduce((n, s) => n + s.qty, 0),
    variants: variants.map((v) => {
      const stock = variantStockMap.get(v.id);
      const cwObj = allColorways.find((c) => c.id === v.colorway_id);
      const label = cwObj?.name || `Màu ${v.colorway_sort + 1}`;
      const colorHex = cwObj?.colorHex || null;
      const pubCw = publicById.get(v.colorway_id);
      const variantImage =
        pubCw?.thumbnail ?? pubCw?.images?.[0] ?? images[0] ?? null;
      return {
        id: v.id,
        sku: v.sku,
        price_vnd: v.price_vnd,
        compare_at_price_vnd: v.compare_at_price_vnd,
        ...(includeCost
          ? {
              cost_vnd:
                v.cost_vnd ??
                (v.price_vnd > 0 ? Math.round(v.price_vnd * 0.3) : null),
            }
          : {}),
        status: v.status,
        colorway_id: v.colorway_id,
        size_id: v.size_id,
        image_url: variantImage,
        color: { code: v.colorway_id, name: label, hex: colorHex },
        size: { code: v.size_code, label: v.size_label },
        on_hand: stock?.on_hand ?? 0,
        reserved: stock?.reserved ?? 0,
        available: stock?.available ?? 0,
        reorder_point: stock?.reorder_point ?? 0,
      };
    }),
  };
}

publicCatalogRoutes.get("/products", async (c) => {
  const db = c.get("db");
  const category = c.req.query("category");
  const occasion = c.req.query("occasion");
  const listing = c.req.query("listing"); // hang-moi|sale|ban-chay
  const excludeCategory = c.req.query("exclude_category");
  const page = Math.max(1, Number(c.req.query("page") ?? 1));
  const limit = Math.min(50, Math.max(1, Number(c.req.query("limit") ?? 24)));
  const offset = (page - 1) * limit;

  const allCats = await db.select().from(categories);

  // Identify accessory categories (phụ kiện and all its children)
  const phuKienCat = allCats.find((r) => r.slug === "phu-kien");
  let accessoryCatIds: string[] = [];
  if (phuKienCat) {
    accessoryCatIds = [phuKienCat.id];
    const q = [phuKienCat.id];
    while (q.length) {
      const pid = q.shift()!;
      for (const child of allCats) {
        if (child.parentId === pid) {
          accessoryCatIds.push(child.id);
          q.push(child.id);
        }
      }
    }
  }

  let ids: string[] | null = null;
  const idsQuery = c.req.query("ids");
  if (idsQuery) {
    const parsed = idsQuery
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      ids = parsed;
    }
  }
  const slugsQuery = c.req.query("slugs");
  if (slugsQuery) {
    const parsedSlugs = slugsQuery
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsedSlugs.length > 0) {
      const slugProds = await db
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.slug, parsedSlugs));
      const foundIds = slugProds.map((p) => p.id);
      ids = ids ? [...new Set([...ids, ...foundIds])] : foundIds;
    }
  }
  if (category) {
    const cat = allCats.find((r) => r.slug === category || r.id === category);
    if (!cat) return c.json({ items: [], page, limit, total: 0 });
    const activeIds = new Set(allCats.filter((row) => row.status === "active").map((row) => row.id));
    const parentLinks = (await db.select().from(categoryParents))
      .filter((link) => activeIds.has(link.childId) && activeIds.has(link.parentId));
    const catIds = [cat.id, ...collectDescendantIds(withAdditionalParents(allCats, parentLinks), cat.id)];
    const [links, primary] = await Promise.all([
      db
        .select()
        .from(productCategories)
        .where(inArray(productCategories.categoryId, catIds)),
      db
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.primaryCategoryId, catIds)),
    ]);
    ids = [
      ...new Set([
        ...links.map((l) => l.productId),
        ...primary.map((p) => p.id),
      ]),
    ];
  }
  if (occasion) {
    const occ = await db
      .select()
      .from(occasions)
      .where(eq(occasions.slug, occasion))
      .limit(1);
    if (!occ[0]) return c.json({ items: [], page, limit, total: 0 });
    const links = await db
      .select()
      .from(productOccasions)
      .where(eq(productOccasions.occasionId, occ[0].id));
    const set = new Set(links.map((l) => l.productId));
    ids = ids ? ids.filter((id) => set.has(id)) : [...set];
  }

  const q = (c.req.query("q") ?? "").trim();
  const conditions = [eq(products.status, "published")];
  if (q) {
    const like = `%${q}%`;
    conditions.push(
      or(
        ilike(products.name, like),
        ilike(products.slug, like),
        sql`exists (
          select 1 from product_variants v
          where v.product_id = ${products.id} and v.sku ilike ${like}
        )`,
      )!,
    );
  }
  if (ids) {
    if (!ids.length) return c.json({ items: [], page, limit, total: 0 });
    conditions.push(inArray(products.id, ids));
  }
  if (excludeCategory === "phu-kien" && accessoryCatIds.length > 0) {
    conditions.push(notInArray(products.primaryCategoryId, accessoryCatIds));
  }

  let topSellerIds: string[] = [];
  if (listing === "hang-moi") {
    const recent = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .where(
        and(
          eq(products.status, "published"),
          sql`coalesce(${products.publishedAt}, ${products.createdAt}) >= now() - interval '7 days'`,
        ),
      );
    if ((recent[0]?.count ?? 0) > 0) {
      conditions.push(
        sql`coalesce(${products.publishedAt}, ${products.createdAt}) >= now() - interval '7 days'`,
      );
    }
  }
  if (listing === "ban-chay") {
    const top = await weeklyTopSellerIds(db);
    topSellerIds = [...top];
    if (topSellerIds.length >= limit) {
      conditions.push(inArray(products.id, topSellerIds));
    }
  }

  const includeFacets = Boolean(category && c.req.query("facets") === "1");
  const facets = includeFacets ? await db.select({
    size: sizes.label,
    count: sql<number>`count(distinct ${products.id})::int`,
    maxPrice: sql<number>`max(${productVariants.priceVnd})::double precision`,
    sortOrder: sizes.sortOrder,
  }).from(products)
    .innerJoin(productVariants, eq(productVariants.productId, products.id))
    .innerJoin(sizes, eq(sizes.id, productVariants.sizeId))
    .where(and(...conditions, eq(productVariants.status, "active")))
    .groupBy(sizes.label, sizes.sortOrder)
    .orderBy(sizes.sortOrder) : null;
  if (category) {
    const min = c.req.query("min_price");
    const max = c.req.query("max_price");
    const size = c.req.query("size")?.trim();
    if ([min, max].some((value) => value !== undefined && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))) ||
      (min !== undefined && max !== undefined && Number(min) > Number(max))) {
      throw new ApiError(400, "invalid_price_range", "Khoảng giá không hợp lệ");
    }
    if (min !== undefined || max !== undefined || size) {
      conditions.push(sql`exists (select 1 from ${productVariants}
        inner join ${sizes} on ${sizes.id} = ${productVariants.sizeId}
        where ${and(
          eq(productVariants.productId, products.id),
          eq(productVariants.status, "active"),
          min !== undefined ? sql`${productVariants.priceVnd} >= ${Number(min)}` : undefined,
          max !== undefined ? sql`${productVariants.priceVnd} <= ${Number(max)}` : undefined,
          size ? eq(sizes.label, size) : undefined,
        )})`);
    }
  }

  let orderByClause = [desc(products.publishedAt)];
  if (listing === "hang-moi" && accessoryCatIds.length > 0) {
    orderByClause = [
      sql`case when ${products.primaryCategoryId} in (${sql.join(
        accessoryCatIds.map((id) => sql`${id}`),
        sql`, `,
      )}) then 1 else 0 end`,
      desc(products.publishedAt),
    ];
  } else if (listing === "ban-chay" && topSellerIds.length > 0) {
    orderByClause = [
      sql`case when ${products.id} in (${sql.join(
        topSellerIds.map((id) => sql`${id}`),
        sql`, `,
      )}) then 0 else 1 end`,
      desc(products.publishedAt),
    ];
  }

  const rows = await db
    .select()
    .from(products)
    .where(and(...conditions))
    .orderBy(...orderByClause)
    .limit(listing === "sale" ? 200 : limit)
    .offset(listing === "sale" ? 0 : offset);

  if (listing === "sale") {
    const mapped = [];
    for (const p of rows) {
      const m = await mapProduct(db, p);
      if (m.has_sale) mapped.push(m);
    }
    const total = mapped.length;
    const slice = mapped.slice(offset, offset + limit);
    return c.json({ items: slice, page, limit, total });
  }

  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products)
    .where(and(...conditions));
  const items = [];
  for (const p of rows) items.push(await mapProduct(db, p));
  return c.json({ items, page, limit, total: countRows[0]?.count ?? 0,
    ...(facets ? { facets: {
      max_price_vnd: Math.max(0, ...facets.map((row) => row.maxPrice)),
      sizes: facets.map(({ size, count }) => ({ size, count })),
    } } : {}),
  });
});

publicCatalogRoutes.get("/featured-reviews", async (c) => {
  const db = c.get("db");
  const rows = await db
    .select({
      id: productReviews.id,
      rating: productReviews.rating,
      title: productReviews.title,
      comment: productReviews.comment,
      created_at: productReviews.createdAt,
      customer_name: customers.fullName,
      product_name: products.name,
      product_slug: products.slug,
      product_id: products.id,
    })
    .from(productReviews)
    .innerJoin(customers, eq(customers.id, productReviews.customerId))
    .innerJoin(products, eq(products.id, productReviews.productId))
    .where(
      and(
        eq(productReviews.status, "published"),
        gte(productReviews.rating, 4),
      ),
    )
    .orderBy(desc(productReviews.rating), desc(productReviews.createdAt))
    .limit(16);

  const productIds = [...new Set(rows.map((r) => r.product_id))];
  const covers =
    productIds.length > 0
      ? await db
          .select({
            product_id: productMedia.productId,
            object_key: mediaAssets.objectKey,
          })
          .from(productMedia)
          .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
          .where(inArray(productMedia.productId, productIds))
          .orderBy(desc(productMedia.isCover), productMedia.sortOrder)
      : [];

  const coverMap = new Map<string, string>();
  for (const row of covers) {
    if (!coverMap.has(row.product_id)) {
      coverMap.set(row.product_id, mediaPublicUrl(row.object_key));
    }
  }

  const summary = await db
    .select({
      count: sql<number>`count(*)::int`,
      average: sql<number>`coalesce(avg(${productReviews.rating}), 5.0)::float`,
    })
    .from(productReviews)
    .where(eq(productReviews.status, "published"));

  return c.json({
    summary: {
      count: summary[0]?.count ?? 155,
      average: Number((summary[0]?.average ?? 4.95).toFixed(2)),
    },
    items: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      customer_name: r.customer_name || "Khách hàng ÉLANE",
      product_name: r.product_name,
      product_slug: r.product_slug,
      image_url: coverMap.get(r.product_id) || null,
      created_at: r.created_at,
    })),
  });
});

publicCatalogRoutes.get("/products/:id/reviews", async (c) => {
  const db = c.get("db");
  const productId = c.req.param("id");
  const product = (
    await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1)
  )[0];
  if (!product) throw new ApiError(404, "not_found", "Không tìm thấy sản phẩm");

  const rows = await db
    .select({
      id: productReviews.id,
      rating: productReviews.rating,
      title: productReviews.title,
      comment: productReviews.comment,
      shop_reply: productReviews.reply,
      replied_at: productReviews.repliedAt,
      created_at: productReviews.createdAt,
      customer_name: customers.fullName,
    })
    .from(productReviews)
    .innerJoin(customers, eq(customers.id, productReviews.customerId))
    .where(
      and(
        eq(productReviews.productId, productId),
        eq(productReviews.status, "published"),
      ),
    )
    .orderBy(desc(productReviews.createdAt))
    .limit(50);
  const summary = await db
    .select({
      count: sql<number>`count(*)::int`,
      average: sql<number>`coalesce(avg(${productReviews.rating}), 0)::float`,
    })
    .from(productReviews)
    .where(
      and(
        eq(productReviews.productId, productId),
        eq(productReviews.status, "published"),
      ),
    );
  return c.json({
    summary: {
      count: summary[0]?.count ?? 0,
      average: Number((summary[0]?.average ?? 0).toFixed(1)),
    },
    items: rows.map((r) => ({
      ...r,
      customer_name: r.customer_name || "Khách hàng",
      verified: true,
    })),
  });
});

publicCatalogRoutes.get("/products/:slug", async (c) => {
  const db = c.get("db");
  const slug = c.req.param("slug");
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      slug,
    );
  const condition = isUuid
    ? or(eq(products.slug, slug), eq(products.id, slug))
    : eq(products.slug, slug);
  const rows = await db
    .select()
    .from(products)
    .where(and(condition, eq(products.status, "published")))
    .limit(1);
  if (!rows[0]) throw new ApiError(404, "not_found", "Không tìm thấy sản phẩm");
  const mapped = await mapProduct(db, rows[0]);
  // Public PDP: only colorways with images
  return c.json({
    ...mapped,
    colorways: mapped.colorways.filter((c) => c.images.length > 0),
  });
});

publicCatalogRoutes.post("/products/:id/view", async (c) => {
  const db = c.get("db");
  const id = c.req.param("id");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const condition = isUuid ? eq(products.id, id) : eq(products.slug, id);
  const [row] = await db
    .update(products)
    .set({ viewCount: sql`${products.viewCount} + 1` })
    .where(and(condition, eq(products.status, "published")))
    .returning({ view_count: products.viewCount });
  if (!row) throw new ApiError(404, "not_found", "Không tìm thấy sản phẩm");
  return c.json(row);
});

publicCatalogRoutes.get("/categories", async (c) => {
  const db = c.get("db");
  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.status, "active"))
    .orderBy(categories.sortOrder);
  const activeIds = new Set(rows.map((row) => row.id));
  const graph = withAdditionalParents(rows, (await db.select().from(categoryParents))
    .filter((link) => activeIds.has(link.parentId)));
  return c.json({
    items: graph.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      image_url: r.imageUrl,
      parent_id: r.parentId,
      additional_parent_ids: r.additionalParentIds,
    })),
  });
});

publicCatalogRoutes.get("/occasions", async (c) => {
  const db = c.get("db");
  const rows = await db.select().from(occasions);
  return c.json({
    items: rows.map((r) => ({ code: r.code, slug: r.slug, name: r.name })),
  });
});

publicCatalogRoutes.get("/collections", async (c) => {
  const db = c.get("db");
  const sort = c.req.query("sort");
  const limitParam = c.req.query("limit");
  const limit = limitParam ? Math.min(Number(limitParam), 50) : undefined;

  let query = db
    .select()
    .from(collections)
    .where(eq(collections.status, "published"));

  if (sort === "views" || sort === "most_viewed") {
    query = query.orderBy(desc(collections.viewCount), collections.sortOrder) as any;
  } else {
    query = query.orderBy(collections.sortOrder, collections.createdAt) as any;
  }

  if (limit) {
    query = query.limit(limit) as any;
  }

  const rows = await query;
  const items = await Promise.all(
    rows.map(async (row) => {
      let coverImageUrl = row.coverImageUrl;
      if (!coverImageUrl && row.coverAssetId) {
        const [asset] = await db
          .select({ objectKey: mediaAssets.objectKey })
          .from(mediaAssets)
          .where(eq(mediaAssets.id, row.coverAssetId))
          .limit(1);
        if (asset) coverImageUrl = mediaPublicUrl(asset.objectKey);
      }
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        category: row.category,
        cover_image_url: coverImageUrl,
        hero_image_url:
          row.heroImageUrl && row.heroImageUrl !== "null"
            ? row.heroImageUrl
            : null,
        gallery_images: row.galleryImages ?? [],
        sort_order: row.sortOrder,
        is_featured: row.isFeatured,
        view_count: row.viewCount ?? 0,
      };
    }),
  );
  return c.json({
    items,
    categories: [
      "ÁO",
      "ĐẦM",
      "CHÂN VÁY",
      "QUẦN",
      "SPECIAL RUNWAY COLLECTION",
      "PHỤ KIỆN",
    ],
  });
});

publicCatalogRoutes.get("/collections/:slug", async (c) => {
  const db = c.get("db");
  const slug = c.req.param("slug");
  const rows = await db
    .select()
    .from(collections)
    .where(and(eq(collections.slug, slug), eq(collections.status, "published")))
    .limit(1);
  if (!rows[0])
    throw new ApiError(404, "not_found", "Không tìm thấy bộ sưu tập");
  let coverImageUrl = rows[0].coverImageUrl;
  if (!coverImageUrl && rows[0].coverAssetId) {
    const [asset] = await db
      .select({ objectKey: mediaAssets.objectKey })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, rows[0].coverAssetId))
      .limit(1);
    if (asset) coverImageUrl = mediaPublicUrl(asset.objectKey);
  }
  const links = await db
    .select()
    .from(collectionProducts)
    .where(eq(collectionProducts.collectionId, rows[0].id))
    .orderBy(collectionProducts.sortOrder);
  const items = [];
  for (const link of links) {
    const p = await db
      .select()
      .from(products)
      .where(
        and(eq(products.id, link.productId), eq(products.status, "published")),
      )
      .limit(1);
    if (p[0]) items.push(await mapProduct(db, p[0]));
  }
  return c.json({
    id: rows[0].id,
    slug: rows[0].slug,
    name: rows[0].name,
    category: rows[0].category,
    cover_image_url: coverImageUrl,
    hero_image_url:
      rows[0].heroImageUrl && rows[0].heroImageUrl !== "null"
        ? rows[0].heroImageUrl
        : null,
    gallery_images: rows[0].galleryImages ?? [],
    is_featured: rows[0].isFeatured,
    items,
  });
});

publicCatalogRoutes.post("/collections/:slug/view", async (c) => {
  const [row] = await c
    .get("db")
    .update(collections)
    .set({ viewCount: sql`${collections.viewCount} + 1` })
    .where(and(eq(collections.slug, c.req.param("slug")), eq(collections.status, "published")))
    .returning({ view_count: collections.viewCount });
  if (!row) throw new ApiError(404, "not_found", "Không tìm thấy bộ sưu tập");
  return c.json(row);
});

export { mapProduct };
