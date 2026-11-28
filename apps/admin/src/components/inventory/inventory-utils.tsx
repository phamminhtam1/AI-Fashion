import type React from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import { cn } from "@/lib/utils";
import type {
  AdminProduct,
  InventoryDocumentListItem,
  InventoryItem,
} from "@/lib/api";

const API_URL = import.meta.env["VITE_API_URL"] ?? "http://localhost:3001";

export function resolveImageUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function fmtVND(n: number | null | undefined) {
  if (n == null) return "—";
  return Number(n).toLocaleString("vi-VN") + "₫";
}

export function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  return new Date(s).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function fmtDateParts(s: string | null | undefined) {
  if (!s) return { date: "—", time: "" };
  const d = new Date(s);
  return {
    date: d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }),
    time: d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
  };
}

export function toLocalDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function copyText(label: string, value: string) {
  void navigator.clipboard.writeText(value).then(
    () => toast.success(`Đã sao chép ${label}`),
    () => toast.error("Không copy được"),
  );
}

export function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const csv = rows
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type MainView = "stock" | "docs" | "doc_detail" | "form";
export type StockViewMode = "grouped" | "sku";
export type StockFilter = "all" | "low" | "out" | "safe";
export type DocStatusTab = "all" | "draft" | "submitted" | "approved" | "posted" | "void";
export type DocType = "receipt" | "issue" | "adjustment";

export type StockRow = InventoryItem & {
  incoming?: number | null;
};

export type DocRow = InventoryDocumentListItem & {
  warehouse_code?: string | null;
};

export type ProductColorGroup = {
  colorName: string;
  colorHex: string | null;
  variants: StockRow[];
};

export type ProductStockGroup = {
  productId: string;
  productName: string;
  categoryName: string | null;
  imageUrl: string | null;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  totalStockValueVnd: number;
  lowCount: number;
  outCount: number;
  safeCount: number;
  skuCount: number;
  sizes: string[];
  sizeRangeLabel: string;
  colors: ProductColorGroup[];
  rows: StockRow[];
};

export type CatalogVariant = {
  id: string;
  color: string;
  color_hex?: string | null;
  size: string;
  sku: string;
  available: number;
  on_hand?: number;
  reserved?: number;
  price_vnd?: number;
  cost_vnd?: number | null;
  image_url?: string | null;
};

export type CatalogProduct = {
  id: string;
  name: string;
  image_url?: string | null;
  variants: CatalogVariant[];
};

export type LineDraft = {
  product_id: string;
  variant_id: string;
  qty: string;
  direction: "in" | "out";
  sku?: string | undefined;
  product_name?: string | undefined;
  color_label?: string | null | undefined;
  size_label?: string | null | undefined;
  unit_cost_vnd?: number | undefined;
  cost_input?: string | undefined;
  image_url?: string | null | undefined;
};

// ─── Constants ───────────────────────────────────────────────────────────────

export const TYPE_LABEL: Record<DocType, string> = {
  receipt: "Nhập kho",
  issue: "Xuất kho",
  adjustment: "Điều chỉnh",
};

export const STATUS_LABEL: Record<string, string> = {
  draft: "Nháp",
  submitted: "Chờ duyệt",
  approved: "Đã duyệt",
  posted: "Đã ghi sổ",
  void: "Đã hủy",
};

export const STOCK_COLS = [
  { key: "product", label: "Sản phẩm" },
  { key: "variant", label: "Phân loại" },
  { key: "warehouse", label: "Kho" },
  { key: "available", label: "Khả dụng" },
  { key: "reserved", label: "Giữ chỗ" },
  { key: "incoming", label: "Đang về" },
  { key: "reorder", label: "Mức đặt lại" },
  { key: "status", label: "Trạng thái" },
] as const;

export type StockColKey = (typeof STOCK_COLS)[number]["key"];

export function isLow(row: InventoryItem) {
  return row.available > 0 && row.available <= row.reorder_point;
}

export function isOut(row: InventoryItem) {
  return row.available <= 0;
}

export function stockStatus(row: InventoryItem): { tone: Tone; label: string } {
  if (isOut(row)) return { tone: "red", label: "Hết hàng" };
  if (isLow(row)) return { tone: "amber", label: "Sắp hết" };
  return { tone: "green", label: "Còn hàng" };
}

const SIZE_ORDER_FALLBACK = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "3XL",
  "FREESIZE",
  "FREE",
  "FS",
];

function sizeFallbackRank(label: string) {
  const norm = label.trim().toUpperCase();
  const idx = SIZE_ORDER_FALLBACK.indexOf(norm);
  if (idx >= 0) return idx;
  const num = Number(norm);
  if (Number.isFinite(num)) return 100 + num;
  return 999;
}

export function sortSizes(
  labels: string[],
  orderHint?: Map<string, number>,
): string[] {
  return [...labels].sort((a, b) => {
    const oa = orderHint?.get(a);
    const ob = orderHint?.get(b);
    if (oa != null && ob != null && oa !== ob) return oa - ob;
    const ra = sizeFallbackRank(a);
    const rb = sizeFallbackRank(b);
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b, "vi");
  });
}

export function groupStockByProduct(rows: StockRow[]): ProductStockGroup[] {
  const byProduct = new Map<string, StockRow[]>();
  for (const r of rows) {
    const arr = byProduct.get(r.product_id);
    if (arr) arr.push(r);
    else byProduct.set(r.product_id, [r]);
  }

  const groups: ProductStockGroup[] = [];
  for (const [productId, pRows] of byProduct) {
    const first = pRows[0]!;
    const sizeOrder = new Map<string, number>();
    const sizeSet = new Set<string>();
    const byColor = new Map<string, ProductColorGroup>();

    let totalOnHand = 0;
    let totalReserved = 0;
    let totalAvailable = 0;
    let totalStockValueVnd = 0;
    let lowCount = 0;
    let outCount = 0;
    let coverImage: string | null = null;

    for (const r of pRows) {
      if (!coverImage && r.image_url) coverImage = r.image_url;
      const onHand = Number(r.on_hand) || 0;
      totalOnHand += onHand;
      totalReserved += Number(r.reserved) || 0;
      totalAvailable += Number(r.available) || 0;
      const unitCost =
        r.cost_vnd != null && Number(r.cost_vnd) > 0
          ? Number(r.cost_vnd)
          : r.price_vnd != null && Number(r.price_vnd) > 0
            ? Math.round(Number(r.price_vnd) * 0.45)
            : 0;
      totalStockValueVnd += onHand * unitCost;
      if (isOut(r)) outCount += 1;
      else if (isLow(r)) lowCount += 1;

      sizeSet.add(r.size_label);
      if (r.size_sort_order != null && !sizeOrder.has(r.size_label)) {
        sizeOrder.set(r.size_label, r.size_sort_order);
      }

      const colorKey = r.color_name || "Mặc định";
      let cg = byColor.get(colorKey);
      if (!cg) {
        cg = { colorName: colorKey, colorHex: r.color_hex ?? null, variants: [] };
        byColor.set(colorKey, cg);
      } else if (!cg.colorHex && r.color_hex) {
        cg.colorHex = r.color_hex;
      }
      cg.variants.push(r);
    }

    const sortedSizes = sortSizes(Array.from(sizeSet), sizeOrder);
    const colors = Array.from(byColor.values())
      .sort((a, b) => a.colorName.localeCompare(b.colorName, "vi", { numeric: true }))
      .map((cg) => ({
        ...cg,
        variants: [...cg.variants].sort(
          (a, b) => sortedSizes.indexOf(a.size_label) - sortedSizes.indexOf(b.size_label),
        ),
      }));

    const safeCount = Math.max(0, pRows.length - lowCount - outCount);
    const sizeRangeLabel =
      sortedSizes.length === 0
        ? "—"
        : sortedSizes.length === 1
          ? sortedSizes[0]!
          : `Size ${sortedSizes[0]}–${sortedSizes[sortedSizes.length - 1]}`;

    groups.push({
      productId,
      productName: first.product_name,
      categoryName: first.category_name ?? null,
      imageUrl: coverImage,
      totalOnHand,
      totalReserved,
      totalAvailable,
      totalStockValueVnd,
      lowCount,
      outCount,
      safeCount,
      skuCount: pRows.length,
      sizes: sortedSizes,
      sizeRangeLabel,
      colors,
      rows: pRows,
    });
  }

  return groups;
}

export function mapAdminProductsToCatalog(
  prods: AdminProduct[],
  invByVariant: Map<string, InventoryItem>,
): CatalogProduct[] {
  const list: CatalogProduct[] = [];
  for (const p of prods) {
    const coverImg =
      p.images?.[0] ||
      p.media?.find(
        (m) =>
          (m as { isCover?: boolean; is_cover?: boolean }).isCover ||
          (m as { isCover?: boolean; is_cover?: boolean }).is_cover,
      )?.url ||
      p.media?.[0]?.url ||
      null;
    const variants: CatalogVariant[] = [];
    for (const v of p.variants ?? []) {
      if (v.status === "archived" || v.status === "inactive") continue;
      const inv = invByVariant.get(v.id);
      const cw = p.colorways?.find((c) => c.id === v.colorway_id);
      const cwMedia =
        p.media?.find((m) => m.colorway_id === v.colorway_id)?.url ||
        cw?.thumbnail ||
        cw?.images?.[0];
      const variantImg = cwMedia || v.image_url || inv?.image_url || coverImg;

      variants.push({
        id: v.id,
        color: inv?.color_name ?? v.color?.name ?? v.color_name ?? "—",
        color_hex: inv?.color_hex ?? v.color?.hex ?? null,
        size: inv?.size_label ?? v.size?.label ?? v.size_label ?? "—",
        sku: v.sku,
        on_hand: inv?.on_hand ?? v.on_hand ?? 0,
        reserved: inv?.reserved ?? v.reserved ?? 0,
        available: inv?.available ?? v.available ?? 0,
        price_vnd: inv?.price_vnd ?? v.price_vnd ?? p.price_vnd ?? 0,
        cost_vnd:
          inv?.cost_vnd ??
          v.cost_vnd ??
          p.cost_vnd ??
          (v.price_vnd ? Math.round(v.price_vnd * 0.3) : null),
        image_url: variantImg,
      });
    }
    if (!variants.length) continue;
    variants.sort((a, b) => `${a.color} ${a.size}`.localeCompare(`${b.color} ${b.size}`, "vi"));
    list.push({ id: p.id, name: p.name, image_url: coverImg, variants });
  }
  list.sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return list;
}

export function matrixAxes(product: CatalogProduct) {
  const colors: string[] = [];
  const sizes: string[] = [];
  const colorHexByColor = new Map<string, string | null>();
  for (const v of product.variants) {
    if (!colors.includes(v.color)) {
      colors.push(v.color);
      colorHexByColor.set(v.color, v.color_hex ?? null);
    }
    if (!sizes.includes(v.size)) sizes.push(v.size);
  }
  colors.sort((a, b) => a.localeCompare(b, "vi"));
  const sortedSizes = sortSizes(sizes);
  const byKey = new Map(product.variants.map((v) => [`${v.color}||${v.size}`, v]));
  return { colors, sizes: sortedSizes, byKey, colorHexByColor };
}

// ─── Small UI helpers ────────────────────────────────────────────────────────

export type Tone = "green" | "amber" | "red" | "grey" | "violet";

const TONE_BADGE: Record<Tone, string> = {
  green: "liquid-badge-green",
  amber: "liquid-badge-amber",
  red: "liquid-badge-red",
  grey: "liquid-badge-neutral",
  violet: "liquid-badge-indigo",
};

export function DotPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={cn("liquid-badge", TONE_BADGE[tone])}>
      <span className="liquid-badge-dot" />
      {children}
    </span>
  );
}

export function MetricCard({
  icon,
  label,
  value,
  note,
  extra,
  variant = "card",
  tone = "neutral",
  active = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
  extra?: string;
  variant?: "card" | "strip" | "tile";
  tone?: "brand" | "neutral" | "warning" | "danger" | "success";
  active?: boolean;
  onClick?: () => void;
}) {
  const className = cn(
    "min-w-0",
    variant === "strip"
      ? "px-4 py-3"
      : active
        ? "liquid-glass-tile-active rounded-2xl px-4 py-3.5 text-white"
        : "liquid-glass-tile rounded-2xl px-4 py-3.5 text-[#1d1d1f]",
    onClick && "w-full cursor-pointer text-left",
  );
  const content = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className={cn("flex min-w-0 items-center gap-2 truncate text-sm font-medium", active ? "text-white/80" : "text-[#6e6e73]")}>
          {variant === "tile" && (
            <span className={cn("shrink-0 [&>svg]:size-4", active ? "text-white/90" : "text-[#1d1d1f]")}>{icon}</span>
          )}
          <span className="truncate">{label}</span>
        </span>
        {variant === "card" && (
          <span className={cn("shrink-0 [&>svg]:size-4", active ? "text-white/80" : "text-[#1d1d1f]")}>{icon}</span>
        )}
      </span>
      <span
        className={cn(
          "mt-1.5 block truncate font-semibold tracking-tight tabular-nums",
          variant === "tile" ? "text-2xl" : "text-xl",
          active ? "text-white" : "text-[#1d1d1f]",
        )}
        title={value}
      >
        <AnimatedValue value={value} />
      </span>
      <span className={cn("mt-1 flex items-center justify-between gap-2 text-sm", active ? "text-white/75" : "text-[#6e6e73]")}>
        <span className="truncate">{note}</span>
        {extra && <span className={cn("shrink-0 font-medium", active ? "text-white/80" : "text-[#6e6e73]")}>{extra}</span>}
      </span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" aria-pressed={active} onClick={onClick} className={className}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}

export function SelectBox({
  value,
  onChange,
  options,
  className,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  className?: string;
  label: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full appearance-none rounded-xl border border-black/[0.08] bg-white/80 pl-3 pr-8 text-sm font-semibold text-[#1d1d1f] backdrop-blur-sm outline-none transition focus:border-[#1d1d1f] focus:bg-white focus:ring-1 focus:ring-[#1d1d1f]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#6e6e73]" />
    </div>
  );
}

export function MenuItem({
  icon,
  label,
  onClick,
  destructive,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-xs px-2.5 py-1.5 text-left text-sm font-semibold transition-colors hover:bg-slate-50 cursor-pointer",
        destructive ? "text-rose-600 hover:bg-rose-50 font-semibold" : "text-slate-800",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
