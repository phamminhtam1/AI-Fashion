import { cn } from "@/lib/utils";
import { adminLabel } from "@/lib/admin-language";

const STATUS_LABEL: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã duyệt",
  cancelled: "Đã hủy",
  shipping: "Đang giao",
  delivered: "Đã giao",
  completed: "Hoàn thành",
  fulfilled: "Hoàn thành",
};

export function PaymentStatusBadge({
  status,
  orderStatus,
  paymentMethod,
}: {
  status: string;
  orderStatus?: string;
  paymentMethod?: string;
}) {
  const s = (status || "").toLowerCase();
  const o = (orderStatus || "").toLowerCase();
  const m = (paymentMethod || "").toLowerCase();
  const isCod = m.includes("cod");

  if (o === "cancelled" || s === "failed" || s === "cancelled" || s === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-rose-200/70 bg-rose-50/60 px-2 py-0.5 text-xs font-medium text-rose-700">
        <span className="size-1.5 rounded-full bg-rose-500 shrink-0" />
        Đã hủy
      </span>
    );
  }
  if (s === "paid" || s === "completed") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-emerald-200/70 bg-emerald-50/60 px-2 py-0.5 text-xs font-medium text-emerald-800">
        <span className="size-1.5 rounded-full bg-emerald-600 shrink-0" />
        Đã thanh toán
      </span>
    );
  }
  if (s === "pending" || s === "awaiting" || s === "unpaid") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-amber-200/70 bg-amber-50/60 px-2 py-0.5 text-xs font-medium text-amber-800">
        <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
        {isCod ? "Chờ thu COD" : "Chờ thanh toán"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
      <span className="size-1.5 rounded-full bg-slate-400 shrink-0" />
      {s === "refunded" ? "Đã hoàn tiền" : adminLabel(status)}
    </span>
  );
}

export function OrderStatusBadge({
  status,
  fulfillmentStatus,
  paymentStatus,
}: {
  status: string;
  fulfillmentStatus?: string;
  paymentStatus?: string;
}) {
  const f = (fulfillmentStatus || "").toLowerCase();
  const p = (paymentStatus || "").toLowerCase();
  const s = (status || "").toLowerCase();

  const isCancelled = s === "cancelled";
  const isPending = s === "pending";

  const isCompleted =
    !isCancelled &&
    (s === "completed" ||
      s === "delivered" ||
      ((f === "delivered" || f === "fulfilled") && (p === "paid" || p === "completed")));

  if (isCancelled) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
        <span className="size-1.5 rounded-full bg-slate-400 shrink-0" />
        Đã hủy
      </span>
    );
  }

  if (isCompleted) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-emerald-200/70 bg-emerald-50/60 px-2 py-0.5 text-xs font-medium text-emerald-800">
        <span className="size-1.5 rounded-full bg-emerald-600 shrink-0" />
        Hoàn thành
      </span>
    );
  }

  if (isPending) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-[#C4D3E1]/80 bg-[#EAF0F6]/70 px-2 py-0.5 text-xs font-medium text-[#243B53]">
        <span className="size-1.5 rounded-full bg-[#243B53] shrink-0" />
        Chờ xác nhận
      </span>
    );
  }

  if (s === "shipping" || f === "shipping") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-sky-200/70 bg-sky-50/60 px-2 py-0.5 text-xs font-medium text-sky-800">
        <span className="size-1.5 rounded-full bg-sky-500 shrink-0" />
        Đang giao
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
      <span className="size-1.5 rounded-full bg-slate-400 shrink-0" />
      {STATUS_LABEL[s] ?? s}
    </span>
  );
}
