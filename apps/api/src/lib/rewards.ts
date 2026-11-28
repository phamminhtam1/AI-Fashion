import { customers, orders, rewardTransactions, type Db } from "@elane/db";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { ApiError } from "./errors.js";
import { segmentFromSpend, segmentFromTierPoints } from "./customer-labels.js";

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Order = typeof orders.$inferSelect;

export const rewardRules = {
  earn_per_vnd: 2_000,
  redeem_value_vnd: 100,
  max_discount_percent: 10,
  tiers: [
    { name: "WHITE", min_points: 0 },
    { name: "SILVER", min_points: 1_000 },
    { name: "GOLDEN", min_points: 13_750 },
    { name: "PLATINUM", min_points: 39_950 },
    { name: "BLACK", min_points: 105_950 },
  ],
} as const;

async function getBalance(db: Db | Transaction, customerId: string) {
  const [row] = await db.select({ balance: sql`coalesce(sum(${rewardTransactions.points}), 0)`.mapWith(Number) })
    .from(rewardTransactions).where(eq(rewardTransactions.customerId, customerId));
  return row?.balance ?? 0;
}

export async function getCustomerRewards(db: Db, customerId: string) {
  const [[totals], items] = await Promise.all([
    db.select({
      balance: sql`coalesce(sum(${rewardTransactions.points}), 0)`.mapWith(Number),
      tierPoints: sql`coalesce(sum(${rewardTransactions.points}) filter (where ${rewardTransactions.kind} in ('earned', 'reversed')), 0)`.mapWith(Number),
    }).from(rewardTransactions).where(eq(rewardTransactions.customerId, customerId)),
    db.select({
      id: rewardTransactions.id,
      kind: rewardTransactions.kind,
      points: rewardTransactions.points,
      created_at: rewardTransactions.createdAt,
      order_number: orders.orderNumber,
    }).from(rewardTransactions)
      .leftJoin(orders, eq(orders.id, rewardTransactions.orderId))
      .where(eq(rewardTransactions.customerId, customerId))
      .orderBy(desc(rewardTransactions.createdAt), desc(rewardTransactions.id))
      .limit(30),
  ]);
  const tierPoints = Math.max(0, totals?.tierPoints ?? 0);
  const currentTier = segmentFromTierPoints(tierPoints);
  return {
    balance: totals?.balance ?? 0,
    tier_points: tierPoints,
    tier: currentTier.toUpperCase(),
    rules: rewardRules,
    items,
  };
}

async function lockCustomer(tx: Transaction, customerId: string) {
  await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).for("update");
}

export async function validateRewardRedemption(tx: Transaction, customerId: string, points: number, subtotalVnd: number) {
  const maxPoints = Math.floor(subtotalVnd * rewardRules.max_discount_percent / (100 * rewardRules.redeem_value_vnd));
  if (points > maxPoints) throw new ApiError(400, "rewards_limit", "Số điểm vượt mức giảm tối đa cho đơn này");
  await lockCustomer(tx, customerId);
  if (points > await getBalance(tx, customerId)) {
    throw new ApiError(409, "rewards_insufficient", "Bạn không có đủ điểm để áp dụng ưu đãi này");
  }
}

async function addEntry(tx: Transaction, order: Pick<Order, "id" | "customerId">, kind: typeof rewardTransactions.$inferInsert.kind, points: number) {
  if (!points) return;
  await tx.insert(rewardTransactions).values({ orderId: order.id, customerId: order.customerId, kind, points })
    .onConflictDoNothing({ target: [rewardTransactions.orderId, rewardTransactions.kind] });
}

export async function redeemOrderPoints(tx: Transaction, order: Order, points: number) {
  await addEntry(tx, order, "redeemed", -points);
}

// Call with the order locked and within the same transaction as its state change.
export async function syncOrderRewards(tx: Transaction, order: Order) {
  const refunded = order.paymentStatus === "refunded";
  if (refunded || order.status === "cancelled") {
    await lockCustomer(tx, order.customerId);
    const entries = await tx.select().from(rewardTransactions)
      .where(and(eq(rewardTransactions.orderId, order.id), eq(rewardTransactions.customerId, order.customerId)));
    const redeemed = entries.find(({ kind }) => kind === "redeemed");
    const earned = entries.find(({ kind }) => kind === "earned");
    if (redeemed) await addEntry(tx, order, "released", -redeemed.points);
    if (earned) await addEntry(tx, order, "reversed", -earned.points);
  } else if (order.fulfillmentStatus === "delivered" && order.paymentStatus === "paid" && order.currency === "VND") {
    const points = Math.floor(Math.max(0, order.subtotalVnd - order.discountVnd) / 10_000) * 5;
    await lockCustomer(tx, order.customerId);
    await addEntry(tx, order, "earned", points);
  }

  // Recalculate customer's real total spent from valid completed orders (non-cancelled, paid or cod confirmed/fulfilled)
  const [spentRow] = await tx
    .select({
      totalSpent: sql<number>`coalesce(sum(${orders.grandTotalVnd}), 0)::bigint`,
    })
    .from(orders)
    .where(
      and(
        eq(orders.customerId, order.customerId),
        ne(orders.status, "cancelled"),
        or(
          eq(orders.paymentStatus, "paid"),
          and(eq(orders.paymentMethod, "cod"), or(eq(orders.status, "confirmed"), eq(orders.fulfillmentStatus, "fulfilled"))),
        ),
      ),
    );

  // Update customer segment/tier in database based on cumulative tier points (or spend)
  const [tierRow] = await tx
    .select({
      tierPoints: sql`coalesce(sum(${rewardTransactions.points}) filter (where ${rewardTransactions.kind} in ('earned', 'reversed')), 0)`.mapWith(Number),
    })
    .from(rewardTransactions)
    .where(eq(rewardTransactions.customerId, order.customerId));

  const totalSpent = Number(spentRow?.totalSpent ?? 0);
  const tierPts = Number(tierRow?.tierPoints ?? 0);
  const newSegment = tierPts > 0 ? segmentFromTierPoints(tierPts) : segmentFromSpend(totalSpent);

  await tx
    .update(customers)
    .set({
      totalSpentVnd: totalSpent,
      segment: newSegment,
      updatedAt: new Date(),
    })
    .where(eq(customers.id, order.customerId));
}
