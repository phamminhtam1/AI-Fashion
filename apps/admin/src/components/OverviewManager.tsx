import { PaymentStatusBadge, OrderStatusBadge } from "./OrderStatusBadges";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  Image as ImageIcon,
  Plus,
  UsersRound,
  PackageCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import { adminErrorMessage } from "@/lib/admin-language";
import { adminApi, API_URL, STOREFRONT_URL } from "@/lib/api";
import type { Customer } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { OverviewExt } from "./overview-shared";

type OverviewManagerProps = {
  onNavigate: (section: string) => void;
  onNavigateToOrder?: (orderNumber: string) => void;
  onNavigateToInventoryProduct?: (productId: string, productName: string) => void;
  onCreate?: () => void;
  userName?: string;
  canViewCustomers?: boolean;
};

type Tone = "green" | "amber" | "blue" | "purple" | "red" | "gray";

const NAVY = "#243B53";
const TONE: Record<Tone, { pill: string; dot: string }> = {
  green: { pill: "border border-emerald-200/80 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  amber: { pill: "border border-amber-200/80 bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  blue: { pill: "border border-blue-200/80 bg-blue-50 text-blue-700", dot: "bg-blue-500" },
    purple: { pill: "border border-[#C4D3E1] bg-[#EAF0F6] text-[#243B53]", dot: "bg-[#243B53]" },
  red: { pill: "border border-rose-200/80 bg-rose-50 text-rose-700", dot: "bg-rose-500" },
  gray: { pill: "border border-slate-200 bg-slate-100 text-slate-700", dot: "bg-slate-400" },
};

const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Đang xử lý", tone: "amber" },
  confirmed: { label: "Đã xác nhận", tone: "blue" },
  shipping: { label: "Đang giao", tone: "purple" },
  delivered: { label: "Đã giao", tone: "green" },
  completed: { label: "Hoàn tất", tone: "green" },
  cancelled: { label: "Đã hủy", tone: "red" },
};

const GENERIC_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Đang diễn ra", tone: "green" },
  scheduled: { label: "Sắp diễn ra", tone: "blue" },
  ended: { label: "Đã kết thúc", tone: "gray" },
  published: { label: "Đã xuất bản", tone: "green" },
  draft: { label: "Bản nháp", tone: "purple" },
};

const formatVnd = (value?: number | null) => `${Number(value ?? 0).toLocaleString("vi-VN")} ₫`;
const formatNum = (value?: number | null) => Number(value ?? 0).toLocaleString("vi-VN");
const compactAxis = (raw: number | string) => { const value = Number(raw); return value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}tr` : value >= 1_000 ? `${Math.round(value / 1_000)}k` : String(value); };
const toLocalInputDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
const toInputDate = toLocalInputDate;

function formatRangeDisplay(fromStr: string, toStr: string) {
  if (!fromStr && !toStr) return "Tất cả thời gian";
  if (!fromStr) return `Đến ${fmtDM(toStr)}`;
  if (!toStr) return `Từ ${fmtDM(fromStr)}`;
  const [fy, fm, fd] = fromStr.split("-");
  const [ty, tm, td] = toStr.split("-");
  if (fromStr === toStr) {
    return `${fd}/${fm}/${fy}`;
  }
  if (fy === ty) {
    return `${fd}/${fm} – ${td}/${tm}/${ty}`;
  }
  return `${fd}/${fm}/${fy} – ${td}/${tm}/${ty}`;
}

function getPresetDates(presetId: string): { from: string; to: string } {
  const now = new Date();
  const todayStr = toLocalInputDate(now);

  if (presetId === "today") {
    return { from: todayStr, to: todayStr };
  }
  if (presetId === "yesterday") {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yStr = toLocalInputDate(yest);
    return { from: yStr, to: yStr };
  }
  if (presetId === "7d") {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { from: toLocalInputDate(start), to: todayStr };
  }
  if (presetId === "30d") {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return { from: toLocalInputDate(start), to: todayStr };
  }
  if (presetId === "this_month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toLocalInputDate(start), to: todayStr };
  }
  if (presetId === "last_month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: toLocalInputDate(start), to: toLocalInputDate(end) };
  }
  if (presetId === "90d") {
    const start = new Date(now);
    start.setDate(now.getDate() - 89);
    return { from: toLocalInputDate(start), to: todayStr };
  }
  if (presetId === "this_year") {
    const start = new Date(now.getFullYear(), 0, 1);
    return { from: toLocalInputDate(start), to: todayStr };
  }
  return { from: todayStr, to: todayStr };
}

const fmtDM = (iso?: string | null) => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};

function timeAgo(iso?: string | null) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "—";
  const minutes = Math.max(1, Math.round(diff / 60_000));
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.round(hours / 24)} ngày trước`;
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("min-w-0 overflow-hidden rounded-xs border border-border/70 bg-white", className)}>{children}</section>;
}

function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  return <header className="flex min-h-12 items-center justify-between gap-3 border-b border-border/60 px-4 py-2"><h2 className="truncate admin-section-title text-slate-950">{title}</h2>{action}</header>;
}

function ViewAll({ onClick }: { onClick: () => void }) {
  return <Button variant="ghost" size="sm" onClick={onClick} className="h-8 shrink-0 gap-1 rounded-xs px-2 text-sm font-medium text-[#243B53] hover:bg-secondary/60">Xem tất cả <ArrowRight className="size-3" /></Button>;
}

function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONE[tone].pill)}>
      <span className={cn("size-1.5 rounded-full", TONE[tone].dot)} />
      {children}
    </span>
  );
}

function Thumb({ src, alt, className }: { src?: string | null | undefined; alt: string; className?: string | undefined }) {
  const imageUrl = !src || /^(https?:|data:|blob:)/i.test(src)
    ? src
    : src.startsWith("/pantio-collections/")
      ? `${STOREFRONT_URL}${src}`
      : `${API_URL}${src.startsWith("/") ? src : `/${src}`}`;
  return imageUrl
    ? <img src={imageUrl} alt={alt} className={cn("shrink-0 rounded-sm bg-slate-100 object-cover", className)} />
    : <span className={cn("flex shrink-0 items-center justify-center rounded-sm bg-slate-100 text-slate-300", className)}><ImageIcon className="size-3.5" /></span>;
}

function Avatar({ name }: { name: string }) {
  const initials = name.split(" ").filter(Boolean).slice(-2).map((word) => word[0]).join("").toUpperCase();
  return <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#EAF0F6] text-xs font-semibold text-[#243B53]">{initials || "?"}</span>;
}

function Trend({ value }: { value?: number | undefined }) {
  if (value === undefined) return <span className="text-xs text-slate-400">Chưa đủ dữ liệu</span>;
  if (value === 0) return <span className="text-xs tabular-nums text-slate-400">0,0%</span>;
  const up = value >= 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums", up ? "text-emerald-700" : "text-rose-700")}>
      {up ? <ArrowUp className="size-3 shrink-0" /> : <ArrowDown className="size-3 shrink-0" />}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function MetricCard({ label, value, trend, detail, onClick, active }: { label: string; value: string; trend?: number | undefined; detail: string; onClick: () => void; active?: boolean | undefined }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn("group relative min-w-0 border-r border-border/60 px-4 py-3.5 text-left transition-colors last:border-r-0 hover:bg-slate-50/60 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#243B53]", active && "bg-[#243B53]/5 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#243B53]")}>
      <span className="block truncate text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">{label}</span>
      <span className="mt-1 block truncate text-[1.45rem] font-medium leading-8 tabular-nums tracking-tight text-slate-950"><AnimatedValue value={value} /></span>
      <span className="mt-0.5 flex min-h-5 items-center gap-1.5 text-xs"><Trend value={trend} /><span className="truncate text-muted-foreground">{detail}</span></span>
    </button>
  );
}

function PlaceholderRows({ columns, rows = 3 }: { columns: number; rows?: number }) {
  return <>{Array.from({ length: rows }).map((_, row) => <tr key={row} className="border-t border-slate-100">{Array.from({ length: columns }).map((__, column) => <td key={column} className="px-3.5 py-3"><span className={cn("block h-2 rounded-full bg-slate-100", column === 0 ? "w-4/5" : "w-3/5")} /></td>)}</tr>)}</>;
}

function EmptyRow({ columns, children }: { columns: number; children: string }) {
  return <tr><td colSpan={columns} className="h-24 px-4 text-center text-sm text-muted-foreground">{children}</td></tr>;
}

const th = "px-3.5 py-2.5 text-left text-xs font-medium tracking-normal text-muted-foreground";
const td = "px-3.5 py-3 align-middle text-sm text-slate-900";

export function OverviewManager({ onNavigate, onNavigateToOrder, onCreate, canViewCustomers = false }: OverviewManagerProps) {
  const [data, setData] = useState<OverviewExt | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 29);
    return { from: toLocalInputDate(from), to: toLocalInputDate(to) };
  });
  const [activePresetId, setActivePresetId] = useState<string>("30d");
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const [tempFrom, setTempFrom] = useState(range.from);
  const [tempTo, setTempTo] = useState(range.to);

  const handleApplyPreset = (presetId: string) => {
    setActivePresetId(presetId);
    const dates = getPresetDates(presetId);
    setRange(dates);
  };
  const [chartMetric, setChartMetric] = useState<"revenue" | "orders" | "items">("revenue");
  const [productMetric, setProductMetric] = useState<"sold" | "favorites">("sold");
  const [categoryMetric, setCategoryMetric] = useState<"sold" | "revenue_vnd">("sold");
  const [detailPanel, setDetailPanel] = useState<"customers" | "products" | null>(null);
  const [customerRows, setCustomerRows] = useState<Customer[]>([]);
  const [customerTotal, setCustomerTotal] = useState(0);
  const [customerPage, setCustomerPage] = useState(0);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const response = (await adminApi.overview({ from: range.from, to: range.to })) as OverviewExt;
        if (!cancelled) setData(response);
      } catch (error) {
        if (!cancelled) toast.error(error instanceof Error ? adminErrorMessage(error) : "Không tải được dữ liệu tổng quan");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [range.from, range.to]);

  useEffect(() => {
    if (detailPanel !== "customers" || !canViewCustomers) return;
    let cancelled = false;
    setCustomerLoading(true);
    setCustomerError("");
    adminApi.customers({ date_from: range.from, date_to: range.to, sort_by: "created_at_desc", page: 1, limit: 5 })
      .then((response) => {
        if (cancelled) return;
        setCustomerRows(response.items);
        setCustomerTotal(response.total);
        setCustomerPage(1);
      })
      .catch((error) => {
        if (!cancelled) setCustomerError(error instanceof Error ? adminErrorMessage(error) : "Không tải được danh sách khách hàng.");
      })
      .finally(() => { if (!cancelled) setCustomerLoading(false); });
    return () => { cancelled = true; };
  }, [detailPanel, canViewCustomers, range.from, range.to]);

  const loadMoreCustomers = async () => {
    if (customerLoading || customerRows.length >= customerTotal) return;
    setCustomerLoading(true);
    setCustomerError("");
    try {
      const nextPage = customerPage + 1;
      const response = await adminApi.customers({ date_from: range.from, date_to: range.to, sort_by: "created_at_desc", page: nextPage, limit: 5 });
      setCustomerRows((current) => [...current, ...response.items]);
      setCustomerTotal(response.total);
      setCustomerPage(nextPage);
    } catch (error) {
      setCustomerError(error instanceof Error ? adminErrorMessage(error) : "Không tải được danh sách khách hàng.");
    } finally {
      setCustomerLoading(false);
    }
  };

  const isSingleDay = range.from === range.to;

  const chartData = useMemo(() => {
    if (isSingleDay) {
      if (data?.revenue_by_hour && data.revenue_by_hour.length > 0) {
        return data.revenue_by_hour;
      }
      return Array.from({ length: 24 }, (_, h) => {
        const hh = String(h).padStart(2, "0");
        return { hour: hh, label: `${hh}:00`, revenue: 0, orders: 0, items: 0 };
      });
    }

    const source = new Map((data?.revenue_by_day ?? []).map((item) => [item.date, item]));
    const itemsByDay = new Map((data?.items_sold_by_day ?? []).map((item) => [item.date, item.sold]));
    const rows: { date: string; revenue: number; orders: number; items: number; label: string }[] = [];
    const cursor = new Date(`${range.from}T00:00:00`);
    const end = new Date(`${range.to}T00:00:00`);
    while (cursor <= end && rows.length < 740) {
      const year = cursor.getFullYear();
      const month = String(cursor.getMonth() + 1).padStart(2, "0");
      const day = String(cursor.getDate()).padStart(2, "0");
      const key = `${year}-${month}-${day}`;
      const item = source.get(key);
      rows.push({ date: key, revenue: item?.revenue ?? 0, orders: item?.orders ?? 0, items: itemsByDay.get(key) ?? 0, label: `${day}/${month}` });
      cursor.setDate(cursor.getDate() + 1);
    }
    return rows;
  }, [isSingleDay, data?.revenue_by_hour, data?.revenue_by_day, data?.items_sold_by_day, range.from, range.to]);

  const chartValue = chartMetric === "revenue" ? data?.total_revenue_vnd ?? 0 : chartMetric === "orders" ? data?.total_orders ?? 0 : data?.total_items_sold ?? 0;
  const chartFormat = chartMetric === "revenue" ? formatVnd : formatNum;

  const hasChartData = isSingleDay
    ? (chartValue > 0 || (data?.revenue_by_hour ?? []).some((item) => item.revenue > 0 || item.orders > 0 || item.items > 0))
    : (data?.revenue_by_day ?? []).some((item) => item.date >= range.from && item.date <= range.to);
  const topProducts = data?.top_products ?? [];
  const topFavorites = data?.top_wishlisted_products ?? [];
  const topViewedCollections = data?.top_viewed_collections ?? [];
  const topViewedCollectionsMax = Math.max(...topViewedCollections.map((collection) => collection.view_count), 1);
  const productChartRows = productMetric === "sold"
    ? topProducts.slice(0, 5).map((product) => ({ ...product, value: product.sold }))
    : topFavorites.slice(0, 5).map((product) => ({ ...product, sku: "", sold: 0, revenue_vnd: 0, value: product.favorites }));
  const productChartMax = Math.max(...productChartRows.map((product) => product.value), 1);
  const categoryPerformance = data?.category_performance ?? [];
  const stageLabels: Record<string, string> = { delivered: "Đã giao", pending_warehouse: "Chờ xuất kho", pending_payment: "Chờ thanh toán", shipping: "Đang giao", processing: "Đang xử lý", returned: "Trả hàng", cancelled: "Đã hủy" };
  const stageColors: Record<string, string> = { delivered: "#10B981", pending_warehouse: "#F59E0B", pending_payment: "#8B5CF6", shipping: "#0EA5E9", processing: "#6366F1", returned: "#F97316", cancelled: "#94A3B8" };
  const stageRows = ["delivered", "pending_warehouse", "shipping", "returned", "cancelled"].map((status) => ({
    status,
    count: data?.order_stage_distribution?.find((stage) => stage.status === status)?.count ?? 0,
  }));
  const stageTotal = stageRows.reduce((total, stage) => total + stage.count, 0);
  const promotions = data?.active_promotions ?? [];
  const posts = data?.recent_posts ?? [];
  const recentOrders = (data?.recent_orders ?? []).slice(0, 5);
  const trends = data?.trends ?? {};
  const goOrder = (orderNumber: string) => onNavigateToOrder ? onNavigateToOrder(orderNumber) : onNavigate("orders");
  const statusOf = (status: string) => GENERIC_STATUS[status] ?? { label: status, tone: "gray" as Tone };

  return (
    <div data-ui className="overview-dashboard mx-auto max-w-[1720px] space-y-4 pb-8">
      <header className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div><h1 className="admin-page-title text-slate-950">Tổng quan</h1><p className="mt-1 text-sm text-muted-foreground">Theo dõi doanh thu, đơn hàng và hoạt động cửa hàng.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick preset segmented tabs */}
          <div className="inline-flex items-center rounded-xs border border-border/70 bg-slate-100/80 p-0.5 text-xs font-semibold">
            {[
              { id: "today", label: "Hôm nay" },
              { id: "7d", label: "7 ngày" },
              { id: "30d", label: "30 ngày" },
              { id: "this_month", label: "Tháng này" },
            ].map((p) => {
              const active = activePresetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPreset(p.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-[3px] transition-colors cursor-pointer text-xs",
                    active
                      ? "bg-[#243B53] text-white shadow-2xs font-semibold"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Popover Date Trigger Button with full range display */}
          <Popover
            open={datePopoverOpen}
            onOpenChange={(isOpen) => {
              setDatePopoverOpen(isOpen);
              if (isOpen) {
                setTempFrom(range.from);
                setTempTo(range.to);
              }
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex h-8.5 items-center gap-2 rounded-xs border border-border/70 bg-white px-3 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer outline-none",
                  activePresetId === "custom" && "border-[#243B53] text-[#243B53] bg-[#EAF0F6]"
                )}
              >
                <CalendarDays className="size-3.5 text-slate-500" />
                <span>{formatRangeDisplay(range.from, range.to)}</span>
                <ChevronDown className="size-3 text-slate-400 ml-0.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-3.5 rounded-xs text-sm shadow-xl border border-slate-200 bg-white" align="end">
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-1.5">
                    Khoảng thời gian mẫu
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { id: "today", label: "Hôm nay" },
                      { id: "yesterday", label: "Hôm qua" },
                      { id: "7d", label: "7 ngày qua" },
                      { id: "30d", label: "30 ngày qua" },
                      { id: "this_month", label: "Tháng này" },
                      { id: "last_month", label: "Tháng trước" },
                      { id: "90d", label: "90 ngày qua" },
                      { id: "this_year", label: "Năm nay" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          handleApplyPreset(opt.id);
                          setDatePopoverOpen(false);
                        }}
                        className={cn(
                          "px-2.5 py-1.5 rounded-xs text-xs font-medium text-left transition-colors cursor-pointer",
                          activePresetId === opt.id
                            ? "bg-[#243B53] text-white"
                            : "bg-slate-50/70 hover:bg-slate-100 text-slate-700"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-medium text-slate-500 mb-1.5">
                    Chọn ngày cụ thể
                  </div>
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">Từ ngày</label>
                        <input
                          type="date"
                          value={tempFrom}
                          max={tempTo}
                          onChange={(e) => setTempFrom(e.target.value)}
                          className="w-full h-8 px-2 rounded-xs border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#243B53]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">Đến ngày</label>
                        <input
                          type="date"
                          value={tempTo}
                          min={tempFrom}
                          onChange={(e) => setTempTo(e.target.value)}
                          className="w-full h-8 px-2 rounded-xs border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#243B53]"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!tempFrom || !tempTo}
                        onClick={() => {
                          if (!tempFrom || !tempTo) return;
                          setActivePresetId("custom");
                          setRange({ from: tempFrom, to: tempTo });
                          setDatePopoverOpen(false);
                        }}
                        className="flex-1 h-8 text-xs font-semibold bg-[#243B53] text-white hover:bg-[#1B2E42] rounded-xs cursor-pointer shadow-2xs"
                      >
                        Áp dụng khoảng ngày
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <Button onClick={onCreate} className="h-8.5 gap-1.5 rounded-xs bg-[#243B53] px-3 text-sm font-medium text-white transition-colors hover:bg-[#1B2E42]"><Plus className="size-4" />Tạo đơn hàng</Button>
        </div>
      </header>

      <section aria-label="Chỉ số kinh doanh" className="overview-metrics grid grid-cols-2 overflow-hidden rounded-xs border border-border/70 bg-white sm:grid-cols-4 2xl:grid-cols-7">
        <MetricCard label="Doanh thu" value={loading ? "…" : formatVnd(data?.total_revenue_vnd)} trend={trends.revenue} detail="so với kỳ trước" active={chartMetric === "revenue"} onClick={() => setChartMetric("revenue")} />
        <MetricCard label="Đơn hàng" value={loading ? "…" : formatNum(data?.total_orders)} trend={trends.orders} detail="so với kỳ trước" active={chartMetric === "orders"} onClick={() => setChartMetric("orders")} />
        <MetricCard label="Khách hàng mới" value={loading ? "…" : formatNum(data?.new_customers)} trend={trends.customers} detail="xem danh sách trong kỳ" active={detailPanel === "customers"} onClick={() => setDetailPanel((current) => current === "customers" ? null : "customers")} />
        <MetricCard label="Sản phẩm đã bán" value={loading ? "…" : formatNum(data?.total_items_sold)} trend={trends.items} detail="xem sản phẩm bán chạy" active={detailPanel === "products"} onClick={() => setDetailPanel((current) => current === "products" ? null : "products")} />
        <MetricCard label="Lượt xem sản phẩm" value={loading ? "…" : formatNum(data?.product_views_total)} detail="tích lũy hiện tại" onClick={() => onNavigate("products")} />
        <MetricCard label="Lượt xem bộ sưu tập" value={loading ? "…" : formatNum(data?.collection_views_total)} detail="tích lũy hiện tại" onClick={() => onNavigate("collections")} />
        <MetricCard label="Lượt yêu thích" value={loading ? "…" : formatNum(data?.wishlist_total)} detail="đang được lưu" onClick={() => onNavigate("products")} />
      </section>

      {detailPanel && <Card className="overview-inline-detail">
        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#EAF0F6] text-[#243B53]">{detailPanel === "customers" ? <UsersRound className="size-4" /> : <PackageCheck className="size-4" />}</span>
            <div className="min-w-0"><h2 className="admin-section-title text-slate-950">{detailPanel === "customers" ? "Khách hàng mới trong kỳ" : "Sản phẩm bán chạy"}</h2><p className="mt-0.5 text-xs text-muted-foreground">{fmtDM(range.from)} – {fmtDM(range.to)} · Chi tiết ngay trên trang tổng quan</p></div>
          </div>
          <button type="button" onClick={() => setDetailPanel(null)} aria-label="Đóng chi tiết" className="flex size-8 shrink-0 items-center justify-center rounded-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"><X className="size-4" /></button>
        </div>
        {detailPanel === "products" ? <div className="divide-y divide-border/50">
          {topProducts.filter((product) => product.sold > 0).length ? topProducts.filter((product) => product.sold > 0).slice(0, 5).map((product, index) => <div key={product.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/25">
            <span className="w-5 shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{String(index + 1).padStart(2, "0")}</span><Thumb src={product.image_url} alt={product.name} className="h-12 w-10" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-900">{product.name}</p><p className="truncate text-xs text-muted-foreground">{product.sku || product.category}</p></div><div className="shrink-0 text-right"><p className="text-sm font-semibold tabular-nums text-slate-900">{formatNum(product.sold)} <span className="font-normal text-muted-foreground">đã bán</span></p><p className="text-xs text-muted-foreground">{formatVnd(product.revenue_vnd)}</p></div>
          </div>) : <p className="px-4 py-8 text-center text-sm text-muted-foreground">{loading ? "Đang tải dữ liệu…" : "Chưa có sản phẩm bán trong khoảng thời gian này."}</p>}
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs text-muted-foreground"><span>Top sản phẩm trong khoảng thời gian đã chọn</span><button type="button" onClick={() => setDetailPanel(null)} className="font-medium text-[#243B53] hover:underline">Thu gọn</button></div>
        </div> : <div>
          {!canViewCustomers ? <div className="flex items-start gap-3 px-4 py-5"><UsersRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div><p className="text-sm font-medium text-slate-900">Bạn chưa có quyền xem thông tin khách hàng.</p><p className="mt-1 text-xs text-muted-foreground">Số liệu tổng hợp vẫn hiển thị; danh sách cá nhân cần quyền customer.read.</p></div></div> : <>
            {customerRows.length > 0 && <div className="divide-y divide-border/50">{customerRows.map((customer) => <div key={customer.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/25"><Avatar name={customer.full_name} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-900">{customer.full_name}</p><p className="truncate text-xs text-muted-foreground">{customer.email || customer.phone || "Chưa có thông tin liên hệ"}</p></div><div className="shrink-0 text-right"><p className="text-xs font-medium text-slate-700">{customer.segment === "vip" ? "VIP" : customer.segment === "loyal" ? "Thân thiết" : "Mới"}</p><p className="mt-0.5 text-xs text-muted-foreground">{fmtDM(customer.created_at)}</p></div></div>)}</div>}
            {customerError ? <p role="alert" className="px-4 py-5 text-center text-sm text-rose-600">{customerError}</p> : customerLoading && customerRows.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">Đang tải khách hàng…</p> : customerRows.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">Không có khách hàng mới trong khoảng thời gian này.</p> : <div className="flex items-center justify-between gap-3 px-4 py-2.5"><span className="text-xs text-muted-foreground">Đang hiển thị {formatNum(customerRows.length)} / {formatNum(customerTotal)} khách hàng</span>{customerRows.length < customerTotal && <Button variant="outline" size="sm" onClick={loadMoreCustomers} disabled={customerLoading} className="h-8 rounded-xs">{customerLoading ? "Đang tải…" : "Tải thêm"}</Button>}</div>}
          </>}
        </div>}
      </Card>}

      <section className="overview-chart-section">
        <Card>
          <div className="overview-chart-heading flex flex-col gap-3 border-b border-border/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="admin-section-title text-slate-950">
                {isSingleDay ? "Hiệu quả theo giờ" : "Hiệu quả theo ngày"}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isSingleDay ? fmtDM(range.from) : `${fmtDM(range.from)} – ${fmtDM(range.to)}`}
              </p>
            </div>
            <div role="tablist" aria-label="Chỉ số biểu đồ" className="inline-flex w-fit items-center rounded-xs border border-slate-200/90 bg-slate-50/50 p-0.5">
              {[{ key: "revenue", label: "Doanh thu" }, { key: "orders", label: "Đơn hàng" }, { key: "items", label: "Sản phẩm bán" }].map((item) => <button key={item.key} type="button" role="tab" aria-selected={chartMetric === item.key} onClick={() => setChartMetric(item.key as "revenue" | "orders" | "items")} className={cn("h-7 rounded-[3px] px-3 text-xs font-medium transition-colors cursor-pointer", chartMetric === item.key ? "bg-white text-slate-900 shadow-2xs font-medium" : "text-slate-500 hover:text-slate-900")}>{item.label}</button>)}
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-4 pt-3">
            <p className="text-2xl font-medium tracking-tight tabular-nums text-slate-950">
              {loading ? "…" : chartFormat(chartValue)}
            </p>
            <span className="text-xs text-muted-foreground">
              {chartMetric === "revenue"
                ? (isSingleDay ? "Doanh thu trong ngày" : "Tổng doanh thu trong kỳ")
                : chartMetric === "orders"
                ? (isSingleDay ? "Đơn hàng trong ngày" : "Tổng đơn hàng trong kỳ")
                : "Sản phẩm trong đơn giao thành công"}
            </span>
          </div>
          <div className="overview-chart px-3 pb-3 pt-2">
            {loading && !data ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Đang tải dữ liệu…</div>
            ) : !hasChartData ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Chưa có dữ liệu trong khoảng thời gian này.</div>
            ) : isSingleDay ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#F1F3F5" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#667085", fontSize: 11 }} minTickGap={16} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#667085", fontSize: 12 }}
                    tickFormatter={(value: number | string) => chartMetric === "revenue" ? compactAxis(value) : String(value)}
                    width={chartMetric === "revenue" ? 46 : 34}
                    allowDecimals={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0]?.payload;
                      if (!item) return null;
                      const hourNum = parseInt(item.hour || "0", 10);
                      const nextHour = String((hourNum + 1) % 24).padStart(2, "0") + ":00";
                      return (
                        <div className="rounded-xs border border-border/70 bg-white px-3 py-2 text-sm shadow-md">
                          <p className="text-xs text-muted-foreground">Khung giờ {item.label} – {nextHour}</p>
                          <p className="mt-0.5 font-semibold text-slate-950">
                            {chartMetric === "revenue"
                              ? formatVnd(item.revenue)
                              : chartMetric === "orders"
                              ? `${formatNum(item.orders)} đơn`
                              : `${formatNum(item.items)} sản phẩm`}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey={chartMetric} fill={NAVY} radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#F1F3F5" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#667085", fontSize: 12 }} minTickGap={24} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#667085", fontSize: 12 }}
                    tickFormatter={(value: number | string) => chartMetric === "revenue" ? compactAxis(value) : String(value)}
                    width={chartMetric === "revenue" ? 46 : 34}
                    allowDecimals={chartMetric === "revenue"}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0]?.payload;
                      if (!item) return null;
                      return (
                        <div className="rounded-xs border border-border/70 bg-white px-3 py-2 text-sm shadow-md">
                          <p className="text-xs text-muted-foreground">{item.label}</p>
                          <p className="mt-0.5 font-semibold text-slate-950">
                            {chartMetric === "revenue"
                              ? formatVnd(item.revenue)
                              : chartMetric === "orders"
                              ? `${formatNum(item.orders)} đơn`
                              : `${formatNum(item.items)} sản phẩm`}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="linear"
                    dataKey={chartMetric}
                    stroke={NAVY}
                    strokeWidth={2.5}
                    dot={chartData.length <= 31 ? { r: 2, fill: "white", stroke: NAVY, strokeWidth: 1.5 } : false}
                    activeDot={{ r: 5, fill: NAVY, stroke: "white", strokeWidth: 2 }}
                    isAnimationActive
                    animationDuration={520}
                    animationEasing="ease-out"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </section>

      <section aria-label="Phân tích kinh doanh" className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Trạng thái đơn hàng" action={<span className="text-xs tabular-nums text-muted-foreground">{formatNum(stageTotal)} đơn trong kỳ</span>} />
          {stageTotal > 0 ? <div className="grid min-h-[270px] grid-cols-[minmax(145px,0.9fr)_1.1fr] items-center gap-2 p-3 sm:gap-3 sm:p-4">
            <div className="relative mx-auto h-[205px] w-full max-w-[230px]">
              <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stageRows} dataKey="count" nameKey="status" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="white" strokeWidth={2}>{stageRows.map((entry) => <Cell key={entry.status} fill={stageColors[entry.status]} />)}</Pie><Tooltip formatter={(value, name) => [`${formatNum(Number(value))} đơn`, stageLabels[String(name)] ?? String(name)]} /></PieChart></ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="text-xl font-semibold tabular-nums text-slate-950">{formatNum(stageTotal)}</strong><span className="text-[10px] text-muted-foreground">đơn hàng</span></div>
            </div>
            <div className="space-y-3">
              {stageRows.map((stage) => { const share = stage.count / stageTotal * 100; return <div key={stage.status}>
                <div className="flex items-center justify-between gap-2 text-[11px]"><span className="flex min-w-0 items-center gap-1.5 text-slate-700"><i className="size-2 shrink-0 rounded-full" style={{ backgroundColor: stageColors[stage.status] }} /><span className="truncate">{stageLabels[stage.status]}</span></span><span className="shrink-0 tabular-nums"><strong className="font-medium text-slate-900">{formatNum(stage.count)}</strong><span className="ml-1.5 text-muted-foreground">{share.toFixed(1)}%</span></span></div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full" style={{ width: `${share}%`, backgroundColor: stageColors[stage.status] }} /></div>
              </div>; })}
            </div>
          </div> : <div className="flex min-h-[270px] items-center justify-center text-sm text-muted-foreground">{loading ? "Đang tải dữ liệu…" : "Chưa có đơn hàng trong kỳ."}</div>}
        </Card>

        <Card>
          <CardHeader title={productMetric === "sold" ? "Sản phẩm bán chạy" : "Sản phẩm được yêu thích"} action={<div role="tablist" aria-label="Chỉ số xếp hạng sản phẩm" className="inline-flex items-center gap-1 rounded border border-border/70 p-0.5">{([{ key: "sold", label: "Đã bán" }, { key: "favorites", label: "Yêu thích" }] as const).map((item) => <button key={item.key} type="button" role="tab" aria-selected={productMetric === item.key} onClick={() => setProductMetric(item.key)} className={cn("rounded-[2px] px-2 py-1 text-[10px] font-medium", productMetric === item.key ? "bg-[#243B53] text-white" : "text-muted-foreground hover:text-foreground")}>{item.label}</button>)}</div>} />
          <div className="min-h-[270px] divide-y divide-border/50 px-3">
            {productChartRows.length ? productChartRows.map((product, index) => <button key={product.id} type="button" onClick={() => onNavigate("products")} className="group flex w-full items-center gap-2.5 py-3 text-left" title={`Mở sản phẩm: ${product.name}`}>
              <span className="w-4 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">{index + 1}</span><Thumb src={product.image_url} alt={product.name} className="h-9 w-8" />
              <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-slate-800 group-hover:text-[#243B53]">{product.name}</span><span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-secondary"><span className={cn("block h-full rounded-full transition-[width] duration-500", productMetric === "favorites" ? "bg-rose-500" : "bg-[#243B53]")} style={{ width: `${Math.max(product.value > 0 ? 2 : 0, product.value / productChartMax * 100)}%` }} /></span></span>
              <strong className="w-9 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-900">{formatNum(product.value)}<span className="ml-0.5 text-[9px] font-normal text-muted-foreground">{productMetric === "sold" ? "sp" : "tim"}</span></strong>
            </button>) : <div className="flex min-h-[270px] items-center justify-center px-4 text-center text-sm text-muted-foreground">{loading ? "Đang tải dữ liệu…" : productMetric === "sold" ? "Chưa có sản phẩm bán trong kỳ." : "Chưa có sản phẩm được yêu thích."}</div>}
          </div>
        </Card>

        <Card>
          <CardHeader title="Hiệu suất danh mục" action={<div role="tablist" aria-label="Chỉ số danh mục" className="inline-flex items-center gap-1 rounded border border-border/70 p-0.5">{([{ key: "sold", label: "Lượt bán" }, { key: "revenue_vnd", label: "Doanh thu" }] as const).map((item) => <button key={item.key} type="button" role="tab" aria-selected={categoryMetric === item.key} onClick={() => setCategoryMetric(item.key)} className={cn("rounded-[2px] px-2 py-1 text-[10px] font-medium", categoryMetric === item.key ? "bg-[#243B53] text-white" : "text-muted-foreground hover:text-foreground")}>{item.label}</button>)}</div>} />
          {categoryPerformance.length ? <div className="h-[270px] px-2 py-4 sm:px-3">
            <ResponsiveContainer width="100%" height="100%"><BarChart data={categoryPerformance.slice(0, 6)} layout="vertical" margin={{ top: 2, right: 24, left: 0, bottom: 0 }}>
              <CartesianGrid horizontal={false} stroke="#EEF1F6" /><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={92} axisLine={false} tickLine={false} tick={{ fill: "#475467", fontSize: 10 }} />
              <Tooltip formatter={(value) => [categoryMetric === "sold" ? `${formatNum(Number(value))} sản phẩm` : formatVnd(Number(value)), categoryMetric === "sold" ? "Đã bán" : "Doanh thu"]} />
              <Bar dataKey={categoryMetric} name={categoryMetric} fill={NAVY} radius={[0, 3, 3, 0]} maxBarSize={18} />
            </BarChart></ResponsiveContainer>
          </div> : <div className="flex min-h-[270px] items-center justify-center text-sm text-muted-foreground">{loading ? "Đang tải dữ liệu…" : "Chưa có doanh thu theo danh mục trong kỳ."}</div>}
        </Card>
      </section>

      <section className="overview-operations">
        <Card>
          <CardHeader title="Sản phẩm bán chạy" action={<ViewAll onClick={() => onNavigate("products")} />} />
          <div className="overflow-x-auto"><table className="w-full min-w-[490px] table-fixed text-sm"><colgroup><col className="w-8" /><col /><col className="w-[100px]" /><col className="w-[68px]" /><col className="w-[108px]" /></colgroup><thead className="border-b border-border/60"><tr><th className={th}>#</th><th className={th}>Sản phẩm</th><th className={th}>Danh mục</th><th className={cn(th, "text-right")}>Đã bán</th><th className={cn(th, "text-right")}>Doanh thu</th></tr></thead><tbody className="divide-y divide-border/50">{topProducts.length ? topProducts.slice(0, 5).map((product, index) => <tr key={product.id} className="transition-colors hover:bg-secondary/30"><td className={cn(td, "font-medium text-muted-foreground")}>{index + 1}</td><td className={td}><div className="flex min-w-0 items-center gap-2.5"><Thumb src={product.image_url} alt={product.name} className="h-10 w-9" /><div className="min-w-0"><p className="truncate font-medium text-slate-950">{product.name}</p><p className="truncate text-xs text-muted-foreground">{product.sku || "Chưa có SKU"}</p></div></div></td><td className={cn(td, "truncate text-muted-foreground")}>{product.category}</td><td className={cn(td, "text-right font-medium tabular-nums text-slate-950")}>{formatNum(product.sold)}</td><td className={cn(td, "text-right font-medium tabular-nums text-slate-950")}>{formatVnd(product.revenue_vnd)}</td></tr>) : loading ? <PlaceholderRows columns={5} rows={3} /> : <EmptyRow columns={5}>Chưa có sản phẩm bán trong khoảng thời gian này.</EmptyRow>}</tbody></table></div>
        </Card>

        <Card>
          <CardHeader title="Bộ sưu tập được xem nhiều" action={<ViewAll onClick={() => onNavigate("collections")} />} />
          <div className="min-h-[220px] divide-y divide-border/50 px-3">
            {topViewedCollections.length ? topViewedCollections.slice(0, 6).map((collection, index) => <button key={collection.id} type="button" onClick={() => onNavigate("collections")} className="group flex w-full items-center gap-2.5 py-3 text-left" title={`Mở bộ sưu tập: ${collection.name}`}>
              <span className="w-4 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">{index + 1}</span><Thumb src={collection.image_url} alt={collection.name} className="h-9 w-10" />
              <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-slate-800 group-hover:text-[#243B53]">{collection.name}</span><span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-[#243B53] transition-[width]" style={{ width: `${Math.max(collection.view_count > 0 ? 2 : 0, collection.view_count / topViewedCollectionsMax * 100)}%` }} /></span></span>
              <strong className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-900">{formatNum(collection.view_count)}<span className="ml-0.5 text-[9px] font-normal text-muted-foreground">lượt</span></strong>
            </button>) : <div className="flex min-h-[220px] items-center justify-center text-sm text-muted-foreground">{loading ? "Đang tải dữ liệu…" : "Chưa có lượt xem bộ sưu tập."}</div>}
          </div>
        </Card>

        <Card>
          <CardHeader title="Đơn hàng gần đây" action={<ViewAll onClick={() => onNavigate("orders")} />} />
          <div className="overflow-x-auto"><table className="w-full min-w-[750px] table-fixed text-sm"><colgroup><col style={{width: "14%"}} /><col style={{width: "19%"}} /><col style={{width: "16%"}} /><col style={{width: "15%"}} /><col style={{width: "14%"}} /><col style={{width: "12%"}} /><col style={{width: "10%"}} /></colgroup><thead className="border-b border-border/60"><tr><th className={th}>Mã đơn</th><th className={th}>Khách hàng</th><th className={th}>Phương thức</th><th className={th}>Thanh toán</th><th className={cn(th, "text-right")}>Số tiền</th><th className={th}>Trạng thái</th><th className={cn(th, "text-right")}>Thời gian</th></tr></thead><tbody className="divide-y divide-border/50">{recentOrders.length ? recentOrders.map((order) => { return <tr key={order.id} onClick={() => goOrder(order.order_number)} className="cursor-pointer transition-colors hover:bg-secondary/30"><td className={cn(td, "truncate font-medium text-[#243B53] hover:underline")}>#{order.order_number}</td><td className={td}><div className="flex min-w-0 items-center gap-2"><Avatar name={order.customer_name} /><span className="truncate font-medium text-slate-950">{order.customer_name}</span></div></td><td className={cn(td, "text-muted-foreground")}>{{ cod: "Thanh toán khi nhận", bank: "Chuyển khoản", bank_transfer: "Chuyển khoản", card: "Thẻ", cash: "Tiền mặt" }[order.payment_method] ?? "Khác"}</td><td className={td}><PaymentStatusBadge status={order.payment_status} orderStatus={order.status} paymentMethod={order.payment_method} /></td><td className={cn(td, "whitespace-nowrap text-right font-medium tabular-nums text-slate-950")}>{formatVnd(order.grand_total_vnd)}</td><td className={td}><OrderStatusBadge status={order.status} fulfillmentStatus={order.fulfillment_status ?? ""} paymentStatus={order.payment_status} /></td><td className={cn(td, "truncate text-right tabular-nums text-muted-foreground")}>{timeAgo(order.placed_at)}</td></tr>; }) : loading ? <PlaceholderRows columns={7} rows={3} /> : <EmptyRow columns={7}>Chưa có đơn hàng trong khoảng thời gian này.</EmptyRow>}</tbody></table></div>
        </Card>
      </section>

      <section className="overview-content">
        <Card>
          <CardHeader title="Khuyến mãi đang diễn ra" action={<ViewAll onClick={() => onNavigate("promotions")} />} />
          <div className="overflow-x-auto"><table className="w-full min-w-[430px] table-fixed text-sm"><colgroup><col /><col style={{width: 90}} /><col style={{width: 135}} /></colgroup><thead className="border-b border-border/60"><tr><th className={th}>Tên chương trình</th><th className={th}>Giảm giá</th><th className={th}>Trạng thái</th></tr></thead><tbody className="divide-y divide-border/50">{promotions.length ? promotions.slice(0, 3).map((promotion) => { const status = statusOf(promotion.status); return <tr key={promotion.id}><td className={td}><div className="min-w-0"><p className="truncate font-medium text-slate-950">{promotion.name}</p><p className="truncate text-xs text-muted-foreground">{fmtDM(promotion.start_at)} – {fmtDM(promotion.end_at)}</p></div></td><td className={cn(td, "font-medium text-slate-950")}>{promotion.discount_label}</td><td className={td}><StatusPill tone={status.tone}>{status.label}</StatusPill></td></tr>; }) : loading ? <PlaceholderRows columns={3} /> : <EmptyRow columns={3}>Không có khuyến mãi đang diễn ra.</EmptyRow>}</tbody></table></div>
        </Card>

        <Card>
          <CardHeader title="Bài đăng ÉLANEwoman mới nhất" action={<ViewAll onClick={() => onNavigate("elanewoman")} />} />
          <div className="overflow-x-auto"><table className="w-full min-w-[420px] table-fixed text-sm"><colgroup><col /><col style={{width: 85}} /><col style={{width: 135}} /></colgroup><thead className="border-b border-border/60"><tr><th className={th}>Bài viết</th><th className={cn(th, "text-right")}>Lượt xem</th><th className={th}>Trạng thái</th></tr></thead><tbody className="divide-y divide-border/50">{posts.length ? posts.slice(0, 3).map((post) => { const status = statusOf(post.status); return <tr key={post.id}><td className={td}><div className="flex items-center gap-2.5"><Thumb src={post.image_url} alt={post.title} className="h-10 w-12" /><p className="line-clamp-2 font-medium leading-5 text-slate-950">{post.title}</p></div></td><td className={cn(td, "text-right tabular-nums text-muted-foreground")}>{formatNum(post.views)}</td><td className={td}><StatusPill tone={status.tone}>{status.label}</StatusPill></td></tr>; }) : loading ? <PlaceholderRows columns={3} /> : <EmptyRow columns={3}>Chưa có bài đăng nào.</EmptyRow>}</tbody></table></div>
        </Card>

      </section>
    </div>
  );
}






