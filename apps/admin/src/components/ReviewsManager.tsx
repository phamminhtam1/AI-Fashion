import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle, MessageSquareReply, Package, Search, Send, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { adminApi, type AdminReview, type AdminReviewsResponse } from "@/lib/api";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;
const FILTER_TABS = ["Tất cả", "Chưa phản hồi", "Đã phản hồi"] as const;
type ReviewTab = (typeof FILTER_TABS)[number];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toLocaleUpperCase("vi-VN");
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function StarRating({ value, size = "size-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${value} trên 5 sao`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star key={index} className={cn(size, index < value ? "fill-current" : "text-slate-200")} strokeWidth={1.5} />
      ))}
    </span>
  );
}

function ReviewStatus({ review }: { review: AdminReview }) {
  const visible = review.status === "published";
  const replied = Boolean(review.reply?.trim());
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <span className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
        visible ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600",
      )}>
        <span className={cn("size-1.5 rounded-full", visible ? "bg-emerald-500" : "bg-slate-400")} />
        {visible ? "Đang hiển thị" : "Đã ẩn"}
      </span>
      {replied && <span className="text-xs text-muted-foreground">Đã phản hồi</span>}
    </div>
  );
}

export function ReviewsManager({ canWrite }: { canWrite: boolean }) {
  const [tab, setTab] = useState<ReviewTab>("Tất cả");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [rating, setRating] = useState("all");
  const [productId, setProductId] = useState("all");
  const [visibility, setVisibility] = useState("all");
  const [timeRange, setTimeRange] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminReviewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [savingReply, setSavingReply] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [query]);

  const dateBounds = useMemo(() => {
    if (timeRange === "all") return {};
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - (timeRange === "7d" ? 6 : 29));
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return { date_from: start.toISOString(), date_to: end.toISOString() };
  }, [timeRange]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    void adminApi.reviews({
      q: debouncedQuery || undefined,
      rating: rating === "all" ? undefined : Number(rating),
      status: visibility === "all" ? undefined : visibility as "published" | "hidden",
      replied: tab === "Tất cả" ? undefined : tab === "Đã phản hồi",
      product_id: productId === "all" ? undefined : productId,
      ...dateBounds,
      page,
      limit: PAGE_SIZE,
    }).then((result) => {
      if (!active) return;
      setData(result);
      setSelectedId((current) => result.items.some((item) => item.id === current) ? current : result.items[0]?.id ?? null);
    }).catch((error: unknown) => {
      if (!active) return;
      setLoadError(error instanceof Error ? error.message : "Không tải được danh sách đánh giá.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [dateBounds, debouncedQuery, page, productId, rating, refreshKey, tab, visibility]);

  const reviews = data?.items ?? [];
  const summary = data?.summary;
  const selected = reviews.find((review) => review.id === selectedId) ?? reviews[0] ?? null;
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  useEffect(() => {
    setReplyDraft(selected?.reply ?? "");
  }, [selected?.id, selected?.reply]);

  const updateReview = async (body: { status?: "published" | "hidden"; reply?: string | null }) => {
    if (!selected || !canWrite) return;
    if (body.reply !== undefined) setSavingReply(true);
    else setSavingStatus(true);
    try {
      await adminApi.updateReview(selected.id, body);
      toast.success(body.reply !== undefined ? "Đã lưu phản hồi" : body.status === "hidden" ? "Đã ẩn đánh giá" : "Đã hiển thị đánh giá");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được thay đổi.");
    } finally {
      setSavingReply(false);
      setSavingStatus(false);
    }
  };

  const stats = [
    { label: "Tổng đánh giá", value: summary?.total ?? 0, note: `Điểm trung bình ${(summary?.average ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}/5`, rating: null as number | null },
    ...[5, 4, 3, 2, 1].map((stars) => {
      const count = summary?.rating_counts[stars] ?? 0;
      return { label: `Đánh giá ${stars} sao`, value: count, note: `${summary?.total ? ((count / summary.total) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : 0}% tổng đánh giá`, rating: stars };
    }),
  ];

  return (
    <div className="space-y-4 pb-8">
      <div>
        <h1 className="admin-page-title text-slate-950">Đánh giá</h1>
        <p className="mt-1 text-sm text-slate-500">Quản lý phản hồi của khách hàng về sản phẩm.</p>
      </div>

      <section aria-label="Thống kê đánh giá" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat, index) => (
          <button
            key={stat.label}
            type="button"
            aria-pressed={stat.rating === null ? rating === "all" : rating === String(stat.rating)}
            onClick={() => { setRating(stat.rating === null ? "all" : String(stat.rating)); setPage(1); }}
            className={cn(
              "group relative min-h-[104px] w-full overflow-hidden rounded-xs border bg-white px-3.5 py-3 text-left shadow-2xs transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53] focus-visible:ring-offset-2",
              stat.rating === null && rating === "all" ? "border-[#243B53]/40 ring-1 ring-[#243B53]/10" : "border-border/70 hover:border-[#243B53]/30",
              stat.rating !== null && rating === String(stat.rating) && index === 1 && "border-amber-400 ring-1 ring-amber-100",
              stat.rating !== null && rating === String(stat.rating) && index === 2 && "border-emerald-400 ring-1 ring-emerald-100",
              stat.rating !== null && rating === String(stat.rating) && index === 3 && "border-sky-400 ring-1 ring-sky-100",
              stat.rating !== null && rating === String(stat.rating) && index === 4 && "border-orange-400 ring-1 ring-orange-100",
              stat.rating !== null && rating === String(stat.rating) && index === 5 && "border-rose-400 ring-1 ring-rose-100",
            )}
          >
            <span className={cn("absolute inset-x-0 top-0 h-[3px]", index === 0 ? "bg-[#243B53]" : index === 1 ? "bg-amber-500" : index === 2 ? "bg-emerald-500" : index === 3 ? "bg-sky-500" : index === 4 ? "bg-orange-500" : "bg-rose-500")} />
            <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
            <div className="mt-1 flex items-center gap-1.5">
              <p className="admin-metric text-[1.45rem] leading-7 text-slate-950">{stat.value.toLocaleString("vi-VN")}</p>
              {stat.rating && <StarRating value={stat.rating} size="size-3" />}
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{stat.note}</p>
          </button>
        ))}
      </section>

      <div className="border-b border-border/70">
        <div role="tablist" aria-label="Trạng thái phản hồi" className="flex gap-5 overflow-x-auto">
          {FILTER_TABS.map((item) => {
            const count = item === "Tất cả" ? summary?.total ?? 0 : item === "Đã phản hồi" ? summary?.replied ?? 0 : summary?.unanswered ?? 0;
            return (
              <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => { setTab(item); setPage(1); }} className={cn(
                "relative -mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-1 text-sm transition-colors",
                tab === item ? "border-[#243B53] font-semibold text-[#243B53]" : "border-transparent text-muted-foreground hover:text-foreground",
              )}>
                {item}<span className={cn("text-xs tabular-nums", tab === item ? "text-[#243B53]" : "text-muted-foreground")}>({count.toLocaleString("vi-VN")})</span>
              </button>
            );
          })}
        </div>
      </div>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="admin-table-frame min-w-0 overflow-hidden rounded-xs border border-border/70 bg-white shadow-2xs">
          <div className="grid gap-2.5 border-b border-border/70 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_140px_170px_150px_145px]">
            <div className="relative sm:col-span-2 xl:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm nội dung, khách hàng hoặc sản phẩm..." className="h-8.5 rounded-xs border-border/70 bg-white pl-9 text-sm focus-visible:ring-1 focus-visible:ring-[#243B53]" />
            </div>
            <select value={rating} onChange={(event) => { setRating(event.target.value); setPage(1); }} className="h-8.5 min-w-0 rounded-xs border border-border/70 bg-white px-3 text-sm text-foreground outline-none transition-colors hover:bg-secondary/40 focus:border-[#243B53]">
              <option value="all">Tất cả số sao</option>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} sao</option>)}
            </select>
            <select value={productId} onChange={(event) => { setProductId(event.target.value); setPage(1); }} className="h-8.5 min-w-0 rounded-xs border border-border/70 bg-white px-3 text-sm text-foreground outline-none transition-colors hover:bg-secondary/40 focus:border-[#243B53]">
              <option value="all">Tất cả sản phẩm</option>{(data?.products ?? []).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
            <select value={visibility} onChange={(event) => { setVisibility(event.target.value); setPage(1); }} className="h-8.5 min-w-0 rounded-xs border border-border/70 bg-white px-3 text-sm text-foreground outline-none transition-colors hover:bg-secondary/40 focus:border-[#243B53]">
              <option value="all">Tất cả trạng thái</option><option value="published">Đang hiển thị</option><option value="hidden">Đã ẩn</option>
            </select>
            <select value={timeRange} onChange={(event) => { setTimeRange(event.target.value); setPage(1); }} className="h-8.5 min-w-0 rounded-xs border border-border/70 bg-white px-3 text-sm text-foreground outline-none transition-colors hover:bg-secondary/40 focus:border-[#243B53]">
              <option value="all">Tất cả thời gian</option><option value="7d">7 ngày gần đây</option><option value="30d">30 ngày gần đây</option>
            </select>
          </div>

          {loadError ? (
            <div className="grid min-h-52 place-items-center px-5 text-center"><div><p className="text-sm font-medium text-slate-800">Không tải được đánh giá</p><p className="mt-1 text-sm text-slate-500">{loadError}</p><button type="button" onClick={() => setRefreshKey((current) => current + 1)} className="mt-3 text-sm font-medium text-[#243B53] underline underline-offset-4">Thử tải lại</button></div></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] table-fixed text-left">
                <colgroup><col /><col className="w-[190px]" /><col className="w-[135px]" /><col className="w-[145px]" /></colgroup>
                <thead><tr className="bg-secondary/35 text-xs font-medium text-muted-foreground"><th className="px-4 py-3">Đánh giá</th><th className="px-3 py-3">Sản phẩm</th><th className="px-3 py-3">Ngày đánh giá</th><th className="px-3 py-3">Trạng thái</th></tr></thead>
                <tbody>
                  {reviews.map((review) => (
                <tr key={review.id} onClick={() => setSelectedId(review.id)} className={cn("cursor-pointer border-t border-border/60 transition-colors hover:bg-secondary/40", selected?.id === review.id && "bg-[#243B53]/5 shadow-[inset_3px_0_0_#243B53]")}>
                      <td className="px-4 py-3.5">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-xs bg-[#243B53]/8 text-xs font-semibold text-[#243B53]">{initials(review.customer.name)}</span>
                          <div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{review.customer.name}</p><StarRating value={review.rating} /><p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">{review.comment || review.title || "Khách hàng chưa để lại nhận xét."}</p></div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5"><div className="flex items-center gap-2.5">{review.product.image_url ? <img src={review.product.image_url} alt="" className="size-10 shrink-0 rounded-xs object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-xs bg-slate-100 text-slate-400"><Package className="size-4" strokeWidth={1.5} /></span>}<div className="min-w-0"><p className="line-clamp-2 text-xs font-medium leading-4 text-slate-700">{review.product.name}</p><p className="mt-0.5 truncate text-[11px] text-slate-400">{review.product.sku}</p></div></div></td>
                      <td className="px-3 py-3.5 text-xs leading-5 text-slate-600">{formatDate(review.created_at)}</td>
                      <td className="px-3 py-3.5"><ReviewStatus review={review} /></td>
                    </tr>
                  ))}
                  {!reviews.length && !loading && <tr><td colSpan={4} className="h-40 px-4 text-center text-sm text-slate-500">Chưa có đánh giá phù hợp với bộ lọc.</td></tr>}
                  {loading && <tr><td colSpan={4} className="h-40 text-center text-sm text-slate-500"><span className="inline-flex items-center gap-2"><LoaderCircle className="size-4 animate-spin" />Đang tải đánh giá...</span></td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex min-h-12 items-center justify-between gap-3 border-t border-border/60 px-4 text-xs text-slate-500">
            <span>Hiển thị {data?.total ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, data?.total ?? 0)} trên {(data?.total ?? 0).toLocaleString("vi-VN")} đánh giá</span>
            <div className="flex items-center gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))} aria-label="Trang trước" className="grid size-8 place-items-center rounded-xs border border-border/70 disabled:opacity-40"><ChevronLeft className="size-4" /></button><span className="tabular-nums">{page} / {pageCount}</span><button type="button" disabled={page >= pageCount || loading} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} aria-label="Trang sau" className="grid size-8 place-items-center rounded-xs border border-border/70 disabled:opacity-40"><ChevronRight className="size-4" /></button></div>
          </div>
        </div>

        <aside className="min-w-0 rounded-xs border border-border/70 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-3"><h2 className="admin-section-title text-slate-950">Chi tiết đánh giá</h2>{selected && <span className="text-xs text-muted-foreground">Đơn {selected.order_number}</span>}</div>
          {selected ? (
            <div className="mt-5">
              <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xs bg-[#243B53]/8 text-sm font-semibold text-[#243B53]">{initials(selected.customer.name)}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{selected.customer.name}</p><p className="truncate text-xs text-muted-foreground">{selected.customer.email || "Khách hàng đã mua sản phẩm"}</p><StarRating value={selected.rating} /></div></div>
              <p className="mt-4 text-sm leading-6 text-slate-700">{selected.comment || selected.title || "Khách hàng chưa để lại nhận xét."}</p>
              <div className="mt-5 border-y border-border/60 py-4"><p className="text-xs font-medium text-muted-foreground">Sản phẩm được đánh giá</p><div className="mt-3 flex items-center gap-3">{selected.product.image_url ? <img src={selected.product.image_url} alt="" className="size-12 shrink-0 rounded-xs object-cover" /> : <span className="grid size-12 shrink-0 place-items-center rounded-xs bg-secondary text-muted-foreground"><Package className="size-5" strokeWidth={1.5} /></span>}<div className="min-w-0"><p className="text-sm font-medium text-foreground">{selected.product.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{selected.product.sku}</p></div></div></div>

              <div className="mt-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">Phản hồi của cửa hàng</h3><ReviewStatus review={selected} /></div>
                {selected.reply ? <div className="mt-3 rounded-xs border border-border/60 bg-secondary/35 p-3 text-sm leading-6 text-foreground">{selected.reply}<p className="mt-2 text-xs text-muted-foreground">{selected.replied_by_name || "ÉLANE"} · {formatDate(selected.replied_at)}</p></div> : <p className="mt-3 text-sm leading-5 text-muted-foreground">Đánh giá này chưa có phản hồi từ cửa hàng.</p>}
              </div>

              {canWrite && <div className="mt-4 space-y-2"><label htmlFor="review-reply" className="text-sm font-medium text-foreground">{selected.reply ? "Chỉnh sửa phản hồi" : "Soạn phản hồi"}</label><textarea id="review-reply" value={replyDraft} onChange={(event) => setReplyDraft(event.target.value)} maxLength={2000} rows={4} placeholder="Viết phản hồi sẽ hiển thị công khai cùng đánh giá..." className="w-full resize-y rounded-xs border border-border/70 bg-white px-3 py-2 text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"/><div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{replyDraft.length}/2000</span><button type="button" disabled={savingReply || !replyDraft.trim() || replyDraft.trim() === selected.reply?.trim()} onClick={() => void updateReview({ reply: replyDraft.trim() })} className="inline-flex h-8.5 items-center gap-2 rounded-xs bg-[#243B53] px-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#1B2E42] disabled:cursor-not-allowed disabled:opacity-45"><Send className="size-3.5" />{savingReply ? "Đang lưu..." : selected.reply ? "Lưu phản hồi" : "Gửi phản hồi"}</button></div></div>}

              <div className="mt-5 flex flex-wrap gap-2 border-t border-border/60 pt-4">
                {canWrite && <button type="button" disabled={savingStatus} onClick={() => void updateReview({ status: selected.status === "published" ? "hidden" : "published" })} className="inline-flex h-8.5 items-center gap-2 rounded-xs border border-border/70 px-3 text-sm font-medium text-foreground transition-colors hover:border-[#243B53]/30 hover:bg-secondary/50 disabled:opacity-50">{selected.status === "published" ? <EyeOff className="size-4" /> : <Eye className="size-4" />}{selected.status === "published" ? "Ẩn đánh giá" : "Hiển thị đánh giá"}</button>}
                {canWrite && selected.reply && <button type="button" disabled={savingReply} onClick={() => void updateReview({ reply: null })} className="inline-flex h-9 items-center gap-2 rounded-xs px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"><Trash2 className="size-4" />Gỡ phản hồi</button>}
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="size-3.5" />Nhận lúc {formatDate(selected.created_at)}</div>
            </div>
          ) : <div className="grid min-h-52 place-items-center text-sm text-slate-500"><span className="inline-flex items-center gap-2"><MessageSquareReply className="size-4" />{loading ? "Đang tải chi tiết..." : "Chọn một đánh giá để xem chi tiết."}</span></div>}
        </aside>
      </section>
    </div>
  );
}
