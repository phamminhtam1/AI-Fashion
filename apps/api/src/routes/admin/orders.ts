import { orderSearchSchema, orderSearchWhere, orderDateWhere } from "../../lib/order-search.js";
import { Hono } from "hono";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  inventoryBalances,
  inventoryDocumentLines,
  orderItems,
  orders,
  customers,
  productMedia,
  mediaAssets,
  productVariants,
  warehouses,
  productColorways,
  sizes,
  sepayWebhookEvents,
  inventoryDocuments,
  stockMovements,
} from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { requireAuth } from "../../middleware/auth.js";
import { ApiError } from "../../lib/errors.js";
import { requirePerm } from "../../lib/session.js";
import { markOrderPaid } from "../../lib/mark-order-paid.js";
import { syncOrderRewards } from "../../lib/rewards.js";
import { mediaPublicUrl } from "../../lib/media-storage.js";
import { checkAndExpirePendingBankOrders } from "../../workers/order-expiry.worker.js";

export const adminOrderRoutes = new Hono<AppVars>();
adminOrderRoutes.use("*", requireAuth);

/** Minimal customer lookup for order creation. It does not grant access to the CRM page. */
adminOrderRoutes.get("/customer-options", async (c) => {
  requirePerm(c.get("user")!, "order.customer.read");
  const db = c.get("db");
  const q = c.req.query("q")?.trim();
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 100) || 100));
  const predicates = [eq(customers.status, "active")];
  if (q) {
    const like = `%${q}%`;
    predicates.push(or(ilike(customers.fullName, like), ilike(customers.email, like), ilike(customers.phone, like))!);
  }
  const rows = await db
    .select({
      id: customers.id,
      full_name: customers.fullName,
      email: customers.email,
      phone: customers.phone,
      created_at: customers.createdAt,
    })
    .from(customers)
    .where(and(...predicates))
    .orderBy(desc(customers.createdAt))
    .limit(limit);
  return c.json({ items: rows });
});

adminOrderRoutes.get("/", async (c) => {
  requirePerm(c.get("user")!, "order.read");
  const db = c.get("db");
  const filters = orderSearchSchema.parse(c.req.query());
  const where = orderSearchWhere(filters);
  const statsWhere = orderDateWhere(filters.stats_from, filters.stats_to);
  const limitParam = filters.limit;
  const [countRow] = filters.mode === "stats" ? [{ total: 0 }] : await db.select({ total: sql<number>`count(*)::int` }).from(orders)
    .leftJoin(customers, eq(customers.id, orders.customerId)).where(where);
  if (filters.mode === "count") return c.json({ total: countRow.total });
  const sort = filters.sort === "oldest" ? asc(orders.placedAt) : filters.sort === "highest" ? desc(orders.grandTotalVnd)
    : filters.sort === "lowest" ? asc(orders.grandTotalVnd) : desc(orders.placedAt);
  const analyticsDays = [7, 30, 90].includes(Number(c.req.query("analytics_days")))
    ? Number(c.req.query("analytics_days"))
    : 7;
  const vnTodayStart = sql`date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'`;
  const localPlacedDay = sql`date_trunc('day', ${orders.placedAt} AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
  const chartStart = sql`${vnTodayStart} - (${analyticsDays - 1} * interval '1 day')`;
  const chartEnd = sql`${vnTodayStart} + interval '1 day'`;

  const [rows, statsRows, stageRows, dailyRows] = await Promise.all([
    filters.mode === "stats" ? Promise.resolve([]) : db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        grandTotalVnd: orders.grandTotalVnd,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        paidAt: orders.paidAt,
        paymentRef: orders.paymentRef,
        placedAt: orders.placedAt,
        customerName: customers.fullName,
        recipientSnapshot: orders.recipientSnapshot,
        shippingAddressSnapshot: orders.shippingAddressSnapshot,
        fulfillmentStatus: orders.fulfillmentStatus,
        fulfilledAt: orders.fulfilledAt,
        inventoryDocId: orders.inventoryDocId,
        inventoryDocCode: orders.inventoryDocCode,
      })
      .from(orders)
      .leftJoin(customers, eq(customers.id, orders.customerId))
      .where(where)
      .orderBy(sort, desc(orders.id))
      .limit(limitParam).offset((filters.page - 1) * limitParam),
    filters.mode === "list" ? Promise.resolve([]) : db
      .select({
        total: sql<number>`count(*)::int`,
        revenueVnd: sql<number>`coalesce(sum(case when ${orders.status} != 'cancelled' and ${orders.fulfillmentStatus} = 'delivered' and ${orders.paymentStatus} = 'paid' then ${orders.grandTotalVnd} else 0 end), 0)::bigint`,
        pendingPayment: sql<number>`count(*) filter (where ${orders.status} != 'cancelled' and ${orders.paymentStatus} in ('pending', 'awaiting', 'unpaid'))::int`,
        pendingWarehouse: sql<number>`count(*) filter (where ${orders.status} != 'cancelled' and ${orders.paymentStatus} != 'refunded' and (${orders.paymentStatus} = 'paid' or ${orders.paymentMethod} = 'cod') and ${orders.fulfillmentStatus} not in ('shipping', 'fulfilled', 'delivered') and ${orders.inventoryDocId} is null and ${orders.inventoryDocCode} is null)::int`,
        processing: sql<number>`count(*) filter (where ${orders.status} != 'cancelled' and ${orders.fulfillmentStatus} in ('unfulfilled', 'partial', 'processing', 'picking'))::int`,
        shipping: sql<number>`count(*) filter (where ${orders.status} != 'cancelled' and ${orders.fulfillmentStatus} in ('shipping', 'fulfilled'))::int`,
        delivered: sql<number>`count(*) filter (where ${orders.status} != 'cancelled' and ${orders.fulfillmentStatus} = 'delivered')::int`,
        cancelled: sql<number>`count(*) filter (where ${orders.status} = 'cancelled')::int`,
        returned: sql<number>`count(*) filter (where ${orders.fulfillmentStatus} = 'returned' or ${orders.paymentStatus} = 'refunded')::int`,
        todayOrders: sql<number>`count(*) filter (where ${orders.placedAt} >= ${vnTodayStart})::int`,
        todayRevenueVnd: sql<number>`coalesce(sum(case when ${orders.status} != 'cancelled' and ${orders.fulfillmentStatus} = 'delivered' and ${orders.paymentStatus} = 'paid' and ${orders.placedAt} >= ${vnTodayStart} then ${orders.grandTotalVnd} else 0 end), 0)::bigint`,
      })
      .from(orders).where(statsWhere),
    filters.mode === "list" ? Promise.resolve([]) : db
      .select({
        status: sql<string>`case
        when ${orders.status} = 'cancelled' then 'cancelled'
        when ${orders.fulfillmentStatus} = 'returned' or ${orders.paymentStatus} = 'refunded' then 'returned'
        when ${orders.fulfillmentStatus} = 'delivered' then 'delivered'
        when ${orders.fulfillmentStatus} in ('shipping', 'fulfilled') then 'shipping'
        when ${orders.paymentStatus} in ('pending', 'awaiting', 'unpaid') and ${orders.paymentMethod} != 'cod' then 'pending_payment'
        when (${orders.paymentStatus} = 'paid' or ${orders.paymentMethod} = 'cod') and ${orders.fulfillmentStatus} not in ('shipping', 'fulfilled', 'delivered', 'returned') and ${orders.inventoryDocId} is null and ${orders.inventoryDocCode} is null then 'pending_warehouse'
        else 'processing'
      end`,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(statsWhere).groupBy(sql`1`),
    filters.mode === "list" ? Promise.resolve([]) : db
      .select({
        date: sql<string>`to_char(${localPlacedDay}, 'YYYY-MM-DD')`,
        orders: sql<number>`count(*)::int`,
        revenue: sql<number>`coalesce(sum(case when ${orders.status} != 'cancelled' and ${orders.fulfillmentStatus} = 'delivered' and ${orders.paymentStatus} = 'paid' then ${orders.grandTotalVnd} else 0 end), 0)::bigint`,
      })
      .from(orders)
      .where(sql`${orders.placedAt} >= ${chartStart} and ${orders.placedAt} < ${chartEnd}`)
      .groupBy(localPlacedDay)
      .orderBy(localPlacedDay),
  ]);
  const stats = statsRows[0];

  const orderIds = rows.map((r) => r.id);
  const itemsMap = new Map<string, Array<{ imageUrl: string | null }>>();
  const countMap = new Map<string, number>();

  if (orderIds.length > 0) {
    const rawItems = await db
      .select({
        orderId: orderItems.orderId,
        qty: orderItems.qty,
        variantId: orderItems.variantId,
        productId: orderItems.productId,
        colorwayId: productVariants.colorwayId,
      })
      .from(orderItems)
      .leftJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(inArray(orderItems.orderId, orderIds));

    for (const it of rawItems) {
      countMap.set(it.orderId, (countMap.get(it.orderId) ?? 0) + it.qty);
    }

    const productIds = Array.from(new Set(rawItems.map((i) => i.productId)));
    if (productIds.length > 0) {
      const mediaRows = await db
        .select({
          productId: productMedia.productId,
          colorwayId: productMedia.colorwayId,
          objectKey: mediaAssets.objectKey,
        })
        .from(productMedia)
        .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
        .where(inArray(productMedia.productId, productIds))
        .orderBy(desc(productMedia.isCover), productMedia.sortOrder);

      const mediaByColorway = new Map<string, string>();
      const mediaByProduct = new Map<string, string>();
      for (const m of mediaRows) {
        const url = mediaPublicUrl(m.objectKey);
        if (m.colorwayId && !mediaByColorway.has(m.colorwayId)) {
          mediaByColorway.set(m.colorwayId, url);
        }
        if (!mediaByProduct.has(m.productId)) {
          mediaByProduct.set(m.productId, url);
        }
      }

      for (const it of rawItems) {
        const arr = itemsMap.get(it.orderId) ?? [];
        const img = (it.colorwayId ? mediaByColorway.get(it.colorwayId) : null)
          ?? mediaByProduct.get(it.productId)
          ?? null;
        if (img && !arr.some((a) => a.imageUrl === img)) {
          arr.push({ imageUrl: img });
        }
        itemsMap.set(it.orderId, arr);
      }
    }
  }

  return c.json({
    total: Number(countRow.total), page: filters.page, limit: limitParam,
    stats: {
      total: Number(stats?.total ?? 0),
      revenue_vnd: Number(stats?.revenueVnd ?? 0),
      pending_payment: Number(stats?.pendingPayment ?? 0),
      pending_warehouse: Number(stats?.pendingWarehouse ?? 0),
      processing: Number(stats?.processing ?? 0),
      shipping: Number(stats?.shipping ?? 0),
      delivered: Number(stats?.delivered ?? 0),
      cancelled: Number(stats?.cancelled ?? 0),
      returned: Number(stats?.returned ?? 0),
      today_orders: Number(stats?.todayOrders ?? 0),
      today_revenue_vnd: Number(stats?.todayRevenueVnd ?? 0),
      stage_distribution: stageRows.map((row) => ({ status: row.status, count: Number(row.count) })),
      revenue_by_day: dailyRows.map((row) => ({ date: row.date, orders: Number(row.orders), revenue: Number(row.revenue) })),
    },
    items: rows.map((o) => {
      const itemsList = itemsMap.get(o.id) ?? [];
      const shipSnap = o.shippingAddressSnapshot as Record<string, string> | null;
      const recSnap = o.recipientSnapshot as Record<string, string> | null;
      const location = shipSnap?.city || shipSnap?.province || recSnap?.city || "Hà Nội";

      return {
        id: o.id,
        order_number: o.orderNumber,
        status: o.status,
        grand_total_vnd: o.grandTotalVnd,
        payment_method: o.paymentMethod,
        payment_status: o.paymentStatus,
        paid_at: o.paidAt,
        payment_ref: o.paymentRef,
        placed_at: o.placedAt,
        customer_name:
          o.customerName ??
          recSnap?.full_name ??
          "Khách vãng lai",
        customer_location: location,
        items_count: countMap.get(o.id) ?? 1,
        item_images: itemsList.map((i) => i.imageUrl).filter(Boolean),
        extra_items: Math.max(0, (countMap.get(o.id) ?? 1) - itemsList.length),
        fulfillment_status: o.fulfillmentStatus ?? "unfulfilled",
        fulfilled_at: o.fulfilledAt,
        inventory_doc_id: o.inventoryDocId,
        inventory_doc_code: o.inventoryDocCode,
      };
    }),
  });
});

adminOrderRoutes.post("/", async (c) => {
  requirePerm(c.get("user")!, "order.write");
  requirePerm(c.get("user")!, "order.customer.read");
  const db = c.get("db");

  const body = z
    .object({
      customer_id: z.string().uuid().optional(),
      customer_name: z.string().min(1),
      customer_email: z.string().email().optional().nullable(),
      customer_phone: z.string().optional().nullable(),
      shipping: z.object({
        full_name: z.string(),
        phone: z.string().optional().nullable(),
        address_line: z.string(),
        city: z.string(),
        state: z.string().optional().nullable(),
        postal_code: z.string().optional().nullable(),
        country: z.string().optional().nullable(),
        note: z.string().optional().nullable(),
      }),
      billing: z
        .object({
          full_name: z.string().optional().nullable(),
          address_line: z.string().optional().nullable(),
          city: z.string().optional().nullable(),
          country: z.string().optional().nullable(),
        })
        .optional(),
      items: z
        .array(
          z.object({
            variant_id: z.string().uuid().optional(),
            product_id: z.string().uuid().optional(),
            sku: z.string(),
            product_name: z.string(),
            size_label: z.string().optional().nullable(),
            color_label: z.string().optional().nullable(),
            unit_price_vnd: z.number().int().min(0),
            qty: z.number().int().min(1),
            image_url: z.string().optional().nullable(),
          }),
        )
        .min(1),
      payment_method: z.string().default("card"),
      payment_status: z.enum(["unpaid", "awaiting", "paid", "failed", "pending", "refunded"]).default("unpaid"),
      fulfillment_status: z.enum(["unfulfilled", "processing", "shipping", "delivered"]).default("unfulfilled"),
      fulfillment_location: z.string().optional().nullable(),
      shipping_method: z.string().optional().nullable(),
      shipping_vnd: z.number().int().default(0),
      discount_vnd: z.number().int().default(0),
      discount_code: z.string().optional().nullable(),
      status: z.enum(["pending", "confirmed", "cancelled"]).default("confirmed"),
      notes: z.string().optional().nullable(),
    })
    .safeParse(await c.req.json());

  if (!body.success) {
    throw new ApiError(400, "validation_error", "Dữ liệu tạo đơn không hợp lệ");
  }

  const data = body.data;

  // 1. Resolve or create customer
  let customerId = data.customer_id;
  if (!customerId) {
    if (data.customer_email) {
      const existing = (
        await db
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.email, data.customer_email))
          .limit(1)
      )[0];
      if (existing) customerId = existing.id;
    }
    if (!customerId && data.customer_phone) {
      const existing = (
        await db
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.phone, data.customer_phone))
          .limit(1)
      )[0];
      if (existing) customerId = existing.id;
    }

    if (!customerId) {
      const [newCust] = await db
        .insert(customers)
        .values({
          fullName: data.customer_name,
          email: data.customer_email ?? null,
          phone: data.customer_phone ?? null,
          segment: "white",
          status: "active",
        })
        .returning({ id: customers.id });
      customerId = newCust!.id;
    }
  }

  // Calculate totals
  const subtotalVnd = data.items.reduce((acc, it) => acc + it.qty * it.unit_price_vnd, 0);
  const grandTotalVnd = Math.max(0, subtotalVnd + data.shipping_vnd - data.discount_vnd);

  // Fallback variant if any item variant is not in DB
  const defaultVariant = (await db.select().from(productVariants).limit(1))[0];

  const orderNumber = `EL-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

  const paymentStatusMap: Record<string, string> = {
    pending: "awaiting",
    paid: "paid",
    failed: "failed",
    refunded: "refunded",
    unpaid: "unpaid",
    awaiting: "awaiting",
  };

  const resolvedItems = await Promise.all(data.items.map(async (item) => {
    let variantId = item.variant_id;
    let productId = item.product_id;
    if (!variantId && item.sku) {
      const variant = (await db.select().from(productVariants).where(eq(productVariants.sku, item.sku)).limit(1))[0];
      if (variant) {
        variantId = variant.id;
        productId = variant.productId;
      }
    }
    if (!variantId && defaultVariant) {
      variantId = defaultVariant.id;
      productId = defaultVariant.productId;
    }
    return { item, variantId, productId };
  }));

  const [order] = await db.transaction(async (tx) => {
    const reservableLines = data.status !== "cancelled"
      ? resolvedItems.filter((line): line is typeof line & { variantId: string; productId: string } => Boolean(line.variantId && line.productId))
      : [];
    const quantitiesByVariant = new Map<string, number>();
    for (const line of reservableLines) {
      quantitiesByVariant.set(line.variantId, (quantitiesByVariant.get(line.variantId) ?? 0) + line.item.qty);
    }
    if (quantitiesByVariant.size) {
      const warehouse = (await tx.select().from(warehouses).where(eq(warehouses.code, "MAIN")).limit(1))[0];
      if (!warehouse) throw new ApiError(500, "inventory_not_configured", "Chưa cấu hình kho chính");
      for (const [variantId, qty] of quantitiesByVariant) {
        const balance = (await tx.select().from(inventoryBalances)
          .where(and(eq(inventoryBalances.warehouseId, warehouse.id), eq(inventoryBalances.variantId, variantId)))
          .limit(1).for("update"))[0];
        if (!balance || balance.onHand - balance.reserved < qty) {
          throw new ApiError(409, "insufficient_stock", "Không đủ tồn kho để giữ hàng cho đơn mới", { variant_id: variantId });
        }
      }
    }

    const [createdOrder] = await tx.insert(orders).values({
      orderNumber,
      customerId,
      status: data.status,
      subtotalVnd,
      shippingVnd: data.shipping_vnd,
      discountVnd: data.discount_vnd,
      discountCode: data.discount_code ?? null,
      grandTotalVnd,
      paymentMethod: data.payment_method.toLowerCase().includes("bank")
        ? "bank"
        : data.payment_method.toLowerCase().includes("cod")
          ? "cod"
          : "card",
      paymentStatus: data.payment_method.toLowerCase().includes("cod")
        ? "unpaid"
        : (paymentStatusMap[data.payment_status] ?? "unpaid"),
      paidAt: !data.payment_method.toLowerCase().includes("cod") && data.payment_status === "paid" ? new Date() : null,
      recipientSnapshot: {
        full_name: data.shipping.full_name,
        phone: data.shipping.phone ?? data.customer_phone ?? "",
        email: data.customer_email ?? "",
      },
      shippingAddressSnapshot: {
        address_line: data.shipping.address_line,
        city: data.shipping.city,
        state: data.shipping.state ?? "",
        postal_code: data.shipping.postal_code ?? "",
        country: data.shipping.country ?? "United States",
        ...(data.notes ? { note: data.notes } : {}),
      },
      fulfillmentStatus: data.fulfillment_status === "delivered" ? "fulfilled" : "unfulfilled",
    })
    .returning();

    if (!createdOrder) throw new ApiError(500, "internal_error", "Không thể tạo đơn hàng");
    for (const { item, variantId, productId } of resolvedItems) {
      if (!variantId || !productId) continue;
      await tx.insert(orderItems).values({
        orderId: createdOrder.id,
        variantId,
        productId,
        sku: item.sku,
        productName: item.product_name,
        sizeLabel: item.size_label ?? "Standard",
        colorLabel: item.color_label ?? null,
        unitPriceVnd: item.unit_price_vnd,
        qty: item.qty,
        lineTotalVnd: item.qty * item.unit_price_vnd,
      });
    }
    if (quantitiesByVariant.size) {
      const warehouse = (await tx.select().from(warehouses).where(eq(warehouses.code, "MAIN")).limit(1))[0]!;
      for (const [variantId, qty] of quantitiesByVariant) {
        const reserved = await tx.update(inventoryBalances)
        .set({ reserved: sql`${inventoryBalances.reserved} + ${qty}`, updatedAt: new Date() })
        .where(and(
          eq(inventoryBalances.warehouseId, warehouse.id),
          eq(inventoryBalances.variantId, variantId),
          sql`${inventoryBalances.onHand} - ${inventoryBalances.reserved} >= ${qty}`,
        )).returning({ variantId: inventoryBalances.variantId });
        if (!reserved[0]) throw new ApiError(409, "insufficient_stock", "Không đủ tồn kho để giữ hàng cho đơn mới", { variant_id: variantId });
      }
    }
    return [createdOrder];
  });

  if (!order) throw new ApiError(500, "internal_error", "Không thể tạo đơn hàng");

  return c.json({
    id: order.id,
    order_number: order.orderNumber,
    status: order.status,
    grand_total_vnd: order.grandTotalVnd,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus,
    customer_name: data.customer_name,
    customer_location: data.shipping.city,
    items_count: data.items.reduce((acc, it) => acc + it.qty, 0),
    fulfillment_status: order.fulfillmentStatus,
    placed_at: order.placedAt,
  });
});

adminOrderRoutes.get("/:id", async (c) => {
  requirePerm(c.get("user")!, "order.read");
  await checkAndExpirePendingBankOrders().catch(() => 0);
  const id = c.req.param("id");
  const db = c.get("db");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const order = (
    await db
      .select()
      .from(orders)
      .where(isUuid ? eq(orders.id, id) : sql`lower(${orders.orderNumber}) = lower(${id})`)
      .limit(1)
  )[0];
  if (!order) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");
  const cust = (
    await db.select().from(customers).where(eq(customers.id, order.customerId)).limit(1)
  )[0];
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));

  // Fetch variant barcode & colorway
  const variantIds = Array.from(new Set(items.map((i) => i.variantId)));
  const variants =
    variantIds.length > 0
      ? await db
          .select({
            id: productVariants.id,
            barcode: productVariants.barcode,
            colorwayId: productVariants.colorwayId,
          colorwaySort: productColorways.sortOrder,
          sizeLabel: sizes.label,
          })
          .from(productVariants)
          .innerJoin(productColorways, eq(productColorways.id, productVariants.colorwayId))
          .innerJoin(sizes, eq(sizes.id, productVariants.sizeId))
          .where(inArray(productVariants.id, variantIds))
      : [];
  const barcodeMap = new Map(variants.map((v) => [v.id, v.barcode]));
  const variantColorwayMap = new Map(variants.map((v) => [v.id, v.colorwayId]));
  const variantColorLabelMap = new Map(variants.map((v) => [v.id, `Màu ${v.colorwaySort + 1}`]));
  const variantSizeLabelMap = new Map(variants.map((v) => [v.id, v.sizeLabel]));

  // Fetch cover & colorway images for products
  const productIds = Array.from(new Set(items.map((i) => i.productId)));
  const covers =
    productIds.length > 0
      ? await db
          .select({
            productId: productMedia.productId,
            colorwayId: productMedia.colorwayId,
            objectKey: mediaAssets.objectKey,
          })
          .from(productMedia)
          .innerJoin(mediaAssets, eq(mediaAssets.id, productMedia.assetId))
          .where(inArray(productMedia.productId, productIds))
          .orderBy(desc(productMedia.isCover), productMedia.sortOrder)
      : [];

  const colorwayMap = new Map<string, string>();
  const coverMap = new Map<string, string>();
  for (const cov of covers) {
    const url = mediaPublicUrl(cov.objectKey);
    if (cov.colorwayId && !colorwayMap.has(cov.colorwayId)) {
      colorwayMap.set(cov.colorwayId, url);
    }
    if (!coverMap.has(cov.productId)) {
      coverMap.set(cov.productId, url);
    }
  }

  const sepayTx = (
    await db
      .select({
        id: sepayWebhookEvents.id,
        sepayId: sepayWebhookEvents.sepayId,
        payload: sepayWebhookEvents.payload,
        createdAt: sepayWebhookEvents.createdAt,
      })
      .from(sepayWebhookEvents)
      .where(eq(sepayWebhookEvents.matchedOrderId, order.id))
      .orderBy(desc(sepayWebhookEvents.createdAt))
      .limit(1)
  )[0] ?? null;

  let inventoryDoc = null;
  if (order.inventoryDocId) {
    inventoryDoc = (
      await db
        .select({
          id: inventoryDocuments.id,
          code: inventoryDocuments.code,
          status: inventoryDocuments.status,
          postedAt: inventoryDocuments.postedAt,
          createdAt: inventoryDocuments.createdAt,
        })
        .from(inventoryDocuments)
        .where(eq(inventoryDocuments.id, order.inventoryDocId))
        .limit(1)
    )[0] ?? null;
  }

  return c.json({
    id: order.id,
    order_number: order.orderNumber,
    status: order.status,
    fulfillment_status: order.fulfillmentStatus ?? "unfulfilled",
    fulfilled_at: order.fulfilledAt,
    inventory_doc_id: order.inventoryDocId,
    inventory_doc_code: order.inventoryDocCode,
    inventory_doc: inventoryDoc,
    sepay_transaction: sepayTx,
    customer: cust
      ? { id: cust.id, full_name: cust.fullName, email: cust.email, phone: cust.phone }
      : null,
    subtotal_vnd: order.subtotalVnd,
    shipping_vnd: order.shippingVnd,
    discount_vnd: order.discountVnd,
    discount_code: order.discountCode,
    grand_total_vnd: order.grandTotalVnd,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus,
    paid_at: order.paidAt,
    payment_ref: order.paymentRef,
    recipient: order.recipientSnapshot,
    shipping_address: order.shippingAddressSnapshot,
    placed_at: order.placedAt,
    created_at: order.createdAt,
    updated_at: order.updatedAt,
    items: items.map((it) => {
      const cwId = variantColorwayMap.get(it.variantId);
      return {
        id: it.id,
        product_id: it.productId,
        variant_id: it.variantId,
        sku: it.sku,
        barcode: barcodeMap.get(it.variantId) ?? null,
        product_name: it.productName,
        size_label: it.sizeLabel || variantSizeLabelMap.get(it.variantId) || null,
        color_label: it.colorLabel || variantColorLabelMap.get(it.variantId) || null,
        image_url: (cwId ? colorwayMap.get(cwId) : null) ?? coverMap.get(it.productId) ?? null,
        qty: it.qty,
        unit_price_vnd: it.unitPriceVnd,
        line_total_vnd: it.lineTotalVnd,
      };
    }),
  });
});

adminOrderRoutes.post("/:id/mark-paid", async (c) => {
  requirePerm(c.get("user")!, "order.update");
  const id = c.req.param("id");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const condition = isUuid ? eq(orders.id, id) : sql`lower(${orders.orderNumber}) = lower(${id})`;

  const db = c.get("db");
  const ok = await markOrderPaid(db, id, "manual");
  if (!ok) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");
  const order = (await db.select().from(orders).where(condition).limit(1))[0]!;
  return c.json({
    id: order.id,
    order_number: order.orderNumber,
    status: order.status,
    payment_status: order.paymentStatus,
    paid_at: order.paidAt,
  });
});

adminOrderRoutes.post("/:id/record-refund", async (c) => {
  requirePerm(c.get("user")!, "order.update");
  const id = z.string().uuid().safeParse(c.req.param("id"));
  if (!id.success) throw new ApiError(400, "validation_error", "Mã đơn không hợp lệ");

  const row = await c.get("db").transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id.data)).for("update");
    if (!order) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");
    if (order.paymentStatus === "refunded") return order;
    if (order.paymentStatus !== "paid" || order.fulfillmentStatus !== "delivered" || order.status === "cancelled") {
      throw new ApiError(409, "invalid_state", "Chỉ ghi nhận hoàn tiền cho đơn đã thanh toán và giao thành công");
    }
    const [updated] = await tx.update(orders).set({ paymentStatus: "refunded", updatedAt: new Date() })
      .where(eq(orders.id, order.id)).returning();
    await syncOrderRewards(tx, updated!);
    return updated!;
  });
  return c.json({ id: row.id, payment_status: row.paymentStatus });
});

adminOrderRoutes.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = z
    .object({
      status: z.enum(["pending", "confirmed", "cancelled"]).optional(),
      fulfillment_status: z.enum(["unfulfilled", "fulfilled", "partial", "shipping", "delivered"]).optional(),
      inventory_doc_id: z.string().uuid().nullable().optional(),
      inventory_doc_code: z.string().nullable().optional(),
    })
    .safeParse(await c.req.json());
  if (!body.success) throw new ApiError(400, "validation_error", "Dữ liệu không hợp lệ");
  const user = c.get("user")!;
  if (body.data.status === "cancelled") {
    requirePerm(user, "order.cancel");
  } else {
    requirePerm(user, "order.update");
  }
  const db = c.get("db");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const condition = isUuid ? eq(orders.id, id) : sql`lower(${orders.orderNumber}) = lower(${id})`;
  const [order] = await db.select().from(orders).where(condition).limit(1);
  if (!order) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");

  if (body.data.fulfillment_status && order.fulfillmentStatus === "delivered" && body.data.fulfillment_status !== "delivered") {
    throw new ApiError(409, "invalid_state", "Đơn đã giao thành công không thể chuyển ngược trạng thái");
  }
  if (body.data.fulfillment_status === "unfulfilled" && ["shipping", "fulfilled"].includes(order.fulfillmentStatus)) {
    throw new ApiError(409, "invalid_state", "Đơn đang giao không thể chuyển về chưa xuất kho");
  }

  if (body.data.status === "cancelled" && order.status !== "cancelled") {
    const fulfillmentCompleted = ["fulfilled", "shipping", "delivered"].includes(order.fulfillmentStatus);
    const [inventoryDoc] = order.inventoryDocId
      ? await db
          .select({ status: inventoryDocuments.status })
          .from(inventoryDocuments)
          .where(eq(inventoryDocuments.id, order.inventoryDocId))
          .limit(1)
      : [];
    if (order.paymentStatus === "paid" || fulfillmentCompleted || inventoryDoc?.status === "posted") {
      throw new ApiError(
        409,
        "invalid_state",
        "Không thể hủy đơn hàng đã thanh toán, đã xuất kho hoặc đã giao hàng thành công",
      );
    }
  }

  if (body.data.fulfillment_status && ["fulfilled", "shipping", "delivered"].includes(body.data.fulfillment_status)) {
    if (order.status === "cancelled" || body.data.status === "cancelled") {
      throw new ApiError(400, "invalid_state", "Không thể xuất kho đơn hàng đã bị hủy");
    }
    const isPaidOrCod = order.paymentStatus === "paid" || order.paymentMethod === "cod";
    if (!isPaidOrCod) {
      throw new ApiError(400, "unpaid_order", "Chỉ những đơn hàng thanh toán thành công hoặc COD mới được xuất kho");
    }
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  const nextFulfillmentStatus = body.data.fulfillment_status ?? order.fulfillmentStatus;
  const completesDelivery = nextFulfillmentStatus === "delivered" && order.fulfillmentStatus !== "delivered";
  const cancelsOrder = body.data.status === "cancelled" && order.status !== "cancelled";
  if (body.data.status !== undefined) {
    updateData.status = body.data.status;
  }
  if (body.data.fulfillment_status !== undefined) {
    updateData.fulfillmentStatus = body.data.fulfillment_status;
    if (["fulfilled", "shipping", "delivered"].includes(body.data.fulfillment_status)) {
      if (!order.fulfilledAt) updateData.fulfilledAt = new Date();
    } else if (body.data.fulfillment_status === "unfulfilled") {
      updateData.fulfilledAt = null;
    }
    // Business rule: COD orders automatically become paid upon successful delivery
    if (body.data.fulfillment_status === "delivered") {
      if (order.paymentMethod === "cod" && order.paymentStatus !== "paid" && order.paymentStatus !== "refunded") {
        updateData.paymentStatus = "paid";
        updateData.paidAt = new Date();
        if (order.status === "pending") {
          updateData.status = "confirmed";
        }
      }
    }
  }
  if (body.data.inventory_doc_id !== undefined) updateData.inventoryDocId = body.data.inventory_doc_id;
  if (body.data.inventory_doc_code !== undefined) updateData.inventoryDocCode = body.data.inventory_doc_code;

  const [row] = await db.transaction(async (tx) => {
    const [currentOrder] = await tx.select().from(orders).where(eq(orders.id, order.id)).limit(1).for("update");
    if (!currentOrder) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");
    if (cancelsOrder && currentOrder.status === "cancelled") return [currentOrder];
    if (completesDelivery && currentOrder.fulfillmentStatus === "delivered") return [currentOrder];
    if (currentOrder.fulfillmentStatus === "delivered" && body.data.fulfillment_status && body.data.fulfillment_status !== "delivered") {
      throw new ApiError(409, "invalid_state", "Đơn đã giao thành công không thể chuyển ngược trạng thái");
    }
    if (currentOrder.status === "cancelled" && (completesDelivery || (body.data.status && body.data.status !== "cancelled"))) {
      throw new ApiError(409, "invalid_state", "Đơn đã hủy không thể mở lại hoặc giao hàng");
    }
    if (cancelsOrder && (currentOrder.paymentStatus === "paid" || ["fulfilled", "shipping", "delivered"].includes(currentOrder.fulfillmentStatus))) {
      throw new ApiError(409, "invalid_state", "Đơn đã thanh toán hoặc xuất kho không thể hủy");
    }

    const wh = (await tx.select().from(warehouses).where(eq(warehouses.code, "MAIN")).limit(1))[0];
    if ((cancelsOrder || completesDelivery) && !wh) {
      throw new ApiError(500, "inventory_not_configured", "Chưa cấu hình kho chính");
    }

    if (cancelsOrder || completesDelivery) {
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      const postedIssueDoc = currentOrder.inventoryDocId
        ? (await tx.select({ status: inventoryDocuments.status, type: inventoryDocuments.type })
            .from(inventoryDocuments)
            .where(eq(inventoryDocuments.id, currentOrder.inventoryDocId))
            .limit(1))[0]
        : undefined;
      const variantCosts = new Map((await tx.select({ id: productVariants.id, costVnd: productVariants.costVnd })
        .from(productVariants).where(inArray(productVariants.id, items.map((item) => item.variantId))))
        .map((variant) => [variant.id, variant.costVnd]));
      const shouldCreateIssueDoc = completesDelivery && !(postedIssueDoc?.type === "issue" && postedIssueDoc.status === "posted");
      let automaticIssueDoc: typeof inventoryDocuments.$inferSelect | undefined;
      if (shouldCreateIssueDoc) {
        const [createdDoc] = await tx.insert(inventoryDocuments).values({
          code: `INV-${Date.now()}-${order.id.slice(0, 6)}`,
          type: "issue",
          status: "posted",
          reason: `Xuất kho tự động khi giao thành công đơn #${order.orderNumber}`,
          requestedBy: user.accountId,
          approvedBy: user.accountId,
          sourceWarehouseId: wh!.id,
          postedAt: new Date(),
        }).returning();
        automaticIssueDoc = createdDoc;
      }

      for (const item of items) {
        const balance = (await tx.select().from(inventoryBalances)
          .where(and(eq(inventoryBalances.warehouseId, wh!.id), eq(inventoryBalances.variantId, item.variantId)))
          .limit(1).for("update"))[0];
        if (!balance) {
          if (completesDelivery) throw new ApiError(409, "insufficient_stock", "Không tìm thấy tồn kho cho sản phẩm trong đơn");
          continue;
        }

        const reservedRelease = Math.min(balance.reserved, item.qty);
        const shouldDeductOnHand = shouldCreateIssueDoc;
        const nextOnHand = balance.onHand - (shouldDeductOnHand ? item.qty : 0);
        const nextReserved = balance.reserved - reservedRelease;
        if (nextOnHand < 0 || nextReserved > nextOnHand) {
          throw new ApiError(409, "insufficient_stock", "Không đủ tồn kho để hoàn tất giao hàng");
        }
        await tx.update(inventoryBalances)
          .set({ onHand: nextOnHand, reserved: nextReserved, updatedAt: new Date() })
          .where(and(eq(inventoryBalances.warehouseId, wh!.id), eq(inventoryBalances.variantId, item.variantId)));
        if (automaticIssueDoc) {
          const unitCostVnd = variantCosts.get(item.variantId) ?? Math.round(item.unitPriceVnd * 0.4);
          const [line] = await tx.insert(inventoryDocumentLines).values({
            documentId: automaticIssueDoc.id,
            variantId: item.variantId,
            qty: item.qty,
            direction: "out",
            unitCostVnd,
          }).returning();
          await tx.insert(stockMovements).values({
            documentLineId: line!.id,
            warehouseId: wh!.id,
            variantId: item.variantId,
            deltaQty: -item.qty,
            unitCostVnd,
            operationKey: `doc:${automaticIssueDoc.id}:line:${line!.id}`,
          });
        }
      }
      if (automaticIssueDoc) {
        updateData.inventoryDocId = automaticIssueDoc.id;
        updateData.inventoryDocCode = automaticIssueDoc.code;
      }
    }

    const updated = await tx.update(orders).set(updateData).where(eq(orders.id, order.id)).returning();
    if (updated[0] && (cancelsOrder || completesDelivery)) await syncOrderRewards(tx, updated[0]);
    return updated;
  });
  return c.json({
    id: row!.id,
    order_number: row!.orderNumber,
    status: row!.status,
    fulfillment_status: row!.fulfillmentStatus,
    fulfilled_at: row!.fulfilledAt,
    inventory_doc_id: row!.inventoryDocId,
    inventory_doc_code: row!.inventoryDocCode,
  });
});

adminOrderRoutes.post("/:id/fulfill", async (c) => {
  requirePerm(c.get("user")!, "order.update");
  const id = c.req.param("id");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const condition = isUuid ? eq(orders.id, id) : sql`lower(${orders.orderNumber}) = lower(${id})`;

  const db = c.get("db");
  const [order] = await db.select().from(orders).where(condition).limit(1);
  if (!order) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");

  const body = (await c.req.json().catch(() => ({}))) as {
    status?: "unfulfilled" | "fulfilled" | "shipping" | "delivered";
    inventory_doc_id?: string | null;
    inventory_doc_code?: string | null;
  };

  const targetStatus = body.status || "fulfilled";

  if (order.fulfillmentStatus === "delivered" && targetStatus !== "delivered") {
    throw new ApiError(409, "invalid_state", "Đơn đã giao thành công không thể chuyển ngược trạng thái");
  }
  if (["shipping", "fulfilled"].includes(order.fulfillmentStatus) && targetStatus === "unfulfilled") {
    throw new ApiError(409, "invalid_state", "Đơn đang giao không thể chuyển về chưa xuất kho");
  }

  if (targetStatus !== "unfulfilled") {
    if (order.status === "cancelled") {
      throw new ApiError(400, "invalid_state", "Không thể xuất kho đơn hàng đã bị hủy");
    }
    const isPaidOrCod = order.paymentStatus === "paid" || order.paymentMethod === "cod";
    if (!isPaidOrCod) {
      throw new ApiError(400, "unpaid_order", "Chỉ những đơn hàng thanh toán thành công hoặc COD mới được xuất kho");
    }
  }

  const docId = body.inventory_doc_id !== undefined ? body.inventory_doc_id : order.inventoryDocId;
  const docCode = body.inventory_doc_code !== undefined ? body.inventory_doc_code : order.inventoryDocCode;

  const updatePayload: Record<string, unknown> = {
    fulfillmentStatus: targetStatus,
    fulfilledAt: targetStatus !== "unfulfilled" ? (order.fulfilledAt || new Date()) : null,
    inventoryDocId: targetStatus !== "unfulfilled" ? docId : null,
    inventoryDocCode: targetStatus !== "unfulfilled" ? docCode : null,
    updatedAt: new Date(),
  };

  // Business rule: COD orders automatically become paid upon successful delivery
  if (targetStatus === "delivered" && order.paymentMethod === "cod" && order.paymentStatus !== "paid" && order.paymentStatus !== "refunded") {
    updatePayload.paymentStatus = "paid";
    updatePayload.paidAt = new Date();
    if (order.status === "pending") {
      updatePayload.status = "confirmed";
    }
  }

  const completesDelivery = targetStatus === "delivered" && order.fulfillmentStatus !== "delivered";
  const [row] = await db.transaction(async (tx) => {
    const [currentOrder] = await tx.select().from(orders).where(eq(orders.id, order.id)).limit(1).for("update");
    if (!currentOrder) throw new ApiError(404, "not_found", "Không tìm thấy đơn hàng");
    if (currentOrder.fulfillmentStatus === "delivered") {
      if (targetStatus === "delivered") return [currentOrder];
      throw new ApiError(409, "invalid_state", "Đơn đã giao thành công không thể chuyển ngược trạng thái");
    }
    if (currentOrder.status === "cancelled" && targetStatus !== "unfulfilled") {
      throw new ApiError(409, "invalid_state", "Đơn đã hủy không thể giao hàng");
    }
    if (completesDelivery) {
      const wh = (await tx.select().from(warehouses).where(eq(warehouses.code, "MAIN")).limit(1))[0];
      if (!wh) throw new ApiError(500, "inventory_not_configured", "Chưa cấu hình kho chính");
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      const postedIssueDoc = currentOrder.inventoryDocId
        ? (await tx.select({ status: inventoryDocuments.status, type: inventoryDocuments.type })
            .from(inventoryDocuments)
            .where(eq(inventoryDocuments.id, currentOrder.inventoryDocId))
            .limit(1))[0]
        : undefined;
      const variantCosts = new Map((await tx.select({ id: productVariants.id, costVnd: productVariants.costVnd })
        .from(productVariants).where(inArray(productVariants.id, items.map((item) => item.variantId))))
        .map((variant) => [variant.id, variant.costVnd]));
      const shouldCreateIssueDoc = !(postedIssueDoc?.type === "issue" && postedIssueDoc.status === "posted");
      let automaticIssueDoc: typeof inventoryDocuments.$inferSelect | undefined;
      if (shouldCreateIssueDoc) {
        const [createdDoc] = await tx.insert(inventoryDocuments).values({
          code: `INV-${Date.now()}-${order.id.slice(0, 6)}`,
          type: "issue",
          status: "posted",
          reason: `Xuất kho tự động khi giao thành công đơn #${order.orderNumber}`,
          requestedBy: c.get("user")!.accountId,
          approvedBy: c.get("user")!.accountId,
          sourceWarehouseId: wh.id,
          postedAt: new Date(),
        }).returning();
        automaticIssueDoc = createdDoc;
      }

      for (const item of items) {
        const balance = (await tx.select().from(inventoryBalances)
          .where(and(eq(inventoryBalances.warehouseId, wh.id), eq(inventoryBalances.variantId, item.variantId)))
          .limit(1).for("update"))[0];
        if (!balance) throw new ApiError(409, "insufficient_stock", "Không tìm thấy tồn kho cho sản phẩm trong đơn");

        const reservedRelease = Math.min(balance.reserved, item.qty);
        const shouldDeductOnHand = shouldCreateIssueDoc;
        const nextOnHand = balance.onHand - (shouldDeductOnHand ? item.qty : 0);
        const nextReserved = balance.reserved - reservedRelease;
        if (nextOnHand < 0 || nextReserved > nextOnHand) {
          throw new ApiError(409, "insufficient_stock", "Không đủ tồn kho để hoàn tất giao hàng");
        }
        await tx.update(inventoryBalances)
          .set({ onHand: nextOnHand, reserved: nextReserved, updatedAt: new Date() })
          .where(and(eq(inventoryBalances.warehouseId, wh.id), eq(inventoryBalances.variantId, item.variantId)));
        if (automaticIssueDoc) {
          const unitCostVnd = variantCosts.get(item.variantId) ?? Math.round(item.unitPriceVnd * 0.4);
          const [line] = await tx.insert(inventoryDocumentLines).values({
            documentId: automaticIssueDoc.id,
            variantId: item.variantId,
            qty: item.qty,
            direction: "out",
            unitCostVnd,
          }).returning();
          await tx.insert(stockMovements).values({
            documentLineId: line!.id,
            warehouseId: wh.id,
            variantId: item.variantId,
            deltaQty: -item.qty,
            unitCostVnd,
            operationKey: `doc:${automaticIssueDoc.id}:line:${line!.id}`,
          });
        }
      }
      if (automaticIssueDoc) {
        updatePayload.inventoryDocId = automaticIssueDoc.id;
        updatePayload.inventoryDocCode = automaticIssueDoc.code;
      }
    }

    const updated = await tx.update(orders).set(updatePayload).where(eq(orders.id, order.id)).returning();
    if (updated[0] && completesDelivery) await syncOrderRewards(tx, updated[0]);
    return updated;
  });

  return c.json({
    id: row!.id,
    order_number: row!.orderNumber,
    status: row!.status,
    payment_status: row!.paymentStatus,
    fulfillment_status: row!.fulfillmentStatus,
    fulfilled_at: row!.fulfilledAt,
    inventory_doc_id: row!.inventoryDocId,
    inventory_doc_code: row!.inventoryDocCode,
  });
});
