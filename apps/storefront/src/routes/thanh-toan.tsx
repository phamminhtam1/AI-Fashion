import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ShieldCheck,
  MapPin,
  HeartHandshake,
  Gift,
  Clock,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Landmark,
  Loader2,
  Lock,
  Package,
  RotateCcw,
  ShoppingBag,
  Truck,
  Wallet,
} from "lucide-react";
import { formatVND, products } from "@/lib/products";
import { useStore, getCartItemImage, getCartItemUnitPrice } from "@/lib/store";
import {
  checkPaymentStatus,
  fetchBankInfo,
  storeApi,
  type BankInfo,
  type StoreOrderDetail,
  type StoreRewards,
} from "@/lib/api";
import { toast } from "sonner";
import { VIETNAM_PROVINCES, getDistrictsByProvince } from "@/lib/vietnam-address";
import { fireCheckoutCelebration } from "@/lib/celebrate";

export const Route = createFileRoute("/thanh-toan")({
  validateSearch: (s: Record<string, unknown>): { orderId?: string; buyNow?: boolean } => {
    const res: { orderId?: string; buyNow?: boolean } = {};
    const oId = s["orderId"];
    if (typeof oId === "string" && oId.length > 0) res.orderId = oId;
    if (s["buyNow"] === true || s["buyNow"] === "true" || s["buyNow"] === 1 || s["buyNow"] === "1") {
      res.buyNow = true;
    }
    return res;
  },
  head: () => ({
    meta: [
      { title: "Thanh toán — ÉLANE" },
      { name: "description", content: "Hoàn tất đơn hàng ÉLANE của bạn an toàn và nhanh chóng." },
      { property: "og:title", content: "Thanh toán — ÉLANE" },
      { property: "og:description", content: "Hoàn tất đơn hàng ÉLANE của bạn." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

/* ================================================================== */
/* Types & constants                                                   */
/* ================================================================== */

type AwaitingBank = {
  orderId: string;
  orderNumber: string;
  grandTotalVnd: number;
  createdAt?: number;
};

type Success = {
  orderId?: string;
  orderNumber: string;
  paymentMethod: "cod" | "bank";
};

const ORDER_EXPIRE_SECONDS = 15 * 60;
const AWAITING_KEY = "elane_awaiting_bank_order";

function formatCountdown(seconds: number): string {
  if (seconds <= 0) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

/* ================================================================== */
/* Design primitives                                                   */
/* ================================================================== */

const eyebrow = "text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground";
const fieldBase =
  "w-full border border-border bg-background px-4 text-[15px] outline-none transition-colors focus:border-foreground";
const floatLabel =
  "pointer-events-none absolute left-4 top-[17px] origin-left text-[15px] text-muted-foreground transition-all duration-150 " +
  "peer-focus:top-2 peer-focus:text-[11px] peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:text-[11px]";
const primaryBtn =
  "flex h-14 w-full items-center justify-center gap-3 bg-foreground px-6 text-[12px] font-medium uppercase tracking-[0.22em] text-background transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-not-allowed disabled:opacity-50";
const ghostBtn =
  "flex h-14 w-full items-center justify-center gap-3 border border-foreground px-6 text-[12px] font-medium uppercase tracking-[0.22em] transition-colors hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

function FloatField({
  label,
  name,
  required,
  type = "text",
  defaultValue,
  autoComplete,
  inputMode,
}: {
  label: string;
  name: string;
  required?: boolean;
  type?: string;
  defaultValue?: string;
  autoComplete?: string;
  inputMode?: "text" | "tel" | "email" | "numeric";
}) {
  const id = `f-${name}`;
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        inputMode={inputMode}
        placeholder=" "
        className={`peer h-14 pb-1 pt-5 ${fieldBase}`}
      />
      <label htmlFor={id} className={floatLabel}>
        {label}
        {required ? " *" : ""}
      </label>
    </div>
  );
}

function FloatTextarea({ label, name }: { label: string; name: string }) {
  const id = `f-${name}`;
  return (
    <div className="relative">
      <textarea id={id} name={name} rows={2} placeholder=" " className={`peer resize-none pb-3 pt-7 ${fieldBase}`} />
      <label htmlFor={id} className={floatLabel}>
        {label}
      </label>
    </div>
  );
}

function SelectField({
  label,
  name,
  value,
  onChange,
  disabled,
  children,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const id = `f-${name}`;
  return (
    <div className="relative">
      <label htmlFor={id} className="pointer-events-none absolute left-4 top-2 z-10 text-[11px] text-muted-foreground">
        {label} *
      </label>
      <select
        id={id}
        name={name}
        required
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`h-14 appearance-none pb-1 pt-5 pr-10 ${fieldBase} disabled:cursor-not-allowed disabled:bg-secondary/40 disabled:text-muted-foreground`}
      >
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

function Section({ no, title, children }: { no: string; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border pt-8">
      <p className={eyebrow}>{no}</p>
      <h2 className="mb-6 mt-2 font-serif text-[26px] leading-tight tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Crumbs({ current }: { current: 1 | 2 }) {
  const items = ["Giỏ hàng", "Thanh toán", "Hoàn tất"];
  return (
    <nav aria-label="Các bước đặt hàng" className="flex w-full items-center gap-2 sm:w-auto sm:gap-4">
      {items.map((label, i) => {
        const isDone = i < current || (i === 2 && current === 2);
        const isCurrent = i === current && !(i === 2 && current === 2);

        const content = (
          <span className="inline-flex shrink-0 items-center gap-1.5 sm:gap-3">
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums transition-all duration-300 sm:size-10 sm:text-sm ${
                isCurrent
                  ? "checkout-step-active bg-[#111111] text-white shadow-sm ring-2 ring-[#111111]/15 ring-offset-2"
                  : isDone
                    ? "bg-[#111111] text-white shadow-xs"
                    : "border border-[#d4d4d4] bg-white text-[#767676]"
              }`}
            >
              {isDone ? (
                <Check aria-hidden="true" className="checkout-check-pop size-3.5 sm:size-[18px]" strokeWidth={2.2} />
              ) : (
                String(i + 1).padStart(2, "0")
              )}
            </span>
            <span
              aria-current={isCurrent ? "step" : undefined}
              className={`whitespace-nowrap text-xs tracking-tight transition-colors duration-200 sm:text-[15px] ${
                isCurrent
                  ? "font-semibold text-[#111111]"
                  : isDone
                    ? "font-medium text-[#111111] group-hover:opacity-70"
                    : "font-normal text-[#767676]"
              }`}
            >
              {label}
            </span>
          </span>
        );

        return (
          <span key={label} className={i < items.length - 1 ? "flex min-w-0 flex-1 items-center gap-2 sm:flex-none sm:gap-4" : "flex shrink-0 items-center"}>
            {i === 0 && isDone ? (
              <Link to="/gio-hang" className="group shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-4">
                {content}
              </Link>
            ) : (
              content
            )}

            {i < items.length - 1 && (
              <span
                aria-hidden="true"
                className="relative h-[2px] min-w-4 flex-1 overflow-hidden rounded-full bg-[#e5e5e5] sm:w-20 sm:flex-none"
              >
                {i < current ? (
                  <>
                    <span className="checkout-line-fill absolute inset-0 rounded-full bg-[#111111]" />
                    <span className="checkout-line-shimmer absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-white/75 to-transparent" />
                  </>
                ) : i === current ? (
                  <>
                    <span className="absolute inset-y-0 left-0 w-3/5 rounded-full bg-gradient-to-r from-[#111111]/55 to-transparent" />
                    <span className="checkout-line-shimmer absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#111111]/60 to-transparent" />
                  </>
                ) : null}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** Lines of an already-placed order (QR screen + success screen). */
function OrderLines({ order }: { order: StoreOrderDetail }) {
  return (
    <ul className="divide-y divide-border/70">
      {order.items.map((item) => (
        <li key={item.id} className="flex gap-4 py-5 first:pt-0">
          <div className="relative shrink-0">
            {item.image_url ? (
              <img src={item.image_url} alt={item.product_name} className="h-24 w-[72px] bg-secondary object-cover" />
            ) : (
              <div className="grid h-24 w-[72px] place-items-center bg-secondary text-muted-foreground" aria-hidden="true">
                <Package className="size-5" strokeWidth={1.3} />
              </div>
            )}
            <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-foreground text-[11px] text-background">
              {item.qty}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div>
              <h3 className="line-clamp-2 text-sm font-medium leading-snug">{item.product_name}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {[item.color_label, item.size_label ? `Size ${item.size_label}` : null].filter(Boolean).join(" · ")}
              </p>
            </div>
            <p className="text-sm tabular-nums">{formatVND(item.line_total_vnd)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function OrderTotals({ order, total }: { order: StoreOrderDetail | null; total?: number }) {
  const grand = total ?? order?.grand_total_vnd;
  return (
    <dl className="space-y-3 border-t border-border pt-5 text-sm">
      {order && (
        <>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Tạm tính</dt>
            <dd className="tabular-nums">{formatVND(order.subtotal_vnd)}</dd>
          </div>
          {order.discount_vnd > 0 && (
            <div className="flex justify-between gap-4 text-emerald-700 dark:text-emerald-400">
              <dt>Giảm giá{order.discount_code ? ` · ${order.discount_code}` : ""}</dt>
              <dd className="tabular-nums">−{formatVND(order.discount_vnd)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Vận chuyển</dt>
            <dd className="tabular-nums">{order.shipping_vnd === 0 ? "Miễn phí" : formatVND(order.shipping_vnd)}</dd>
          </div>
        </>
      )}
      {grand !== undefined && (
        <div className="flex items-baseline justify-between gap-4 border-t border-border pt-4">
          <dt className="text-sm">Tổng cộng</dt>
          <dd className="font-serif text-3xl tabular-nums tracking-tight">{formatVND(grand)}</dd>
        </div>
      )}
    </dl>
  );
}

function AddressBlock({ order }: { order: StoreOrderDetail }) {
  if (!order.recipient) return null;
  const addr =
    order.shipping_address?.full_address ||
    [order.shipping_address?.address_line, order.shipping_address?.district, order.shipping_address?.city]
      .filter(Boolean)
      .join(", ");
  return (
    <div className="border-t border-border pt-5 text-sm leading-relaxed">
      <p className={eyebrow}>Giao đến</p>
      <p className="mt-3 font-medium">
        {order.recipient.full_name || order.recipient.recipient_name}
        {order.recipient.phone && <span className="font-normal text-muted-foreground"> · {order.recipient.phone}</span>}
      </p>
      <p className="mt-1 text-muted-foreground">{addr || "Địa chỉ chưa có sẵn."}</p>
    </div>
  );
}

function CenterNote({ children, loading }: { children: React.ReactNode; loading?: boolean }) {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div className="space-y-4">
        {loading && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-hidden="true" />}
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Success                                                             */
/* ================================================================== */

function SuccessScreen({ done }: { done: Success }) {
  const { storeSettings } = useStore();
  const { refreshOrders } = useStore();
  const [order, setOrder] = useState<StoreOrderDetail | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void refreshOrders();
    try {
      fireCheckoutCelebration();
    } catch { }
  }, [refreshOrders]);

  useEffect(() => {
    if (!done.orderId) return;
    let active = true;
    void storeApi
      .order(done.orderId)
      .then((data) => {
        if (active) setOrder(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [done.orderId]);

  const handleCopyOrderNumber = () => {
    void navigator.clipboard.writeText(done.orderNumber).then(
      () => {
        setCopied(true);
        toast.success("Đã sao chép mã đơn hàng");
        setTimeout(() => setCopied(false), 2000);
      },
      () => toast.error("Không thể sao chép"),
    );
  };

  return (
    <main className="min-h-screen bg-[#ffffff] px-4 py-10 text-[#171717] sm:px-6 sm:py-14 lg:px-8">
      <div className="mx-auto max-w-[1280px]">
        {/* Thank-you header */}
        <header className="relative mb-9 border-b border-[#e5e5e5] pb-9 sm:mb-12 sm:pb-12">
          <div className="flex flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#e0e0e0] bg-[#f5f5f5] px-3.5 py-2 text-xs font-medium text-[#333333]">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                Đặt hàng thành công
              </div>
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#666666] sm:text-xs">
                ÉLANE · Một chút yêu thương dành cho bạn
              </p>
              <h1 className="font-serif text-4xl leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
                Cảm ơn bạn đã chọn
                <span className="mt-1 block italic text-[#111111]">ÉLANE.</span>
              </h1>
              <p className="mt-5 max-w-lg text-sm leading-7 text-[#666666] sm:text-base">
                Những thiết kế bạn yêu thích đã được ghi nhận trong đơn hàng.
                Cảm ơn bạn đã để ÉLANE đồng hành cùng phong cách của mình.
              </p>
            </div>

            <div aria-hidden="true" className="relative hidden h-44 w-44 shrink-0 items-center justify-center sm:flex lg:mr-8 lg:h-52 lg:w-52">
              <div className="absolute inset-0 rounded-full border border-[#e5e5e5]" />
              <div className="absolute inset-4 rounded-full bg-[#f0f0f0]" />
              <div className="absolute inset-8 rounded-full border border-white/80" />
              <Gift className="relative h-14 w-14 -rotate-6 stroke-[1.1] text-[#111111] lg:h-16 lg:w-16" />
              <span className="absolute bottom-5 right-3 flex h-11 w-11 items-center justify-center rounded-full border-[5px] border-[#ffffff] bg-[#111111] text-white">
                <Check className="h-4 w-4" />
              </span>
            </div>
          </div>
        </header>

        <div className="grid items-start gap-6 lg:grid-cols-3 lg:gap-8">
          {/* Order contents and delivery */}
          <div className="space-y-6 lg:col-span-2">
            <section aria-labelledby="order-heading" className="overflow-hidden rounded-3xl border border-[#e5e5e5] bg-white shadow-[0_8px_32px_-20px_rgba(0,0,0,0.08)]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ededed] px-5 py-5 sm:px-7 sm:py-6">
                <div>
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#666666]">
                    Dành riêng cho bạn
                  </p>
                  <h2 id="order-heading" className="font-serif text-2xl">Đơn hàng của bạn</h2>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-[#f7f7f7] py-1 pl-4 pr-1">
                  <span className="text-xs font-semibold tracking-wide text-[#111111]">#{done.orderNumber}</span>
                  <button
                    type="button"
                    onClick={handleCopyOrderNumber}
                    title={copied ? "Đã sao chép" : "Sao chép mã đơn"}
                    aria-label={copied ? "Đã sao chép mã đơn hàng" : "Sao chép mã đơn hàng"}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#666666] transition-colors hover:bg-[#eeeeee] hover:text-[#111111] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
                  >
                    {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
                  </button>
                  <span role="status" aria-live="polite" className="sr-only">{copied ? "Đã sao chép mã đơn hàng" : ""}</span>
                </div>
              </div>

              {order?.items && order.items.length > 0 ? (
                <ul className="divide-y divide-[#ededed] px-5 sm:px-7">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-start gap-4 py-5 sm:items-center sm:gap-5 sm:py-6">
                      <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-[#f7f7f7] sm:h-28 sm:w-24">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.product_name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#666666]">
                            <Package aria-hidden="true" className="h-7 w-7 stroke-[1.3]" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
                        <div className="min-w-0">
                          <h3 className="break-words font-serif text-sm font-medium leading-6 sm:text-base">{item.product_name}</h3>
                          <p className="mt-1.5 text-xs leading-5 text-[#666666]">
                            {[item.color_label, item.size_label ? `Size ${item.size_label}` : null].filter(Boolean).join(" · ")}
                          </p>
                          <p className="mt-2 text-xs text-[#666666]">Số lượng: {item.qty}</p>
                        </div>
                        <p className="mt-3 shrink-0 text-sm font-semibold tabular-nums text-[#111111] sm:mt-0 sm:text-right">
                          {formatVND(item.line_total_vnd)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-6 text-sm leading-6 text-[#666666] sm:px-7">
                  Chi tiết sản phẩm chưa có sẵn. Bạn có thể xem lại trong mục đơn hàng.
                </p>
              )}

              {order?.recipient && (
                <div className="mx-5 mb-5 rounded-2xl bg-[#ffffff] p-4 sm:mx-7 sm:mb-7 sm:p-5">
                  <div className="flex items-start gap-3">
                    <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#666666]" />
                    <div className="min-w-0 text-sm">
                      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#666666]">Địa chỉ nhận hàng</h3>
                      <p className="break-words font-medium">
                        {order.recipient.full_name}
                        {order.recipient.phone && <span className="font-normal text-[#666666]"> · {order.recipient.phone}</span>}
                      </p>
                      <p className="mt-1.5 break-words leading-6 text-[#666666]">
                        {[order.shipping_address?.address_line, order.shipping_address?.district, order.shipping_address?.city].filter(Boolean).join(", ") || "Địa chỉ chưa có sẵn."}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section aria-labelledby="journey-heading" className="rounded-3xl border border-[#e5e5e5] bg-white px-5 py-6 sm:p-7">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                <h2 id="journey-heading" className="font-serif text-xl">Hành trình đơn hàng</h2>
                <span className="rounded-full bg-[#f5f5f5] px-3 py-1.5 text-[11px] font-medium text-[#333333]">Đã ghi nhận đơn</span>
              </div>
              <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 sm:gap-x-0">
                {[
                  { label: "Xác nhận", description: "Đơn đã được ghi nhận", complete: true },
                  { label: "Chuẩn bị", description: "Kiểm tra & đóng gói", complete: false },
                  { label: "Vận chuyển", description: "Chuyển đến bạn", complete: false },
                  { label: "Nhận hàng", description: "Hoàn tất giao nhận", complete: false },
                ].map((step, index) => (
                  <li key={step.label} aria-current={step.complete ? "step" : undefined} className="relative sm:pr-3">
                    {index < 3 && <div aria-hidden="true" className="absolute left-10 right-0 top-4 hidden h-px bg-[#e5e5e5] sm:block" />}
                    <span className={`relative mb-3 flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium ${step.complete ? "bg-[#111111] text-white ring-4 ring-[#eeeeee]" : "border border-[#e5e5e5] bg-white text-[#666666]"}`}>
                      {step.complete ? <Check aria-hidden="true" className="h-4 w-4" /> : <span aria-hidden="true">{index + 1}</span>}
                    </span>
                    <p className={`text-xs font-medium ${step.complete ? "text-[#111111]" : "text-[#666666]"}`}>{step.label}</p>
                    <p className="mt-1.5 text-[11px] leading-5 text-[#666666]">{step.description}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {/* Receipt and primary actions */}
          <aside aria-labelledby="receipt-heading" className="overflow-hidden rounded-3xl border border-[#e5e5e5] bg-white shadow-[0_8px_32px_-20px_rgba(0,0,0,0.08)] lg:sticky lg:top-[calc(var(--header-height,80px)+1.5rem)]">
            <div className="bg-[#f2f2f2] px-5 py-6 sm:px-7">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#666666]">Order confirmation</p>
              <h2 id="receipt-heading" className="font-serif text-2xl text-[#171717]">Một lựa chọn thật đẹp.</h2>
              <p className="mt-2 text-xs leading-6 text-[#666666]">ÉLANE trân quý sự tin tưởng của bạn.</p>
            </div>
            <div className="p-5 sm:p-7">
              <dl className="space-y-5 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-[#666666]">Mã đơn hàng</dt>
                  <dd className="break-all text-right font-medium">#{done.orderNumber}</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-[#666666]">Ngày đặt</dt>
                  <dd className="text-right text-xs leading-5">
                    {order?.placed_at
                      ? new Date(order.placed_at).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-[#666666]">Thanh toán</dt>
                  <dd className="text-right text-xs font-medium">
                    {done.paymentMethod === "bank" ? (
                      <span className="inline-flex items-center justify-end gap-1.5 text-[#333333]">
                        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />Đã thanh toán VietQR
                      </span>
                    ) : (
                      <span className="inline-flex items-center justify-end gap-1.5 text-[#555555]">
                        <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />COD khi nhận hàng
                      </span>
                    )}
                  </dd>
                </div>
                <div className="border-t border-dashed border-[#e5e5e5] pt-5">
                  <dt className="text-xs text-[#666666]">Tổng thanh toán</dt>
                  <dd className="mt-2 break-words text-3xl font-semibold tracking-tight tabular-nums text-[#111111]">
                    {order ? formatVND(order.grand_total_vnd) : "—"}
                  </dd>
                  <p className="mt-2 text-xs leading-5 text-[#666666]">
                    {done.paymentMethod === "bank" ? "Thanh toán của bạn đã được ghi nhận." : "Bạn sẽ thanh toán khi nhận được đơn hàng."}
                  </p>
                </div>
              </dl>

              <div className="mt-7 space-y-3">
                <Link
                  to="/tai-khoan"
                  search={{ tab: "orders" }}
                  className="group flex min-h-[52px] items-center justify-center gap-3 rounded-xl bg-[#111111] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#333333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
                >
                  Theo dõi đơn hàng
                  <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
                </Link>
                <Link
                  to="/"
                  className="flex min-h-[52px] items-center justify-center rounded-xl border border-[#e5e5e5] px-4 py-3 text-sm font-medium text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#f7f7f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
                >
                  Tiếp tục mua sắm
                </Link>
              </div>
              <p className="mt-5 text-center text-[11px] leading-5 text-[#666666]">Đơn hàng được gửi đi cùng sự chỉn chu của ÉLANE.</p>
            </div>
          </aside>
        </div>

        {/* Boutique service details */}
        <footer className="mt-9 border-t border-[#e5e5e5] pt-7 sm:mt-12 sm:pt-8">
          <div className="grid gap-6 sm:grid-cols-3 sm:gap-7">
            {[
              { Icon: Gift, title: "Gói ghém yêu thương", text: "Hộp quà và nơ lụa ÉLANE, chỉn chu trong từng chi tiết." },
              { Icon: ShieldCheck, title: `Đổi size trong ${storeSettings.returns.returnWindowDays} ngày`, text: "An tâm chọn thiết kế yêu thích, hỗ trợ đổi size theo chính sách." },
              { Icon: HeartHandshake, title: "Luôn sẵn sàng lắng nghe", text: "Đội ngũ ÉLANE đồng hành cùng bạn trong suốt quá trình mua sắm." },
            ].map(({ Icon, title, text }) => (
              <div key={title} className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eeeeee] text-[#111111]">
                  <Icon aria-hidden="true" className="h-4 w-4 stroke-[1.5]" />
                </span>
                <div>
                  <h2 className="text-xs font-semibold">{title}</h2>
                  <p className="pt-1 max-w-xs text-xs leading-4 text-[#666666]">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-9 text-center font-serif text-sm italic text-[#666666]">With love, ÉLANE.</p>
        </footer>
      </div>
    </main>
  );
}

/* ================================================================== */
/* Awaiting bank transfer (VietQR)                                     */
/* ================================================================== */

function AwaitingBankScreen({
  awaiting,
  bankInfo,
  onPaid,
  onCancelled,
}: {
  awaiting: AwaitingBank;
  bankInfo: BankInfo;
  onPaid: () => void;
  onCancelled: () => void;
}) {
  const { refreshOrders } = useStore();
  const [cancelling, setCancelling] = useState(false);
  const [checkingManual, setCheckingManual] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<StoreOrderDetail | null>(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(() => {
    if (awaiting.createdAt) {
      const elapsed = Math.floor((Date.now() - awaiting.createdAt) / 1000);
      return Math.max(0, ORDER_EXPIRE_SECONDS - elapsed);
    }
    return ORDER_EXPIRE_SECONDS;
  });
  const onPaidRef = useRef(onPaid);
  const onCancelledRef = useRef(onCancelled);
  onPaidRef.current = onPaid;
  onCancelledRef.current = onCancelled;

  useEffect(() => {
    if (timeLeft <= 0) return;
    const id = window.setInterval(() => setTimeLeft((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [timeLeft]);

  const handleCopy = (key: string, label: string, value: string) => {
    void navigator.clipboard.writeText(value).then(
      () => {
        setCopiedKey(key);
        toast.success(`Đã sao chép ${label}`);
        setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 2000);
      },
      () => toast.error("Không thể sao chép"),
    );
  };

  useEffect(() => {
    let active = true;
    storeApi
      .order(awaiting.orderId)
      .then((data) => {
        if (!active) return;
        setOrderDetail(data);
        if (data.placed_at) {
          const placed = new Date(data.placed_at).getTime();
          if (!Number.isNaN(placed)) {
            setTimeLeft(Math.max(0, ORDER_EXPIRE_SECONDS - Math.floor((Date.now() - placed) / 1000)));
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [awaiting.orderId]);

  const bankCode = bankInfo.bank_code || bankInfo.bank_name || "MSB";
  const holder = bankInfo.account_name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
  const q = new URLSearchParams({
    bank: bankCode,
    acc: bankInfo.account_number,
    amount: String(awaiting.grandTotalVnd),
    des: awaiting.orderNumber,
    template: "compact",
    showInfo: "true",
    holder,
  });
  const qr = `https://vietqr.app/img/?${q.toString()}`;

  useEffect(() => {
    let stopped = false;
    const checkNow = async () => {
      if (stopped) return;
      try {
        const st = await checkPaymentStatus(awaiting.orderId);
        if (stopped) return;
        if (st.is_paid) {
          stopped = true;
          toast.success("Thanh toán thành công! Hệ thống đang xử lý đơn hàng.");
          void refreshOrders();
          sessionStorage.removeItem(AWAITING_KEY);
          onPaidRef.current();
          return;
        }
        if (st.status === "cancelled" || st.payment_status === "failed") {
          stopped = true;
          toast.message("Đơn hàng đã bị hủy");
          sessionStorage.removeItem(AWAITING_KEY);
          onCancelledRef.current();
        }
      } catch {
        /* keep polling silently */
      }
    };
    void checkNow();
    const id = window.setInterval(() => void checkNow(), 1500);
    const handleFocus = () => {
      if (document.visibilityState === "visible") void checkNow();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      stopped = true;
      window.clearInterval(id);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [awaiting.orderId, refreshOrders]);

  const handleManualCheck = async () => {
    if (checkingManual) return;
    setCheckingManual(true);
    try {
      const st = await checkPaymentStatus(awaiting.orderId);
      if (st.is_paid) {
        toast.success("Thanh toán thành công! Đơn hàng đã được xác nhận.");
        void refreshOrders();
        sessionStorage.removeItem(AWAITING_KEY);
        onPaidRef.current();
      } else {
        toast.info("Hệ thống đang chờ ngân hàng đối soát. Vui lòng đợi 3 - 5 giây hoặc kiểm tra lại nội dung chuyển khoản.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Chưa kiểm tra được trạng thái");
    } finally {
      setCheckingManual(false);
    }
  };

  async function cancel() {
    if (!confirm("Bạn có chắc chắn muốn hủy đơn hàng này?")) return;
    if (cancelling) return;
    setCancelling(true);
    try {
      await storeApi.cancelOrder(awaiting.orderId);
      sessionStorage.removeItem(AWAITING_KEY);
      toast.success("Đã hủy đơn hàng");
      onCancelled();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không hủy được đơn");
    } finally {
      setCancelling(false);
    }
  }

  const row = (label: string, value: string, copyKey?: string, copyLabel?: string, copyValue?: string) => (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2 text-right font-medium tabular-nums">
        {value}
        {copyKey && (
          <button
            type="button"
            onClick={() => handleCopy(copyKey, copyLabel!, copyValue ?? value)}
            aria-label={copiedKey === copyKey ? `Đã sao chép ${copyLabel}` : `Sao chép ${copyLabel}`}
            className="grid size-8 place-items-center text-muted-foreground transition-colors hover:text-foreground"
          >
            {copiedKey === copyKey ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          </button>
        )}
      </dd>
    </div>
  );

  const expired = timeLeft <= 0;
  const pct = Math.max(0, Math.min(100, (timeLeft / ORDER_EXPIRE_SECONDS) * 100));

  return (
    <div className="grid lg:grid-cols-[1.1fr_1fr]">
      <main className="px-4 py-10 sm:px-8 lg:py-16">
        <div className="mx-auto w-full max-w-[460px] lg:ml-auto lg:mr-14">
          <p className={eyebrow}>Bước cuối cùng</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight tracking-tight">Quét mã để thanh toán</h1>
          <p aria-label="Số tiền thanh toán" className="mt-3 font-serif text-3xl tabular-nums">
            {formatVND(awaiting.grandTotalVnd)}
          </p>

          <div className="mt-8 border border-border p-5">
            {qrFailed ? (
              <p role="alert" className="py-10 text-center text-sm text-muted-foreground">
                Chưa tải được mã QR. Vui lòng dùng thông tin chuyển khoản bên dưới.
              </p>
            ) : (
              <img
                src={qr}
                alt={`Mã thanh toán VietQR cho đơn ${awaiting.orderNumber}`}
                width={320}
                height={320}
                loading="eager"
                onError={() => setQrFailed(true)}
                className={`mx-auto aspect-square w-full max-w-[320px] bg-white object-contain transition-opacity ${expired ? "opacity-30" : ""}`}
              />
            )}
            <div className="mt-5 flex items-center justify-between gap-3 text-xs">
              <span role="status" className="flex items-center gap-2 text-muted-foreground">
                {!expired && <span className="size-1.5 animate-pulse rounded-full bg-foreground motion-reduce:animate-none" aria-hidden="true" />}
                {expired ? "Đã hết thời gian thanh toán" : "Đang chờ thanh toán"}
              </span>
              <span role="timer" className={`tabular-nums ${timeLeft > 0 && timeLeft <= 180 ? "text-destructive" : ""}`}>
                {formatCountdown(timeLeft)}
              </span>
            </div>
            <div className="mt-3 h-px bg-border" aria-hidden="true">
              <div className="h-px bg-foreground transition-[width] duration-1000 ease-linear" style={{ width: `${pct}%` }} />
            </div>
            {!qrFailed && (
              <a
                href={qr}
                download={`VietQR-${awaiting.orderNumber}.png`}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex min-h-10 items-center gap-2 text-xs underline underline-offset-4 hover:text-muted-foreground"
              >
                <Download className="size-3.5" aria-hidden="true" /> Lưu / mở mã QR
              </a>
            )}
          </div>

          <ol className="mt-8 space-y-3 text-sm text-muted-foreground">
            {["Mở ứng dụng ngân hàng và chọn quét mã QR", "Kiểm tra số tiền và nội dung chuyển khoản", "Xác nhận — đơn hàng sẽ tự động cập nhật"].map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="font-serif text-foreground">0{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>

          <button type="button" onClick={() => void handleManualCheck()} disabled={checkingManual} className={`${primaryBtn} mt-8`}>
            {checkingManual && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {checkingManual ? "Đang kiểm tra…" : "Tôi đã chuyển khoản"}
          </button>

          <details className="group mt-6 border-y border-border" key={qrFailed ? "fb" : "nm"} open={qrFailed ? true : undefined}>
            <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[12px] font-medium uppercase tracking-[0.18em]">
              Chuyển khoản thủ công
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <dl className="divide-y divide-border/60 pb-2 text-sm">
              {row("Ngân hàng", bankInfo.bank_name || bankCode)}
              {row("Chủ tài khoản", bankInfo.account_name)}
              {row("Số tài khoản", bankInfo.account_number, "acc", "số tài khoản")}
              {row("Số tiền", formatVND(awaiting.grandTotalVnd), "amount", "số tiền", String(awaiting.grandTotalVnd))}
              {row("Nội dung", awaiting.orderNumber, "des", "nội dung chuyển khoản")}
            </dl>
            <p className="pb-4 text-xs text-muted-foreground">Chuyển đúng số tiền và nội dung để đơn hàng được xác nhận.</p>
          </details>

          <button
            type="button"
            disabled={cancelling}
            onClick={() => void cancel()}
            className="mt-6 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-50"
          >
            {cancelling ? "Đang hủy…" : "Hủy đơn hàng"}
          </button>
        </div>
      </main>

      <aside aria-label="Đơn hàng" className="border-t border-border bg-secondary/40 px-4 py-10 sm:px-8 lg:border-l lg:border-t-0 lg:py-16">
        <div className="mx-auto w-full max-w-[460px] lg:mx-0 lg:ml-14">
          <p className={eyebrow}>#{awaiting.orderNumber}</p>
          <h2 className="mb-7 mt-2 font-serif text-2xl">Đơn hàng của bạn</h2>
          {orderDetail ? (
            <>
              <OrderLines order={orderDetail} />
              <div className="mt-6">
                <OrderTotals order={orderDetail} total={awaiting.grandTotalVnd} />
              </div>
              <div className="mt-6">
                <AddressBlock order={orderDetail} />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground" role="status">
              Đang tải đơn hàng…
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* Checkout                                                            */
/* ================================================================== */

function Checkout() {
  const { cart, placeOrder, user, sessionReady, refreshOrders, setCartOpen, buyNowItem, storeSettings, storeSettingsReady, refreshStoreSettings } = useStore();
  const search = Route.useSearch();
  const nav = useNavigate();

  useEffect(() => {
    setCartOpen(false);
  }, [setCartOpen]);

  useEffect(() => {
    void refreshStoreSettings(true);
  }, [refreshStoreSettings]);

  const isBuyNowMode = Boolean(search.buyNow && buyNowItem);
  const checkoutItems = isBuyNowMode && buyNowItem ? [buyNowItem] : cart;
  const currentSubtotal = checkoutItems.reduce((acc, it) => {
    const p = products.find((x) => x.id === it.productId);
    return acc + getCartItemUnitPrice(it, p) * it.qty;
  }, 0);

  const [awaiting, setAwaiting] = useState<AwaitingBank | null>(null);
  const [success, setSuccess] = useState<Success | null>(null);
  const [pay, setPay] = useState<"cod" | "bank">("cod");
  const paymentOptions = [
    ...(storeSettings.payments.codEnabled
      ? [{ value: "cod" as const, label: "Thanh toán khi nhận hàng (COD)", description: "Thanh toán bằng tiền mặt khi nhận hàng tại địa chỉ của bạn.", Icon: Wallet }]
      : []),
    ...(storeSettings.payments.bankEnabled
      ? [{ value: "bank" as const, label: "Chuyển khoản ngân hàng (VietQR)", description: "Quét mã VietQR bằng ứng dụng ngân hàng ở bước tiếp theo. Đơn hàng được xác nhận tự động.", Icon: Landmark }]
      : []),
  ];
  const [bankInfo, setBankInfo] = useState<BankInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingOrder, setLoadingOrder] = useState<boolean>(Boolean(search.orderId));
  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<{ code: string; discount_vnd: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [rewardAccount, setRewardAccount] = useState<{ userId: string; data: StoreRewards } | null>(null);
  const [usePoints, setUsePoints] = useState(false);
  const [requestedPoints, setRequestedPoints] = useState<number | null>(null);
  const userId = user?.id;
  useEffect(() => {
    setUsePoints(false);
    setRequestedPoints(null);
    if (!userId) return;
    let active = true;
    void storeApi
      .rewards()
      .then((data) => {
        if (active) setRewardAccount({ userId, data });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);
  const [selectedCity, setSelectedCity] = useState<string>("");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("");
  useEffect(() => {
    const enabled = pay === "cod" ? storeSettings.payments.codEnabled : storeSettings.payments.bankEnabled;
    if (!enabled) {
      if (storeSettings.payments.codEnabled) setPay("cod");
      else if (storeSettings.payments.bankEnabled) setPay("bank");
    }
  }, [pay, storeSettings.payments.bankEnabled, storeSettings.payments.codEnabled]);

  const freeFrom = storeSettings.shipping.freeShippingFromVnd;
  const shipping = currentSubtotal >= freeFrom ? 0 : storeSettings.shipping.feeVnd;
  const rewards = rewardAccount && rewardAccount.userId === userId ? rewardAccount.data : null;
  const redeemable = rewards
    ? Math.max(0, Math.min(rewards.balance, Math.floor((currentSubtotal * rewards.rules.max_discount_percent) / (100 * rewards.rules.redeem_value_vnd))))
    : 0;
  const pointsToUse = usePoints && !applied ? Math.min(redeemable, requestedPoints ?? redeemable) : 0;
  const rewardDiscount = pointsToUse * (rewards?.rules.redeem_value_vnd ?? 0);
  const discount = applied?.discount_vnd ?? rewardDiscount;
  const grand = Math.max(0, currentSubtotal + shipping - discount);
  const availableDistricts = selectedCity ? getDistrictsByProvince(selectedCity) : [];

  async function applyCoupon() {
    setCouponError(null);
    const code = couponInput.trim();
    if (!code) {
      setCouponError("Nhập mã giảm giá");
      return;
    }
    setCouponBusy(true);
    try {
      const res = await storeApi.previewCoupon({ code, subtotal_vnd: currentSubtotal });
      setUsePoints(false);
      setApplied({ code: res.code, discount_vnd: res.discount_vnd });
      setCouponInput(res.code);
    } catch (err) {
      setApplied(null);
      setCouponError(err instanceof Error ? err.message : "Mã không hợp lệ");
    } finally {
      setCouponBusy(false);
    }
  }

  // Restore awaiting / finished order on reload
  useEffect(() => {
    if (search.orderId) {
      setLoadingOrder(true);
      checkPaymentStatus(search.orderId)
        .then((st) => {
          if (st.is_paid) {
            setSuccess({ orderId: st.id, orderNumber: st.order_number, paymentMethod: (st.payment_method as "bank" | "cod") || "bank" });
          } else if (st.payment_method === "bank" && st.status === "pending") {
            setAwaiting({ orderId: st.id, orderNumber: st.order_number, grandTotalVnd: st.grand_total_vnd, createdAt: Date.now() });
          } else if (st.status === "cancelled" || st.payment_status === "failed") {
            toast.error("Đơn hàng này đã bị hủy hoặc hết hạn thanh toán");
            try {
              sessionStorage.removeItem(AWAITING_KEY);
            } catch { }
            void nav({ to: "/", search: {}, replace: true });
          } else if (st.payment_method === "cod") {
            setSuccess({ orderId: st.id, orderNumber: st.order_number, paymentMethod: "cod" });
          }
        })
        .catch(() => toast.error("Không tìm thấy thông tin đơn hàng"))
        .finally(() => setLoadingOrder(false));
      return;
    }

    try {
      const saved = sessionStorage.getItem(AWAITING_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as AwaitingBank;
        if (parsed?.orderId) {
          if (!parsed.createdAt) parsed.createdAt = Date.now();
          setLoadingOrder(true);
          checkPaymentStatus(parsed.orderId)
            .then((st) => {
              if (st.is_paid) {
                sessionStorage.removeItem(AWAITING_KEY);
                setSuccess({ orderId: st.id, orderNumber: st.order_number, paymentMethod: "bank" });
                void nav({ to: "/thanh-toan", search: { orderId: st.id }, replace: true });
              } else if (st.status !== "cancelled" && st.payment_status !== "failed") {
                setAwaiting(parsed);
                void nav({ to: "/thanh-toan", search: { orderId: parsed.orderId }, replace: true });
              } else {
                sessionStorage.removeItem(AWAITING_KEY);
              }
            })
            .catch(() => {
              setAwaiting(parsed);
              void nav({ to: "/thanh-toan", search: { orderId: parsed.orderId }, replace: true });
            })
            .finally(() => setLoadingOrder(false));
        }
      }
    } catch {
      /* ignore parse error */
    }
  }, [search.orderId, nav]);

  useEffect(() => {
    if (!sessionReady) return;
    if (!user) {
      void nav({
        to: "/dang-nhap",
        search: { next: search.orderId ? `/thanh-toan?orderId=${search.orderId}` : isBuyNowMode ? "/thanh-toan?buyNow=true" : "/thanh-toan" },
      });
    }
  }, [sessionReady, user, nav, isBuyNowMode, search.orderId]);

  useEffect(() => {
    if (pay !== "bank" && !awaiting) return;
    let cancelled = false;
    void fetchBankInfo()
      .then((info) => {
        if (!cancelled) setBankInfo(info);
      })
      .catch((err) => {
        if (!cancelled) {
          setBankInfo(null);
          toast.error(err instanceof Error ? err.message : "Chưa cấu hình tài khoản ngân hàng");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pay, awaiting]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pay === "bank" && !bankInfo) {
      toast.error("Chưa cấu hình tài khoản ngân hàng");
      return;
    }
    const f = new FormData(e.currentTarget);
    const cityVal = selectedCity || String(f.get("city") || "");
    const districtVal = selectedDistrict || String(f.get("district") || "");
    const addressVal = String(f.get("address") || "").trim();
    if (!cityVal) return void toast.error("Vui lòng chọn Tỉnh / Thành phố");
    if (!districtVal) return void toast.error("Vui lòng chọn Quận / Huyện");
    if (!addressVal) return void toast.error("Vui lòng nhập địa chỉ cụ thể");

    void (async () => {
      setSubmitting(true);
      try {
        const noteVal = String(f.get("note") || "").trim();
        const result = await placeOrder({
          fullName: String(f.get("name")),
          phone: String(f.get("phone")),
          email: String(f.get("email")),
          address: addressVal,
          city: cityVal,
          district: districtVal,
          paymentMethod: pay,
          total: grand,
          ...(noteVal ? { note: noteVal } : {}),
          ...(applied?.code ? { couponCode: applied.code } : {}),
          ...(pointsToUse ? { rewardsPoints: pointsToUse } : {}),
          isBuyNow: isBuyNowMode,
        });
        if (result.paymentMethod === "bank") {
          const aw: AwaitingBank = { orderId: result.id, orderNumber: result.orderNumber, grandTotalVnd: result.grandTotalVnd, createdAt: Date.now() };
          try {
            sessionStorage.setItem(AWAITING_KEY, JSON.stringify(aw));
          } catch { }
          setAwaiting(aw);
        } else {
          try {
            sessionStorage.removeItem(AWAITING_KEY);
          } catch { }
          setSuccess({ orderId: result.id, orderNumber: result.orderNumber, paymentMethod: "cod" });
        }
        void nav({ to: "/thanh-toan", search: { orderId: result.id }, replace: true });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Đặt hàng thất bại");
      } finally {
        setSubmitting(false);
      }
    })();
  };

  /* ---------- early states ---------- */

  if (loadingOrder) return <CenterNote loading>Đang tải thông tin đơn hàng…</CenterNote>;
  if (success) return <SuccessScreen done={success} />;

  if (awaiting && bankInfo) {
    return (
      <AwaitingBankScreen
        awaiting={awaiting}
        bankInfo={bankInfo}
        onPaid={() => {
          try {
            sessionStorage.removeItem(AWAITING_KEY);
          } catch { }
          void refreshOrders();
          setSuccess({ orderId: awaiting.orderId, orderNumber: awaiting.orderNumber, paymentMethod: "bank" });
          setAwaiting(null);
          void nav({ to: "/thanh-toan", search: { orderId: awaiting.orderId }, replace: true });
        }}
        onCancelled={() => {
          try {
            sessionStorage.removeItem(AWAITING_KEY);
          } catch { }
          setAwaiting(null);
          void nav({ to: "/", search: {}, replace: true });
        }}
      />
    );
  }
  if (awaiting && !bankInfo) return <CenterNote loading>Đang tải thông tin chuyển khoản VietQR…</CenterNote>;
  if (!sessionReady || !user) return <CenterNote>Đang chuyển tới đăng nhập…</CenterNote>;

  if (checkoutItems.length === 0) {
    return (
      <CenterNote>
        <h1 className="font-serif text-3xl text-foreground">
          {isBuyNowMode ? "Không có sản phẩm nào cần thanh toán" : "Giỏ hàng của bạn đang trống"}
        </h1>
        <p className="mt-3">Hãy chọn các thiết kế từ bộ sưu tập của chúng tôi.</p>
        <Link to="/" className={`${ghostBtn} mx-auto mt-8 max-w-xs`}>
          Khám phá bộ sưu tập
        </Link>
      </CenterNote>
    );
  }

  /* ---------- order summary (rendered twice: mobile accordion + desktop column) ---------- */

  const renderSummary = (sfx: string) => (
    <>
      <ul className="divide-y divide-border/70">
        {checkoutItems.map((it, i) => {
          const p = products.find((x) => x.id === it.productId);
          const img = getCartItemImage(it, p);
          const name = p?.name ?? it.productName ?? "Sản phẩm";
          const price = getCartItemUnitPrice(it, p) * it.qty;
          const slug = p?.slug ?? it.productSlug;
          const thumb = img ? (
            <img src={img} alt={name} className="h-24 w-[72px] bg-secondary object-cover" />
          ) : (
            <div className="h-24 w-[72px] bg-secondary" />
          );
          return (
            <li key={i} className="flex gap-4 py-5 first:pt-0">
              <div className="relative shrink-0">
                {slug ? (
                  <Link to="/san-pham/$slug" params={{ slug }} aria-label={name}>
                    {thumb}
                  </Link>
                ) : (
                  thumb
                )}
                <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-foreground text-[11px] text-background">
                  {it.qty}
                </span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <p className="line-clamp-2 text-sm font-medium leading-snug">{name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {it.colorName ? `${it.colorName} · ` : ""}Size {it.size}
                  </p>
                </div>
                <p className="text-sm tabular-nums">{formatVND(price)}</p>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Coupon */}
      <div className="mt-6 border-t border-border pt-6">
        <label htmlFor={`coupon-${sfx}`} className="sr-only">
          Mã giảm giá
        </label>
        <div className="flex gap-2">
          <input
            id={`coupon-${sfx}`}
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
            disabled={!!applied}
            placeholder="Mã giảm giá"
            className={`h-12 min-w-0 flex-1 uppercase placeholder:normal-case disabled:bg-secondary/60 ${fieldBase}`}
          />
          {applied ? (
            <button
              type="button"
              onClick={() => {
                setApplied(null);
                setCouponError(null);
              }}
              className="h-12 shrink-0 border border-border px-5 text-xs font-medium uppercase tracking-[0.14em] hover:border-foreground"
            >
              Gỡ
            </button>
          ) : (
            <button
              type="button"
              disabled={couponBusy || !couponInput.trim()}
              onClick={() => void applyCoupon()}
              className="h-12 shrink-0 border border-foreground px-5 text-xs font-medium uppercase tracking-[0.14em] transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-foreground"
            >
              {couponBusy ? <Loader2 className="size-4 animate-spin" aria-label="Đang kiểm tra mã" /> : "Áp dụng"}
            </button>
          )}
        </div>
        {couponError && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {couponError}
          </p>
        )}
      </div>

      {/* Reward points */}
      {rewards && redeemable > 0 && (
        <div className="mt-5 text-sm">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-foreground"
              disabled={!!applied || couponBusy || submitting}
              checked={usePoints && !applied}
              onChange={(e) => setUsePoints(e.target.checked)}
            />
            <span>
              <span className="block font-medium">Dùng điểm thưởng ÉLANE</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {applied
                  ? "Gỡ mã giảm giá để dùng điểm."
                  : `Số dư ${rewards.balance.toLocaleString("vi-VN")} điểm · tối đa ${rewards.rules.max_discount_percent}% tiền hàng`}
              </span>
            </span>
          </label>
          {usePoints && !applied && (
            <label className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-xs">
              Số điểm dùng
              <input
                type="number"
                min={0}
                max={redeemable}
                step={1}
                disabled={submitting}
                value={pointsToUse || ""}
                onChange={(e) => setRequestedPoints(Math.max(0, Math.min(redeemable, Math.floor(Number(e.target.value) || 0))))}
                className="h-9 w-24 border border-border bg-background px-2 tabular-nums outline-none focus:border-foreground"
              />
              <span className="text-muted-foreground">Tối đa {redeemable.toLocaleString("vi-VN")}</span>
            </label>
          )}
        </div>
      )}

      {/* Totals */}
      <dl className="mt-6 space-y-3 border-t border-border pt-6 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Tạm tính</dt>
          <dd className="tabular-nums">{formatVND(currentSubtotal)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Vận chuyển</dt>
          <dd className="tabular-nums">{shipping ? formatVND(shipping) : "Miễn phí"}</dd>
        </div>
        {applied && (
          <div className="flex justify-between gap-4 text-emerald-700 dark:text-emerald-400">
            <dt>Giảm giá · {applied.code}</dt>
            <dd className="tabular-nums">−{formatVND(applied.discount_vnd)}</dd>
          </div>
        )}
        {rewardDiscount > 0 && (
          <div className="flex justify-between gap-4 text-emerald-700 dark:text-emerald-400">
            <dt>Điểm ÉLANE</dt>
            <dd className="tabular-nums">−{formatVND(rewardDiscount)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-4 border-t border-border pt-5">
          <dt className="text-sm">Tổng cộng</dt>
          <dd className="font-serif text-3xl tabular-nums tracking-tight">{formatVND(grand)}</dd>
        </div>
      </dl>

      {freeFrom > 0 && (
        <div className="mt-6 text-xs text-muted-foreground">
          <p className="flex items-center gap-2">
            <Truck className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.5} />
            {currentSubtotal >= freeFrom
              ? "Đơn hàng của bạn được miễn phí vận chuyển."
              : `Mua thêm ${formatVND(freeFrom - currentSubtotal)} để được miễn phí vận chuyển.`}
          </p>
          <div className="mt-2.5 h-px bg-border" aria-hidden="true">
            <div className="h-px bg-foreground transition-[width]" style={{ width: `${Math.min(100, (currentSubtotal / freeFrom) * 100)}%` }} />
          </div>
        </div>
      )}
    </>
  );

  const submitDisabled = submitting || !storeSettingsReady || paymentOptions.length === 0;

  return (
    <form id="checkout-form" onSubmit={handleSubmit} className="pb-28 lg:grid lg:grid-cols-[1.1fr_1fr] lg:pb-0">
      {/* Mobile: collapsible summary */}
      <details className="group border-b border-border bg-secondary/40 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 text-sm sm:px-8">
          <span className="flex items-center gap-2">
            Xem đơn hàng ({checkoutItems.length})
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          </span>
          <span className="font-serif text-xl tabular-nums">{formatVND(grand)}</span>
        </summary>
        <div className="px-4 pb-8 pt-2 sm:px-8">{renderSummary("m")}</div>
      </details>

      {/* Left: form */}
      <div className="px-4 py-6 sm:px-8 sm:py-8 lg:py-14">
        <div className="mx-auto w-full max-w-[600px] lg:ml-auto lg:mr-14">
          <Crumbs current={1} />
          <h1 className="mb-7 mt-5 font-serif text-3xl tracking-tight sm:mb-10 sm:mt-8 sm:text-5xl">Thanh toán</h1>

          <div className="space-y-8 sm:space-y-10">
            <Section no="01" title="Thông tin nhận hàng">
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FloatField label="Họ và tên" name="name" required defaultValue={user.name} autoComplete="name" />
                  <FloatField label="Số điện thoại" name="phone" type="tel" inputMode="tel" required defaultValue={user.phone} autoComplete="tel" />
                </div>
                <FloatField label="Email nhận thông báo" name="email" type="email" required defaultValue={user.email} autoComplete="email" />
              </div>
            </Section>

            <Section no="02" title="Địa chỉ giao hàng">
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField
                    label="Tỉnh / Thành phố"
                    name="city"
                    value={selectedCity}
                    onChange={(v) => {
                      setSelectedCity(v);
                      setSelectedDistrict("");
                    }}
                  >
                    <option value=""></option>
                    {VIETNAM_PROVINCES.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField label="Quận / Huyện" name="district" value={selectedDistrict} onChange={setSelectedDistrict} disabled={!selectedCity}>
                    <option value=""></option>
                    {availableDistricts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <FloatField label="Số nhà, tên đường, phường / xã" name="address" required autoComplete="street-address" />
                <FloatTextarea label="Ghi chú giao hàng (không bắt buộc)" name="note" />
              </div>
            </Section>

            <Section no="03" title="Phương thức thanh toán">
              {paymentOptions.length ? (
                <div role="radiogroup" aria-label="Phương thức thanh toán" className="divide-y divide-border border border-border">
                  {paymentOptions.map(({ value, label, description, Icon }) => {
                    const checked = pay === value;
                    return (
                      <label
                        key={value}
                        className={`block cursor-pointer px-5 py-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-foreground/30 has-[:focus-visible]:ring-inset ${
                          checked ? "bg-secondary/50" : "hover:bg-secondary/25"
                        }`}
                      >
                        <input
                          type="radio"
                          name="pay"
                          value={value}
                          checked={checked}
                          onChange={() => setPay(value)}
                          className="sr-only"
                        />
                        <span className="flex items-center gap-4">
                          <span
                            aria-hidden="true"
                            className={`grid size-5 shrink-0 place-items-center rounded-full border transition-all duration-150 ${
                              checked
                                ? "border-foreground bg-foreground text-background"
                                : "border-foreground/35 bg-white"
                            }`}
                          >
                            {checked && <Check className="size-3" strokeWidth={2.6} />}
                          </span>
                          <span className="flex-1 text-[15px] font-medium">{label}</span>
                          <Icon
                            className={`size-5 transition-colors ${
                              checked ? "text-foreground" : "text-muted-foreground"
                            }`}
                            strokeWidth={1.4}
                            aria-hidden="true"
                          />
                        </span>
                        {checked && (
                          <span className="mt-2 block pl-9 text-[13px] leading-relaxed text-muted-foreground">
                            {description}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="border border-border px-5 py-4 text-sm text-muted-foreground">
                  Hiện chưa có phương thức thanh toán khả dụng. Vui lòng liên hệ cửa hàng.
                </p>
              )}
              <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
                Sau khi đặt hàng, ÉLANE sẽ liên hệ xác nhận qua điện thoại hoặc email trong vòng 30 phút (giờ hành chính).
              </p>
            </Section>
          </div>

          <div className="mt-10 hidden lg:block">
            <button type="submit" disabled={submitDisabled} className={`${primaryBtn} group`}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShoppingBag className="size-4" strokeWidth={1.7} aria-hidden="true" />
              )}
              <span>{submitting ? "Đang đặt hàng…" : `Đặt hàng · ${formatVND(grand)}`}</span>
              {!submitting && (
                <ArrowRight
                  className="size-4 transition-transform duration-200 group-hover:translate-x-1"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 border-t border-border pt-5 text-xs text-muted-foreground sm:mt-8 sm:gap-x-8 sm:pt-6">
            <li className="flex items-center gap-2">
              <Lock className="size-3.5" aria-hidden="true" /> Thanh toán bảo mật
            </li>
            <li className="flex items-center gap-2">
              <RotateCcw className="size-3.5" aria-hidden="true" /> Đổi size trong {storeSettings.returns.returnWindowDays} ngày
            </li>
            <li className="flex items-center gap-2">
              <Package className="size-3.5" aria-hidden="true" /> Đóng gói chỉn chu
            </li>
          </ul>
        </div>
      </div>

      {/* Right: summary (desktop) */}
      <aside aria-label="Tóm tắt đơn hàng" className="hidden border-l border-border bg-secondary/40 lg:block">
        <div className="sticky top-[var(--header-height,80px)] mr-auto max-h-[calc(100vh-var(--header-height,80px))] w-full max-w-[480px] overflow-y-auto px-12 py-10">
          <h2 className="mb-7 font-serif text-2xl">Đơn hàng của bạn</h2>
          {renderSummary("d")}
        </div>
      </aside>

      {/* Mobile: sticky submit bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 pt-3 backdrop-blur lg:hidden"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <button type="submit" form="checkout-form" disabled={submitDisabled} className={`${primaryBtn} group`}>
          {submitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ShoppingBag className="size-4" strokeWidth={1.7} aria-hidden="true" />
          )}
          <span>{submitting ? "Đang đặt hàng…" : `Đặt hàng · ${formatVND(grand)}`}</span>
          {!submitting && (
            <ArrowRight
              className="size-4 transition-transform duration-200 group-hover:translate-x-1"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          )}
        </button>
      </div>
    </form>
  );
}