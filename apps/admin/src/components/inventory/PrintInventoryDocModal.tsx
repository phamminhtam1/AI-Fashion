import { Package, Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { InventoryDocumentDetail } from "@/lib/api";
import { fmtDate, fmtVND, resolveImageUrl } from "./inventory-utils";

export function PrintInventoryDocModal({
  doc,
  open,
  onClose,
}: {
  doc: InventoryDocumentDetail | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!open || !doc) return null;

  const isReceipt = doc.type === "receipt";
  const title = isReceipt
    ? "PHIẾU NHẬP KHO HÀNG HÓA"
    : doc.type === "issue"
      ? "PHIẾU XUẤT KHO KIÊM VẬN CHUYỂN"
      : "PHIẾU ĐIỀU CHỈNH TỒN KHO";

  const totalQty = doc.lines.reduce((s, l) => s + l.qty, 0);
  const totalCost = doc.lines.reduce((s, l) => s + (l.unit_cost_vnd ?? 0) * l.qty, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xs border border-border bg-card shadow-2xl print:max-h-none print:w-full print:border-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-border px-6 py-4 print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="size-4 text-primary" />
            <h3 className="font-sans admin-subsection-title">{title}</h3>
            <span className="tabular-nums text-sm text-muted-foreground">#{doc.code}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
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

        <div className="overflow-y-auto p-8 font-sans text-foreground print:overflow-visible print:p-0">
          <div className="flex items-start justify-between border-b pb-6">
            <div>
              <p className="font-sans admin-metric font-semibold tracking-wider text-primary">
                ÉLANE
              </p>
              <p className="text-xs uppercase tracking-[0.04em] text-muted-foreground">
                Hệ Thống Kho Vận & Quản Lý Tồn Kho
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Kho lưu trữ: <span className="font-medium text-foreground">Kho Tổng (MAIN)</span>
              </p>
              <p className="text-sm text-muted-foreground">
                Lý do:{" "}
                <span className="font-medium text-foreground">{doc.reason || "Vận hành kho"}</span>
              </p>
            </div>
            <div className="text-right">
              <h2 className="font-sans uppercase text-foreground admin-section-title">{title}</h2>
              <p className="mt-1 tabular-nums text-base font-semibold text-primary">#{doc.code}</p>
              <p className="text-sm text-muted-foreground">Ngày lập: {fmtDate(doc.created_at)}</p>
              {doc.posted_at && (
                <p className="text-sm text-muted-foreground">
                  Ngày ghi sổ: {fmtDate(doc.posted_at)}
                </p>
              )}
              <div className="mt-2 inline-flex flex-col items-center">
                <div className="flex h-7 items-stretch gap-[2px]">
                  {[3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3].map(
                    (w, idx) => (
                      <div
                        key={idx}
                        className={cn("bg-foreground", idx % 2 === 0 ? "opacity-100" : "opacity-0")}
                        style={{ width: `${w}px` }}
                      />
                    ),
                  )}
                </div>
                <span className="tabular-nums text-xs tracking-widest text-muted-foreground">
                  *{doc.code}*
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 overflow-hidden rounded-xs border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-secondary/55">
                <tr className="border-b border-border text-xs uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="py-2.5 pl-3 font-medium">STT</th>
                  <th className="py-2.5 font-medium">Ảnh</th>
                  <th className="py-2.5 font-medium">Sản phẩm</th>
                  <th className="py-2.5 font-medium">Mã SKU</th>
                  <th className="py-2.5 text-center font-medium">Phân loại</th>
                  <th className="py-2.5 text-center font-medium">Chiều</th>
                  <th className="py-2.5 text-center font-medium">Số lượng</th>
                  <th className="py-2.5 text-right font-medium">
                    {doc.type === "issue" ? "Đơn giá (Hóa đơn)" : "Đơn giá vốn"}
                  </th>
                  <th className="py-2.5 pr-3 text-right font-medium">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {doc.lines.map((l, idx) => {
                  const imgUrl = resolveImageUrl(l.image_url);
                  return (
                    <tr key={idx}>
                      <td className="py-2.5 pl-3 tabular-nums text-muted-foreground">{idx + 1}</td>
                      <td className="py-2.5">
                        <div className="relative size-10 shrink-0 overflow-hidden rounded-xs border border-border bg-secondary">
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={l.product_name}
                              className="size-full object-cover"
                            />
                          ) : (
                            <div className="flex size-full items-center justify-center text-muted-foreground">
                              <Package className="size-4 stroke-[1.5]" />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 font-medium text-foreground">{l.product_name}</td>
                      <td className="py-2.5 tabular-nums text-sm">{l.sku}</td>
                      <td className="py-2.5 text-center">
                        <span className="rounded bg-secondary px-2 py-0.5 text-xs">
                          {l.size_label ? `Kích cỡ ${l.size_label}` : ""}
                          {l.color_name ? ` · ${l.color_name}` : ""}
                        </span>
                      </td>
                      <td className="py-2.5 text-center font-medium">
                        {l.direction === "in" ? "+ Nhập" : "- Xuất"}
                      </td>
                      <td className="py-2.5 text-center font-semibold text-foreground">{l.qty}</td>
                      <td className="py-2.5 text-right text-muted-foreground tabular-nums">
                        {fmtVND(l.unit_cost_vnd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-medium text-foreground tabular-nums">
                        {fmtVND((l.unit_cost_vnd ?? 0) * l.qty)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex justify-end border-t pt-4 text-sm">
            <div className="w-72 space-y-1.5">
              <div className="flex justify-between text-muted-foreground">
                <span>Tổng số lượng:</span>
                <span className="font-semibold text-foreground">{totalQty} cái</span>
              </div>
              {totalCost > 0 && (
                <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                  <span>
                    {doc.type === "issue"
                      ? "Tổng giá trị xuất (Hóa đơn):"
                      : "Tổng giá trị vốn nhập:"}
                  </span>
                  <span className="font-sans text-base text-primary">{fmtVND(totalCost)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-12 grid grid-cols-4 gap-4 text-center text-sm">
            <div>
              <p className="font-medium text-muted-foreground">Người lập phiếu</p>
              <p className="mt-12 text-xs text-muted-foreground">(Ký & họ tên)</p>
            </div>
            <div>
              <p className="font-medium text-muted-foreground">Thủ kho</p>
              <p className="mt-12 text-xs text-muted-foreground">(Ký & họ tên)</p>
            </div>
            <div>
              <p className="font-medium text-muted-foreground">Kế toán kho</p>
              <p className="mt-12 text-xs text-muted-foreground">(Ký & họ tên)</p>
            </div>
            <div>
              <p className="font-medium text-muted-foreground">Người giao / nhận</p>
              <p className="mt-12 text-xs text-muted-foreground">(Ký & họ tên)</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border px-6 py-4 print:hidden">
          <p className="text-sm text-muted-foreground">Mẫu phiếu kho tiêu chuẩn ÉLANE Atelier.</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="h-8 text-sm">
              Đóng
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 h-8 bg-foreground text-background hover:bg-foreground/90 text-sm font-medium"
            >
              <Printer className="size-3.5" />
              In phiếu ngay
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
