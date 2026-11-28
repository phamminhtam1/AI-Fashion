import { accounts, createDb, customers, employees, orders } from "@elane/db";
import { and, eq, like } from "drizzle-orm";
import { env } from "../env.js";
import { createSession, resolveSession, revokeSession } from "../lib/session.js";

const batch = process.env.BOT_BATCH ?? "";
const deliveryRate = Number(process.env.BOT_COD_DELIVERY_RATE ?? "0.7");
const apiBase = process.env.BOT_API_URL ?? "http://localhost:3001";
const apply = process.argv.includes("--apply");
const databaseUrl = new URL(env.databaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) {
  throw new Error("Chỉ cho phép hoàn tất đơn COD bot trên database local dev.");
}
if (!/^\d{14}$/.test(batch)) throw new Error("BOT_BATCH cần là mã batch 14 chữ số.");
if (!Number.isFinite(deliveryRate) || deliveryRate < 0 || deliveryRate > 1) {
  throw new Error("BOT_COD_DELIVERY_RATE phải nằm trong khoảng 0–1.");
}

const db = createDb(env.databaseUrl);

async function main() {
  const health = await fetch(new URL("/health", apiBase));
  if (!health.ok) throw new Error(`API local chưa sẵn sàng: HTTP ${health.status}`);

  const candidates = await db.select({ id: orders.id })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(and(
      eq(orders.paymentMethod, "cod"),
      eq(orders.fulfillmentStatus, "unfulfilled"),
      like(customers.email, `elane.bot.${batch}.%@example.test`),
    ));
  const selected = candidates.filter(() => Math.random() < deliveryRate);
  if (!apply) {
    console.log(JSON.stringify({ batch, eligibleCodOrders: candidates.length, selectedForDelivery: selected.length, mode: "DRY_RUN" }, null, 2));
    return;
  }

  const staff = await db.select({ accountId: employees.accountId })
    .from(employees)
    .innerJoin(accounts, eq(accounts.id, employees.accountId))
    .where(and(eq(employees.status, "active"), eq(accounts.status, "active")));
  let adminToken: string | null = null;
  for (const member of staff) {
    if (!member.accountId) continue;
    const session = await createSession(db, member.accountId);
    const user = await resolveSession(db, session.token);
    if (user?.permissions.includes("order.update")) {
      adminToken = session.token;
      break;
    }
    await revokeSession(db, session.token);
  }
  if (!adminToken) throw new Error("Không tìm thấy tài khoản nhân viên local có quyền cập nhật đơn.");

  let delivered = 0;
  let failed = 0;

  try {
    for (const order of selected) {
      const response = await fetch(new URL(`/api/v1/admin/orders/${order.id}/fulfill`, apiBase), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `elane_session=${adminToken}`,
        },
        body: JSON.stringify({ status: "delivered" }),
      });
      if (response.ok) delivered++;
      else {
        failed++;
        const detail = await response.json().catch(() => null) as { message?: string; error?: string } | null;
        console.error(`[cod-delivery] đơn lỗi HTTP ${response.status}: ${detail?.message ?? detail?.error ?? "không rõ lỗi"}`);
      }
    }
  } finally {
    await revokeSession(db, adminToken);
  }

  console.log(JSON.stringify({
    environment: `${databaseUrl.hostname}/${databaseUrl.pathname.slice(1)}`,
    batch,
    eligibleCodOrders: candidates.length,
    selectedForDelivery: selected.length,
    delivered,
    failed,
    paymentRule: "Chỉ COD được giao và ghi nhận đã thu tiền; đơn QR giữ trạng thái chờ admin xác nhận.",
  }, null, 2));
}

main().catch((error) => {
  console.error(`[cod-delivery] ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}).finally(async () => {
  await db.$client.end();
});
