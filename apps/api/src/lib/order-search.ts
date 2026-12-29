import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { orders, customers } from "@elane/db";
import { z } from "zod";

export const orderSearchSchema = z.object({
  q: z.string().max(200).optional(),
  status: z.enum(["all","pending_payment","pending_warehouse","processing","shipping","delivered","cancelled","returned"]).default("all"),
  paymentMethod: z.enum(["all","cod","vietqr","card"]).default("all"),
  paymentStatus: z.enum(["all","paid","unpaid","failed","refunded"]).default("all"),
  fulfillmentStatus: z.enum(["all","pending_warehouse","shipping","delivered","cancelled","returned"]).default("all"),
  priceRange: z.enum(["all","under_500k","500k_1m","1m_2m","above_2m"]).default("all"),
  city: z.enum(["all","hanoi","hcm","danang","other"]).default("all"),
  from: z.string().datetime().optional(), to: z.string().datetime().optional(),
  stats_from: z.string().datetime().optional(), stats_to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(200),
  sort: z.enum(["newest","oldest","highest","lowest"]).default("newest"),
  mode: z.enum(["list","count","stats"]).optional(),
}).strip();

export function orderDateWhere(from?: string, to?: string) {
  return and(from ? sql`${orders.placedAt} >= ${from}::timestamptz` : undefined,
    to ? sql`${orders.placedAt} < ${to}::timestamptz` : undefined);
}
export function orderSearchWhere(f: z.infer<typeof orderSearchSchema>) {
  const st = orders.status, fs = orders.fulfillmentStatus, ps = orders.paymentStatus, pm = orders.paymentMethod;
  const ready = sql`${st} <> 'cancelled' and ${ps} <> 'refunded' and (${ps} = 'paid' or ${pm} = 'cod')
    and ${fs} not in ('shipping','fulfilled','delivered') and ${orders.inventoryDocId} is null and ${orders.inventoryDocCode} is null`;
  const status: Record<string, SQL | undefined> = {
    all: undefined, pending_payment: eq(ps,"pending"), pending_warehouse: ready,
    processing: inArray(fs,["processing","picking"]), shipping: eq(fs,"shipping"), delivered: eq(fs,"delivered"),
    cancelled: or(eq(st,"cancelled"),eq(fs,"cancelled")), returned: or(eq(fs,"returned"),eq(ps,"refunded")),
  };
  const conditions = [status[f.status], orderDateWhere(f.from,f.to)];
  if(f.q) {
    const text = "%" + f.q.replace(/[\\%_]/g, "\\$&") + "%";
    conditions.push(sql`(${orders.orderNumber} ilike ${text} or coalesce(${customers.fullName}, ${orders.recipientSnapshot}->>'full_name','Khách vãng lai') ilike ${text}
      or ${orders.shippingAddressSnapshot}::text ilike ${text} or ${orders.recipientSnapshot}::text ilike ${text} or ${customers.phone} ilike ${text})`);
  }
  if(f.paymentMethod==="cod") conditions.push(sql`(lower(${pm}) like '%cod%' or ${pm} = 'cash')`);
  if(f.paymentMethod==="vietqr") conditions.push(sql`lower(${pm}) ~ '(vietqr|bank|qr)'`);
  if(f.paymentMethod==="card") conditions.push(sql`lower(${pm}) ~ '(card|visa|mastercard)'`);
  const payment: Record<string,string[]> = {paid:["paid","completed"],unpaid:["pending","unpaid","awaiting"],failed:["failed","cancelled"],refunded:["refunded"]};
  if(f.paymentStatus!=="all") conditions.push(inArray(ps,payment[f.paymentStatus]));
  if(f.fulfillmentStatus!=="all") conditions.push(f.fulfillmentStatus==="shipping" ? inArray(fs,["shipping","fulfilled"]) : status[f.fulfillmentStatus]);
  const price = orders.grandTotalVnd;
  if(f.priceRange==="under_500k") conditions.push(sql`${price} < 500000`);
  if(f.priceRange==="500k_1m") conditions.push(sql`${price} between 500000 and 1000000`);
  if(f.priceRange==="1m_2m") conditions.push(sql`${price} > 1000000 and ${price} <= 2000000`);
  if(f.priceRange==="above_2m") conditions.push(sql`${price} > 2000000`);
  const location=sql`lower(coalesce(nullif(${orders.shippingAddressSnapshot}->>'city',''),nullif(${orders.shippingAddressSnapshot}->>'province',''),nullif(${orders.recipientSnapshot}->>'city',''),'Hà Nội'))`;
  const cities={hanoi:sql`${location} ~ '(hà nội|ha noi)'`,hcm:sql`${location} ~ '(hồ chí minh|tp.hcm|sài gòn)'`,danang:sql`${location} ~ '(đà nẵng|da nang)'`};
  if(f.city!=="all") conditions.push(f.city==="other" ? sql`not (${cities.hanoi} or ${cities.hcm} or ${cities.danang})` : cities[f.city]);
  return and(...conditions);
}
