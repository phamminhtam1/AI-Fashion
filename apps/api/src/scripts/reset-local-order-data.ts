import {
  createDb,
  customers,
  inventoryBalances,
  inventoryDocuments,
  orderItems,
  orders,
  productReviews,
  sepayWebhookEvents,
  warehouses,
} from "@elane/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { env } from "../env.js";

const apply = process.argv.includes("--apply");
const databaseUrl = new URL(env.databaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) {
  throw new Error("Reset bị chặn: chỉ cho phép database local dev.");
}
if (apply && process.env.RESET_LOCAL_ORDER_DATA_CONFIRM !== "DELETE_ORDERS") {
  throw new Error("Reset bị chặn. Set RESET_LOCAL_ORDER_DATA_CONFIRM=DELETE_ORDERS để xác nhận.");
}

const db = createDb(env.databaseUrl);

async function main() {
  const existingOrders = await db
    .select({
      id: orders.id,
      customerId: orders.customerId,
      status: orders.status,
      fulfillmentStatus: orders.fulfillmentStatus,
      inventoryDocId: orders.inventoryDocId,
      email: customers.email,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId));
  const nonBot = existingOrders.filter(({ email }) => !email?.startsWith("elane.bot."));
  if (nonBot.length) {
    throw new Error(`Reset bị chặn: tìm thấy ${nonBot.length} đơn không thuộc khách bot.`);
  }

  const orderIds = existingOrders.map(({ id }) => id);
  const customerIds = [...new Set(existingOrders.map(({ customerId }) => customerId))];
  const items = orderIds.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
    : [];
  const reviews = orderIds.length
    ? await db.select({ id: productReviews.id }).from(productReviews).where(inArray(productReviews.orderId, orderIds))
    : [];
  const events = orderIds.length
    ? await db.select({ id: sepayWebhookEvents.id }).from(sepayWebhookEvents)
        .where(inArray(sepayWebhookEvents.matchedOrderId, orderIds))
    : [];
  const linkedDocIds = [...new Set(existingOrders.map((order) => order.inventoryDocId).filter((id): id is string => Boolean(id)))];
  const linkedDocs = linkedDocIds.length
    ? await db.select({ id: inventoryDocuments.id, type: inventoryDocuments.type, status: inventoryDocuments.status })
        .from(inventoryDocuments).where(inArray(inventoryDocuments.id, linkedDocIds))
    : [];
  const postedIssueIds = new Set(linkedDocs.filter((doc) => doc.type === "issue" && doc.status === "posted").map((doc) => doc.id));
  const eligibleHoldOrderIds = new Set(existingOrders
    .filter((order) => order.status !== "cancelled" && !postedIssueIds.has(order.inventoryDocId ?? ""))
    .map((order) => order.id));
  const holdByVariant = new Map<string, number>();
  for (const item of items) {
    if (eligibleHoldOrderIds.has(item.orderId)) {
      holdByVariant.set(item.variantId, (holdByVariant.get(item.variantId) ?? 0) + item.qty);
    }
  }
  const mainWarehouse = (await db.select().from(warehouses).where(eq(warehouses.code, "MAIN")).limit(1))[0];
  const balances = mainWarehouse && holdByVariant.size
    ? await db.select().from(inventoryBalances).where(and(
        eq(inventoryBalances.warehouseId, mainWarehouse.id),
        inArray(inventoryBalances.variantId, [...holdByVariant.keys()]),
      ))
    : [];
  const reservedToRelease = balances.reduce((sum, balance) =>
    sum + Math.min(balance.reserved, holdByVariant.get(balance.variantId) ?? 0), 0);

  const statusCounts = new Map<string, number>();
  for (const order of existingOrders) {
    const key = `${order.status}/${order.fulfillmentStatus}`;
    statusCounts.set(key, (statusCounts.get(key) ?? 0) + 1);
  }
  const preview = {
    database: `${databaseUrl.hostname}/${databaseUrl.pathname.slice(1)}`,
    orders: existingOrders.length,
    orderItems: items.length,
    dependentReviews: reviews.length,
    paymentEventsToUnlink: events.length,
    botCustomersRetained: customerIds.length,
    stockReservationsToRelease: reservedToRelease,
    orderStatuses: Object.fromEntries(statusCounts),
    mode: apply ? "APPLY" : "DRY_RUN",
  };
  console.log(JSON.stringify(preview, null, 2));
  if (!apply || !orderIds.length) return;

  if (holdByVariant.size && !mainWarehouse) {
    throw new Error("Không tìm thấy kho MAIN để nhả giữ chỗ an toàn.");
  }
  await db.transaction(async (tx) => {
    for (const [variantId, qty] of holdByVariant) {
      await tx.update(inventoryBalances)
        .set({ reserved: sql`GREATEST(0, ${inventoryBalances.reserved} - ${qty})`, updatedAt: new Date() })
        .where(and(
          eq(inventoryBalances.warehouseId, mainWarehouse!.id),
          eq(inventoryBalances.variantId, variantId),
        ));
    }
    await tx.update(sepayWebhookEvents).set({ matchedOrderId: null })
      .where(inArray(sepayWebhookEvents.matchedOrderId, orderIds));
    await tx.delete(productReviews).where(inArray(productReviews.orderId, orderIds));
    await tx.delete(orderItems).where(inArray(orderItems.orderId, orderIds));
    await tx.delete(orders).where(inArray(orders.id, orderIds));
    for (const customerId of customerIds) {
      await tx.update(customers).set({
        totalSpentVnd: sql`(
          select coalesce(sum(o.grand_total_vnd), 0)::bigint
          from orders o
          where o.customer_id = ${customerId}
            and o.status != 'cancelled'
            and (o.payment_status = 'paid' or (o.payment_method = 'cod' and (o.status = 'confirmed' or o.fulfillment_status = 'fulfilled')))
        )`,
        updatedAt: new Date(),
      }).where(eq(customers.id, customerId));
    }
  });
  console.log(`Đã xóa ${existingOrders.length} đơn bot; đã nhả giữ chỗ và giữ nguyên sản phẩm, tồn kho thực tế, kho phiếu, tài khoản khách, lượt xem và yêu thích.`);
}

main().catch((error) => {
  console.error(`[reset-local-order-data] ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}).finally(async () => {
  await db.$client.end();
});
