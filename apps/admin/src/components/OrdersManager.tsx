import { PaymentStatusBadge, OrderStatusBadge } from "./OrderStatusBadges";
import { AdminPagination } from "@/components/AdminPagination";
import { AnimatedPanel } from "@/components/ui/AnimatedPanel";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import { adminErrorMessage, adminLabel, paymentStatusLabel } from "@/lib/admin-language";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { resolveAdminPath } from "@/lib/routes";
import {
  ArrowDownUp,
  ArrowLeft,
  Banknote,
  Boxes,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  MapPin,
  MoreHorizontal,
  MoreVertical,
  Package,
  Plus,
  Printer,
  QrCode,
  RefreshCcw,
  RotateCcw,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Truck,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { InventorySeed } from "@/components/InventoryManager";
import { CreateOrderView } from "./CreateOrderView";
import { OrderDetailView } from "./OrderDetailView";
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const API_URL = import.meta.env["VITE_API_URL"] ?? "http://localhost:3001";

function resolveImageUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type EnhancedOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_location: string;
  items_count: number;
  item_images: string[];
  extra_items: number;
  grand_total_vnd: number;
  payment_method: string;
  payment_status: "paid" | "pending" | "failed" | "refunded" | string;
  fulfillment_status: "processing" | "shipping" | "picking" | "delivered" | "cancelled" | "returned" | string;
  placed_at: string;
  paid_at?: string | null;
  payment_ref?: string | null;
  status: string;
  inventory_doc_id?: string | null;
  inventory_doc_code?: string | null;
};

function isOrderReadyForWarehouse(order: EnhancedOrder) {
  const alreadyExported = ["shipping", "fulfilled", "delivered"].includes(order.fulfillment_status)
    || Boolean(order.inventory_doc_id || order.inventory_doc_code);
  return order.status !== "cancelled"
    && order.payment_status !== "refunded"
    && (order.payment_status === "paid" || order.payment_method === "cod")
    && !alreadyExported;
}

function isOrderReadyToMarkDelivered(order: EnhancedOrder) {
  return order.status !== "cancelled"
    && order.payment_status !== "refunded"
    && (order.payment_status === "paid" || order.payment_method === "cod")
    && ["shipping", "fulfilled"].includes(order.fulfillment_status);
}

function isOrderCancellationBlocked(order: {
  status: string;
  payment_status: string;
  fulfillment_status?: string | null;
  inventory_doc_id?: string | null;
  inventory_doc_code?: string | null;
}) {
  return (
    order.status === "cancelled" ||
    order.payment_status === "paid" ||
    ["fulfilled", "shipping", "delivered"].includes(order.fulfillment_status ?? "") ||
    Boolean(order.inventory_doc_id || order.inventory_doc_code)
  );
}

type OrderSummary = {
  id: string;
  order_number: string;
  status: string;
  grand_total_vnd: number;
  payment_method: string;
  payment_status: string;
  paid_at: string | null;
  payment_ref: string | null;
  placed_at: string;
  customer_name: string;
  fulfillment_status?: "unfulfilled" | "fulfilled" | "partial";
  fulfilled_at?: string | null;
  inventory_doc_id?: string | null;
  inventory_doc_code?: string | null;
};

type OrderDetail = {
  id: string;
  order_number: string;
  status: string;
  fulfillment_status?: "unfulfilled" | "fulfilled" | "partial";
  fulfilled_at?: string | null;
  inventory_doc_id?: string | null;
  inventory_doc_code?: string | null;
  customer: { id: string; full_name: string; email: string | null; phone: string | null } | null;
  subtotal_vnd: number;
  shipping_vnd: number;
  discount_vnd: number;
  discount_code: string | null;
  grand_total_vnd: number;
  payment_method: string;
  payment_status: string;
  paid_at: string | null;
  payment_ref: string | null;
  recipient: Record<string, string> | null;
  shipping_address: Record<string, string> | null;
  placed_at: string;
  items: Array<{
    id?: string;
    product_id?: string;
    variant_id?: string;
    sku: string;
    barcode?: string | null;
    product_name: string;
    size_label: string | null;
    color_label?: string | null;
    image_url?: string | null;
    qty: number;
    unit_price_vnd: number;
    line_total_vnd: number;
  }>;
};

export type OrderFilterTab =
  | "all"
  | "pending_payment"
  | "pending_warehouse"
  | "processing"
  | "shipping"
  | "delivered"
  | "cancelled"
  | "returned";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtVND(n: number) {
  return Number(n).toLocaleString("vi-VN") + "₫";
}

function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  return new Date(s).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatOrderDate(dateStr: string) {
  try {
    const d = new Date(dateStr);
    const dateFormatted = d.toLocaleDateString("vi-VN", { month: "short", day: "numeric", year: "numeric" });
    const timeFormatted = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    return { dateFormatted, timeFormatted };
  } catch {
    return { dateFormatted: dateStr, timeFormatted: "" };
  }
}

// ─── Status Badges (Matching Screenshot) ──────────────────────────────────────

function WarehouseStatusBadge({
  fulfillmentStatus,
  orderStatus,
  hasInventoryDoc,
}: {
  fulfillmentStatus?: string;
  orderStatus?: string;
  hasInventoryDoc?: boolean;
}) {
  const f = (fulfillmentStatus || "").toLowerCase();
  const o = (orderStatus || "").toLowerCase();

  if (o === "cancelled") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-rose-200/70 bg-rose-50/60 px-2 py-0.5 text-xs font-medium text-rose-700">
        <span className="size-1.5 rounded-full bg-rose-500 shrink-0" />
        Đã hủy
      </span>
    );
  }

  const isExported =
    f === "shipping" ||
    f === "fulfilled" ||
    f === "delivered" ||
    Boolean(hasInventoryDoc);

  if (isExported) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-emerald-200/70 bg-emerald-50/60 px-2 py-0.5 text-xs font-medium text-emerald-800">
        <span className="size-1.5 rounded-full bg-emerald-600 shrink-0" />
        Đã xuất kho
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-amber-200/70 bg-amber-50/60 px-2 py-0.5 text-xs font-medium text-amber-800">
      <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
      Chờ xuất kho
    </span>
  );
}

function FulfillmentStatusBadge({
  status,
  orderStatus,
}: {
  status: string;
  orderStatus?: string;
}) {
  const s = (status || "").toLowerCase();
  const o = (orderStatus || "").toLowerCase();

  if (o === "cancelled" || s === "cancelled") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-rose-200/70 bg-rose-50/60 px-2 py-0.5 text-xs font-medium text-rose-700">
        <span className="size-1.5 rounded-full bg-rose-500 shrink-0" />
        Đã hủy
      </span>
    );
  }
  if (s === "delivered") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-emerald-200/70 bg-emerald-50/60 px-2 py-0.5 text-xs font-medium text-emerald-800">
        <span className="size-1.5 rounded-full bg-emerald-600 shrink-0" />
        Đã giao hàng
      </span>
    );
  }
  if (s === "shipping" || s === "fulfilled") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-sky-200/70 bg-sky-50/60 px-2 py-0.5 text-xs font-medium text-sky-800">
        <span className="size-1.5 rounded-full bg-sky-500 shrink-0" />
        Đang giao hàng
      </span>
    );
  }
  if (s === "picking") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-[#C4D3E1]/80 bg-[#EAF0F6]/70 px-2 py-0.5 text-xs font-medium text-[#243B53]">
        <span className="size-1.5 rounded-full bg-[#243B53] shrink-0" />
        Đang lấy hàng
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-[#C4D3E1]/80 bg-[#EAF0F6]/70 px-2 py-0.5 text-xs font-medium text-[#243B53]">
      <span className="size-1.5 rounded-full bg-[#243B53] shrink-0" />
      Chờ giao hàng
    </span>
  );
}

// ─── Printable Packing Slip Modal ───────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã duyệt",
  cancelled: "Đã hủy",
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  awaiting: "Chờ TT",
  paid: "Đã TT",
  refunded: "Đã hoàn",
  unpaid: "Chưa TT",
  pending: "Chờ TT",
  failed: "Thất bại",
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cod: "Tiền mặt (COD)",
  bank: "Chuyển khoản VietQR",
  vietqr: "Chuyển khoản VietQR",
  bank_transfer: "Chuyển khoản VietQR",
  sepay: "Chuyển khoản VietQR",
  card: "Thẻ ngân hàng",
  credit: "Thẻ tín dụng",
  cash: "Tiền mặt (COD)",
};

function PaymentMethodBadge({ method }: { method?: string | null }) {
  const m = (method || "").toLowerCase().trim();
  if (m === "cod" || m === "cash" || m === "cash on delivery") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200/90 bg-slate-50/60 px-2 py-0.5 text-xs font-medium text-slate-700">
        <Banknote className="size-3.5 text-emerald-600 shrink-0" />
        <span>Tiền mặt (COD)</span>
      </span>
    );
  }
  if (m === "bank" || m === "vietqr" || m === "bank_transfer" || m === "sepay") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-blue-200/80 bg-blue-50/60 px-2 py-0.5 text-xs font-medium text-blue-700">
        <QrCode className="size-3.5 text-blue-600 shrink-0" />
        <span>Chuyển khoản VietQR</span>
      </span>
    );
  }
  if (m === "card" || m === "credit" || m === "credit card") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-indigo-200/80 bg-indigo-50/60 px-2 py-0.5 text-xs font-medium text-indigo-700">
        <CreditCard className="size-3.5 text-indigo-600 shrink-0" />
        <span>Thẻ ngân hàng</span>
      </span>
    );
  }
  const label = PAYMENT_METHOD_LABEL[m] || adminLabel(method || "") || "Khác";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
      <CreditCard className="size-3.5 text-slate-500 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

function copyText(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success("Đã copy " + label),
    () => toast.error("Không copy được"),
  );
}

function PaymentBadge({ method, status }: { method: string; status: string }) {
  const isPaid = status === "paid";
  const isAwaiting = status === "awaiting" || status === "pending";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border px-2 py-0.5 text-xs font-medium tracking-tight",
        isPaid
          ? "border-emerald-200/70 bg-emerald-50/60 text-emerald-800"
          : isAwaiting
            ? "border-amber-200/70 bg-amber-50/60 text-amber-800"
            : "border-slate-200 bg-slate-50 text-slate-700",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full shrink-0",
          isPaid ? "bg-emerald-600" : isAwaiting ? "bg-amber-500" : "bg-slate-400",
        )}
      />
      {PAYMENT_STATUS_LABEL[status] ?? status}
    </span>
  );
}

function FulfillmentBadge({
  fulfillmentStatus,
  paymentMethod,
  paymentStatus,
  orderStatus,
  docCode,
}: {
  fulfillmentStatus?: string | null | undefined;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  docCode?: string | null | undefined;
}) {
  const isFulfilled = fulfillmentStatus === "fulfilled" || fulfillmentStatus === "delivered";
  const isCancelled = orderStatus === "cancelled";
  const isPaidOrCod = paymentStatus === "paid" || paymentMethod === "cod";
  const isReadyToFulfill = !isFulfilled && !isCancelled && isPaidOrCod;

  if (isCancelled) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
        <span className="size-1.5 rounded-full bg-slate-400 shrink-0" />
        Đã hủy đơn
      </span>
    );
  }

  if (isFulfilled) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-emerald-200/70 bg-emerald-50/60 px-2 py-0.5 text-xs font-medium text-emerald-800">
        <Check className="size-3 text-emerald-600 shrink-0" />
        <span>Đã xuất kho</span>
        {docCode && <span className="tabular-nums text-[11px] opacity-75">#{docCode}</span>}
      </span>
    );
  }

  if (isReadyToFulfill) {
    return (
      <span
        title="Đơn đã thanh toán / COD sẵn sàng xuất kho"
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-amber-200/70 bg-amber-50/60 px-2 py-0.5 text-xs font-medium text-amber-800"
      >
        <Boxes className="size-3 text-amber-700 shrink-0" />
        <span>Chờ xuất kho</span>
      </span>
    );
  }

  return (
    <span
      title="Đơn hàng chờ thanh toán trước khi xuất kho"
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600"
    >
      <Clock className="size-3 text-slate-400 shrink-0" />
      <span>Chờ thanh toán</span>
    </span>
  );
}

function PackingSlipModal({
  detail,
  onClose,
}: {
  detail: OrderDetail;
  onClose: () => void;
}) {
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xs border border-border bg-card shadow-2xl print:max-h-none print:w-full print:border-none print:shadow-none">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="size-4 text-primary" />
            <h3 className="font-sans admin-subsection-title">Phiếu xuất kho kiêm giao hàng</h3>
            <span className="tabular-nums text-sm text-muted-foreground">#{detail.order_number}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="gap-1.5 h-8 text-sm"
            >
              <Printer className="size-3.5" />
              In phiếu
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} className="size-8">
              <X className="size-4" />
            </Button>
          </div>
        </div>

        {/* Printable Document Area */}
        <div
          ref={printRef}
          className="overflow-y-auto p-8 font-sans text-foreground print:overflow-visible print:p-0"
        >
          {/* Slip Header */}
          <div className="flex items-start justify-between border-b pb-6">
            <div>
              <p className="font-sans admin-metric font-semibold tracking-wider text-primary">ÉLANE</p>
              <p className="text-xs uppercase tracking-[0.04em] text-muted-foreground">
                Thời trang cao cấp và xưởng thiết kế
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Đường dây chăm sóc khách hàng: <span className="font-medium text-foreground">1900 8888</span>
              </p>
              <p className="text-sm text-muted-foreground">Trang web: elane.vn</p>
            </div>
            <div className="text-right">
              <h2 className="font-sans uppercase text-foreground admin-section-title">
                Phiếu xuất kho & Giao hàng
              </h2>
              <p className="mt-1 tabular-nums text-base font-semibold text-primary">
                #{detail.order_number}
              </p>
              <p className="text-sm text-muted-foreground">Ngày đặt: {fmtDate(detail.placed_at)}</p>
              <p className="text-sm text-muted-foreground">
                Ngày in: {new Date().toLocaleDateString("vi-VN")}
              </p>
            </div>
          </div>

          {/* Customer & Shipping Info */}
          <div className="mt-6 grid grid-cols-2 gap-8 text-sm">
            <div className="rounded-xs border border-border p-4 bg-muted/20">
              <p className="font-semibold text-foreground uppercase tracking-wider text-xs mb-2">
                Thông tin người nhận
              </p>
              <p className="font-medium text-sm text-foreground">
                {detail.recipient?.["full_name"] || detail.customer?.full_name || "Khách lẻ"}
              </p>
              <p className="mt-1 text-muted-foreground">
                SĐT: {detail.recipient?.["phone"] || detail.customer?.phone || "—"}
              </p>
              <p className="mt-1 text-muted-foreground">
                Đ/c: {detail.shipping_address?.["address"] || detail.shipping_address?.["line1"] || "—"},{" "}
                {detail.shipping_address?.["ward"] || ""}, {detail.shipping_address?.["district"] || ""},{" "}
                {detail.shipping_address?.["city"] || ""}
              </p>
            </div>

            <div className="rounded-xs border border-border p-4 bg-muted/20">
              <p className="font-semibold text-foreground uppercase tracking-wider text-xs mb-2">
                Thông tin vận chuyển & thanh toán
              </p>
              <p className="text-muted-foreground">
                Hình thức TT: <span className="font-medium text-foreground">{adminLabel(detail.payment_method)}</span>
              </p>
              <p className="mt-1 text-muted-foreground">
                Trạng thái TT: <span className="font-medium text-foreground">{paymentStatusLabel(detail.payment_status)}</span>
              </p>
              <p className="mt-1 text-muted-foreground">
                Trạng thái kho: <span className="font-medium text-foreground">{adminLabel(detail.fulfillment_status)}</span>
              </p>
            </div>
          </div>

          {/* Line Items Table */}
          <table className="mt-6 w-full text-sm text-left">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                <th className="py-2.5 px-3">Sản phẩm</th>
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3 text-center">SL</th>
                <th className="py-2.5 px-3 text-right">Đơn giá</th>
                <th className="py-2.5 px-3 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {detail.items.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-3 px-3">
                    <p className="font-semibold text-foreground">{item.product_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.color_label && `Màu: ${item.color_label} · `}
                      {item.size_label && `Kích cỡ: ${item.size_label}`}
                    </p>
                  </td>
                  <td className="py-3 px-3 tabular-nums text-xs text-muted-foreground">
                    {item.sku}
                  </td>
                  <td className="py-3 px-3 text-center font-semibold">{item.qty}</td>
                  <td className="py-3 px-3 text-right">{fmtVND(item.unit_price_vnd)}</td>
                  <td className="py-3 px-3 text-right font-semibold">{fmtVND(item.line_total_vnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="mt-6 flex justify-end">
            <div className="w-64 space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Tạm tính:</span>
                <span>{fmtVND(detail.subtotal_vnd)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Phí vận chuyển:</span>
                <span>{fmtVND(detail.shipping_vnd)}</span>
              </div>
              {detail.discount_vnd > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Giảm giá ({detail.discount_code}):</span>
                  <span>-{fmtVND(detail.discount_vnd)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                <span>Tổng cộng:</span>
                <span className="font-sans text-base text-primary">{fmtVND(detail.grand_total_vnd)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderDetailTabView({
  orderId,
  onBack,
  onUpdated,
  onDetailLoaded,
  onNavigateToInventory,
}: {
  orderId: string | null;
  onBack: () => void;
  onUpdated: () => void;
  onDetailLoaded?: (detail: OrderDetail) => void;
  onNavigateToInventory?: ((seed: InventorySeed) => void) | undefined;
}) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updatingFulfill, setUpdatingFulfill] = useState(false);
  const [statusDropOpen, setStatusDropOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  const fetchDetail = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const data = await adminApi.orderDetail(id);
      setDetail(data);
      onDetailLoaded?.(data);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Lỗi tải chi tiết đơn hàng");
    } finally {
      setLoading(false);
    }
  }, [onDetailLoaded]);

  useEffect(() => {
    if (orderId) {
      void fetchDetail(orderId);
    } else {
      setDetail(null);
    }
  }, [orderId, fetchDetail]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setStatusDropOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleMarkPaid = async () => {
    if (!detail) return;
    setMarkingPaid(true);
    try {
      await adminApi.markOrderPaid(detail.id);
      toast.success("Đã đánh dấu thanh toán thành công");
      await fetchDetail(detail.id);
      onUpdated();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Không thực hiện được");
    } finally {
      setMarkingPaid(false);
    }
  };

  const handleStatusChange = async (newStatus: "pending" | "confirmed" | "cancelled") => {
    if (!detail) return;
    if (newStatus === "cancelled" && isOrderCancellationBlocked(detail)) {
      toast.error("Không thể hủy đơn đã thanh toán thành công, đã xuất kho hoặc đã giao hàng");
      return;
    }
    setUpdatingStatus(true);
    setStatusDropOpen(false);
    try {
      await adminApi.patchOrder(detail.id, { status: newStatus });
      toast.success(`Đã cập nhật trạng thái: ${STATUS_LABEL[newStatus]}`);
      await fetchDetail(detail.id);
      onUpdated();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Cập nhật trạng thái thất bại");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Copy full fulfillment string for GHTK / GHN / Viettel Post
  const handleCopyFulfillment = () => {
    if (!detail) return;
    const recipientName =
      detail.recipient?.["full_name"] || detail.customer?.full_name || "Khách hàng";
    const recipientPhone = detail.recipient?.["phone"] || detail.customer?.phone || "";
    const fullAddress = [
      detail.shipping_address?.["address_line"],
      detail.shipping_address?.["ward"],
      detail.shipping_address?.["district"],
      detail.shipping_address?.["city"],
    ]
      .filter(Boolean)
      .join(", ");

    const itemsSummary = detail.items
      .map(
        (it) =>
          `${it.qty}x ${it.product_name} (${it.sku}${it.size_label ? ` - Kích cỡ ${it.size_label}` : ""})`,
      )
      .join("; ");

    const codAmount = detail.payment_method === "cod" ? fmtVND(detail.grand_total_vnd) : "0₫ (Đã thanh toán)";

    const text = `ĐƠN HÀNG: #${detail.order_number}
NGƯỜI NHẬN: ${recipientName}
SĐT: ${recipientPhone}
ĐỊA CHỈ: ${fullAddress}
SẢN PHẨM: ${itemsSummary}
TIỀN THU COD: ${codAmount}
GHI CHÚ: ${detail.shipping_address?.["note"] || "Cho khách xem hàng trước khi nhận"}`;

    void navigator.clipboard.writeText(text).then(
      () => toast.success("Đã copy toàn bộ thông tin xuất đơn (chuẩn giao vận)!"),
      () => toast.error("Không copy được"),
    );
  };

  // Navigate to Inventory & auto-fill stock issue document with color/size
  const handleCreateStockIssue = () => {
    if (!detail) return;
    if (!canFulfill) {
      if (isCancelled) {
        toast.error("Đơn hàng đã bị hủy, không thể xuất kho");
      } else {
        toast.error("Chỉ đơn hàng đã thanh toán thành công hoặc COD mới được xuất kho");
      }
      return;
    }
    if (!detail.items.length) {
      toast.error("Đơn hàng không có sản phẩm để xuất kho");
      return;
    }

    const recipientName =
      detail.recipient?.["full_name"] || detail.customer?.full_name || "Khách hàng";

    const lines = detail.items.map((it) => ({
      product_id: it.product_id || "",
      variant_id: it.variant_id || "",
      qty: it.qty,
      direction: "out" as const,
      sku: it.sku,
      product_name: it.product_name,
      color_label: it.color_label ?? null,
      size_label: it.size_label ?? null,
      image_url: it.image_url ?? null,
      unit_cost_vnd: it.unit_price_vnd, // Giá hóa đơn người dùng đã thanh toán
    }));

    if (onNavigateToInventory) {
      const seed: InventorySeed = {
        docType: "issue",
        orderId: detail.id,
        orderNumber: detail.order_number,
        reason: `Xuất kho đơn hàng #${detail.order_number} (${recipientName})`,
        lines,
      };
      if (lines[0]?.product_id) {
        seed.productId = lines[0].product_id;
      }
      if (lines[0]?.product_name) {
        seed.productName = lines[0].product_name;
      }
      onNavigateToInventory(seed);
    } else {
      toast.error("Không tìm thấy liên kết mục Kho hàng");
    }
  };

  const handleToggleFulfill = async (nextStatus: "fulfilled" | "unfulfilled") => {
    if (!detail) return;
    if (nextStatus === "fulfilled" && !canFulfill) {
      if (isCancelled) {
        toast.error("Đơn hàng đã bị hủy, không thể xuất kho");
      } else {
        toast.error("Chỉ đơn hàng đã thanh toán thành công hoặc COD mới được xuất kho");
      }
      return;
    }
    setUpdatingFulfill(true);
    try {
      await adminApi.fulfillOrder(detail.id, { status: nextStatus });
      toast.success(
        nextStatus === "fulfilled"
          ? "Đã đánh dấu đơn hàng: Đã xuất kho"
          : "Đã chuyển trạng thái đơn hàng: Chưa xuất kho",
      );
      await fetchDetail(detail.id);
      onUpdated();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Cập nhật trạng thái xuất kho thất bại");
    } finally {
      setUpdatingFulfill(false);
    }
  };

  if (!orderId) {
    return (
      <div className="mt-8 flex min-h-[400px] flex-col items-center justify-center rounded-xs border border-dashed border-border p-12 text-center">
        <div className="grid size-12 place-items-center rounded-full bg-secondary text-muted-foreground">
          <ShoppingBag className="size-5" />
        </div>
        <h3 className="mt-4 font-sans admin-subsection-title">Chưa chọn đơn hàng nào</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Vui lòng chọn một đơn hàng từ danh sách để xem chi tiết thông tin sản phẩm và xuất kho.
        </p>
        <Button variant="outline" onClick={onBack} className="mt-5 h-8 text-sm gap-2">
          <ArrowLeft className="size-3.5" />
          Xem danh sách đơn hàng
        </Button>
      </div>
    );
  }

  if (loading || !detail) {
    return (
      <div className="mt-8 flex min-h-[380px] items-center justify-center rounded-xs border border-border bg-card p-12">
        <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p>Đang tải thông tin chi tiết đơn hàng #{orderId}…</p>
        </div>
      </div>
    );
  }

  const recipientName =
    detail.recipient?.["full_name"] || detail.customer?.full_name || "Khách mua hàng";
  const recipientPhone = detail.recipient?.["phone"] || detail.customer?.phone || "";
  const recipientEmail = detail.recipient?.["email"] || detail.customer?.email || "";
  const fullAddress = [
    detail.shipping_address?.["address_line"],
    detail.shipping_address?.["ward"],
    detail.shipping_address?.["district"],
    detail.shipping_address?.["city"],
  ]
    .filter(Boolean)
    .join(", ");

  const isPaid = detail.payment_status === "paid";
  const isCod = detail.payment_method === "cod";
  const isCancelled = detail.status === "cancelled";
  const isFulfilled =
    detail.fulfillment_status === "fulfilled" ||
    detail.fulfillment_status === "shipping" ||
    detail.fulfillment_status === "delivered";
  const canFulfill = !isCancelled && (isPaid || isCod);
  const canMarkPaid = detail.payment_method === "bank" && detail.payment_status === "awaiting" && !isCancelled;

  return (
    <div className="mt-6 space-y-6">
      {/* Print Slip Modal */}
      {printModalOpen && (
        <PackingSlipModal
          detail={detail}
          onClose={() => setPrintModalOpen(false)}
        />
      )}

      {/* Top Action Bar (Matching ÉLANE Style) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors group cursor-pointer bg-transparent border-none p-0"
            title="Quay lại danh sách đơn hàng"
          >
            <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Đơn hàng</span>
          </button>
          <span className="text-muted-foreground/40 text-sm select-none">/</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums text-base font-semibold text-foreground">
              #{detail.order_number}
            </span>
            <OrderStatusBadge status={detail.status} fulfillmentStatus={detail.fulfillment_status} paymentStatus={detail.payment_status} />
            <PaymentBadge method={detail.payment_method} status={detail.payment_status} />
            <FulfillmentBadge
              fulfillmentStatus={detail.fulfillment_status}
              paymentMethod={detail.payment_method}
              paymentStatus={detail.payment_status}
              orderStatus={detail.status}
              docCode={detail.inventory_doc_code}
            />
            <span className="hidden sm:inline text-sm text-muted-foreground">
              · {fmtDate(detail.placed_at)}
            </span>
          </div>
        </div>

        {/* Action Buttons (Clean & concise: Print packing slip, Courier export, Status) */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            className="h-8 text-sm"
          >
            Quay lại
          </Button>
          {/* Print Slip Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPrintModalOpen(true)}
            className="h-8 gap-1.5 text-sm"
          >
            <Printer className="size-3.5 text-muted-foreground" />
            <span>In phiếu giao hàng</span>
          </Button>

          {/* Copy for Courier Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyFulfillment}
            className="h-8 gap-1.5 text-sm"
            title="Copy đầy đủ thông tin gửi bưu tá / đơn vị vận chuyển"
          >
            <Share2 className="size-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">Xuất đơn</span>
          </Button>

          {/* Mark Paid button if awaiting bank transfer */}
          {canMarkPaid && (
            <Button
              size="sm"
              variant="outline"
              disabled={markingPaid}
              onClick={() => void handleMarkPaid()}
              className="h-8 gap-1.5 text-sm border-emerald-600/40 text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300"
            >
              {markingPaid ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5 text-emerald-600" />
              )}
              Xác nhận đã nhận tiền
            </Button>
          )}

          {/* Status Dropdown */}
          <div className="relative" ref={dropRef}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStatusDropOpen(!statusDropOpen)}
              disabled={updatingStatus || detail.status === "cancelled"}
              className="h-8 gap-1.5 text-sm"
            >
              {updatingStatus ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Clock className="size-3.5 text-muted-foreground" />
              )}
              <span>Đổi trạng thái</span>
              <ChevronDown className="size-3 opacity-60" />
            </Button>
            {statusDropOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 min-w-[190px] rounded-xs border border-border bg-card p-1 shadow-lg">
                {(["pending", "confirmed", "cancelled"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => void handleStatusChange(s)}
                    disabled={s === "cancelled" && isOrderCancellationBlocked(detail)}
                    title={s === "cancelled" && isOrderCancellationBlocked(detail)
                      ? "Không thể hủy đơn đã thanh toán, đã xuất kho hoặc đã giao hàng thành công"
                      : undefined}
                    className={cn(
                      "flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50",
                      detail.status === s && "font-medium text-foreground bg-secondary/80",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          s === "pending" && "bg-primary",
                          s === "confirmed" && "bg-emerald-600",
                          s === "cancelled" && "bg-muted-foreground",
                        )}
                      />
                      {STATUS_LABEL[s]}
                    </span>
                    {detail.status === s && <Check className="size-3.5 text-foreground" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Grid: 2 Columns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column (8 cols) */}
        <div className="space-y-6 lg:col-span-8">
          {/* Stepper Progress */}
          <div className="rounded-xs border border-border bg-card p-5">
            <p className="section-label">Tiến trình xử lý đơn hàng</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  key: "pending",
                  label: "1. Chờ xác nhận",
                  done: true,
                  active: detail.status === "pending",
                },
                {
                  key: "confirmed",
                  label: "2. Đã duyệt & Đóng gói",
                  done: detail.status === "confirmed",
                  active: detail.status === "confirmed",
                },
                {
                  key: "shipping",
                  label: "3. Đang giao hàng",
                  done: false,
                  active: false,
                },
                {
                  key: "done",
                  label: "4. Hoàn tất",
                  done: false,
                  active: false,
                },
              ].map((step, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "flex items-center gap-3 rounded-xs border p-3 text-sm transition-colors",
                    step.active
                      ? "border-foreground bg-secondary/50 font-medium text-foreground"
                      : step.done
                        ? "border-border bg-card text-foreground"
                        : "border-border/50 bg-secondary/20 text-muted-foreground",
                  )}
                >
                  <div
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full text-xs tabular-nums",
                      step.active
                        ? "bg-foreground text-background font-semibold"
                        : step.done
                          ? "bg-secondary text-foreground font-medium"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {step.done && !step.active ? "✓" : idx + 1}
                  </div>
                  <span className="truncate">{step.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Product Items Table */}
          <div className="overflow-hidden rounded-xs border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-secondary/30 px-5 py-3.5">
              <div>
                <p className="section-label">Danh sách sản phẩm ({detail.items.length})</p>
                <h3 className="mt-0.5 font-sans admin-subsection-title">Sản phẩm xuất kho</h3>
              </div>
              <span className="text-sm text-muted-foreground tabular-nums">
                Tổng SL: {detail.items.reduce((s, it) => s + it.qty, 0)} cái
              </span>
            </div>

            <div className="divide-y divide-border">
              {detail.items.map((item, idx) => {
                const imgUrl = resolveImageUrl(item.image_url);
                return (
                  <div
                    key={idx}
                    className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-secondary/20 transition-colors"
                  >
                    {/* Thumbnail & Info */}
                    <div className="flex items-start gap-4">
                      <div className="relative size-16 shrink-0 overflow-hidden rounded-xs border border-border bg-secondary">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={item.product_name}
                            className="size-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center text-muted-foreground">
                            <Package className="size-6 stroke-[1.5]" />
                          </div>
                        )}
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-foreground/80 px-1 tabular-nums text-xs font-semibold text-background">
                          x{item.qty}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <p className="font-sans text-sm font-medium leading-snug text-foreground">
                          {item.product_name}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 tabular-nums text-sm text-foreground">
                            <span className="text-muted-foreground">SKU:</span>
                            <span className="font-semibold">{item.sku}</span>
                            <button
                              onClick={() => copyText("mã SKU", item.sku)}
                              className="ml-0.5 text-muted-foreground hover:text-foreground transition-colors"
                              title="Copy mã SKU"
                            >
                              <Copy className="size-3" />
                            </button>
                          </div>

                          {item.size_label && (
                            <span className="rounded bg-secondary px-2 py-0.5 text-sm text-muted-foreground">
                              Kích cỡ {item.size_label}
                            </span>
                          )}

                          {item.color_label && (
                            <span className="rounded bg-secondary px-2 py-0.5 text-sm text-muted-foreground">
                              {item.color_label}
                            </span>
                          )}
                        </div>

                        {item.barcode && (
                          <p className="tabular-nums text-xs text-muted-foreground">
                            Mã vạch: {item.barcode}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Price and Total */}
                    <div className="flex items-center justify-between border-t border-border/50 pt-2 sm:border-0 sm:pt-0 sm:text-right">
                      <span className="text-sm text-muted-foreground sm:hidden">Thành tiền:</span>
                      <div>
                        <p className="font-sans text-sm font-medium text-foreground">
                          {fmtVND(item.line_total_vnd)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.qty} × {fmtVND(item.unit_price_vnd)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Financial Breakdown */}
            <div className="border-t border-border bg-card/60 p-5">
              <div className="ml-auto max-w-xs space-y-1.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Tạm tính tiền hàng:</span>
                  <span className="text-foreground">{fmtVND(detail.subtotal_vnd)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Phí vận chuyển:</span>
                  <span className="text-foreground">{fmtVND(detail.shipping_vnd)}</span>
                </div>
                {detail.discount_vnd > 0 && (
                  <div className="flex justify-between text-primary">
                    <span className="flex items-center gap-1">
                      <span>Mã giảm giá</span>
                      {detail.discount_code && (
                        <span className="rounded bg-primary/10 px-1 tabular-nums text-xs font-semibold text-primary">
                          {detail.discount_code}
                        </span>
                      )}
                    </span>
                    <span>-{fmtVND(detail.discount_vnd)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                  <span>Tổng thanh toán:</span>
                  <span className="font-sans text-lg font-semibold text-primary">
                    {fmtVND(detail.grand_total_vnd)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Fulfillment Instructions Box */}
          <div className="rounded-xs border border-border bg-card p-5">
            <p className="section-label">Ghi chú đóng gói & xuất đơn</p>
            <div className="mt-2 rounded-xs border border-border/70 bg-secondary/40 p-3 text-sm text-foreground">
              <p className="font-medium">
                {detail.shipping_address?.["note"] || "Không có ghi chú thêm từ khách hàng."}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span>• Kiểm tra đúng kích cỡ và màu trước khi niêm phong hộp ÉLANE.</span>
                <span>• Kèm theo thẻ cảm ơn và phiếu bảo hành tiêu chuẩn.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (4 cols) */}
        <div className="space-y-6 lg:col-span-4">
          {/* Warehouse & Fulfillment Card */}
          <div className="rounded-xs border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <div className="flex items-center gap-2">
                <Boxes className="size-4 text-primary" />
                <p className="section-label text-foreground">Kho vận & Xuất kho</p>
              </div>
              <FulfillmentBadge
                fulfillmentStatus={detail.fulfillment_status}
                paymentMethod={detail.payment_method}
                paymentStatus={detail.payment_status}
                orderStatus={detail.status}
                docCode={detail.inventory_doc_code}
              />
            </div>

            <div className="space-y-3 text-sm">
              {isCancelled ? (
                <div className="rounded-xs border border-border bg-secondary/50 p-3 text-sm text-muted-foreground">
                  <p className="font-semibold flex items-center gap-1.5 text-foreground">
                    <span className="size-2 rounded-full bg-muted-foreground" />
                    Đơn hàng đã bị hủy
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Đơn hàng này đã bị hủy bỏ. Không thể tạo phiếu xuất kho hay xuất hàng.
                  </p>
                </div>
              ) : isFulfilled ? (
                <>
                  <div className="rounded-xs border border-emerald-600/30 bg-emerald-500/10 p-3 text-sm text-emerald-950 dark:text-emerald-200">
                    <p className="font-semibold flex items-center gap-1.5">
                      <Check className="size-3.5 text-emerald-600" />
                      Đơn hàng đã được xuất kho
                    </p>
                    {detail.fulfilled_at && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Thời gian xuất: {fmtDate(detail.fulfilled_at)}
                      </p>
                    )}
                    {detail.inventory_doc_code && (
                      <p className="mt-0.5 tabular-nums text-xs text-primary font-medium">
                        Mã phiếu kho: #{detail.inventory_doc_code}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={updatingFulfill}
                      onClick={() => void handleToggleFulfill("unfulfilled")}
                      className="w-full text-sm text-muted-foreground hover:text-foreground hover:bg-secondary"
                    >
                      {updatingFulfill && <Loader2 className="size-3.5 animate-spin mr-1" />}
                      Đổi sang: Chưa xuất kho
                    </Button>
                  </div>
                </>
              ) : canFulfill ? (
                <>
                  <div className="rounded-xs border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-950 dark:text-amber-200">
                    <p className="font-semibold flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
                      <Boxes className="size-3.5 text-amber-700" />
                      Đã sẵn sàng xuất kho
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                      Đơn hàng đã {isPaid ? "thanh toán thành công qua chuyển khoản" : "chọn hình thức COD"}. Đủ điều kiện xuất hàng bàn giao cho đơn vị vận chuyển.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    {/* Nơi duy nhất tạo phiếu xuất kho */}
                    <Button
                      size="sm"
                      onClick={handleCreateStockIssue}
                      className="w-full gap-1.5 bg-foreground text-background hover:bg-foreground/90 text-sm font-medium h-9"
                      title="Chuyển sang mục Kho hàng và tự động nhập các mặt hàng (màu, kích cỡ, SL) vào phiếu xuất kho"
                    >
                      <Boxes className="size-3.5" />
                      <span>Tạo phiếu xuất kho</span>
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={updatingFulfill}
                      onClick={() => void handleToggleFulfill("fulfilled")}
                      className="w-full gap-1.5 text-sm border-emerald-600/40 text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 h-8"
                      title="Đánh dấu đơn hàng đã được xuất kho nhanh chóng"
                    >
                      {updatingFulfill ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Check className="size-3.5 text-emerald-600" />
                      )}
                      <span>Đánh dấu đã xuất kho</span>
                    </Button>
                  </div>
                </>
              ) : (
                <div className="rounded-xs border border-amber-600/30 bg-amber-50/50 dark:bg-amber-950/20 p-3 text-sm text-amber-900 dark:text-amber-200">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Clock className="size-3.5 text-amber-700" />
                    Chưa đủ điều kiện xuất kho
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Chỉ những đơn hàng đã thanh toán thành công (VietQR) hoặc COD mới được xuất kho. Đơn này đang chờ thanh toán hoặc chưa thanh toán.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Shipping & Recipient Card */}
          <div className="rounded-xs border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="size-4 text-primary" />
                <p className="section-label text-foreground">Địa chỉ giao nhận</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyText("địa chỉ giao hàng", fullAddress)}
                className="h-6 px-2 text-xs"
              >
                <Copy className="size-3 mr-1" />
                Sao chép
              </Button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <p className="section-label">Người nhận hàng</p>
                <p className="mt-0.5 text-sm font-medium text-foreground">{recipientName}</p>
              </div>

              <div>
                <p className="section-label">Số điện thoại</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <p className="tabular-nums text-sm font-semibold text-foreground">
                    {recipientPhone || "—"}
                  </p>
                  {recipientPhone && (
                    <button
                      onClick={() => copyText("số điện thoại", recipientPhone)}
                      className="text-muted-foreground hover:text-foreground transition-colors"
                      title="Copy SĐT"
                    >
                      <Copy className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <p className="section-label">Địa chỉ cụ thể</p>
                <p className="mt-0.5 leading-relaxed text-foreground">
                  {fullAddress || "Chưa có địa chỉ cụ thể"}
                </p>
              </div>
            </div>
          </div>

          {/* Payment Details Card */}
          <div className="rounded-xs border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="size-4 text-primary" />
                <p className="section-label text-foreground">Thanh toán</p>
              </div>
              <PaymentBadge method={detail.payment_method} status={detail.payment_status} />
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <p className="section-label">Phương thức</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {PAYMENT_METHOD_LABEL[detail.payment_method] || detail.payment_method}
                </p>
              </div>

              <div>
                <p className="section-label">Trạng thái</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {PAYMENT_STATUS_LABEL[detail.payment_status] || detail.payment_status}
                </p>
              </div>

              {detail.paid_at && (
                <div>
                  <p className="section-label">Thời gian thanh toán</p>
                  <p className="mt-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                    {fmtDate(detail.paid_at)}
                  </p>
                </div>
              )}

              {detail.payment_ref && (
                <div>
                  <p className="section-label">Mã giao dịch / Tham chiếu</p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className="tabular-nums text-sm font-semibold text-primary">
                      {detail.payment_ref}
                    </p>
                    <button
                      onClick={() => copyText("mã tham chiếu", detail.payment_ref || "")}
                      className="text-muted-foreground hover:text-foreground transition-colors"
                      title="Copy mã tham chiếu"
                    >
                      <Copy className="size-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Customer Account Info */}
          <div className="rounded-xs border border-border bg-card p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-border/70 pb-3">
              <User className="size-4 text-primary" />
              <p className="section-label text-foreground">Tài khoản khách hàng</p>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <p className="section-label">Họ và tên</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {detail.customer?.full_name || recipientName}
                </p>
              </div>

              <div>
                <p className="section-label">Email</p>
                <p className="mt-0.5 text-muted-foreground">
                  {recipientEmail || "Chưa cập nhật"}
                </p>
              </div>

              <div>
                <p className="section-label">Mã đơn hàng</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <p className="tabular-nums font-semibold text-foreground">#{detail.order_number}</p>
                  <button
                    onClick={() => copyText("mã đơn", detail.order_number)}
                    className="text-muted-foreground hover:text-foreground"
                    title="Copy mã đơn"
                  >
                    <Copy className="size-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main OrdersManager Component with Tabs ──────────────────────────────────



// ─── Advanced Filters Interface & Matcher ────────────────────────────────────

interface AdvancedFilters {
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  priceRange: string;
  city: string;
}

const DEFAULT_ADVANCED_FILTERS: AdvancedFilters = {
  paymentMethod: "all",
  paymentStatus: "all",
  fulfillmentStatus: "all",
  priceRange: "all",
  city: "all",
};

function matchesAdvancedFilter(o: EnhancedOrder, f: AdvancedFilters) {
  // 1. Payment Method
  if (f.paymentMethod !== "all") {
    const pm = (o.payment_method || "").toLowerCase();
    if (f.paymentMethod === "cod" && !pm.includes("cod") && pm !== "cash") return false;
    if (f.paymentMethod === "vietqr" && !pm.includes("vietqr") && !pm.includes("bank") && !pm.includes("qr")) return false;
    if (f.paymentMethod === "card" && !pm.includes("card") && !pm.includes("visa") && !pm.includes("mastercard")) return false;
  }

  // 2. Payment Status
  if (f.paymentStatus !== "all") {
    const ps = (o.payment_status || "").toLowerCase();
    if (f.paymentStatus === "paid" && ps !== "paid" && ps !== "completed") return false;
    if (f.paymentStatus === "unpaid" && ps !== "pending" && ps !== "unpaid" && ps !== "awaiting") return false;
    if (f.paymentStatus === "failed" && ps !== "failed" && ps !== "cancelled") return false;
    if (f.paymentStatus === "refunded" && ps !== "refunded") return false;
  }

  // 3. Fulfillment Status
  if (f.fulfillmentStatus !== "all") {
    const fs = (o.fulfillment_status || "").toLowerCase();
    const st = (o.status || "").toLowerCase();
    if (f.fulfillmentStatus === "pending_warehouse") {
      if (st === "cancelled" || fs === "shipping" || fs === "delivered" || fs === "returned") return false;
      const isPaidOrCod = o.payment_status === "paid" || (o.payment_method || "").toLowerCase().includes("cod");
      if (!isPaidOrCod) return false;
    } else if (f.fulfillmentStatus === "shipping") {
      if (fs !== "shipping" && fs !== "fulfilled") return false;
    } else if (f.fulfillmentStatus === "delivered") {
      if (fs !== "delivered") return false;
    } else if (f.fulfillmentStatus === "cancelled") {
      if (fs !== "cancelled" && st !== "cancelled") return false;
    } else if (f.fulfillmentStatus === "returned") {
      if (fs !== "returned" && o.payment_status !== "refunded") return false;
    }
  }

  // 4. Price Range
  if (f.priceRange !== "all") {
    const total = o.grand_total_vnd || 0;
    if (f.priceRange === "under_500k" && total >= 500000) return false;
    if (f.priceRange === "500k_1m" && (total < 500000 || total > 1000000)) return false;
    if (f.priceRange === "1m_2m" && (total <= 1000000 || total > 2000000)) return false;
    if (f.priceRange === "above_2m" && total <= 2000000) return false;
  }

  // 5. City
  if (f.city !== "all") {
    const loc = (o.customer_location || "").toLowerCase();
    const isHanoi = loc.includes("hà nội") || loc.includes("ha noi");
    const isHcm = loc.includes("hồ chí minh") || loc.includes("tp.hcm") || loc.includes("sài gòn");
    const isDanang = loc.includes("đà nẵng") || loc.includes("da nang");

    if (f.city === "hanoi" && !isHanoi) return false;
    if (f.city === "hcm" && !isHcm) return false;
    if (f.city === "danang" && !isDanang) return false;
    if (f.city === "other" && (isHanoi || isHcm || isDanang)) return false;
  }

  return true;
}

function isOrderInDateRange(
  placedAtStr: string,
  rangeLabel: string,
  startDateStr?: string,
  endDateStr?: string,
): boolean {
  if (rangeLabel === "Toàn bộ thời gian" || rangeLabel === "Tất cả thời gian") return true;
  const orderDate = new Date(placedAtStr);
  const now = new Date();

  if (rangeLabel === "Tùy chỉnh") {
    if (startDateStr) {
      const [y, m, d] = startDateStr.split("-").map(Number);
      const start = new Date(y, m - 1, d, 0, 0, 0, 0);
      if (orderDate < start) return false;
    }
    if (endDateStr) {
      const [y, m, d] = endDateStr.split("-").map(Number);
      const end = new Date(y, m - 1, d, 23, 59, 59, 999);
      if (orderDate > end) return false;
    }
    return true;
  }

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (rangeLabel === "Hôm nay") {
    // start today 00:00:00, end today 23:59:59
  } else if (rangeLabel === "Hôm qua") {
    start.setDate(start.getDate() - 1);
    end.setDate(end.getDate() - 1);
  } else if (rangeLabel === "7 ngày qua") {
    start.setDate(start.getDate() - 6);
  } else if (rangeLabel === "30 ngày qua") {
    start.setDate(start.getDate() - 29);
  } else if (rangeLabel === "Tháng này") {
    start.setDate(1);
  } else if (rangeLabel === "Tháng trước") {
    start.setMonth(start.getMonth() - 1, 1);
    end.setDate(0); // last day of prev month
  }
  return orderDate >= start && orderDate <= end;
}

function DateRangePicker({
  dateRangeLabel,
  setDateRangeLabel,
  customStartDate,
  setCustomStartDate,
  customEndDate,
  setCustomEndDate,
  setPage,
  setAnalyticsDays,
  displayDateLabel,
  align = "end",
  className,
}: {
  dateRangeLabel: string;
  setDateRangeLabel: (val: string) => void;
  customStartDate: string;
  setCustomStartDate: (val: string) => void;
  customEndDate: string;
  setCustomEndDate: (val: string) => void;
  setPage?: (p: number) => void;
  setAnalyticsDays?: (days: "7" | "30" | "90") => void;
  displayDateLabel: string;
  align?: "start" | "end" | "center";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [tempStart, setTempStart] = useState(customStartDate);
  const [tempEnd, setTempEnd] = useState(customEndDate);

  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (isOpen) {
          setTempStart(customStartDate);
          setTempEnd(customEndDate);
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 items-center gap-2 rounded-xs border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer outline-none focus:outline-none focus:ring-0 focus-visible:outline-none",
            className,
          )}
        >
          <Calendar className="size-3.5 text-slate-500" />
          <span>{displayDateLabel}</span>
          <ChevronDown className="size-3 text-slate-400 ml-0.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3.5 rounded-xs text-sm shadow-xl border border-slate-200 bg-white" align={align}>
        <div className="space-y-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Khoảng thời gian mẫu
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "Hôm nay", label: "Hôm nay" },
                { id: "Hôm qua", label: "Hôm qua" },
                { id: "7 ngày qua", label: "7 ngày qua" },
                { id: "30 ngày qua", label: "30 ngày qua" },
                { id: "Tháng này", label: "Tháng này" },
                { id: "Tháng trước", label: "Tháng trước" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDateRangeLabel(opt.id);
                    setCustomStartDate("");
                    setCustomEndDate("");
                    setPage?.(1);
                    setOpen(false);
                    if (opt.id === "7 ngày qua") setAnalyticsDays?.("7");
                    else if (opt.id === "30 ngày qua") setAnalyticsDays?.("30");
                  }}
                  className={cn(
                    "px-2.5 py-1.5 rounded-xs text-xs font-semibold text-left transition-colors cursor-pointer",
                    dateRangeLabel === opt.id
                      ? "bg-[#243B53] text-white shadow-2xs"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setDateRangeLabel("Toàn bộ thời gian");
                setCustomStartDate("");
                setCustomEndDate("");
                setPage?.(1);
                setOpen(false);
              }}
              className={cn(
                "w-full mt-2 px-2.5 py-1.5 rounded-xs text-xs font-semibold text-center transition-colors cursor-pointer",
                dateRangeLabel === "Toàn bộ thời gian"
                  ? "bg-[#243B53] text-white shadow-2xs"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-700",
              )}
            >
              Toàn bộ thời gian
            </button>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Chọn ngày cụ thể / Khoảng ngày
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Từ ngày</label>
                  <input
                    type="date"
                    value={tempStart}
                    onChange={(e) => setTempStart(e.target.value)}
                    className="w-full h-8 px-2 rounded-xs border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#243B53]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Đến ngày</label>
                  <input
                    type="date"
                    value={tempEnd}
                    onChange={(e) => setTempEnd(e.target.value)}
                    className="w-full h-8 px-2 rounded-xs border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#243B53]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={!tempStart && !tempEnd}
                  onClick={() => {
                    if (!tempStart && !tempEnd) return;
                    setCustomStartDate(tempStart);
                    setCustomEndDate(tempEnd);
                    setDateRangeLabel("Tùy chỉnh");
                    setPage?.(1);
                    setOpen(false);
                  }}
                  className="flex-1 h-8 text-xs font-semibold bg-[#243B53] text-white hover:bg-[#1B2E42] rounded-xs cursor-pointer shadow-2xs"
                >
                  Áp dụng ngày
                </Button>
                {(customStartDate || customEndDate || dateRangeLabel === "Tùy chỉnh") && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCustomStartDate("");
                      setCustomEndDate("");
                      setDateRangeLabel("Toàn bộ thời gian");
                      setPage?.(1);
                      setOpen(false);
                    }}
                    className="h-8 px-2.5 text-xs font-semibold text-slate-600 rounded-xs hover:text-rose-600 cursor-pointer"
                  >
                    Xóa
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Main OrdersManager Component ──────────────────────────────────────────

export function OrdersManager({
  permissions = [],
  onNavigateToInventory,
  targetOrderNumber,
  onOrderConsumed,
}: {
  permissions?: string[];
  onNavigateToInventory?: (seed: InventorySeed) => void;
  targetOrderNumber?: string | null;
  onOrderConsumed?: () => void;
} = {}) {
  const hasPermission = (permission: string) => permissions.includes("*") || permissions.includes(permission);
  const canCreateOrder = hasPermission("order.write") && hasPermission("order.customer.read");
  const canUpdateOrder = hasPermission("order.update");
  const canCancelOrder = hasPermission("order.cancel");
  const canExportOrders = hasPermission("order.export");
  const navigate = useNavigate();
  const location = useLocation();
  const route = resolveAdminPath(location.pathname);
  const activeOrderParam = (route.tabId === "orders" ? route.subParam : null) ?? targetOrderNumber;

  const isCreateRoute =
    route.action === "create" ||
    activeOrderParam === "them" ||
    activeOrderParam === "themdon" ||
    activeOrderParam === "create";

  const [activeMainTab, setActiveMainTab] = useState<"list" | "detail" | "create">(
    isCreateRoute ? "create" : activeOrderParam ? "detail" : "list",
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(activeOrderParam ?? null);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(activeOrderParam ?? null);

  const [orders, setOrders] = useState<EnhancedOrder[]>([]);
  const [orderTrendOverview, setOrderTrendOverview] = useState<{ revenue_by_day?: Array<{ date: string; revenue: number; orders: number }> } | null>(null);
  const [orderStageDistribution, setOrderStageDistribution] = useState<Array<{ status: string; count: number }>>([]);
  const [analyticsDays, setAnalyticsDays] = useState<"7" | "30" | "90">("7");
  const [orderStats, setOrderStats] = useState({
    total: 0, revenue_vnd: 0, pending_payment: 0, pending_warehouse: 0, processing: 0, shipping: 0,
    delivered: 0, cancelled: 0, returned: 0, today_orders: 0, today_revenue_vnd: 0,
  });
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<OrderFilterTab>("all");
  const [search, setSearch] = useState("");

  // Helper to format date range label
  const formatDisplayDate = (label: string, start: string, end: string) => {
    if (label === "Tùy chỉnh") {
      if (start && end) {
        if (start === end) {
          const parts = start.split("-");
          return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        const s = start.split("-");
        const e = end.split("-");
        return `${s[2]}/${s[1]} – ${e[2]}/${e[1]}/${e[0]}`;
      }
      if (start) {
        const parts = start.split("-");
        return `Từ ${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      if (end) {
        const parts = end.split("-");
        return `Đến ${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return "Tùy chỉnh ngày";
    }
    return label;
  };

  // 1. Global / Overview date filter (applies to 6 KPI cards, trend chart, and primary scope)
  const [globalDateRangeLabel, setGlobalDateRangeLabel] = useState("Toàn bộ thời gian");
  const [globalCustomStartDate, setGlobalCustomStartDate] = useState<string>("");
  const [globalCustomEndDate, setGlobalCustomEndDate] = useState<string>("");

  const globalDisplayDateLabel = useMemo(
    () => formatDisplayDate(globalDateRangeLabel, globalCustomStartDate, globalCustomEndDate),
    [globalDateRangeLabel, globalCustomStartDate, globalCustomEndDate],
  );

  // 2. Table-only date filter (applies ONLY to the table rows below, never modifies overview KPI cards)
  const [tableDateRangeLabel, setTableDateRangeLabel] = useState("Toàn bộ thời gian");
  const [tableCustomStartDate, setTableCustomStartDate] = useState<string>("");
  const [tableCustomEndDate, setTableCustomEndDate] = useState<string>("");

  const tableDisplayDateLabel = useMemo(
    () => formatDisplayDate(tableDateRangeLabel, tableCustomStartDate, tableCustomEndDate),
    [tableDateRangeLabel, tableCustomStartDate, tableCustomEndDate],
  );

  const [sortByOption, setSortByOption] = useState<"newest" | "oldest" | "highest" | "lowest">("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [bulkConfirmAction, setBulkConfirmAction] = useState<"paid" | "warehouse" | "delivered" | "cancel" | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modals
  const [createOrderModalOpen, setCreateOrderModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [printSlipDetail, setPrintSlipDetail] = useState<OrderDetail | null>(null);

  // Advanced Filters
  const [appliedFilters, setAppliedFilters] = useState<AdvancedFilters>(DEFAULT_ADVANCED_FILTERS);
  const [tempFilters, setTempFilters] = useState<AdvancedFilters>(DEFAULT_ADVANCED_FILTERS);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (appliedFilters.paymentMethod !== "all") count++;
    if (appliedFilters.paymentStatus !== "all") count++;
    if (appliedFilters.fulfillmentStatus !== "all") count++;
    if (appliedFilters.priceRange !== "all") count++;
    if (appliedFilters.city !== "all") count++;
    return count;
  }, [appliedFilters]);

  const tempActiveCount = useMemo(() => {
    let count = 0;
    if (tempFilters.paymentMethod !== "all") count++;
    if (tempFilters.paymentStatus !== "all") count++;
    if (tempFilters.fulfillmentStatus !== "all") count++;
    if (tempFilters.priceRange !== "all") count++;
    if (tempFilters.city !== "all") count++;
    return count;
  }, [tempFilters]);

  // New Order Form State
  const [newOrderForm, setNewOrderForm] = useState({
    customer_name: "",
    phone: "",
    city: "Hà Nội",
    product_name: "Áo khoác dạ nữ",
    items_count: 1,
    grand_total_vnd: 1890000,
    payment_method: "vietqr",
    payment_status: "paid",
  });

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.orders({ limit: 1000 });
      if (res && res.items && res.items.length > 0) {
        // Map backend orders into EnhancedOrder format
        const mappedBackendOrders: EnhancedOrder[] = res.items.map((bo) => ({
          id: bo.id,
          order_number: bo.order_number,
          customer_name: bo.customer_name || "Khách hàng",
          customer_location: bo.customer_location || "—",
          items_count: bo.items_count || 1,
          item_images:
            bo.item_images && bo.item_images.length > 0
              ? bo.item_images
              : [],
          extra_items: bo.extra_items ?? 0,
          grand_total_vnd: Number(bo.grand_total_vnd) || 0,
          payment_method: bo.payment_method || "vietqr",
          payment_status:
            bo.status === "cancelled" || bo.payment_status === "failed" || bo.payment_status === "cancelled"
              ? "failed"
              : bo.payment_status === "paid"
                ? "paid"
                : bo.payment_status === "refunded"
                  ? "refunded"
                  : "pending",
          fulfillment_status:
            bo.status === "cancelled"
              ? "cancelled"
              : bo.fulfillment_status === "delivered"
                ? "delivered"
                : bo.fulfillment_status === "fulfilled" || bo.fulfillment_status === "shipping"
                  ? "shipping"
                  : bo.fulfillment_status === "unfulfilled"
                    ? "processing"
                    : bo.fulfillment_status || "processing",
          placed_at: bo.placed_at || new Date().toISOString(),
          status: bo.status,
          inventory_doc_id: bo.inventory_doc_id,
          inventory_doc_code: bo.inventory_doc_code,
        }));

        setOrders(mappedBackendOrders);
        if (res.stats) {
          setOrderStats(res.stats);
          setOrderStageDistribution(res.stats.stage_distribution ?? []);
        } else {
          const activeOrders = mappedBackendOrders.filter((o) => o.status !== "cancelled");
          const revenueOrders = mappedBackendOrders.filter((o) =>
            o.status !== "cancelled" && o.fulfillment_status === "delivered" && o.payment_status === "paid",
          );
          const today = new Date().toDateString();
          setOrderStats({
            total: mappedBackendOrders.length,
            revenue_vnd: revenueOrders.reduce((sum, o) => sum + o.grand_total_vnd, 0),
            pending_payment: activeOrders.filter((o) => o.payment_status === "pending").length,
            pending_warehouse: activeOrders.filter(isOrderReadyForWarehouse).length,
            processing: activeOrders.filter((o) => ["processing", "picking"].includes(o.fulfillment_status)).length,
            shipping: activeOrders.filter((o) => o.fulfillment_status === "shipping").length,
            delivered: activeOrders.filter((o) => o.fulfillment_status === "delivered").length,
            cancelled: mappedBackendOrders.filter((o) => o.status === "cancelled").length,
            returned: mappedBackendOrders.filter((o) => o.fulfillment_status === "returned" || o.payment_status === "refunded").length,
            today_orders: mappedBackendOrders.filter((o) => new Date(o.placed_at).toDateString() === today).length,
            today_revenue_vnd: revenueOrders
              .filter((o) => new Date(o.placed_at).toDateString() === today)
              .reduce((sum, o) => sum + o.grand_total_vnd, 0),
          });
          setOrderStageDistribution([
            { status: "delivered", count: revenueOrders.filter((o) => o.fulfillment_status === "delivered").length },
            { status: "shipping", count: activeOrders.filter((o) => o.fulfillment_status === "shipping").length },
            { status: "pending_payment", count: activeOrders.filter((o) => o.payment_status === "pending").length },
            { status: "pending_warehouse", count: activeOrders.filter(isOrderReadyForWarehouse).length },
            { status: "processing", count: activeOrders.filter((o) => ["processing", "picking"].includes(o.fulfillment_status)).length },
            { status: "returned", count: mappedBackendOrders.filter((o) => o.fulfillment_status === "returned" || o.payment_status === "refunded").length },
            { status: "cancelled", count: mappedBackendOrders.filter((o) => o.status === "cancelled").length },
          ]);
        }
      } else {
        setOrders([]);
        setOrderStats({ total: 0, revenue_vnd: 0, pending_payment: 0, pending_warehouse: 0, processing: 0, shipping: 0, delivered: 0, cancelled: 0, returned: 0, today_orders: 0, today_revenue_vnd: 0 });
        setOrderStageDistribution([]);
      }
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    let cancelled = false;
    adminApi.orders({ analytics_days: Number(analyticsDays) })
      .then((response) => { if (!cancelled) setOrderTrendOverview({ revenue_by_day: response.stats.revenue_by_day }); })
      .catch(() => { if (!cancelled) setOrderTrendOverview(null); });
    return () => { cancelled = true; };
  }, [analyticsDays]);

  // URL route synchronization
  useEffect(() => {
    if (route.tabId === "orders") {
      if (
        route.action === "create" ||
        activeOrderParam === "them" ||
        activeOrderParam === "themdon" ||
        activeOrderParam === "create"
      ) {
        setActiveMainTab("create");
      } else if (activeOrderParam) {
        const match = orders.find(
          (o) =>
            o.order_number.toLowerCase() === activeOrderParam.toLowerCase() ||
            o.id.toLowerCase() === activeOrderParam.toLowerCase(),
        );
        if (match) {
          setSelectedOrderId(match.id);
          setSelectedOrderNumber(match.order_number);
        } else {
          setSelectedOrderId(activeOrderParam);
          setSelectedOrderNumber(activeOrderParam);
        }
        setActiveMainTab("detail");
        onOrderConsumed?.();
      } else {
        setActiveMainTab("list");
      }
    }
  }, [route.tabId, route.action, activeOrderParam, orders, onOrderConsumed]);

  const handleOpenCreateOrder = () => {
    if (!canCreateOrder) {
      toast.error("Bạn không có quyền tạo đơn hàng");
      return;
    }
    setActiveMainTab("create");
    navigate({ to: "/donhang/themdon" as any });
  };

  const handleOpenDetail = (order: EnhancedOrder) => {
    setSelectedOrderId(order.id);
    setSelectedOrderNumber(order.order_number);
    setActiveMainTab("detail");
    navigate({ to: `/donhang/${order.order_number}` as any });
  };

  const handleBackToList = () => {
    setSelectedOrderId(null);
    setSelectedOrderNumber(null);
    setActiveMainTab("list");
    navigate({ to: "/donhang" as any });
  };

  // Selection handlers
  const toggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const allVisibleSelected = pagedOrders.length > 0 && pagedOrders.every((order) => selectedOrderIds.has(order.id));
    if (allVisibleSelected) {
      setSelectedOrderIds((prev) => {
        const next = new Set(prev);
        for (const order of pagedOrders) next.delete(order.id);
        return next;
      });
    } else {
      setSelectedOrderIds((prev) => new Set([...prev, ...pagedOrders.map((order) => order.id)]));
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (!canExportOrders) {
      toast.error("Bạn không có quyền xuất danh sách đơn hàng");
      return;
    }
    const headers = ["STT", "Mã đơn", "Khách hàng", "Khu vực", "Số lượng", "Tổng tiền VNĐ", "Thanh toán", "Vận chuyển", "Ngày đặt"];
    const rows = filtered.map((o, idx) => [
      idx + 1,
      `#${o.order_number}`,
      o.customer_name,
      o.customer_location,
      o.items_count,
      o.grand_total_vnd,
      o.payment_status,
      o.fulfillment_status,
      o.placed_at,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.map((cell) => `"${cell}"`).join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `orders-export-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Đã xuất danh sách đơn hàng ra file CSV thành công!");
  };

  // Quick actions
  const handleMarkPaid = async (order: EnhancedOrder) => {
    if (!canUpdateOrder) {
      toast.error("Bạn không có quyền cập nhật đơn hàng");
      return;
    }
    if (order.status === "cancelled") {
      toast.error("Không thể xác nhận thanh toán cho đơn hàng đã hủy");
      return;
    }
    try {
      await adminApi.markOrderPaid(order.id);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, payment_status: "paid" } : o)),
      );
      toast.success(`Đơn hàng #${order.order_number} đã được xác nhận thanh toán!`);
    } catch (error) {
      toast.error(error instanceof Error ? adminErrorMessage(error) : "Không thể cập nhật thanh toán");
    }
  };

  const handleCancelOrder = async (order: EnhancedOrder) => {
    if (!canCancelOrder) {
      toast.error("Bạn không có quyền hủy đơn hàng");
      return;
    }
    if (isOrderCancellationBlocked(order)) {
      toast.error("Không thể hủy đơn đã thanh toán thành công, đã xuất kho hoặc đã giao hàng");
      return;
    }
    try {
      await adminApi.patchOrder(order.id, { status: "cancelled" });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, status: "cancelled", fulfillment_status: "cancelled", payment_status: "failed" }
            : o,
        ),
      );
      toast.success(`Đã hủy đơn hàng #${order.order_number}!`);
    } catch (error) {
      toast.error(error instanceof Error ? adminErrorMessage(error) : "Hủy đơn hàng thất bại");
    }
  };

  const selectedOrders = useMemo(
    () => orders.filter((order) => selectedOrderIds.has(order.id)),
    [orders, selectedOrderIds],
  );
  const isEligibleForBulkAction = (order: EnhancedOrder, action: "paid" | "warehouse" | "delivered" | "cancel") => {
    if (action === "cancel") return !isOrderCancellationBlocked(order);
    if (action === "warehouse") return isOrderReadyForWarehouse(order);
    if (action === "delivered") return isOrderReadyToMarkDelivered(order);
    return order.status !== "cancelled" && !["paid", "refunded"].includes(order.payment_status);
  };
  const bulkEligibleOrders = bulkConfirmAction
    ? selectedOrders.filter((order) => isEligibleForBulkAction(order, bulkConfirmAction))
    : [];

  const executeBulkAction = async () => {
    if (!bulkConfirmAction || bulkBusy) return;
    const action = bulkConfirmAction;
    const eligible = selectedOrders.filter((order) => isEligibleForBulkAction(order, action));
    if (!eligible.length) {
      toast.error("Không có đơn nào phù hợp với thao tác này");
      setBulkConfirmAction(null);
      return;
    }

    setBulkBusy(true);
    const results = await Promise.allSettled(
      eligible.map((order) =>
        action === "paid"
          ? adminApi.markOrderPaid(order.id)
          : action === "warehouse"
            ? adminApi.fulfillOrder(order.id, { status: "shipping" })
            : action === "delivered"
              ? adminApi.fulfillOrder(order.id, { status: "delivered" })
              : adminApi.patchOrder(order.id, { status: "cancelled" }),
      ),
    );
    const succeededIds = new Set(
      results.flatMap((result, index) => result.status === "fulfilled" ? [eligible[index]!.id] : []),
    );
    const succeeded = succeededIds.size;
    const failed = results.length - succeeded;
    if (succeeded) {
      setSelectedOrderIds((prev) => new Set([...prev].filter((id) => !succeededIds.has(id))));
      await fetchOrders();
    }
    if (failed) toast.error(`Đã xử lý ${succeeded}/${results.length} đơn; ${failed} đơn không cập nhật được`);
    else toast.success(
      action === "paid"
        ? `Đã xác nhận thanh toán ${succeeded} đơn`
        : action === "warehouse"
          ? `Đã xuất kho và chuyển ${succeeded} đơn sang đang giao`
          : action === "delivered"
            ? `Đã đánh dấu giao thành công ${succeeded} đơn`
            : `Đã hủy ${succeeded} đơn hàng`,
    );
    setBulkBusy(false);
    setBulkConfirmAction(null);
  };

  const handlePrintSlip = async (order: EnhancedOrder) => {
    try {
      const res = await adminApi.orderDetail(order.id);
      setPrintSlipDetail(res);
    } catch {
      toast.error("Không tải được chi tiết đơn hàng để in phiếu");
    }
  };

  // Create Order submit
  const handleCreateOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrderForm.customer_name.trim()) {
      toast.error("Vui lòng nhập tên khách hàng");
      return;
    }

    const grandTotal = Number(newOrderForm.grand_total_vnd) || 1890000;
    try {
      const res = await adminApi.createOrder({
        customer_name: newOrderForm.customer_name.trim(),
        shipping: {
          full_name: newOrderForm.customer_name.trim(),
          address_line: newOrderForm.address || "Chưa xác định",
          city: newOrderForm.city || "Hà Nội",
          country: "Việt Nam",
        },
        items: [
          {
            sku: "EL-ITEM-01",
            product_name: "Sản phẩm thời trang ÉLANE",
            unit_price_vnd: grandTotal,
            qty: Number(newOrderForm.items_count) || 1,
          },
        ],
        payment_method: newOrderForm.payment_method,
        payment_status: newOrderForm.payment_status as any,
        fulfillment_status: "unfulfilled",
        status: "confirmed",
      });
      await fetchOrders();
      setCreateOrderModalOpen(false);
      toast.success(`Tạo đơn hàng #${res.order_number} thành công!`);
    } catch (err: any) {
      toast.error(adminErrorMessage(err) || "Không thể tạo đơn hàng trên máy chủ!");
    }
  };

  // Filtered orders
  const filtered = useMemo(() => {
    return orders
      .filter((o) => {
        if (statusFilter === "pending_payment") {
          if (o.payment_status !== "pending") return false;
        } else if (statusFilter === "pending_warehouse") {
          if (!isOrderReadyForWarehouse(o)) return false;
        } else if (statusFilter === "processing") {
          if (o.fulfillment_status !== "processing" && o.fulfillment_status !== "picking") return false;
        } else if (statusFilter === "shipping") {
          if (o.fulfillment_status !== "shipping") return false;
        } else if (statusFilter === "delivered") {
          if (o.fulfillment_status !== "delivered") return false;
        } else if (statusFilter === "cancelled") {
          if (o.fulfillment_status !== "cancelled" && o.status !== "cancelled") return false;
        } else if (statusFilter === "returned") {
          if (o.fulfillment_status !== "returned" && o.payment_status !== "refunded") return false;
        }

        if (search.trim()) {
          const q = search.toLowerCase();
          const matchNum = o.order_number.toLowerCase().includes(q);
          const matchCust = o.customer_name?.toLowerCase().includes(q);
          const matchLoc = o.customer_location?.toLowerCase().includes(q);
          if (!matchNum && !matchCust && !matchLoc) return false;
        }

        // Table date filter (synced from global date filter, or customized for table)
        if (!isOrderInDateRange(o.placed_at, tableDateRangeLabel, tableCustomStartDate, tableCustomEndDate)) {
          return false;
        }

        // Apply advanced filters
        if (!matchesAdvancedFilter(o, appliedFilters)) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortByOption === "newest") {
          return new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime();
        } else if (sortByOption === "oldest") {
          return new Date(a.placed_at).getTime() - new Date(b.placed_at).getTime();
        } else if (sortByOption === "highest") {
          return b.grand_total_vnd - a.grand_total_vnd;
        } else if (sortByOption === "lowest") {
          return a.grand_total_vnd - b.grand_total_vnd;
        }
        return 0;
      });
  }, [
    orders,
    statusFilter,
    search,
    sortByOption,
    tableDateRangeLabel,
    tableCustomStartDate,
    tableCustomEndDate,
    appliedFilters,
  ]);

  // Preview count for Modal in real-time
  const previewMatchCount = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === "pending_payment") {
        if (o.payment_status !== "pending") return false;
      } else if (statusFilter === "pending_warehouse") {
        if (!isOrderReadyForWarehouse(o)) return false;
      } else if (statusFilter === "processing") {
        if (o.fulfillment_status !== "processing" && o.fulfillment_status !== "picking") return false;
      } else if (statusFilter === "shipping") {
        if (o.fulfillment_status !== "shipping") return false;
      } else if (statusFilter === "delivered") {
        if (o.fulfillment_status !== "delivered") return false;
      } else if (statusFilter === "cancelled") {
        if (o.fulfillment_status !== "cancelled" && o.status !== "cancelled") return false;
      } else if (statusFilter === "returned") {
        if (o.fulfillment_status !== "returned" && o.payment_status !== "refunded") return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchNum = o.order_number.toLowerCase().includes(q);
        const matchCust = o.customer_name?.toLowerCase().includes(q);
        const matchLoc = o.customer_location?.toLowerCase().includes(q);
        if (!matchNum && !matchCust && !matchLoc) return false;
      }

      if (!isOrderInDateRange(o.placed_at, tableDateRangeLabel, tableCustomStartDate, tableCustomEndDate)) {
        return false;
      }

      return matchesAdvancedFilter(o, tempFilters);
    }).length;
  }, [
    orders,
    tempFilters,
    statusFilter,
    search,
    tableDateRangeLabel,
    tableCustomStartDate,
    tableCustomEndDate,
  ]);

  const pagedOrders = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const periodStats = useMemo(() => {
    const isAllTime = globalDateRangeLabel === "Toàn bộ thời gian" || globalDateRangeLabel === "Tất cả thời gian";
    const targetOrders = isAllTime
      ? orders
      : orders.filter((o) => isOrderInDateRange(o.placed_at, globalDateRangeLabel, globalCustomStartDate, globalCustomEndDate));

    const activeOrders = targetOrders.filter((o) => o.status !== "cancelled");
    const revenueOrders = targetOrders.filter(
      (o) => o.status !== "cancelled" && o.fulfillment_status === "delivered" && o.payment_status === "paid"
    );
    const today = new Date().toDateString();
    const todayOrders = targetOrders.filter((o) => new Date(o.placed_at).toDateString() === today);
    const todayRevenueOrders = todayOrders.filter(
      (o) => o.status !== "cancelled" && o.fulfillment_status === "delivered" && o.payment_status === "paid"
    );

    if (isAllTime && orderStats.total > 0) {
      return {
        total: orderStats.total,
        revenue_vnd: orderStats.revenue_vnd,
        pending_payment: orderStats.pending_payment,
        pending_warehouse: orderStats.pending_warehouse,
        shipping: orderStats.shipping,
        delivered: orderStats.delivered,
        today_orders: orderStats.today_orders,
        today_revenue_vnd: orderStats.today_revenue_vnd,
      };
    }

    return {
      total: targetOrders.length,
      revenue_vnd: revenueOrders.reduce((sum, o) => sum + o.grand_total_vnd, 0),
      pending_payment: activeOrders.filter(
        (o) => ["pending", "unpaid", "awaiting"].includes(o.payment_status) && o.payment_method !== "cod"
      ).length,
      pending_warehouse: activeOrders.filter(isOrderReadyForWarehouse).length,
      shipping: activeOrders.filter((o) => ["shipping", "fulfilled"].includes(o.fulfillment_status)).length,
      delivered: activeOrders.filter((o) => o.fulfillment_status === "delivered").length,
      today_orders: todayOrders.length,
      today_revenue_vnd: todayRevenueOrders.reduce((sum, o) => sum + o.grand_total_vnd, 0),
    };
  }, [orders, orderStats, globalDateRangeLabel, globalCustomStartDate, globalCustomEndDate]);

  const orderTrend = useMemo(() => {
    const source = new Map((orderTrendOverview?.revenue_by_day ?? []).map((item) => [item.date, item]));
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - Number(analyticsDays) + 1);
    return Array.from({ length: Number(analyticsDays) }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      const item = source.get(date);
      return {
        label: day.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }),
        orders: Number(item?.orders ?? 0),
        revenue: Number(item?.revenue ?? 0),
      };
    });
  }, [analyticsDays, orderTrendOverview?.revenue_by_day]);

  const orderStageLabels: Record<string, string> = {
    delivered: "Đã giao",
    pending_warehouse: "Chờ xuất kho",
    pending_payment: "Chờ thanh toán",
    shipping: "Đang giao",
    processing: "Đang xử lý",
    returned: "Trả hàng",
    cancelled: "Đã hủy",
  };
  const orderStageColors: Record<string, string> = {
    delivered: "#10B981",
    pending_warehouse: "#F59E0B",
    pending_payment: "#8B5CF6",
    shipping: "#0EA5E9",
    processing: "#6366F1",
    returned: "#F97316",
    cancelled: "#94A3B8",
  };
  const visibleOrderStages = orderStageDistribution
    .filter((item) => item.count > 0 && orderStageLabels[item.status])
    .sort((a, b) => ["delivered", "pending_warehouse", "pending_payment", "shipping", "processing", "returned", "cancelled"].indexOf(a.status) - ["delivered", "pending_warehouse", "pending_payment", "shipping", "processing", "returned", "cancelled"].indexOf(b.status));
  const orderStageTotal = visibleOrderStages.reduce((total, item) => total + item.count, 0);

  const sortByLabel =
    sortByOption === "newest"
      ? "Mới nhất"
      : sortByOption === "oldest"
        ? "Cũ nhất"
        : sortByOption === "highest"
          ? "Giá cao nhất"
          : "Giá thấp nhất";

  // If active tab is create, render CreateOrderView
  if (activeMainTab === "create") {
    return (
      <CreateOrderView
        onBack={handleBackToList}
        onOrderCreated={(newOrd) => {
          setOrders((prev) => [newOrd, ...prev]);
          handleBackToList();
        }}
        onSaveDraft={(draftOrd) => {
          setOrders((prev) => [draftOrd, ...prev]);
          handleBackToList();
        }}
      />
    );
  }

  // If active tab is detail, render the detail view
  if (activeMainTab === "detail") {
    return (
      <OrderDetailView
        orderId={selectedOrderId}
        orderNumber={selectedOrderNumber}
        onBack={handleBackToList}
        onUpdated={() => {
          void fetchOrders();
        }}
        onNavigateToInventory={onNavigateToInventory}
        permissions={permissions}
      />
    );
  }

  return (
    <div className="orders-page space-y-6 font-sans pb-12">
      {/* 1. Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-slate-950 admin-page-title">
            Đơn hàng
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">
            Quản lý đơn hàng, theo dõi thanh toán và trạng thái xử lý giao nhận.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-end sm:self-auto">
          {/* Export Button */}
          {canExportOrders && <Button
            variant="outline"
            onClick={handleExportCSV}
            className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <Download className="size-3.5 text-slate-500" />
            <span>Xuất CSV</span>
          </Button>}

          {/* Create Order Button */}
          {canCreateOrder && <Button
            onClick={handleOpenCreateOrder}
            className="h-9 gap-1.5 rounded-xs bg-[#243B53] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#1B2E42] transition-colors cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Tạo đơn hàng</span>
          </Button>}
        </div>
      </div>

      {/* Overview section header with date picker */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-1">
        <div className="flex items-center gap-2">
          {globalDateRangeLabel !== "Toàn bộ thời gian" && globalDateRangeLabel !== "Tất cả thời gian" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-[#C4D3E1]/70 bg-[#EAF0F6]/60 px-2 py-0.5 text-xs font-medium text-[#243B53]">
              <Calendar className="size-3" />
              <span>{globalDisplayDateLabel}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <DateRangePicker
            dateRangeLabel={globalDateRangeLabel}
            setDateRangeLabel={(val) => {
              setGlobalDateRangeLabel(val);
              setTableDateRangeLabel(val);
            }}
            customStartDate={globalCustomStartDate}
            setCustomStartDate={(val) => {
              setGlobalCustomStartDate(val);
              setTableCustomStartDate(val);
            }}
            customEndDate={globalCustomEndDate}
            setCustomEndDate={(val) => {
              setGlobalCustomEndDate(val);
              setTableCustomEndDate(val);
            }}
            setPage={setPage}
            setAnalyticsDays={setAnalyticsDays}
            displayDateLabel={globalDisplayDateLabel}
          />
        </div>
      </div>

      {/* Order overview */}
      <section aria-label="Tổng quan đơn hàng" className="orders-summary grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <button
          type="button"
          aria-pressed={statusFilter === "all" && sortByOption === "newest"}
          onClick={() => {
            setStatusFilter("all");
            setSortByOption("newest");
            setPage(1);
          }}
          className={cn(
            "group w-full rounded-xs border px-4 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]",
            statusFilter === "all" && sortByOption === "newest"
              ? "border-[#243B53]/40 bg-[#243B53]/5"
              : "border-slate-200/80 bg-white hover:border-[#243B53]/30 hover:bg-slate-50/60",
          )}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Tổng đơn hàng</span>
            <ShoppingBag className="size-4 shrink-0 text-[#243B53]" aria-hidden="true" />
          </span>
          <span className="mt-3 block text-[26px] font-semibold leading-none tracking-tight tabular-nums text-[#243B53]">
            <AnimatedValue value={periodStats.total.toLocaleString("vi-VN")} />
          </span>
          <span className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="size-1.5 rounded-full bg-[#243B53]" aria-hidden="true" />
            <span>
              {globalDateRangeLabel === "Toàn bộ thời gian" || globalDateRangeLabel === "Tất cả thời gian" ? (
                <><AnimatedValue value={periodStats.today_orders.toLocaleString("vi-VN")} /> đơn hôm nay</>
              ) : (
                <>Trong kỳ: {globalDisplayDateLabel}</>
              )}
            </span>
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === "all" && sortByOption === "highest"}
          onClick={() => {
            setStatusFilter("all");
            setSortByOption("highest");
            setPage(1);
          }}
          className={cn(
            "group w-full rounded-xs border px-4 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]",
            statusFilter === "all" && sortByOption === "highest"
              ? "border-emerald-300 bg-emerald-50/50"
              : "border-slate-200/80 bg-white hover:border-emerald-200 hover:bg-emerald-50/20",
          )}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Doanh thu</span>
            <CircleDollarSign className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
          </span>
          <span className="mt-3 block truncate text-[24px] font-semibold leading-none tracking-tight tabular-nums text-emerald-700">
            <AnimatedValue value={fmtVND(periodStats.revenue_vnd)} />
          </span>
          <span className="mt-4 flex min-w-0 items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="truncate">
              {globalDateRangeLabel === "Toàn bộ thời gian" || globalDateRangeLabel === "Tất cả thời gian" ? (
                <>Đã giao &amp; thu tiền · <AnimatedValue value={fmtVND(periodStats.today_revenue_vnd)} /> hôm nay</>
              ) : (
                <>Đã giao &amp; thu tiền trong kỳ</>
              )}
            </span>
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === "pending_payment"}
          onClick={() => {
            setStatusFilter((prev) => (prev === "pending_payment" ? "all" : "pending_payment"));
            setPage(1);
          }}
          className={cn(
            "group w-full rounded-xs border px-4 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]",
            statusFilter === "pending_payment"
              ? "border-amber-300 bg-amber-50/60"
              : "border-slate-200/80 bg-white hover:border-amber-200 hover:bg-amber-50/20",
          )}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Chờ thanh toán</span>
            <Clock className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
          </span>
          <span className="mt-3 block text-[24px] font-semibold leading-none tracking-tight tabular-nums text-amber-700">
            <AnimatedValue value={periodStats.pending_payment.toLocaleString("vi-VN")} />
          </span>
          <span className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            <span>Cần xác nhận</span>
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === "pending_warehouse"}
          onClick={() => {
            setStatusFilter((prev) => (prev === "pending_warehouse" ? "all" : "pending_warehouse"));
            setPage(1);
          }}
          className={cn(
            "group w-full rounded-xs border px-4 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]",
            statusFilter === "pending_warehouse"
              ? "border-orange-300 bg-orange-50/60"
              : "border-slate-200/80 bg-white hover:border-orange-200 hover:bg-orange-50/20",
          )}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Chờ xuất kho</span>
            <Boxes className="size-4 shrink-0 text-orange-600" aria-hidden="true" />
          </span>
          <span className="mt-3 block text-[24px] font-semibold leading-none tracking-tight tabular-nums text-orange-700">
            <AnimatedValue value={periodStats.pending_warehouse.toLocaleString("vi-VN")} />
          </span>
          <span className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="size-1.5 rounded-full bg-orange-500" aria-hidden="true" />
            <span>COD hoặc đã thanh toán</span>
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === "shipping"}
          onClick={() => {
            setStatusFilter((prev) => (prev === "shipping" ? "all" : "shipping"));
            setPage(1);
          }}
          className={cn(
            "group w-full rounded-xs border px-4 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]",
            statusFilter === "shipping"
              ? "border-sky-300 bg-sky-50/60"
              : "border-slate-200/80 bg-white hover:border-sky-200 hover:bg-sky-50/20",
          )}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Đang giao</span>
            <Truck className="size-4 shrink-0 text-sky-600" aria-hidden="true" />
          </span>
          <span className="mt-3 block text-[24px] font-semibold leading-none tracking-tight tabular-nums text-sky-700">
            <AnimatedValue value={periodStats.shipping.toLocaleString("vi-VN")} />
          </span>
          <span className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="size-1.5 rounded-full bg-sky-500" aria-hidden="true" />
            <span>Đơn đã bàn giao</span>
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === "delivered"}
          onClick={() => {
            setStatusFilter((prev) => (prev === "delivered" ? "all" : "delivered"));
            setPage(1);
          }}
          className={cn(
            "group w-full rounded-xs border px-4 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]",
            statusFilter === "delivered"
              ? "border-emerald-300 bg-emerald-50/60"
              : "border-slate-200/80 bg-white hover:border-emerald-200 hover:bg-emerald-50/20",
          )}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Đơn thành công</span>
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
          </span>
          <span className="mt-3 block text-[24px] font-semibold leading-none tracking-tight tabular-nums text-emerald-700">
            <AnimatedValue value={periodStats.delivered.toLocaleString("vi-VN")} />
          </span>
          <span className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Giao hàng thành công</span>
          </span>
        </button>
      </section>

      <section aria-label="Phân tích đơn hàng" className="grid grid-cols-1 gap-3 xl:grid-cols-[1.35fr_1fr]">
        <article className="min-w-0 overflow-hidden rounded-xs border border-slate-200/80 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-medium text-slate-900">Xu hướng đơn hàng &amp; doanh thu</h2>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><i className="size-2 rounded-full bg-[#243B53]" />Đơn hàng</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><i className="size-2 rounded-full bg-[#627D98]" />Doanh thu</span>
              <select aria-label="Khoảng thời gian biểu đồ đơn hàng" value={analyticsDays} onChange={(event) => setAnalyticsDays(event.target.value as typeof analyticsDays)} className="h-7 rounded-xs border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#243B53]">
                <option value="7">7 ngày gần nhất</option><option value="30">30 ngày gần nhất</option><option value="90">90 ngày gần nhất</option>
              </select>
            </div>
          </div>
          <div className="h-[205px] px-2 py-3 sm:px-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={orderTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#F1F3F5" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={18} tick={{ fill: "#667085", fontSize: 10 }} />
                <YAxis yAxisId="orders" axisLine={false} tickLine={false} allowDecimals={false} width={34} tick={{ fill: "#667085", fontSize: 9 }} />
                <YAxis yAxisId="revenue" orientation="right" axisLine={false} tickLine={false} width={42} tickFormatter={(value) => value >= 1000000 ? `${Math.round(value / 1000000)}tr` : `${Math.round(value / 1000)}k`} tick={{ fill: "#667085", fontSize: 9 }} />
                <Tooltip labelClassName="text-slate-700" formatter={(value, name) => [name === "revenue" ? `${Number(value).toLocaleString("vi-VN")} ₫` : `${Number(value).toLocaleString("vi-VN")} đơn`, name === "revenue" ? "Doanh thu" : "Đơn hàng"]} />
                <Line yAxisId="orders" type="monotone" dataKey="orders" name="orders" stroke="#243B53" strokeWidth={2.5} dot={{ r: 2, fill: "white", stroke: "#243B53", strokeWidth: 1.5 }} activeDot={{ r: 4, fill: "#243B53", stroke: "white", strokeWidth: 2 }} />
                <Line yAxisId="revenue" type="monotone" dataKey="revenue" name="revenue" stroke="#627D98" strokeWidth={2} dot={{ r: 2, fill: "white", stroke: "#627D98", strokeWidth: 1.5 }} activeDot={{ r: 4, fill: "#627D98", stroke: "white", strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="min-w-0 overflow-hidden rounded-xs border border-slate-200/80 bg-white">
          <div className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold text-slate-900">Phân bổ đơn hàng theo trạng thái</h2></div>
          {orderStageTotal > 0 ? <div className="grid min-h-[246px] grid-cols-[minmax(190px,0.95fr)_1.05fr] items-center gap-3 p-3 sm:gap-5 sm:p-4">
            <div className="relative mx-auto h-[218px] w-full max-w-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={visibleOrderStages} dataKey="count" nameKey="status" innerRadius="61%" outerRadius="91%" paddingAngle={2} stroke="white" strokeWidth={2}>{visibleOrderStages.map((entry) => <Cell key={entry.status} fill={orderStageColors[entry.status]} />)}</Pie><Tooltip formatter={(value, name) => [`${Number(value).toLocaleString("vi-VN")} đơn`, orderStageLabels[String(name)] ?? String(name)]} /></PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="text-xl font-semibold tabular-nums text-slate-900">{orderStageTotal.toLocaleString("vi-VN")}</strong><span className="text-[10px] text-slate-500">đơn hàng</span></div>
            </div>
            <div className="space-y-4">
              {visibleOrderStages.map((item) => {
                const share = item.count / orderStageTotal * 100;
                return <div key={item.status} className="min-w-0">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-slate-700"><i className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: orderStageColors[item.status] }} /><span className="truncate font-medium">{orderStageLabels[item.status]}</span></span>
                    <span className="shrink-0 tabular-nums"><strong className="font-semibold text-slate-800">{item.count.toLocaleString("vi-VN")}</strong><span className="ml-2 text-slate-500">{share.toFixed(1)}%</span></span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full transition-[width]" style={{ width: `${share}%`, backgroundColor: orderStageColors[item.status] }} /></div>
                </div>;
              })}
            </div>
          </div> : <div className="flex min-h-[246px] items-center justify-center text-sm text-slate-500">Chưa có dữ liệu đơn hàng.</div>}
        </article>
      </section>

      {/* Controls Toolbar (Search, Date range, Filter, Sort) */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Search input & Date picker */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 max-w-xl">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Tìm kiếm theo mã đơn, tên khách hàng hoặc SĐT..."
              className="h-9 pl-8.5 rounded-xs border-slate-200 bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
            />
          </div>

          {/* Date Picker Button (Table-only date filter) */}
          <DateRangePicker
            dateRangeLabel={tableDateRangeLabel}
            setDateRangeLabel={setTableDateRangeLabel}
            customStartDate={tableCustomStartDate}
            setCustomStartDate={setTableCustomStartDate}
            customEndDate={tableCustomEndDate}
            setCustomEndDate={setTableCustomEndDate}
            setPage={setPage}
            displayDateLabel={tableDisplayDateLabel}
            align="start"
          />
        </div>

        {/* Right: Filter & Sort */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTempFilters(appliedFilters);
              setFilterModalOpen(true);
            }}
            className={cn(
              "h-9 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold hover:bg-slate-50 gap-1.5 shadow-2xs cursor-pointer",
              activeFilterCount > 0 ? "border-[#243B53] bg-[#EAF0F6] text-[#243B53]" : "text-slate-800",
            )}
          >
            <SlidersHorizontal className="size-3.5" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && (
              <span className="flex size-5 items-center justify-center rounded-full bg-[#243B53] text-[11px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>

          {/* Sort Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 gap-1.5 shadow-2xs"
              >
                <ArrowDownUp className="size-3.5 text-slate-500" />
                <span>Sắp xếp: {sortByLabel}</span>
                <ChevronDown className="size-3 text-slate-400" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 rounded-xs p-1 shadow-lg text-sm font-semibold text-slate-800">
              <DropdownMenuItem onClick={() => setSortByOption("newest")}>Mới nhất</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSortByOption("oldest")}>Cũ nhất</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSortByOption("highest")}>Giá cao nhất</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSortByOption("lowest")}>Giá thấp nhất</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Active Filter Chips */}
      {(activeFilterCount > 0 || statusFilter !== "all" || (tableDateRangeLabel !== "Toàn bộ thời gian" && tableDateRangeLabel !== "Tất cả thời gian")) && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xs border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs">
          <span className="font-semibold text-slate-500 mr-1 flex items-center gap-1">
            <SlidersHorizontal className="size-3 text-slate-400" />
            Đang lọc:
          </span>
          {statusFilter !== "all" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <span>Trạng thái: {
                statusFilter === "pending_payment" ? "Chờ thanh toán" :
                  statusFilter === "pending_warehouse" ? "Chờ xuất kho" :
                    statusFilter === "processing" ? "Đang xử lý" :
                      statusFilter === "shipping" ? "Đang giao" :
                        statusFilter === "delivered" ? "Đã giao" :
                          statusFilter === "cancelled" ? "Đã hủy" : "Trả hàng"
              }</span>
              <button
                type="button"
                onClick={() => { setStatusFilter("all"); setPage(1); }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
                title="Bỏ lọc trạng thái"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          {tableDateRangeLabel !== "Toàn bộ thời gian" && tableDateRangeLabel !== "Tất cả thời gian" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <Calendar className="size-3 text-slate-500" />
              <span>Thời gian: {tableDisplayDateLabel}</span>
              <button
                type="button"
                onClick={() => {
                  setTableDateRangeLabel("Toàn bộ thời gian");
                  setTableCustomStartDate("");
                  setTableCustomEndDate("");
                  setPage(1);
                }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
                title="Bỏ lọc thời gian"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          {appliedFilters.paymentMethod !== "all" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <span>PTTT: {
                appliedFilters.paymentMethod === "cod" ? "Tiền mặt (COD)" :
                  appliedFilters.paymentMethod === "vietqr" ? "Chuyển khoản (VietQR)" : "Thẻ quốc tế"
              }</span>
              <button
                type="button"
                onClick={() => { setAppliedFilters((p) => ({ ...p, paymentMethod: "all" })); setPage(1); }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          {appliedFilters.paymentStatus !== "all" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <span>Thanh toán: {
                appliedFilters.paymentStatus === "paid" ? "Đã thanh toán" :
                  appliedFilters.paymentStatus === "unpaid" ? "Chờ thanh toán / COD" :
                    appliedFilters.paymentStatus === "failed" ? "Thất bại / Hủy" : "Đã hoàn tiền"
              }</span>
              <button
                type="button"
                onClick={() => { setAppliedFilters((p) => ({ ...p, paymentStatus: "all" })); setPage(1); }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          {appliedFilters.fulfillmentStatus !== "all" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <span>Vận chuyển: {
                appliedFilters.fulfillmentStatus === "pending_warehouse" ? "Chờ xuất kho" :
                  appliedFilters.fulfillmentStatus === "shipping" ? "Đang giao" :
                    appliedFilters.fulfillmentStatus === "delivered" ? "Đã giao" :
                      appliedFilters.fulfillmentStatus === "cancelled" ? "Đã hủy" : "Đã hoàn"
              }</span>
              <button
                type="button"
                onClick={() => { setAppliedFilters((p) => ({ ...p, fulfillmentStatus: "all" })); setPage(1); }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          {appliedFilters.priceRange !== "all" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <span>Giá: {
                appliedFilters.priceRange === "under_500k" ? "< 500.000đ" :
                  appliedFilters.priceRange === "500k_1m" ? "500k – 1tr" :
                    appliedFilters.priceRange === "1m_2m" ? "1tr – 2tr" : "> 2.000.000đ"
              }</span>
              <button
                type="button"
                onClick={() => { setAppliedFilters((p) => ({ ...p, priceRange: "all" })); setPage(1); }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          {appliedFilters.city !== "all" && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-2xs">
              <span>Khu vực: {
                appliedFilters.city === "hanoi" ? "Hà Nội" :
                  appliedFilters.city === "hcm" ? "TP. Hồ Chí Minh" :
                    appliedFilters.city === "danang" ? "Đà Nẵng" : "Tỉnh thành khác"
              }</span>
              <button
                type="button"
                onClick={() => { setAppliedFilters((p) => ({ ...p, city: "all" })); setPage(1); }}
                className="hover:text-rose-600 cursor-pointer ml-0.5 text-slate-400"
              >
                <X className="size-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setAppliedFilters(DEFAULT_ADVANCED_FILTERS);
              setStatusFilter("all");
              setTableDateRangeLabel("Toàn bộ thời gian");
              setTableCustomStartDate("");
              setTableCustomEndDate("");
              setPage(1);
            }}
            className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer ml-1 inline-flex items-center gap-0.5"
          >
            <RotateCcw className="size-2.5" />
            <span>Xóa tất cả</span>
          </button>
        </div>
      )}

      {selectedOrderIds.size > 0 && (
        <div className="flex flex-col gap-3 rounded-xs border border-[#D6E0EA] bg-[#F2F6FA] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <span className="font-semibold text-[#243B53]">Đã chọn {selectedOrderIds.size} đơn</span>
            <span className="ml-2 text-slate-600">Có thể áp dụng thao tác trên các đơn đã chọn ở mọi trang.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canUpdateOrder && (
              <Button
                variant="outline"
                size="sm"
                disabled={bulkBusy || !selectedOrders.some((order) => order.status !== "cancelled" && !["paid", "refunded"].includes(order.payment_status))}
                onClick={() => setBulkConfirmAction("paid")}
                className="h-9 rounded-xs border-slate-300 bg-white px-3 text-sm font-semibold text-[#243B53] hover:bg-slate-50"
              >
                <Check className="mr-1.5 size-4" /> Xác nhận thanh toán
              </Button>
            )}
            {canUpdateOrder && (
              <Button
                variant="outline"
                size="sm"
                disabled={bulkBusy || !selectedOrders.some(isOrderReadyForWarehouse)}
                onClick={() => setBulkConfirmAction("warehouse")}
                className="h-9 rounded-xs border-orange-200 bg-white px-3 text-sm font-semibold text-orange-700 hover:bg-orange-50"
              >
                <Boxes className="mr-1.5 size-4" /> Xuất kho
              </Button>
            )}
            {canUpdateOrder && (
              <Button
                variant="outline"
                size="sm"
                disabled={bulkBusy || !selectedOrders.some(isOrderReadyToMarkDelivered)}
                onClick={() => setBulkConfirmAction("delivered")}
                className="h-9 rounded-xs border-emerald-200 bg-white px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                <Check className="mr-1.5 size-4" /> Giao thành công
              </Button>
            )}
            {canCancelOrder && (
              <Button
                variant="outline"
                size="sm"
                disabled={bulkBusy || !selectedOrders.some((order) => !isOrderCancellationBlocked(order))}
                onClick={() => setBulkConfirmAction("cancel")}
                className="h-9 rounded-xs border-rose-200 bg-white px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50"
              >
                <X className="mr-1.5 size-4" /> Hủy đơn
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={bulkBusy}
              onClick={() => setSelectedOrderIds(new Set())}
              className="h-9 rounded-xs px-3 text-sm font-semibold text-slate-600 hover:bg-white"
            >
              Bỏ chọn
            </Button>
          </div>
        </div>
      )}

      {/* 5. Orders Table */}
      <AnimatedPanel animationMode="page" transitionKey={statusFilter} className="admin-table-frame orders-table rounded-xs border border-slate-200 bg-white">
        <div className="orders-table-scroll hidden overflow-x-auto overflow-y-hidden md:block">
          <table className="admin-data-table w-full min-w-[1080px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-transparent text-sm font-medium text-slate-600">
              <tr>
                <th className="w-10 px-3.5 py-3">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả đơn trên trang này"
                    checked={pagedOrders.length > 0 && pagedOrders.every((order) => selectedOrderIds.has(order.id))}
                    ref={(element) => {
                      if (element) {
                        const selectedOnPage = pagedOrders.filter((order) => selectedOrderIds.has(order.id)).length;
                        element.indeterminate = selectedOnPage > 0 && selectedOnPage < pagedOrders.length;
                      }
                    }}
                    onChange={toggleSelectAll}
                    className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                  />
                </th>
                <th className="w-12 px-2 py-3 text-center font-medium">STT</th>
                <th className="px-3.5 py-3 font-medium">Mã đơn</th>
                <th className="px-3.5 py-3 font-medium">Khách hàng</th>
                <th className="px-3.5 py-3 font-medium">Sản phẩm</th>
                <th className="px-3.5 py-3 text-right font-medium">Tổng tiền</th>
                <th className="px-3.5 py-3 font-medium whitespace-nowrap">Phương thức thanh toán</th>
                <th className="px-3.5 py-3 font-medium">Thanh toán</th>
                <th className="px-3.5 py-3 font-medium">Xuất kho</th>
                <th className="px-3.5 py-3 font-medium">Giao hàng</th>
                <th className="px-3.5 py-3 font-medium">Ngày đặt</th>
                <th className="w-24 whitespace-nowrap px-3.5 py-3 text-right font-semibold text-slate-700">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedOrders.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-sm text-slate-400">
                    <ShoppingBag className="mx-auto size-8 text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-800 text-sm">Không tìm thấy đơn hàng</p>
                    <p className="text-sm font-medium text-slate-500 mt-0.5">
                      Thử thay đổi từ khóa tìm kiếm hoặc chọn bộ lọc trạng thái khác.
                    </p>
                  </td>
                </tr>
              ) : (
                pagedOrders.map((order, index) => {
                  const isSelected = selectedOrderIds.has(order.id);
                  const { dateFormatted, timeFormatted } = formatOrderDate(order.placed_at);
                  const stt = (page - 1) * pageSize + index + 1;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => handleOpenDetail(order)}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-slate-50/80",
                        isSelected && "bg-[#EAF0F6]",
                      )}
                    >
                      {/* Checkbox */}
                      <td className="px-3.5 py-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOrder(order.id)}
                          className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                        />
                      </td>

                      {/* STT */}
                      <td className="w-12 px-2 py-1 text-center font-medium tabular-nums text-slate-500 text-sm">
                        {stt}
                      </td>

                      {/* Order ID */}
                      <td className="px-3.5 py-1">
                        <span className="tabular-nums font-semibold text-slate-950 text-sm hover:text-[#243B53] inline-flex items-center gap-1 group">
                          <span>#{order.order_number}</span>
                          <ChevronRight className="size-3 text-slate-400 group-hover:text-[#243B53] group-hover:translate-x-0.5 transition-all" />
                        </span>
                      </td>

                      {/* Customer */}
                      <td className="px-3.5 py-1">
                        <div>
                          <p className="font-semibold text-slate-950 text-sm leading-tight">
                            {order.customer_name}
                          </p>
                          <p className="flex items-center gap-1 text-sm font-medium text-slate-500 mt-0.5">
                            <MapPin className="size-2.5 text-slate-400" />
                            <span>{order.customer_location || "Việt Nam"}</span>
                          </p>
                        </div>
                      </td>

                      {/* Items Thumbnails */}
                      <td className="px-3.5 py-1">
                        <div className="flex items-center gap-1.5">
                          {order.item_images.slice(0, 3).map((imgUrl, i) => (
                            <img
                              key={i}
                              src={imgUrl}
                              alt="Ảnh sản phẩm"
                              className="size-8 rounded-xs border border-slate-200 bg-slate-100 object-cover object-top shrink-0"
                            />
                          ))}
                          {order.extra_items > 0 && (
                            <span className="inline-flex size-7 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 shrink-0">
                              +{order.extra_items}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Total */}
                      <td className="px-3.5 py-2 text-right">
                        <div>
                          <p className="font-semibold text-slate-950 text-sm leading-tight">
                            {fmtVND(order.grand_total_vnd)}
                          </p>
                          <p className="text-sm font-medium text-slate-500 mt-0.5">
                            {order.items_count} sản phẩm
                          </p>
                        </div>
                      </td>

                      {/* Payment Method */}
                      <td className="px-3.5 py-2">
                        <PaymentMethodBadge method={order.payment_method} />
                      </td>

                      {/* Payment */}
                      <td className="px-3.5 py-2">
                        <PaymentStatusBadge status={order.payment_status} orderStatus={order.status} paymentMethod={order.payment_method} />
                      </td>

                      {/* Warehouse (Xuất kho) */}
                      <td className="px-3.5 py-2">
                        <WarehouseStatusBadge
                          fulfillmentStatus={order.fulfillment_status}
                          orderStatus={order.status}
                          hasInventoryDoc={Boolean(order.inventory_doc_code || order.inventory_doc_id)}
                        />
                      </td>

                      {/* Fulfillment (Giao hàng) */}
                      <td className="px-3.5 py-2">
                        <FulfillmentStatusBadge status={order.fulfillment_status} orderStatus={order.status} />
                      </td>

                      {/* Date */}
                      <td className="px-3.5 py-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 leading-tight">
                            {dateFormatted}
                          </p>
                          <p className="text-sm font-medium text-slate-500 mt-0.5 tabular-nums">
                            {timeFormatted}
                          </p>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="w-24 whitespace-nowrap px-3.5 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex size-8 items-center justify-center rounded-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                              aria-label={`Thao tác đơn hàng ${order.order_number}`}
                            >
                              <MoreHorizontal className="size-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44 rounded-xs p-1 shadow-lg text-sm font-semibold text-slate-800">
                            <DropdownMenuItem onClick={() => handleOpenDetail(order)}>
                              Xem chi tiết
                            </DropdownMenuItem>
                            {canUpdateOrder && <DropdownMenuItem
                              onClick={() => handleMarkPaid(order)}
                              disabled={order.status === "cancelled" || order.payment_status === "paid" || order.payment_status === "refunded"}
                            >
                              Xác nhận thanh toán
                            </DropdownMenuItem>}
                            <DropdownMenuItem onClick={() => handlePrintSlip(order)}>
                              In phiếu giao hàng
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {canCancelOrder && <DropdownMenuItem
                              onClick={() => handleCancelOrder(order)}
                              disabled={isOrderCancellationBlocked(order)}
                              title={isOrderCancellationBlocked(order)
                                ? "Không thể hủy đơn đã thanh toán, đã xuất kho hoặc đã giao hàng thành công"
                                : undefined}
                              className="text-rose-600 focus:text-rose-600 font-semibold"
                            >
                              Hủy đơn hàng
                            </DropdownMenuItem>}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-200 md:hidden">
          {pagedOrders.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              <ShoppingBag className="mx-auto mb-2 size-7 text-slate-300" />
              <p className="font-medium text-slate-800">Không tìm thấy đơn hàng</p>
              <p className="mt-1">Thử đổi từ khóa hoặc bộ lọc trạng thái.</p>
            </div>
          ) : pagedOrders.map((order) => {
            const { dateFormatted } = formatOrderDate(order.placed_at);
            const isSelected = selectedOrderIds.has(order.id);
            return (
              <div key={order.id} className="flex items-start gap-3 px-3 py-3.5 hover:bg-slate-50">
                <input
                  type="checkbox"
                  aria-label={`Chọn đơn hàng ${order.order_number}`}
                  checked={isSelected}
                  onChange={() => toggleSelectOrder(order.id)}
                  className="mt-1 size-4 shrink-0 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                />
                <button type="button" onClick={() => handleOpenDetail(order)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold tabular-nums text-slate-950">#{order.order_number}</span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{fmtVND(order.grand_total_vnd)}</span>
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-800">{order.customer_name} <span className="text-slate-500">· {order.items_count} sản phẩm · {dateFormatted}</span></p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <PaymentMethodBadge method={order.payment_method} />
                      <PaymentStatusBadge status={order.payment_status} orderStatus={order.status} paymentMethod={order.payment_method} />
                      <FulfillmentStatusBadge status={order.fulfillment_status} orderStatus={order.status} />
                    </div>
                  </div>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
                </button>
              </div>
            );
          })}
        </div>
      </AnimatedPanel>

      <AdminPagination
        count={filtered.length}
        page={page}
        pageSize={pageSize}
        noun="đơn hàng"
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />

      {/* ─── MODALS ─── */}

      <Dialog open={bulkConfirmAction !== null} onOpenChange={(open) => { if (!open && !bulkBusy) setBulkConfirmAction(null); }}>
        <DialogContent className="max-w-md rounded-xs bg-white p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-950 admin-section-title">
              {bulkConfirmAction === "paid"
                ? "Xác nhận thanh toán hàng loạt?"
                : bulkConfirmAction === "warehouse"
                  ? "Xuất kho các đơn đã chọn?"
                  : bulkConfirmAction === "delivered"
                    ? "Đánh dấu giao thành công?"
                    : "Hủy các đơn đã chọn?"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm leading-6 text-slate-600">
            <p>
              Thao tác trên <strong className="text-slate-900">{bulkEligibleOrders.length} / {selectedOrders.length}</strong> đơn đủ điều kiện.
              {selectedOrders.length > bulkEligibleOrders.length && ` ${selectedOrders.length - bulkEligibleOrders.length} đơn còn lại sẽ được bỏ qua do trạng thái hiện tại.`}
            </p>
            {bulkConfirmAction === "cancel" && (
              <p className="text-rose-700">Không thể hủy đơn đã thanh toán, đã xuất kho hoặc đã giao hàng.</p>
            )}
            {bulkConfirmAction === "warehouse" && (
              <p className="text-orange-700">Các đơn đủ điều kiện sẽ được chuyển sang trạng thái đang giao. Đơn chờ thanh toán, đã xuất kho hoặc đã hủy sẽ được bỏ qua.</p>
            )}
            {bulkConfirmAction === "delivered" && (
              <p className="text-emerald-700">Chỉ các đơn đang giao và đủ điều kiện sẽ được chuyển sang đã giao thành công. Đơn chưa xuất kho, đã hủy hoặc đã hoàn tiền sẽ được bỏ qua.</p>
            )}
          </div>
          <DialogFooter className="mt-2 gap-2 sm:justify-end">
            <Button variant="outline" disabled={bulkBusy} onClick={() => setBulkConfirmAction(null)} className="h-9 rounded-xs px-4">
              Quay lại
            </Button>
            <Button
              disabled={bulkBusy || bulkEligibleOrders.length === 0}
              onClick={() => void executeBulkAction()}
              className={cn(
                "h-9 rounded-xs px-4 text-white",
                bulkConfirmAction === "cancel"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : bulkConfirmAction === "warehouse"
                    ? "bg-orange-600 hover:bg-orange-700"
                    : bulkConfirmAction === "delivered"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-[#243B53] hover:bg-[#1B2E42]",
              )}
            >
              {bulkBusy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {bulkConfirmAction === "paid"
                ? "Xác nhận thanh toán"
                : bulkConfirmAction === "warehouse"
                  ? "Xác nhận xuất kho"
                  : bulkConfirmAction === "delivered"
                    ? "Xác nhận đã giao"
                    : "Xác nhận hủy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Order Modal */}
      <Dialog open={createOrderModalOpen} onOpenChange={setCreateOrderModalOpen}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-950 admin-section-title">Tạo đơn hàng mới</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateOrderSubmit} className="mt-4 space-y-4 text-sm">
            <div>
              <label className="font-semibold text-slate-700">Tên khách hàng *</label>
              <Input
                className="mt-1 h-9 text-sm font-semibold text-slate-900 rounded-xs border-slate-200"
                placeholder="VD: Nguyễn Văn A"
                value={newOrderForm.customer_name}
                onChange={(e) => setNewOrderForm((f) => ({ ...f, customer_name: e.target.value }))}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700">Số điện thoại</label>
                <Input
                  className="mt-1 h-9 text-sm font-semibold text-slate-900 rounded-xs border-slate-200"
                  placeholder="VD: 0912345678"
                  value={newOrderForm.phone}
                  onChange={(e) => setNewOrderForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Tỉnh / Thành phố</label>
                <Input
                  className="mt-1 h-9 text-sm font-semibold text-slate-900 rounded-xs border-slate-200"
                  placeholder="VD: Hà Nội, TP.HCM..."
                  value={newOrderForm.city}
                  onChange={(e) => setNewOrderForm((f) => ({ ...f, city: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700">Sản phẩm chính</label>
              <Input
                className="mt-1 h-9 text-sm font-semibold text-slate-900 rounded-xs border-slate-200"
                value={newOrderForm.product_name}
                onChange={(e) => setNewOrderForm((f) => ({ ...f, product_name: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700">Số lượng</label>
                <Input
                  type="number"
                  min={1}
                  className="mt-1 h-9 text-sm font-semibold text-slate-900 rounded-xs border-slate-200"
                  value={newOrderForm.items_count}
                  onChange={(e) => setNewOrderForm((f) => ({ ...f, items_count: Number(e.target.value) || 1 }))}
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Tổng tiền (VNĐ)</label>
                <Input
                  type="number"
                  step={10000}
                  className="mt-1 h-9 tabular-nums text-sm font-semibold text-slate-900 rounded-xs border-slate-200"
                  value={newOrderForm.grand_total_vnd}
                  onChange={(e) => setNewOrderForm((f) => ({ ...f, grand_total_vnd: Number(e.target.value) || 0 }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700">Hình thức thanh toán</label>
                <select
                  className="mt-1 flex h-9 w-full rounded-xs border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#243B53]"
                  value={newOrderForm.payment_method}
                  onChange={(e) => {
                    const method = e.target.value;
                    setNewOrderForm((f) => ({
                      ...f,
                      payment_method: method,
                      payment_status: method === "cod" ? "pending" : f.payment_status,
                    }));
                  }}
                >
                  <option value="vietqr">VietQR (Chuyển khoản)</option>
                  <option value="cod">COD (Thu hộ tiền mặt)</option>
                  <option value="card">Thẻ tín dụng / Quốc tế</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Trạng thái thanh toán</label>
                <select
                  className="mt-1 flex h-9 w-full rounded-xs border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#243B53]"
                  value={newOrderForm.payment_status}
                  onChange={(e) => setNewOrderForm((f) => ({ ...f, payment_status: e.target.value }))}
                  disabled={newOrderForm.payment_method === "cod"}
                >
                  {newOrderForm.payment_method === "cod" ? (
                    <option value="pending">Chờ thu COD (khi giao hàng)</option>
                  ) : (
                    <>
                      <option value="paid">Paid (Đã thanh toán)</option>
                      <option value="pending">Pending (Chờ thanh toán)</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <DialogFooter className="mt-6 sm:justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOrderModalOpen(false)} className="h-9 px-4 text-sm font-semibold rounded-xs">
                Hủy
              </Button>
              <Button type="submit" className="h-9 px-4 text-sm font-semibold rounded-xs bg-[#243B53] text-white hover:bg-[#1B2E42]">
                Tạo đơn hàng
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Filter Options Modal */}
      <Dialog open={filterModalOpen} onOpenChange={setFilterModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
          <DialogHeader className="pb-3 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-xs bg-[#243B53]/10 text-[#243B53]">
                  <SlidersHorizontal className="size-4" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-900">Bộ lọc nâng cao</DialogTitle>
                  <p className="text-xs text-slate-500 font-normal mt-0.5">Lọc danh sách đơn hàng theo nhiều tiêu chí kết hợp</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTempFilters(DEFAULT_ADVANCED_FILTERS)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors cursor-pointer mr-6"
                title="Đặt lại các tiêu chí về mặc định"
              >
                <RotateCcw className="size-3" />
                <span>Đặt lại</span>
              </button>
            </div>
          </DialogHeader>

          <div className="mt-4 space-y-4.5 text-sm">
            {/* 1. Payment Method */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                <CreditCard className="size-3.5 text-[#243B53]" />
                <span>Phương thức thanh toán</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Tất cả" },
                  { id: "cod", label: "Tiền mặt (COD)" },
                  { id: "vietqr", label: "Chuyển khoản (VietQR)" },
                  { id: "card", label: "Thẻ quốc tế" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTempFilters((p) => ({ ...p, paymentMethod: item.id }))}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xs border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      tempFilters.paymentMethod === item.id
                        ? "border-[#243B53] bg-[#243B53] text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    {tempFilters.paymentMethod === item.id && <Check className="size-3 stroke-[2.5]" />}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Payment Status */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                <CircleDollarSign className="size-3.5 text-[#243B53]" />
                <span>Trạng thái thanh toán</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Tất cả" },
                  { id: "paid", label: "Đã thanh toán" },
                  { id: "unpaid", label: "Chờ thanh toán / COD" },
                  { id: "failed", label: "Thất bại / Hủy" },
                  { id: "refunded", label: "Đã hoàn tiền" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTempFilters((p) => ({ ...p, paymentStatus: item.id }))}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xs border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      tempFilters.paymentStatus === item.id
                        ? "border-[#243B53] bg-[#243B53] text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    {tempFilters.paymentStatus === item.id && <Check className="size-3 stroke-[2.5]" />}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Fulfillment Status */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                <Truck className="size-3.5 text-[#243B53]" />
                <span>Kho & Vận chuyển</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Tất cả" },
                  { id: "pending_warehouse", label: "Chờ xuất kho" },
                  { id: "shipping", label: "Đang giao hàng" },
                  { id: "delivered", label: "Đã giao hàng" },
                  { id: "cancelled", label: "Đã hủy" },
                  { id: "returned", label: "Đã hoàn hàng" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTempFilters((p) => ({ ...p, fulfillmentStatus: item.id }))}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xs border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      tempFilters.fulfillmentStatus === item.id
                        ? "border-[#243B53] bg-[#243B53] text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    {tempFilters.fulfillmentStatus === item.id && <Check className="size-3 stroke-[2.5]" />}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Price Range */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                <Banknote className="size-3.5 text-[#243B53]" />
                <span>Khoảng giá trị đơn (VNĐ)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Tất cả mức giá" },
                  { id: "under_500k", label: "Dưới 500.000đ" },
                  { id: "500k_1m", label: "500k – 1.000.000đ" },
                  { id: "1m_2m", label: "1.000.000đ – 2.000.000đ" },
                  { id: "above_2m", label: "Trên 2.000.000đ" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTempFilters((p) => ({ ...p, priceRange: item.id }))}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xs border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      tempFilters.priceRange === item.id
                        ? "border-[#243B53] bg-[#243B53] text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    {tempFilters.priceRange === item.id && <Check className="size-3 stroke-[2.5]" />}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 5. Delivery City */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                <MapPin className="size-3.5 text-[#243B53]" />
                <span>Khu vực giao hàng</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Toàn quốc" },
                  { id: "hanoi", label: "Hà Nội" },
                  { id: "hcm", label: "TP. Hồ Chí Minh" },
                  { id: "danang", label: "Đà Nẵng" },
                  { id: "other", label: "Tỉnh thành khác" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTempFilters((p) => ({ ...p, city: item.id }))}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xs border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      tempFilters.city === item.id
                        ? "border-[#243B53] bg-[#243B53] text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    {tempFilters.city === item.id && <Check className="size-3 stroke-[2.5]" />}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between sm:justify-between w-full">
            <div className="text-xs text-slate-500 font-medium">
              {tempActiveCount > 0 ? (
                <span>Đang chọn <strong className="text-slate-800">{tempActiveCount}</strong> tiêu chí</span>
              ) : (
                <span>Chưa chọn tiêu chí lọc nào</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFilterModalOpen(false)}
                className="h-9 px-4 rounded-xs text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setAppliedFilters(tempFilters);
                  setPage(1);
                  setFilterModalOpen(false);
                }}
                className="h-9 px-4 rounded-xs text-xs font-semibold bg-[#243B53] text-white hover:bg-[#1B2E42] shadow-2xs gap-1.5 cursor-pointer"
              >
                <Check className="size-3.5" />
                <span>Áp dụng ({previewMatchCount} đơn)</span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Packing Slip Print Modal */}
      {printSlipDetail && (
        <PackingSlipModal detail={printSlipDetail} onClose={() => setPrintSlipDetail(null)} />
      )}
    </div>
  );
}


