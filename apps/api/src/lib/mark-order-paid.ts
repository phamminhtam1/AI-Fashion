import { eq, sql } from "drizzle-orm";
import { orders, customers } from "@elane/db";
import type { AppVars } from "../middleware/auth.js";
import { syncOrderRewards } from "./rewards.js";

type Db = AppVars["Variables"]["db"];

/** Marks bank+awaiting order paid+confirmed. Returns false if nothing updated. */
export async function markOrderPaid(db: Db, orderIdOrNumber: string, paymentRef: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderIdOrNumber);
  const condition = isUuid
    ? eq(orders.id, orderIdOrNumber)
    : sql`lower(${orders.orderNumber}) = lower(${orderIdOrNumber})`;

  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(orders).where(condition).limit(1).for("update");
    if (!existing || existing.status === "cancelled" || existing.paymentStatus === "refunded") return false;
    if (existing.paymentStatus === "paid" && existing.status === "confirmed") return true;

    const [updated] = await tx.update(orders).set({
      paymentStatus: "paid",
      paidAt: existing.paidAt ?? new Date(),
      paymentRef: existing.paymentStatus === "paid" ? existing.paymentRef : paymentRef,
      status: "confirmed",
      updatedAt: new Date(),
    }).where(eq(orders.id, existing.id)).returning();
    if (!updated) return false;
    await syncOrderRewards(tx, updated);

    await tx
      .update(customers)
      .set({
        totalSpentVnd: sql`(
          select coalesce(sum(o.grand_total_vnd), 0)::bigint
          from orders o
          where o.customer_id = ${updated.customerId}
            and o.status != 'cancelled'
            and (o.payment_status = 'paid' or (o.payment_method = 'cod' and (o.status = 'confirmed' or o.fulfillment_status = 'fulfilled')))
        )`,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, updated.customerId));
    return true;
  });
}
