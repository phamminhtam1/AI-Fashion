import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ExternalLink,
  History,
  LayoutGrid,
  Loader2,
  Package,
  PackageMinus,
  PackagePlus,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi, type InventoryItem, type InventoryMovement } from "@/lib/api";
import { adminErrorMessage } from "@/lib/admin-language";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  TYPE_LABEL,
  fmtDate,
  fmtVND,
  isLow,
  isOut,
  resolveImageUrl,
  type DocType,
  type ProductStockGroup,
} from "./inventory-utils";

export function ProductStockDrawer({
  group,
  open,
  onOpenChange,
  canReceive,
  canIssue,
  canAdjust,
  canEditReorder,
  onQuickAction,
  onReorderUpdated,
  onOpenDocument,
  onOpenProductPage,
}: {
  group: ProductStockGroup | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canReceive: boolean;
  canIssue: boolean;
  canAdjust: boolean;
  canEditReorder: boolean;
  onQuickAction: (group: ProductStockGroup, type: DocType) => void;
  onReorderUpdated: (variantId: string, nextReorderPoint: number) => void;
  onOpenDocument: (docId: string, docCode?: string) => void;
  onOpenProductPage: (productId: string) => void;
}) {
  const [tab, setTab] = useState<"matrix" | "movements">("matrix");
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [movementSkuFilter, setMovementSkuFilter] = useState<string>("all");

  // Inline reorder point edit state
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [reorderInput, setReorderInput] = useState("");
  const [savingReorder, setSavingReorder] = useState(false);

  const productId = group?.productId ?? null;

  useEffect(() => {
    setTab("matrix");
    setMovementSkuFilter("all");
    setEditingVariantId(null);
  }, [productId, open]);

  useEffect(() => {
    if (!open || !productId || tab !== "movements") return;
    let alive = true;
    setLoadingMovements(true);
    adminApi
      .inventoryMovements({ productId, limit: 80 })
      .then((res) => {
        if (alive) setMovements(res.items);
      })
      .catch((e) => {
        if (alive) {
          toast.error(e instanceof Error ? adminErrorMessage(e) : "Không tải được thẻ kho");
        }
      })
      .finally(() => {
        if (alive) setLoadingMovements(false);
      });
    return () => {
      alive = false;
    };
  }, [open, productId, tab]);

  const cellByColorSize = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    if (!group) return map;
    for (const r of group.rows) {
      map.set(`${r.color_name}||${r.size_label}`, r);
    }
    return map;
  }, [group]);

  const filteredMovements = useMemo(() => {
    if (movementSkuFilter === "all") return movements;
    return movements.filter((m) => m.variant_id === movementSkuFilter);
  }, [movements, movementSkuFilter]);

  async function saveReorderPoint(variantId: string) {
    const parsed = Number(reorderInput);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 99999) {
      toast.error("Mức đặt lại phải là số nguyên từ 0 đến 99.999");
      return;
    }
    setSavingReorder(true);
    try {
      const res = await adminApi.updateReorderPoint(variantId, parsed);
      onReorderUpdated(res.variant_id, res.reorder_point);
      setEditingVariantId(null);
      toast.success(`Đã cập nhật mức đặt lại thành ${res.reorder_point}`);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Không cập nhật được mức đặt lại");
    } finally {
      setSavingReorder(false);
    }
  }

  const coverUrl = resolveImageUrl(group?.imageUrl);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl bg-white border-l border-slate-200"
      >
        {group && (
          <>
            {/* Sticky Header */}
            <SheetHeader className="border-b border-slate-200 bg-slate-50/60 px-6 py-4 pr-12 text-left">
              <div className="flex items-start gap-3.5">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-white">
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={group.productName}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-slate-400">
                      <Package className="size-5 stroke-[1.5]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <SheetTitle className="truncate text-base font-semibold text-slate-950">
                      {group.productName}
                    </SheetTitle>
                    <button
                      type="button"
                      onClick={() => onOpenProductPage(group.productId)}
                      className="shrink-0 rounded-xs p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 transition-colors cursor-pointer"
                      title="Mở trang chi tiết sản phẩm"
                    >
                      <ExternalLink className="size-3.5" />
                    </button>
                  </div>
                  <SheetDescription className="mt-0.5 text-sm font-medium text-slate-500">
                    {group.categoryName ? `${group.categoryName} · ` : ""}
                    {group.colors.length} màu · {group.skuCount} phân loại SKU
                  </SheetDescription>

                  {/* Summary Metrics */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <span className="inline-flex items-center gap-1.5 rounded-xs border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-800 tabular-nums">
                      Thực tế:{" "}
                      <strong className="text-slate-950">
                        {group.totalOnHand.toLocaleString("vi-VN")}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xs border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 font-semibold text-emerald-800 tabular-nums">
                      Khả dụng:{" "}
                      <strong>{group.totalAvailable.toLocaleString("vi-VN")}</strong>
                    </span>
                    {group.totalReserved > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-xs border border-amber-200 bg-amber-50/80 px-2.5 py-1 font-semibold text-amber-800 tabular-nums">
                        Giữ chỗ:{" "}
                        <strong>{group.totalReserved.toLocaleString("vi-VN")}</strong>
                      </span>
                    )}
                    {(group.lowCount > 0 || group.outCount > 0) && (
                      <span className="inline-flex items-center gap-1 rounded-xs border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
                        <AlertTriangle className="size-3.5" />
                        {group.outCount > 0 ? `${group.outCount} hết` : ""}
                        {group.outCount > 0 && group.lowCount > 0 ? " · " : ""}
                        {group.lowCount > 0 ? `${group.lowCount} sắp hết` : ""}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/[0.06]">
                <div className="inline-flex rounded-xl border border-black/[0.08] bg-black/[0.04] p-0.5">
                  <button
                    type="button"
                    onClick={() => setTab("matrix")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all cursor-pointer",
                      tab === "matrix"
                        ? "bg-white text-[#1d1d1f] shadow-xs"
                        : "text-[#6e6e73] hover:text-[#1d1d1f]",
                    )}
                  >
                    <LayoutGrid className="size-3.5" />
                    Ma trận tồn kho
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("movements")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all cursor-pointer",
                      tab === "movements"
                        ? "bg-white text-[#1d1d1f] shadow-xs"
                        : "text-[#6e6e73] hover:text-[#1d1d1f]",
                    )}
                  >
                    <History className="size-3.5" />
                    Thẻ kho (Lịch sử)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {canReceive && (
                    <Button
                      size="sm"
                      onClick={() => onQuickAction(group, "receipt")}
                      className="h-8.5 gap-1 rounded-xs bg-[#1d1d1f] px-3 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
                    >
                      <PackagePlus className="size-3.5" />
                      Nhập thêm
                    </Button>
                  )}
                  {canIssue && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onQuickAction(group, "issue")}
                      className="h-8.5 gap-1 rounded-xs border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <PackageMinus className="size-3.5" />
                      Xuất
                    </Button>
                  )}
                  {canAdjust && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onQuickAction(group, "adjustment")}
                      className="h-8.5 gap-1 rounded-xs border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowRightLeft className="size-3.5" />
                      Kiểm kê
                    </Button>
                  )}
                </div>
              </div>
            </SheetHeader>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {tab === "matrix" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
                    <span>
                      Mỗi ô hiển thị <strong className="text-slate-800">Khả dụng</strong> (số trên)
                      và <strong className="text-slate-800">Thực tế / Giữ chỗ</strong>.
                    </span>
                    {canEditReorder && (
                      <span>Bấm biểu tượng bút để sửa mức cảnh báo đặt lại.</span>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-xs border border-slate-200">
                    <table className="w-full min-w-max text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50/80 text-sm font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2.5 min-w-[130px]">Màu sắc</th>
                          {group.sizes.map((sz) => (
                            <th key={sz} className="px-3 py-2.5 text-center min-w-[110px]">
                              Size {sz}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.colors.map((cg) => (
                          <tr key={cg.colorName} className="hover:bg-slate-50/40">
                            <td className="px-3.5 py-3 align-middle">
                              <div className="flex items-center gap-2">
                                {cg.colorHex && (
                                  <span
                                    className="size-3.5 shrink-0 rounded-full border border-slate-300"
                                    style={{ backgroundColor: cg.colorHex }}
                                  />
                                )}
                                <span className="font-semibold text-slate-900">{cg.colorName}</span>
                              </div>
                            </td>
                            {group.sizes.map((sz) => {
                              const cell = cellByColorSize.get(`${cg.colorName}||${sz}`);
                              if (!cell) {
                                return (
                                  <td
                                    key={sz}
                                    className="px-3 py-3 text-center text-slate-300 font-medium"
                                  >
                                    —
                                  </td>
                                );
                              }
                              const out = isOut(cell);
                              const low = isLow(cell);
                              const isPopoverOpen = editingVariantId === cell.variant_id;
                              return (
                                <td key={sz} className="px-2 py-2.5 text-center align-top">
                                  <div
                                    className={cn(
                                      "rounded-xs border px-2.5 py-2 transition-colors",
                                      out
                                        ? "border-rose-200 bg-rose-50/70"
                                        : low
                                          ? "border-amber-200 bg-amber-50/70"
                                          : "border-slate-200 bg-white",
                                    )}
                                  >
                                    <div
                                      className={cn(
                                        "text-base font-bold tabular-nums leading-tight",
                                        out
                                          ? "text-rose-700"
                                          : low
                                            ? "text-amber-700"
                                            : "text-emerald-700",
                                      )}
                                    >
                                      {cell.available}
                                    </div>
                                    <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                                      Thực tế {cell.on_hand}
                                      {cell.reserved > 0 ? ` · Giữ ${cell.reserved}` : ""}
                                    </div>
                                    <div className="mt-1 flex items-center justify-center gap-1 text-xs text-slate-500">
                                      <span className="tabular-nums">Min: {cell.reorder_point}</span>
                                      {canEditReorder && (
                                        <Popover
                                          open={isPopoverOpen}
                                          onOpenChange={(nextOpen) => {
                                            if (nextOpen) {
                                              setEditingVariantId(cell.variant_id);
                                              setReorderInput(String(cell.reorder_point));
                                            } else {
                                              setEditingVariantId(null);
                                            }
                                          }}
                                        >
                                          <PopoverTrigger asChild>
                                            <button
                                              type="button"
                                              className="rounded-xs p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
                                              title={`Đổi mức đặt lại cho ${cell.sku}`}
                                            >
                                              <Pencil className="size-3" />
                                            </button>
                                          </PopoverTrigger>
                                          <PopoverContent align="center" className="w-52 p-3 rounded-xs shadow-xl">
                                            <p className="text-xs font-semibold text-slate-900">
                                              Mức đặt lại ({cell.color_name} · {cell.size_label})
                                            </p>
                                            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                              SKU: {cell.sku}
                                            </p>
                                            <div className="mt-2 flex items-center gap-1.5">
                                              <Input
                                                type="number"
                                                min={0}
                                                value={reorderInput}
                                                onChange={(e) => setReorderInput(e.target.value)}
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter") {
                                                    void saveReorderPoint(cell.variant_id);
                                                  }
                                                }}
                                                className="h-8 text-sm font-semibold tabular-nums rounded-xs"
                                              />
                                              <Button
                                                size="sm"
                                                disabled={savingReorder}
                                                onClick={() => void saveReorderPoint(cell.variant_id)}
                                                className="h-8 px-2.5 rounded-xs bg-[#1d1d1f] text-white hover:bg-[#323236]"
                                              >
                                                {savingReorder ? (
                                                  <Loader2 className="size-3.5 animate-spin" />
                                                ) : (
                                                  <Check className="size-3.5" />
                                                )}
                                              </Button>
                                            </div>
                                          </PopoverContent>
                                        </Popover>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* SKU list quick reference */}
                  <div className="rounded-xs border border-slate-200 bg-slate-50/50 p-3.5">
                    <p className="text-sm font-semibold text-slate-700 mb-2">
                      Chi tiết mã SKU & giá trị
                    </p>
                    <div className="divide-y divide-slate-200/70">
                      {group.rows.map((r) => (
                        <div
                          key={r.variant_id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {r.sku}
                            </span>
                            <span className="rounded-xs bg-white border border-slate-200 px-1.5 py-0.5 text-slate-700 font-medium">
                              {r.color_name} · {r.size_label}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 tabular-nums text-slate-600">
                            {r.cost_vnd != null && <span>Vốn: {fmtVND(r.cost_vnd)}</span>}
                            {r.price_vnd != null && (
                              <span className="font-semibold text-slate-900">
                                Bán: {fmtVND(r.price_vnd)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === "movements" && (
                <div className="space-y-3">
                  {/* Variant filter chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMovementSkuFilter("all")}
                      className={cn(
                        "rounded-xs border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                        movementSkuFilter === "all"
                          ? "border-[#1d1d1f] bg-[#f2f2f5] text-[#1d1d1f]"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      Tất cả phân loại ({group.skuCount})
                    </button>
                    {group.rows.map((r) => (
                      <button
                        key={r.variant_id}
                        type="button"
                        onClick={() => setMovementSkuFilter(r.variant_id)}
                        className={cn(
                          "rounded-xs border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                          movementSkuFilter === r.variant_id
                            ? "border-[#1d1d1f] bg-[#f2f2f5] text-[#1d1d1f]"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        {r.color_name} · {r.size_label}
                      </button>
                    ))}
                  </div>

                  {loadingMovements ? (
                    <div className="flex flex-col items-center justify-center py-14 text-sm text-slate-500 gap-2">
                      <Loader2 className="size-5 animate-spin text-[#1d1d1f]" />
                      <span>Đang tải lịch sử thẻ kho…</span>
                    </div>
                  ) : filteredMovements.length === 0 ? (
                    <div className="rounded-xs border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
                      Chưa có biến động tồn kho nào được ghi sổ cho lựa chọn này.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 rounded-xs border border-slate-200 bg-white">
                      {filteredMovements.map((m) => {
                        const positive = m.delta_qty > 0;
                        return (
                          <div
                            key={m.id}
                            className="flex items-start justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50/60"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-xs px-2 py-0.5 text-xs font-bold tabular-nums",
                                    positive
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-rose-50 text-rose-700 border border-rose-200",
                                  )}
                                >
                                  {positive ? `+${m.delta_qty}` : m.delta_qty}
                                </span>
                                <span className="font-semibold text-slate-900">
                                  {m.color_name} · Size {m.size_label}
                                </span>
                                <span className="text-xs text-slate-500 tabular-nums">
                                  ({m.sku})
                                </span>
                              </div>

                              <p className="text-sm text-slate-600">
                                {m.document_code ? (
                                  <>
                                    <span className="font-semibold text-slate-800">
                                      {TYPE_LABEL[(m.document_type as DocType) ?? "adjustment"] ??
                                        m.document_type}
                                    </span>{" "}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (m.document_id) {
                                          onOpenChange(false);
                                          onOpenDocument(m.document_id, m.document_code ?? undefined);
                                        }
                                      }}
                                      className="font-semibold text-[#1d1d1f] hover:underline tabular-nums cursor-pointer"
                                    >
                                      #{m.document_code}
                                    </button>
                                    {m.document_reason ? ` · ${m.document_reason}` : ""}
                                  </>
                                ) : (
                                  "Điều chỉnh hệ thống"
                                )}
                              </p>

                              <p className="text-xs text-slate-500">
                                {fmtDate(m.created_at)}
                                {m.actor_name ? ` · Bởi ${m.actor_name}` : ""}
                              </p>
                            </div>

                            {m.unit_cost_vnd != null && m.unit_cost_vnd > 0 && (
                              <span className="shrink-0 text-sm font-semibold text-slate-700 tabular-nums">
                                {fmtVND(m.unit_cost_vnd)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
