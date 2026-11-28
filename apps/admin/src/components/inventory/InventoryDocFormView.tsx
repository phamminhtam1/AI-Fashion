import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  Loader2,
  Package,
  PackageMinus,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  DotPill,
  fmtVND,
  matrixAxes,
  resolveImageUrl,
  type CatalogProduct,
  type DocType,
  type LineDraft,
} from "./inventory-utils";

const REASON_PRESETS: Record<DocType, string[]> = {
  receipt: ["Nhập hàng từ xưởng may", "Nhập bổ sung SKU sắp hết", "Khách trả hàng hoàn kho"],
  issue: ["Xuất kho giao đơn hàng", "Xuất hàng chuyển cửa hàng", "Xuất mẫu chụp lookbook"],
  adjustment: ["Kiểm kê định kỳ cuối tháng", "Xử lý sai lệch tồn kho", "Hàng lỗi hỏng cần hủy"],
};

export function InventoryDocFormView({
  warehouseLabel,
  formType,
  setFormType,
  reason,
  setReason,
  linkedOrderId,
  lines,
  setLines,
  catalog,
  catalogLoading,
  productQuery,
  setProductQuery,
  matrixProductId,
  setMatrixProductId,
  saving,
  canCreateDocumentType,
  canApprove,
  onBack,
  onSaveDoc,
}: {
  warehouseLabel: string;
  formType: DocType;
  setFormType: (t: DocType) => void;
  reason: string;
  setReason: (r: string) => void;
  linkedOrderId: string | null;
  lines: LineDraft[];
  setLines: React.Dispatch<React.SetStateAction<LineDraft[]>>;
  catalog: CatalogProduct[];
  catalogLoading: boolean;
  productQuery: string;
  setProductQuery: (q: string) => void;
  matrixProductId: string;
  setMatrixProductId: (id: string) => void;
  saving: boolean;
  canCreateDocumentType: (t: DocType) => boolean;
  canApprove: boolean;
  onBack: () => void;
  onSaveDoc: (action: "draft" | "submit" | "post") => void;
}) {
  const [comboOpen, setComboOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [matrixQty, setMatrixQty] = useState<Record<string, string>>({});
  const [bulkFillValue, setBulkFillValue] = useState("");
  const [adjustMode, setAdjustMode] = useState<"actual" | "delta">("actual");
  const [deltaDir, setDeltaDir] = useState<"in" | "out">("in");

  useEffect(() => {
    if (!comboOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setComboOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [comboOpen]);

  const productIdsInLines = useMemo(
    () => new Set(lines.map((l) => l.product_id)),
    [lines],
  );

  const filteredCatalog = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.variants.some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            v.color.toLowerCase().includes(q) ||
            v.size.toLowerCase().includes(q),
        ),
    );
  }, [catalog, productQuery]);

  const matrixProduct = useMemo(
    () => catalog.find((p) => p.id === matrixProductId) ?? null,
    [catalog, matrixProductId],
  );

  const stockByVariantId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of catalog) {
      for (const v of p.variants) {
        map.set(v.id, v.on_hand ?? v.available ?? 0);
      }
    }
    return map;
  }, [catalog]);

  const issueOverflowCount = useMemo(() => {
    if (formType !== "issue") return 0;
    return lines.filter((l) => {
      const current = stockByVariantId.get(l.variant_id);
      return current !== undefined && (Number(l.qty) || 0) > current;
    }).length;
  }, [formType, lines, stockByVariantId]);

  const matrixDraftStats = useMemo(() => {
    if (!matrixProduct) return { cells: 0, units: 0 };
    let cells = 0;
    let units = 0;
    for (const v of matrixProduct.variants) {
      const raw = matrixQty[v.id]?.trim();
      if (!raw) continue;
      const entered = Number(raw);
      if (!Number.isFinite(entered)) continue;
      if (formType === "adjustment" && adjustMode === "actual") {
        if (entered < 0) continue;
        const diff = Math.round(entered) - (v.on_hand ?? v.available ?? 0);
        if (diff !== 0) {
          cells += 1;
          units += Math.abs(diff);
        }
      } else if (entered > 0) {
        cells += 1;
        units += Math.round(entered);
      }
    }
    return { cells, units };
  }, [matrixProduct, matrixQty, formType, adjustMode]);

  function applyQuickFillAll() {
    if (!matrixProduct) return;
    if (formType === "adjustment" && adjustMode === "actual") {
      const next: Record<string, string> = {};
      for (const v of matrixProduct.variants) {
        next[v.id] = String(v.on_hand ?? v.available ?? 0);
      }
      setMatrixQty(next);
      return;
    }
    const parsed = Number(bulkFillValue.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Nhập số lượng dương để điền nhanh");
      return;
    }
    const val = String(Math.round(parsed));
    const next: Record<string, string> = {};
    for (const v of matrixProduct.variants) {
      next[v.id] = val;
    }
    setMatrixQty(next);
  }

  function addMatrixToLines() {
    if (!matrixProduct) {
      toast.error("Vui lòng chọn sản phẩm trước");
      return;
    }

    const additions: LineDraft[] = [];
    for (const v of matrixProduct.variants) {
      const raw = matrixQty[v.id]?.trim();
      if (!raw) continue;
      const entered = Number(raw);
      if (!Number.isFinite(entered)) continue;

      let qty = 0;
      let dir: "in" | "out" = "in";

      if (formType === "receipt") {
        if (entered <= 0) continue;
        qty = Math.round(entered);
        dir = "in";
      } else if (formType === "issue") {
        if (entered <= 0) continue;
        qty = Math.round(entered);
        dir = "out";
      } else if (adjustMode === "actual") {
        if (entered < 0) continue;
        const currentOnHand = v.on_hand ?? v.available ?? 0;
        const diff = Math.round(entered) - currentOnHand;
        if (diff === 0) continue;
        qty = Math.abs(diff);
        dir = diff > 0 ? "in" : "out";
      } else {
        if (entered <= 0) continue;
        qty = Math.round(entered);
        dir = deltaDir;
      }

      const defaultCost =
        formType === "issue"
          ? (v.price_vnd ?? 0)
          : (v.cost_vnd ?? (v.price_vnd ? Math.round(v.price_vnd * 0.3) : 0));

      additions.push({
        product_id: matrixProduct.id,
        variant_id: v.id,
        qty: String(qty),
        direction: dir,
        sku: v.sku,
        product_name: matrixProduct.name,
        color_label: v.color,
        size_label: v.size,
        image_url: v.image_url ?? matrixProduct.image_url ?? null,
        unit_cost_vnd: defaultCost > 0 ? defaultCost : undefined,
        cost_input: defaultCost > 0 ? String(defaultCost) : "",
      });
    }

    if (!additions.length) {
      toast.error(
        formType === "adjustment" && adjustMode === "actual"
          ? "Chưa có ô nào khác với tồn hệ thống hiện tại"
          : "Nhập số lượng ít nhất một ô Màu × Size",
      );
      return;
    }

    setLines((prev) => {
      const next = [...prev];
      for (const a of additions) {
        const i = next.findIndex((l) => l.variant_id === a.variant_id);
        if (i >= 0) {
          next[i] = {
            ...next[i]!,
            qty:
              formType === "adjustment" && adjustMode === "actual"
                ? a.qty
                : String(Number(next[i]!.qty || 0) + Number(a.qty)),
            direction: a.direction,
            image_url: next[i]!.image_url || a.image_url,
            unit_cost_vnd: next[i]!.unit_cost_vnd ?? a.unit_cost_vnd,
            cost_input: next[i]!.cost_input ?? a.cost_input,
          };
        } else {
          next.push(a);
        }
      }
      return next;
    });

    setMatrixQty({});
    setBulkFillValue("");
    toast.success(`Đã thêm ${additions.length} phân loại vào phiếu`);
  }

  const totalQty = lines.reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const totalInQty = lines
    .filter((l) => l.direction === "in")
    .reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const totalOutQty = lines
    .filter((l) => l.direction === "out")
    .reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const totalAmount = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (l.unit_cost_vnd || 0), 0);
  const canCreateThisType = canCreateDocumentType(formType);
  const primaryAction: "post" | "submit" = canApprove ? "post" : "submit";
  const primaryLabel = canApprove ? "Ghi sổ cập nhật kho" : "Tạo & Gửi duyệt";

  const selectedProductThumb = resolveImageUrl(matrixProduct?.image_url);
  const selectedProductAvail = matrixProduct
    ? matrixProduct.variants.reduce((s, v) => s + (v.on_hand ?? v.available ?? 0), 0)
    : 0;

  return (
    <div className="space-y-5 pb-12">
      {/* Clean Single-Row Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Button
            variant="outline"
            size="icon"
            onClick={onBack}
            className="size-9 rounded-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Quay lại danh sách phiếu kho"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-slate-950 admin-page-title">Lập phiếu kho mới</h1>
              <DotPill
                tone={formType === "receipt" ? "green" : formType === "issue" ? "red" : "violet"}
              >
                {formType === "receipt"
                  ? "Phiếu nhập"
                  : formType === "issue"
                    ? "Phiếu xuất"
                    : "Kiểm kê / Điều chỉnh"}
              </DotPill>
            </div>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Kho thao tác: <span className="text-slate-700">Kho Tổng ({warehouseLabel})</span>
              {linkedOrderId && (
                <span className="ml-2 font-semibold text-[#1d1d1f] tabular-nums">
                  · Theo đơn #{linkedOrderId.slice(0, 8)}
                </span>
              )}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={onBack}
          className="h-9 rounded-xs border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Hủy
        </Button>
      </div>

      {/* Main 2-Column Editorial Layout */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* LEFT WORKSPACE: Product Picker + Matrix + Line Items Table */}
        <div className="min-w-0 space-y-5">
          {/* Card 1: Product Picker & Color × Size Matrix */}
          <section className="glass-surface rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  Thêm sản phẩm vào phiếu
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Tìm theo tên hoặc SKU, điền số lượng trực tiếp vào lưới Màu × Size
                </p>
              </div>
              {formType === "adjustment" && (
                <div className="inline-flex rounded-xs border border-slate-200 bg-slate-100/80 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustMode("actual");
                      setMatrixQty({});
                    }}
                    className={cn(
                      "rounded-xs px-3 py-1.5 text-sm font-medium cursor-pointer transition-colors",
                      adjustMode === "actual"
                        ? "bg-white text-slate-950 border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-950",
                    )}
                  >
                    Đếm thực tế (Tự tính ±)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustMode("delta");
                      setMatrixQty({});
                    }}
                    className={cn(
                      "rounded-xs px-3 py-1.5 text-sm font-medium cursor-pointer transition-colors",
                      adjustMode === "delta"
                        ? "bg-white text-slate-950 border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-950",
                    )}
                  >
                    Nhập chênh lệch
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4 p-5">
              {/* Single Inline Search Autocomplete */}
              <div ref={pickerRef} className="relative">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    ref={inputRef}
                    value={productQuery}
                    onFocus={() => setComboOpen(true)}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setComboOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setComboOpen(false);
                    }}
                    placeholder="Nhập tên sản phẩm hoặc mã SKU để tìm và chọn…"
                    className="h-10 rounded-xs border-slate-200 bg-white pl-9.5 pr-9 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1d1d1f] focus:ring-1 focus:ring-[#1d1d1f]"
                  />
                  {catalogLoading ? (
                    <Loader2 className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-[#1d1d1f]" />
                  ) : (
                    productQuery && (
                      <button
                        type="button"
                        aria-label="Xóa từ khóa"
                        onClick={() => {
                          setProductQuery("");
                          setComboOpen(true);
                          inputRef.current?.focus();
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-xs p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </button>
                    )
                  )}
                </div>

                {comboOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-sm border border-slate-200 bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2 text-xs font-medium text-slate-500">
                      <span>
                        {catalogLoading
                          ? "Đang tìm kiếm…"
                          : `Hiển thị ${filteredCatalog.length} sản phẩm`}
                      </span>
                      <span>Bấm chọn để mở lưới Màu × Size</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {catalogLoading && filteredCatalog.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                          <Loader2 className="size-4 animate-spin text-[#1d1d1f]" />
                          Đang tìm sản phẩm…
                        </div>
                      ) : filteredCatalog.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">
                          Không tìm thấy sản phẩm phù hợp với "{productQuery}".
                        </p>
                      ) : (
                        filteredCatalog.map((p) => {
                          const imgUrl = resolveImageUrl(p.image_url);
                          const totalAvail = p.variants.reduce((s, v) => s + v.available, 0);
                          const selected = p.id === matrixProductId;
                          const alreadyAdded = productIdsInLines.has(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setMatrixProductId(p.id);
                                setMatrixQty({});
                                setBulkFillValue("");
                                setProductQuery("");
                                setComboOpen(false);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 cursor-pointer",
                                selected && "bg-[#f2f2f5]/65",
                              )}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-3">
                                <div className="size-10 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-100">
                                  {imgUrl ? (
                                    <img
                                      src={imgUrl}
                                      alt={p.name}
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <Package className="size-full p-2 text-slate-400" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-semibold text-slate-900">
                                    {p.name}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    <span>{p.variants.length} phân loại</span>
                                    {alreadyAdded && (
                                      <span className="rounded-xs border border-[#1d1d1f]/25 bg-[#f2f2f5] px-1.5 py-0.5 text-xs font-medium text-[#1d1d1f]">
                                        Đã có trong phiếu
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-3">
                                <span
                                  className={cn(
                                    "text-sm font-semibold tabular-nums",
                                    totalAvail <= 0
                                      ? "text-rose-600"
                                      : totalAvail <= 10
                                        ? "text-amber-700"
                                        : "text-emerald-700",
                                  )}
                                >
                                  Khả dụng: {totalAvail.toLocaleString("vi-VN")}
                                </span>
                                {selected && <Check className="size-4 text-[#1d1d1f]" />}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {matrixProduct ? (
                (() => {
                  const { colors, sizes, byKey, colorHexByColor } = matrixAxes(matrixProduct);
                  return (
                    <div className="space-y-3">
                      {/* Selected product bar + Quick fill */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="size-9 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-white">
                            {selectedProductThumb ? (
                              <img
                                src={selectedProductThumb}
                                alt={matrixProduct.name}
                                className="size-full object-cover"
                              />
                            ) : (
                              <Package className="size-full p-2 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {matrixProduct.name}
                            </p>
                            <p className="text-sm text-slate-500 tabular-nums">
                              {colors.length} màu · {sizes.length} size · Tổng tồn kho:{" "}
                              <span className="font-medium text-slate-700">
                                {selectedProductAvail.toLocaleString("vi-VN")}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {formType === "adjustment" && adjustMode === "delta" && (
                            <div className="inline-flex rounded-xs border border-slate-200 bg-white p-0.5 text-sm">
                              <button
                                type="button"
                                onClick={() => setDeltaDir("in")}
                                className={cn(
                                  "rounded-xs px-2.5 py-1 font-medium cursor-pointer",
                                  deltaDir === "in"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "text-slate-600",
                                )}
                              >
                                + Tăng
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeltaDir("out")}
                                className={cn(
                                  "rounded-xs px-2.5 py-1 font-medium cursor-pointer",
                                  deltaDir === "out"
                                    ? "bg-rose-50 text-rose-700"
                                    : "text-slate-600",
                                )}
                              >
                                - Giảm
                              </button>
                            </div>
                          )}

                          {formType === "adjustment" && adjustMode === "actual" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={applyQuickFillAll}
                              className="h-9 rounded-xs border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Điền theo tồn hệ thống
                            </Button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                min={1}
                                placeholder="SL"
                                value={bulkFillValue}
                                onChange={(e) => setBulkFillValue(e.target.value)}
                                className="h-9 w-16 rounded-xs border-slate-200 bg-white text-center text-sm font-medium tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={applyQuickFillAll}
                                className="h-9 rounded-xs border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Điền tất cả
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Well-proportioned Color × Size Matrix */}
                      <div className="overflow-x-auto rounded-xs border border-slate-200">
                        <table className="w-full text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                            <tr>
                              <th className="min-w-[130px] px-3.5 py-2.5 text-left font-medium">
                                Màu sắc
                              </th>
                              {sizes.map((sz) => (
                                <th
                                  key={sz}
                                  className="w-24 px-2 py-2.5 text-center font-medium tabular-nums"
                                >
                                  Size {sz}
                                </th>
                              ))}
                              <th className="w-24 px-3.5 py-2.5 text-right font-medium tabular-nums">
                                Đang chọn
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {colors.map((color) => {
                              const hex = colorHexByColor.get(color);
                              const rowDraftSum = sizes.reduce((sum, sz) => {
                                const v = byKey.get(`${color}||${sz}`);
                                if (!v) return sum;
                                const raw = matrixQty[v.id]?.trim();
                                if (!raw) return sum;
                                const entered = Number(raw);
                                if (!Number.isFinite(entered)) return sum;
                                if (formType === "adjustment" && adjustMode === "actual") {
                                  if (entered < 0) return sum;
                                  return sum + Math.abs(Math.round(entered) - (v.on_hand ?? v.available ?? 0));
                                }
                                return entered > 0 ? sum + Math.round(entered) : sum;
                              }, 0);

                              return (
                                <tr key={color} className="hover:bg-slate-50/40">
                                  <td className="px-3.5 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      {hex && (
                                        <span
                                          className="size-2.5 shrink-0 rounded-full border border-slate-300"
                                          style={{ backgroundColor: hex }}
                                        />
                                      )}
                                      <span>{color}</span>
                                    </div>
                                  </td>
                                  {sizes.map((sz) => {
                                    const v = byKey.get(`${color}||${sz}`);
                                    if (!v) {
                                      return (
                                        <td
                                          key={sz}
                                          className="px-2 py-2.5 text-center text-slate-300"
                                        >
                                          —
                                        </td>
                                      );
                                    }
                                    const currentOnHand = v.on_hand ?? v.available ?? 0;
                                    const rawVal = matrixQty[v.id] ?? "";
                                    const parsedVal = rawVal === "" ? null : Number(rawVal);
                                    const actualDiff =
                                      formType === "adjustment" &&
                                      adjustMode === "actual" &&
                                      parsedVal !== null &&
                                      Number.isFinite(parsedVal)
                                        ? Math.round(parsedVal) - currentOnHand
                                        : null;
                                    const overIssue =
                                      formType === "issue" &&
                                      parsedVal !== null &&
                                      Number.isFinite(parsedVal) &&
                                      parsedVal > currentOnHand;

                                    return (
                                      <td key={sz} className="px-2 py-2 text-center align-top">
                                        <Input
                                          className={cn(
                                            "mx-auto h-8 w-20 rounded-xs border-slate-200 bg-white px-1.5 text-center text-sm font-medium tabular-nums focus:border-[#1d1d1f] placeholder:text-xs placeholder:font-normal placeholder:text-slate-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                            overIssue && "border-rose-300 bg-rose-50/40 text-rose-700",
                                          )}
                                          type="number"
                                          min={0}
                                          placeholder={
                                            formType === "adjustment" && adjustMode === "actual"
                                              ? String(currentOnHand)
                                              : "0"
                                          }
                                          value={rawVal}
                                          onChange={(e) =>
                                            setMatrixQty((q) => ({ ...q, [v.id]: e.target.value }))
                                          }
                                        />
                                        <div className="mt-1 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                          <span>Tồn {currentOnHand}</span>
                                          {actualDiff !== null && actualDiff !== 0 && (
                                            <span
                                              className={cn(
                                                "ml-1 font-semibold",
                                                actualDiff > 0 ? "text-emerald-700" : "text-rose-700",
                                              )}
                                            >
                                              {actualDiff > 0 ? `+${actualDiff}` : actualDiff}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                    );
                                  })}
                                  <td className="px-3.5 py-2.5 text-right tabular-nums text-sm font-semibold text-slate-700">
                                    {rowDraftSum > 0 ? rowDraftSum : "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Footer action inside Matrix Card */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-sm text-slate-500">
                          {matrixDraftStats.cells > 0 ? (
                            <>
                              Đang chọn{" "}
                              <strong className="font-semibold text-slate-900 tabular-nums">
                                {matrixDraftStats.cells} phân loại · {matrixDraftStats.units} cái
                              </strong>
                            </>
                          ) : formType === "adjustment" && adjustMode === "actual" ? (
                            "Nhập số đếm thực tế vào ô khác với tồn kho để tự động tính chênh lệch"
                          ) : (
                            "Nhập số lượng cần thêm ở các ô Màu × Size"
                          )}
                        </span>
                        <div className="flex items-center gap-2">
                          {matrixDraftStats.cells > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setMatrixQty({})}
                              className="h-9 px-3 text-sm text-slate-600 hover:text-slate-900 rounded-xs cursor-pointer"
                            >
                              Xóa ô vừa nhập
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            onClick={addMatrixToLines}
                            className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
                          >
                            <Plus className="size-3.5" />
                            <span>Thêm vào danh sách</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="rounded-xs border border-dashed border-slate-200 bg-slate-50/40 py-8 text-center">
                  <Package className="mx-auto size-7 text-slate-300 stroke-[1.5]" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    Chưa chọn sản phẩm
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Mở ô tìm kiếm phía trên để chọn mẫu và nhập nhanh số lượng theo Màu × Size.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Card 2: Line Items Table */}
          <section className="glass-surface overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-semibold text-slate-950">Danh sách hàng trong phiếu</h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-sm font-medium text-slate-700 tabular-nums">
                  {lines.length} dòng
                </span>
                {issueOverflowCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-sm font-medium text-rose-700">
                    <AlertTriangle className="size-3.5" />
                    {issueOverflowCount} dòng vượt tồn kho
                  </span>
                )}
              </div>

              {lines.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLines([])}
                  className="h-8 gap-1 rounded-xs px-3 text-sm font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                  <span>Xóa hết</span>
                </Button>
              )}
            </div>

            {lines.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-slate-600">
                  Danh sách hiện đang trống
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  Các phân loại được thêm từ lưới Màu × Size sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                    <tr>
                      <th className="py-2.5 pl-5 pr-3 font-medium">Sản phẩm & phân loại</th>
                      {formType === "adjustment" && (
                        <th className="px-3 py-2.5 text-center font-medium w-24">Chiều</th>
                      )}
                      <th className="px-3 py-2.5 text-right font-medium w-36">
                        {formType === "issue" ? "Đơn giá hóa đơn" : "Đơn giá vốn (₫)"}
                      </th>
                      <th className="px-3 py-2.5 text-center font-medium w-32">Số lượng</th>
                      <th className="px-3 py-2.5 text-right font-medium w-32">Thành tiền</th>
                      <th className="py-2.5 pl-2 pr-4 text-right font-medium w-14" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lines.map((line, idx) => {
                      const p = catalog.find((x) => x.id === line.product_id);
                      const v = p?.variants.find((x) => x.id === line.variant_id);
                      const displayName = p?.name ?? line.product_name ?? "Sản phẩm";
                      const variantLabel = v
                        ? `${v.color} · Size ${v.size}`
                        : [line.color_label, line.size_label ? `Size ${line.size_label}` : null]
                            .filter(Boolean)
                            .join(" · ") || "—";
                      const displaySku = v?.sku ?? line.sku ?? "—";
                      const img = line.image_url || v?.image_url || p?.image_url || null;
                      const imgUrl = resolveImageUrl(img);
                      const lineQty = Number(line.qty) || 0;
                      const lineCost = line.unit_cost_vnd || 0;
                      const lineTotal = lineQty * lineCost;
                      const knownStock = v?.on_hand ?? v?.available;
                      const isOverStock =
                        formType === "issue" && knownStock !== undefined && lineQty > knownStock;

                      return (
                        <tr
                          key={`${line.variant_id}-${idx}`}
                          className={cn(
                            "transition-colors hover:bg-slate-50/60",
                            isOverStock && "bg-rose-50/40",
                          )}
                        >
                          <td className="py-3 pl-5 pr-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative size-10 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-50">
                                {imgUrl ? (
                                  <img
                                    src={imgUrl}
                                    alt={displayName}
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <div className="flex size-full items-center justify-center text-slate-400">
                                    <Package className="size-4 stroke-[1.5]" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p
                                  className="truncate text-sm font-medium text-slate-900"
                                  title={displayName}
                                >
                                  {displayName}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  <span className="font-medium text-slate-700">{variantLabel}</span>
                                  <span className="text-slate-300">·</span>
                                  <span className="tabular-nums">{displaySku}</span>
                                </div>
                                {isOverStock && (
                                  <p className="mt-0.5 text-xs font-medium text-rose-600 tabular-nums">
                                    Vượt tồn hiện có ({knownStock})
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {formType === "adjustment" && (
                            <td className="px-3 py-3 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setLines((ls) =>
                                    ls.map((l, i) =>
                                      i === idx
                                        ? { ...l, direction: l.direction === "in" ? "out" : "in" }
                                        : l,
                                    ),
                                  )
                                }
                                className={cn(
                                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-pointer",
                                  line.direction === "in"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-rose-200 bg-rose-50 text-rose-700",
                                )}
                                title="Bấm để đảo chiều"
                              >
                                {line.direction === "in" ? "+ Nhập" : "- Xuất"}
                              </button>
                            </td>
                          )}

                          <td className="px-3 py-3 text-right">
                            {formType === "issue" ? (
                              <span className="text-sm font-medium text-slate-900 tabular-nums">
                                {fmtVND(lineCost)}
                              </span>
                            ) : (
                              <div className="inline-flex items-center relative">
                                <Input
                                  type="number"
                                  min={0}
                                  step={1000}
                                  placeholder="0"
                                  value={
                                    line.cost_input ??
                                    (line.unit_cost_vnd != null ? String(line.unit_cost_vnd) : "")
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const parsed = val === "" ? undefined : Number(val);
                                    setLines((ls) =>
                                      ls.map((l, i) =>
                                        i === idx
                                          ? { ...l, cost_input: val, unit_cost_vnd: parsed }
                                          : l,
                                      ),
                                    );
                                  }}
                                  className="h-8 w-28 pr-6 text-right tabular-nums text-sm font-medium text-slate-900 bg-white rounded-xs border-slate-200 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <span className="pointer-events-none absolute right-2 text-xs text-slate-400">
                                  ₫
                                </span>
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-3 text-center">
                            <div className="inline-flex items-center gap-1 justify-center">
                              <button
                                type="button"
                                onClick={() => {
                                  const cur = Math.max(1, (Number(line.qty) || 1) - 1);
                                  setLines((ls) =>
                                    ls.map((l, i) =>
                                      i === idx ? { ...l, qty: String(cur) } : l,
                                    ),
                                  );
                                }}
                                className="size-7 rounded-xs border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center text-sm font-medium cursor-pointer"
                              >
                                -
                              </button>
                              <Input
                                type="number"
                                min={1}
                                value={line.qty}
                                onChange={(e) =>
                                  setLines((ls) =>
                                    ls.map((l, i) =>
                                      i === idx ? { ...l, qty: e.target.value } : l,
                                    ),
                                  )
                                }
                                className="h-7 w-12 text-center tabular-nums text-sm font-semibold text-slate-950 bg-white rounded-xs border-slate-200 px-1 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const cur = (Number(line.qty) || 0) + 1;
                                  setLines((ls) =>
                                    ls.map((l, i) =>
                                      i === idx ? { ...l, qty: String(cur) } : l,
                                    ),
                                  );
                                }}
                                className="size-7 rounded-xs border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center text-sm font-medium cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>

                          <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums text-slate-950">
                            {fmtVND(lineTotal)}
                          </td>

                          <td className="py-3 pl-2 pr-4 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))}
                              className="size-7.5 rounded-xs text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Xóa dòng này"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT STICKY SIDEBAR: Document Info + Summary & Submit */}
        <aside className="space-y-4 lg:sticky lg:top-6">
          {/* Card A: Document Metadata */}
          <section className="rounded-sm border border-slate-200/90 bg-white p-4 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Thông tin chứng từ</h2>
              <p className="mt-0.5 text-sm text-slate-500">Loại phiếu và lý do luân chuyển</p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Loại nghiệp vụ
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-xs border border-slate-200 bg-slate-100/80 p-0.5">
                  {(
                    [
                      ["receipt", "Nhập kho", PackagePlus, "text-emerald-700"],
                      ["issue", "Xuất kho", PackageMinus, "text-rose-700"],
                      ["adjustment", "Kiểm kê", ArrowRightLeft, "text-[#1d1d1f]"],
                    ] as const
                  )
                    .filter(([t]) => canCreateDocumentType(t))
                    .map(([t, lbl, Icon, activeTone]) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setFormType(t);
                          setMatrixQty({});
                        }}
                        className={cn(
                          "flex items-center justify-center gap-1 rounded-xs py-1.5 text-sm font-semibold transition-colors cursor-pointer",
                          formType === t
                            ? cn("bg-white border border-slate-200/80", activeTone)
                            : "text-slate-600 hover:text-slate-950",
                        )}
                      >
                        <Icon className="size-3.5" />
                        <span>{lbl}</span>
                      </button>
                    ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Lý do lập phiếu</label>
                <Input
                  className="mt-1.5 h-9 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1d1d1f] focus:ring-1 focus:ring-[#1d1d1f]"
                  placeholder="Ví dụ: Nhập hàng may từ xưởng..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {REASON_PRESETS[formType].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      className={cn(
                        "rounded-xs border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        reason === preset
                          ? "border-[#1d1d1f]/40 bg-[#f2f2f5] text-[#1d1d1f]"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900",
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Kho thao tác</span>
                  <span className="font-medium text-slate-900">Kho Tổng ({warehouseLabel})</span>
                </div>
                {linkedOrderId && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Đơn hàng liên kết</span>
                    <span className="font-semibold text-[#1d1d1f] tabular-nums">
                      #{linkedOrderId.slice(0, 8)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Card B: Totals & Confirm Actions */}
          <section className="rounded-sm border border-slate-200/90 bg-white p-4 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-base font-semibold text-slate-950">Tổng kết phiếu</h2>

            <div className="space-y-2 border-y border-slate-100 py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Số mặt hàng</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {lines.length} phân loại
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Tổng số lượng</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {totalQty.toLocaleString("vi-VN")} cái
                </span>
              </div>
              {formType === "adjustment" && lines.length > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Chi tiết tăng / giảm</span>
                  <span className="tabular-nums font-medium">
                    <span className="text-emerald-700">+{totalInQty}</span>
                    <span className="mx-1 text-slate-300">/</span>
                    <span className="text-rose-700">-{totalOutQty}</span>
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-1">
                <span className="font-medium text-slate-700">
                  {formType === "issue" ? "Tổng giá trị xuất" : "Tổng giá trị vốn"}
                </span>
                <span className="text-lg font-bold text-[#1d1d1f] tabular-nums">
                  {totalAmount > 0 ? fmtVND(totalAmount) : "—"}
                </span>
              </div>
            </div>

            {issueOverflowCount > 0 && (
              <div className="flex items-start gap-2 rounded-xs border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>
                  Có {issueOverflowCount} dòng vượt quá số tồn kho hiện có, có thể bị từ chối khi ghi
                  sổ.
                </span>
              </div>
            )}

            <div className="space-y-2 pt-0.5">
              <Button
                disabled={saving || !lines.length || !canCreateThisType}
                onClick={() => onSaveDoc(primaryAction)}
                className="h-9.5 w-full gap-1.5 rounded-xs bg-[#1d1d1f] text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                <span>{primaryLabel}</span>
              </Button>

              <div className={cn("grid gap-2", canApprove ? "grid-cols-2" : "grid-cols-1")}>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving || !lines.length || !canCreateThisType}
                  onClick={() => onSaveDoc("draft")}
                  className="h-9 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Lưu nháp
                </Button>
                {canApprove && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !lines.length || !canCreateThisType}
                    onClick={() => onSaveDoc("submit")}
                    className="h-9 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Gửi chờ duyệt
                  </Button>
                )}
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
