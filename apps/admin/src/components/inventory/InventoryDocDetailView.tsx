import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Package,
  Printer,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { AdminPagination } from "@/components/AdminPagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { InventoryDocumentDetail, InventoryItem } from "@/lib/api";
import {
  DotPill,
  STATUS_LABEL,
  TYPE_LABEL,
  copyText,
  fmtDate,
  fmtVND,
  resolveImageUrl,
  type DocType,
} from "./inventory-utils";

export function InventoryDocDetailView({
  docDetail,
  loadingDoc,
  postingDoc,
  items,
  canApprove,
  canDelete,
  onBack,
  onPrint,
  onSubmit,
  onApprove,
  onPost,
  onApproveAndPost,
  onDelete,
}: {
  docDetail: InventoryDocumentDetail | null;
  loadingDoc: boolean;
  postingDoc: boolean;
  items: InventoryItem[];
  canApprove: boolean;
  canDelete: boolean;
  onBack: () => void;
  onPrint: () => void;
  onSubmit: (id: string) => void;
  onApprove: (id: string) => void;
  onPost: (id: string) => void;
  onApproveAndPost: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [docLinePage, setDocLinePage] = useState(1);
  const [docLinePageSize, setDocLinePageSize] = useState(10);
  const [docLineQuery, setDocLineQuery] = useState("");

  const filteredDocLines = useMemo(() => {
    if (!docDetail?.lines) return [];
    const q = docLineQuery.trim().toLowerCase();
    if (!q) return docDetail.lines;
    return docDetail.lines.filter(
      (l) =>
        l.product_name.toLowerCase().includes(q) ||
        l.sku.toLowerCase().includes(q) ||
        (l.color_name && l.color_name.toLowerCase().includes(q)) ||
        (l.size_label && l.size_label.toLowerCase().includes(q)) ||
        (l.barcode && l.barcode.toLowerCase().includes(q)),
    );
  }, [docDetail?.lines, docLineQuery]);

  const pagedDocLines = useMemo(
    () =>
      filteredDocLines.slice((docLinePage - 1) * docLinePageSize, docLinePage * docLinePageSize),
    [filteredDocLines, docLinePage, docLinePageSize],
  );

  const resolveLineCost = (line: InventoryDocumentDetail["lines"][number]) => {
    if (line.unit_cost_vnd != null && Number(line.unit_cost_vnd) > 0) {
      return Number(line.unit_cost_vnd);
    }
    const match = items.find((it) => it.variant_id === line.variant_id || it.sku === line.sku);
    if (docDetail?.type === "issue") {
      if (match?.price_vnd) return match.price_vnd;
    } else {
      if (match?.cost_vnd) return match.cost_vnd;
      if (match?.price_vnd) return Math.round(match.price_vnd * 0.45);
    }
    return 0;
  };

  const totalDocAmount = useMemo(() => {
    if (!docDetail?.lines) return 0;
    return docDetail.lines.reduce((s, l) => s + resolveLineCost(l) * l.qty, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docDetail?.lines, docDetail?.type, items]);

  if (loadingDoc || !docDetail) {
    return (
      <div className="glass-surface flex min-h-[360px] items-center justify-center rounded-2xl p-12">
        <div className="flex flex-col items-center gap-2 text-sm text-slate-500">
          <Loader2 className="size-6 animate-spin text-[#1d1d1f]" />
          <p>Đang tải chi tiết phiếu kho…</p>
        </div>
      </div>
    );
  }

  const isVoid = docDetail.status === "void";
  const step1Done = true;
  const step2Done = docDetail.status === "approved" || docDetail.status === "posted";
  const step3Done = docDetail.status === "posted";
  const totalQty = docDetail.lines.reduce((s, l) => s + l.qty, 0);

  return (
    <div className="space-y-5 pb-12">
      {/* Top Header Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
              <h1 className="text-slate-950 tabular-nums admin-page-title">#{docDetail.code}</h1>
              <DotPill
                tone={
                  docDetail.type === "receipt"
                    ? "green"
                    : docDetail.type === "issue"
                      ? "red"
                      : "violet"
                }
              >
                {TYPE_LABEL[docDetail.type as DocType] ?? docDetail.type}
              </DotPill>
              <DotPill
                tone={
                  docDetail.status === "posted"
                    ? "green"
                    : docDetail.status === "submitted" || docDetail.status === "approved"
                      ? "amber"
                      : docDetail.status === "void"
                        ? "red"
                        : "grey"
                }
              >
                {docDetail.status === "approved"
                  ? "Chờ ghi sổ"
                  : (STATUS_LABEL[docDetail.status] ?? docDetail.status)}
              </DotPill>
              <button
                type="button"
                onClick={() => copyText("mã phiếu", docDetail.code)}
                className="text-slate-400 hover:text-slate-700 transition-colors p-1 rounded-xs hover:bg-slate-100 cursor-pointer"
                title="Sao chép mã phiếu"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium text-slate-500">
              <span>Ngày lập: {fmtDate(docDetail.created_at)}</span>
              <span className="text-slate-300">•</span>
              <span>Kho Tổng (MAIN)</span>
              {docDetail.posted_at && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="text-emerald-700 font-semibold">
                    Ghi sổ: {fmtDate(docDetail.posted_at)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Single primary CTA + Print / Delete */}
        <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
          <Button
            variant="outline"
            onClick={onPrint}
            className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="size-3.5 text-slate-500" />
            <span>In phiếu</span>
          </Button>

          {docDetail.status === "draft" && !canApprove && (
            <Button
              disabled={postingDoc}
              onClick={() => onSubmit(docDetail.id)}
              className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
            >
              {postingDoc ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              <span>Gửi duyệt</span>
            </Button>
          )}

          {(docDetail.status === "draft" || docDetail.status === "submitted") && canApprove && (
            <>
              {docDetail.status === "draft" && (
                <Button
                  variant="outline"
                  disabled={postingDoc}
                  onClick={() => onSubmit(docDetail.id)}
                  className="h-9 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Gửi duyệt
                </Button>
              )}
              {docDetail.status === "submitted" && (
                <Button
                  variant="outline"
                  disabled={postingDoc}
                  onClick={() => onApprove(docDetail.id)}
                  className="h-9 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Chỉ duyệt
                </Button>
              )}
              <Button
                disabled={postingDoc}
                onClick={() => onApproveAndPost(docDetail.id)}
                className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
              >
                {postingDoc ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-3.5 text-white" />
                )}
                <span>Duyệt & Ghi sổ</span>
              </Button>
            </>
          )}

          {docDetail.status === "approved" && canApprove && (
            <Button
              disabled={postingDoc}
              onClick={() => onPost(docDetail.id)}
              className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
            >
              {postingDoc ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="size-3.5 text-white" />
              )}
              <span>Ghi sổ cập nhật kho</span>
            </Button>
          )}

          {canDelete && (
            <Button
              variant="outline"
              onClick={() => onDelete(docDetail.id)}
              className="h-9 gap-1.5 rounded-xs border-rose-200 bg-white px-3.5 text-sm font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
              title="Xóa phiếu kho"
            >
              <Trash2 className="size-3.5" />
              <span>Xóa phiếu</span>
            </Button>
          )}
        </div>
      </div>

      {/* Clean 3-step Workflow Stepper */}
      <div className="glass-surface rounded-2xl px-6 py-4">
        {isVoid ? (
          <div className="flex items-center gap-2.5 text-sm font-semibold text-rose-700">
            <XCircle className="size-4 shrink-0" />
            <span>Phiếu kho này đã bị hủy và không làm thay đổi số dư tồn kho.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                num: 1,
                title: "Lập phiếu",
                done: step1Done,
                active: docDetail.status === "draft" || docDetail.status === "submitted",
                meta: `${docDetail.requested_by_name || "Nhân viên"} · ${fmtDate(docDetail.created_at)}`,
              },
              {
                num: 2,
                title: "Duyệt phiếu",
                done: step2Done,
                active: docDetail.status === "submitted",
                meta: step2Done
                  ? `Đã duyệt bởi ${docDetail.approved_by_name || "Quản lý"}`
                  : docDetail.status === "submitted"
                    ? "Đang chờ quản lý xác nhận"
                    : "Chưa gửi duyệt",
              },
              {
                num: 3,
                title: "Ghi sổ tồn kho",
                done: step3Done,
                active: docDetail.status === "approved",
                meta: docDetail.posted_at
                  ? `Cập nhật kho lúc ${fmtDate(docDetail.posted_at)}`
                  : "Chờ ghi sổ để cộng/trừ tồn",
              },
            ].map((s, i) => (
              <div key={s.num} className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold border",
                    s.done
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : s.active
                        ? "border-[#1d1d1f] bg-[#f2f2f5] text-[#1d1d1f]"
                        : "border-slate-200 bg-slate-50 text-slate-400",
                  )}
                >
                  {s.done ? <Check className="size-4" /> : s.num}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      s.done || s.active ? "text-slate-950" : "text-slate-400",
                    )}
                  >
                    {s.title}
                  </p>
                  <p className="truncate text-sm text-slate-500">{s.meta}</p>
                </div>
                {i < 2 && (
                  <div
                    className={cn(
                      "hidden sm:block h-0.5 w-8 shrink-0 rounded-full",
                      s.done ? "bg-emerald-200" : "bg-slate-200",
                    )}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2-Column Split matching Form View */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: Line items table */}
        <section className="admin-table-frame min-w-0 overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-950">Danh sách hàng hóa</h2>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 tabular-nums text-sm font-medium text-slate-700">
                {docDetail.lines.length} dòng
              </span>
            </div>
            <div className="relative min-w-[200px] sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                type="text"
                placeholder="Tìm sản phẩm, SKU..."
                value={docLineQuery}
                onChange={(e) => {
                  setDocLineQuery(e.target.value);
                  setDocLinePage(1);
                }}
                className="h-8.5 pl-8.5 pr-7 text-sm font-medium rounded-xs border-slate-200 bg-white focus:border-[#1d1d1f] focus:ring-1 focus:ring-[#1d1d1f]"
              />
              {docLineQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setDocLineQuery("");
                    setDocLinePage(1);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="py-2.5 pl-5 pr-3 font-medium">Sản phẩm & phân loại</th>
                  <th className="px-3 py-2.5 text-center font-medium w-24">Chiều</th>
                  <th className="px-3 py-2.5 text-right font-medium w-32">
                    {docDetail.type === "issue" ? "Đơn giá xuất" : "Đơn giá vốn"}
                  </th>
                  <th className="px-3 py-2.5 text-center font-medium w-24">Số lượng</th>
                  <th className="py-2.5 pl-3 pr-5 text-right font-medium w-32">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedDocLines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500 font-medium">
                      {docLineQuery
                        ? `Không tìm thấy sản phẩm nào khớp với "${docLineQuery}"`
                        : "Không có sản phẩm nào trong phiếu kho"}
                    </td>
                  </tr>
                ) : (
                  pagedDocLines.map((line, idx) => {
                    const imgUrl = resolveImageUrl(line.image_url);
                    const unitCost = resolveLineCost(line);
                    const lineTotal = unitCost * line.qty;
                    return (
                      <tr key={line.id || idx} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 pl-5 pr-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative size-10 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-100">
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt={line.product_name}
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
                                className="truncate font-semibold text-sm text-slate-900"
                                title={line.product_name}
                              >
                                {line.product_name}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                <span className="font-medium text-slate-700">
                                  {line.color_name} · Size {line.size_label}
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className="tabular-nums">{line.sku}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border",
                              line.direction === "in"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-rose-50 text-rose-700 border-rose-200",
                            )}
                          >
                            {line.direction === "in" ? "+ Nhập" : "- Xuất"}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums text-sm font-medium text-slate-700">
                          {unitCost > 0 ? fmtVND(unitCost) : "—"}
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap tabular-nums text-sm font-semibold text-slate-950">
                          {line.qty.toLocaleString("vi-VN")}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap tabular-nums text-sm font-semibold text-slate-950">
                          {lineTotal > 0 ? fmtVND(lineTotal) : "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <AdminPagination
            count={filteredDocLines.length}
            page={docLinePage}
            pageSize={docLinePageSize}
            noun="sản phẩm"
            onPageChange={setDocLinePage}
            onPageSizeChange={(size) => {
              setDocLinePageSize(size);
              setDocLinePage(1);
            }}
          />
        </section>

        {/* Right sticky sidebar: Totals + Metadata */}
        <aside className="space-y-4 lg:sticky lg:top-6">
          <section className="glass-surface rounded-2xl p-4 space-y-3">
            <h3 className="text-base font-semibold text-slate-950">Tổng kết chứng từ</h3>
            <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Số mặt hàng</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {docDetail.lines.length} phân loại
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Tổng số lượng</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {totalQty.toLocaleString("vi-VN")} cái
                </span>
              </div>
              <div className="flex items-baseline justify-between border-t border-slate-100 pt-2.5">
                <span className="font-medium text-slate-700">
                  {docDetail.type === "issue" ? "Tổng giá trị xuất" : "Tổng giá trị vốn"}
                </span>
                <span className="text-lg font-bold text-[#1d1d1f] tabular-nums">
                  {totalDocAmount > 0 ? fmtVND(totalDocAmount) : "—"}
                </span>
              </div>
            </div>
          </section>

          <section className="glass-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5">
              <h3 className="text-base font-semibold text-slate-950">Thông tin chứng từ</h3>
              <span className="tabular-nums text-sm font-medium text-slate-500">
                #{docDetail.code}
              </span>
            </div>

            <div className="space-y-2.5 text-sm">
              <div>
                <span className="text-slate-500 block">Lý do thực hiện</span>
                <p className="mt-0.5 font-semibold text-slate-950">
                  {docDetail.reason || "Vận hành kho thường kỳ"}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-500">Kho thực hiện</span>
                <span className="font-medium text-slate-950">Kho Tổng (MAIN)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Người yêu cầu</span>
                <span className="font-medium text-slate-950">
                  {docDetail.requested_by_name || "—"}
                </span>
              </div>
              {docDetail.approved_by && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Người duyệt</span>
                  <span className="font-medium text-slate-950">
                    {docDetail.approved_by_name || "—"}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Ngày lập</span>
                <span className="tabular-nums font-medium text-slate-800">
                  {fmtDate(docDetail.created_at)}
                </span>
              </div>
              {docDetail.posted_at && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Ngày ghi sổ</span>
                  <span className="tabular-nums text-emerald-700 font-semibold">
                    {fmtDate(docDetail.posted_at)}
                  </span>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
