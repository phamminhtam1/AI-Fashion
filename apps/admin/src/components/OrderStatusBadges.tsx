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
      <span className="liquid-badge liquid-badge-red">
        <span className="liquid-badge-dot" />
        Đã hủy
      </span>
    );
  }
  if (s === "paid" || s === "completed") {
    return (
      <span className="liquid-badge liquid-badge-green">
        <span className="liquid-badge-dot" />
        Đã thanh toán
      </span>
    );
  }
  if (s === "pending" || s === "awaiting" || s === "unpaid") {
    return (
      <span className="liquid-badge liquid-badge-amber">
        <span className="liquid-badge-dot" />
        {isCod ? "Chờ thu COD" : "Chờ thanh toán"}
      </span>
    );
  }
  return (
    <span className="liquid-badge liquid-badge-neutral">
      <span className="liquid-badge-dot" />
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
      <span className="liquid-badge liquid-badge-red">
        <span className="liquid-badge-dot" />
        Đã hủy
      </span>
    );
  }

  if (isCompleted) {
    return (
      <span className="liquid-badge liquid-badge-green">
        <span className="liquid-badge-dot" />
        Hoàn thành
      </span>
    );
  }

  if (isPending) {
    return (
      <span className="liquid-badge liquid-badge-indigo">
        <span className="liquid-badge-dot" />
        Chờ xác nhận
      </span>
    );
  }

  if (s === "confirmed") {
    return (
      <span className="liquid-badge liquid-badge-blue">
        <span className="liquid-badge-dot" />
        Đã duyệt
      </span>
    );
  }

  if (s === "shipping" || f === "shipping") {
    return (
      <span className="liquid-badge liquid-badge-blue">
        <span className="liquid-badge-dot" />
        Đang giao
      </span>
    );
  }

  return (
    <span className="liquid-badge liquid-badge-neutral">
      <span className="liquid-badge-dot" />
      {STATUS_LABEL[s] ?? s}
    </span>
  );
}
