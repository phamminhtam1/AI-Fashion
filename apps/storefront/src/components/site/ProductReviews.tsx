import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  PenLine,
  Star,
  ThumbsUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  likeProductReview,
  submitProductReview,
  type PublicProductReview,
} from "@/lib/api";

const STAR_GOLD = "#F9BB1B"; // Mishow / Judge.me official star color
const PAGE_SIZE = 5;

type FilterType = "all" | "withPhotos" | 5 | 4 | 3 | 2 | 1;
type SortType = "newest" | "highest" | "lowest" | "photosFirst";

type ProductReviewsProps = {
  productId?: string;
  productName?: string;
  summary: { count: number; average: number };
  items: PublicProductReview[];
  className?: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "K";
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function formatDate(isoString?: string | null) {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return isoString;
  }
}

function shareReview(
  network: "facebook" | "twitter" | "pinterest" | "linkedin",
  review: PublicProductReview,
  productName?: string
) {
  if (typeof window === "undefined") return;
  const url = window.location.href;
  const text = `Đánh giá từ ${review.customer_name} về ${productName || "sản phẩm ÉLANE"}: "${review.title || review.comment.slice(0, 100)}"`;

  let shareLink = "";
  if (network === "facebook") {
    shareLink = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  } else if (network === "twitter") {
    shareLink = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  } else if (network === "pinterest") {
    const media = review.photos?.[0] || "";
    shareLink = `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(url)}&media=${encodeURIComponent(media)}&description=${encodeURIComponent(text)}`;
  } else if (network === "linkedin") {
    shareLink = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
  }

  window.open(shareLink, "_blank", "width=600,height=450,noopener,noreferrer");
}

/** Star display supporting decimal averages or integer ratings */
function Stars({
  value,
  size = "size-4",
  interactive = false,
  onChange,
}: {
  value: number;
  size?: string;
  interactive?: boolean;
  onChange?: (val: number) => void;
}) {
  const [hoverVal, setHoverVal] = useState<number | null>(null);
  const displayVal = hoverVal ?? value;

  return (
    <div
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${value.toFixed(1)} trên 5 sao`}
    >
      {[1, 2, 3, 4, 5].map((starIndex) => {
        const isFilled = displayVal >= starIndex;
        const isHalf = !isFilled && displayVal >= starIndex - 0.5;

        return (
          <button
            key={starIndex}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && onChange?.(starIndex)}
            onMouseEnter={() => interactive && setHoverVal(starIndex)}
            onMouseLeave={() => interactive && setHoverVal(null)}
            className={cn(
              "relative inline-block transition-transform",
              interactive ? "cursor-pointer hover:scale-110 p-0.5" : "cursor-default"
            )}
            tabIndex={interactive ? 0 : -1}
          >
            <Star
              className={cn(size, "shrink-0 transition-colors")}
              strokeWidth={1.2}
              style={{
                fill: isFilled ? STAR_GOLD : isHalf ? STAR_GOLD : "#E5E7EB",
                color: isFilled ? STAR_GOLD : isHalf ? STAR_GOLD : "#D1D5DB",
              }}
            />
          </button>
        );
      })}
    </div>
  );
}

export function ProductReviews({
  productId,
  productName,
  summary: initialSummary,
  items: initialItems,
  className,
}: ProductReviewsProps) {
  const [items, setItems] = useState<PublicProductReview[]>(initialItems);
  const [summary, setSummary] = useState(initialSummary);
  const [filter, setFilter] = useState<FilterType>("all");
  const [sort, setSort] = useState<SortType>("newest");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Write Review form modal state
  const [isWriteOpen, setIsWriteOpen] = useState(false);
  const [formRating, setFormRating] = useState(5);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formComment, setFormComment] = useState("");
  const [formPhotoUrl, setFormPhotoUrl] = useState("");
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Lightbox modal state for viewing full-size photo + review details
  const [lightbox, setLightbox] = useState<{
    open: boolean;
    photoIndex: number;
    photos: { url: string; review: PublicProductReview }[];
  }>({
    open: false,
    photoIndex: 0,
    photos: [],
  });

  // Track liked review IDs to prevent multi-likes in same session
  const [likedReviews, setLikedReviews] = useState<Set<string>>(new Set());

  // Keep internal state updated if props change
  useMemo(() => {
    setItems(initialItems);
    setSummary(initialSummary);
  }, [initialItems, initialSummary]);

  // Aggregate all photos across reviews for Mishow-style photo reel
  const allCustomerPhotos = useMemo(() => {
    const list: { url: string; review: PublicProductReview }[] = [];
    items.forEach((rev) => {
      if (rev.photos && Array.isArray(rev.photos)) {
        rev.photos.forEach((url) => {
          if (url && typeof url === "string") {
            list.push({ url, review: rev });
          }
        });
      }
    });
    return list;
  }, [items]);

  // Histogram calculation
  const counts = useMemo(() => {
    const byStar: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let withPhotos = 0;
    for (const rev of items) {
      const star = Math.min(5, Math.max(1, Math.round(rev.rating)));
      byStar[star] = (byStar[star] ?? 0) + 1;
      if (rev.photos && rev.photos.length > 0) {
        withPhotos += 1;
      }
    }
    return { byStar, withPhotos, total: items.length };
  }, [items]);

  // Filter and sort items
  const filteredAndSorted = useMemo(() => {
    let result = [...items];

    // Filter
    if (filter === "withPhotos") {
      result = result.filter((r) => r.photos && r.photos.length > 0);
    } else if (typeof filter === "number") {
      result = result.filter((r) => Math.round(r.rating) === filter);
    }

    // Sort
    result.sort((a, b) => {
      if (sort === "photosFirst") {
        const aHas = (a.photos?.length ?? 0) > 0 ? 1 : 0;
        const bHas = (b.photos?.length ?? 0) > 0 ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sort === "highest") return b.rating - a.rating;
      if (sort === "lowest") return a.rating - b.rating;
      // Default: newest
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return result;
  }, [items, filter, sort]);

  const displayedReviews = filteredAndSorted.slice(0, visibleCount);
  const hasMore = displayedReviews.length < filteredAndSorted.length;

  const handleOpenLightbox = (url: string, review: PublicProductReview) => {
    const photos = allCustomerPhotos.length > 0 ? allCustomerPhotos : [{ url, review }];
    const idx = photos.findIndex((p) => p.url === url);
    setLightbox({
      open: true,
      photoIndex: Math.max(0, idx),
      photos,
    });
  };

  const handleAddPhoto = () => {
    if (!formPhotoUrl.trim()) return;
    setFormPhotos((prev) => [...prev, formPhotoUrl.trim()]);
    setFormPhotoUrl("");
  };

  const handleRemovePhoto = (index: number) => {
    setFormPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLike = async (reviewId: string) => {
    if (likedReviews.has(reviewId)) return;
    setLikedReviews((prev) => new Set([...prev, reviewId]));
    setItems((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, likes_count: (r.likes_count ?? 0) + 1 } : r))
    );
    try {
      await likeProductReview(reviewId);
    } catch {
      // optimistic
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      toast.error("Vui lòng nhập tên của bạn");
      return;
    }
    if (!formComment.trim()) {
      toast.error("Vui lòng nhập nội dung đánh giá");
      return;
    }

    setSubmitting(true);
    try {
      let createdReview: PublicProductReview;
      if (productId) {
        createdReview = await submitProductReview(productId, {
          rating: formRating,
          customer_name: formName.trim(),
          title: formTitle.trim() || undefined,
          comment: formComment.trim(),
          photos: formPhotos,
          variant_info: "Màu: Tiêu chuẩn / Size: F",
        });
      } else {
        // Fallback optimistic review
        createdReview = {
          id: `local-${Date.now()}`,
          rating: formRating,
          title: formTitle.trim() || null,
          comment: formComment.trim(),
          customer_name: formName.trim(),
          verified: true,
          photos: formPhotos,
          variant_info: "Màu: Tiêu chuẩn / Size: F",
          likes_count: 0,
          created_at: new Date().toISOString(),
          shop_reply: null,
        };
      }

      setItems((prev) => [createdReview, ...prev]);
      setSummary((prev) => {
        const nextCount = prev.count + 1;
        const nextAvg = (prev.average * prev.count + formRating) / nextCount;
        return { count: nextCount, average: Number(nextAvg.toFixed(1)) };
      });

      toast.success("Cảm ơn bạn đã gửi đánh giá! Nhận xét của bạn đã được xuất bản.");
      setIsWriteOpen(false);
      setFormRating(5);
      setFormTitle("");
      setFormComment("");
      setFormPhotos([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể gửi đánh giá, vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  const ratingFeedbackText = [
    "",
    "Rất tệ",
    "Không hài lòng",
    "Bình thường",
    "Hài lòng",
    "Rất hài lòng & tuyệt vời",
  ][formRating];

  return (
    <section
      id="customer-reviews"
      className={cn("pt-10 sm:pt-14", className)}
      aria-labelledby="reviews-heading"
    >
      {/* 1. Header Title */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-2 ">
        <div>
          <h2
            id="reviews-heading"
            className="mt-1 font-serif text-2xl sm:text-3xl text-neutral-900 tracking-tight"
          >
            Đánh giá của khách hàng đã mua và mặc sản phẩm
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setIsWriteOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white transition-all hover:bg-neutral-800 shadow-sm active:scale-[0.98]"
        >
          <PenLine className="size-4" />
          Viết đánh giá
        </button>
      </div>

      {/* 2. Mishow Style Summary Block */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center bg-neutral-50/70 p-6 sm:p-8 rounded-xl border border-neutral-200/80">
        {/* Score & Stars */}
        <div className="md:col-span-4 flex flex-col items-center md:items-start text-center md:text-left md:border-r md:border-neutral-200 md:pr-8">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-5xl sm:text-6xl font-light text-neutral-950 leading-none tracking-tight">
              {summary.count > 0 ? summary.average.toFixed(1) : "5.0"}
            </span>
            <span className="text-neutral-400 text-lg">/ 5.0</span>
          </div>

          <div className="mt-3">
            <Stars value={summary.count > 0 ? summary.average : 5} size="size-5" />
          </div>

          <p className="mt-2 text-sm text-neutral-600 font-medium">
            {summary.count > 0
              ? `Dựa trên ${summary.count} đánh giá thực tế`
              : "Chưa có đánh giá nào cho sản phẩm"}
          </p>
          <p className="text-xs text-neutral-400 mt-0.5">100% đánh giá từ khách hàng đã mua sản phẩm</p>
        </div>

        {/* Histogram / Rating Breakdown */}
        <div className="md:col-span-8 space-y-2">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const starCount = counts.byStar[star] ?? 0;
            const percentage = counts.total > 0 ? Math.round((starCount / counts.total) * 100) : 0;
            const isCurrentFilter = filter === star;

            return (
              <button
                key={star}
                type="button"
                onClick={() => setFilter(isCurrentFilter ? "all" : star)}
                className={cn(
                  "w-full flex items-center gap-3 text-xs sm:text-sm py-1 px-2 rounded transition-colors group text-left",
                  isCurrentFilter ? "bg-neutral-200/70 font-semibold" : "hover:bg-neutral-100"
                )}
                title={`Lọc theo ${star} sao (${starCount} đánh giá)`}
                aria-label={`Lọc theo ${star} sao (${starCount} đánh giá)`}
                aria-pressed={isCurrentFilter}
              >
                <span aria-hidden="true" className="flex shrink-0 items-center gap-0.5" style={{ color: STAR_GOLD }}>
                  {([1, 2, 3, 4, 5] as const).map((value) => (
                    <Star
                      key={value}
                      className="size-3.5 shrink-0"
                      fill={value <= star ? "currentColor" : "none"}
                    />
                  ))}
                </span>

                <div className="flex-1 h-2 bg-neutral-200 rounded-full overflow-hidden relative">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      isCurrentFilter ? "bg-neutral-900" : "bg-neutral-900 group-hover:bg-[#F9BB1B]"
                    )}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <span className="w-12 shrink-0 text-right tabular-nums text-neutral-500">
                  {percentage}%
                </span>
                <span className="w-8 shrink-0 text-right tabular-nums text-neutral-400">
                  ({starCount})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Customer Media Gallery (Mishow's jdgm-gallery) */}
      {allCustomerPhotos.length > 0 && (
        <div className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
              <Camera className="size-4 text-neutral-700" />
              Hình ảnh từ khách hàng ({allCustomerPhotos.length})
            </h3>
            {filter !== "withPhotos" && (
              <button
                type="button"
                onClick={() => setFilter("withPhotos")}
                className="text-xs font-medium text-neutral-600 hover:text-black underline underline-offset-4"
              >
                Xem tất cả đánh giá có ảnh
              </button>
            )}
          </div>

          <div className="flex gap-3 overflow-x-auto pb-3 pt-1 scrollbar-none">
            {allCustomerPhotos.map((item, idx) => (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                onClick={() => handleOpenLightbox(item.url, item.review)}
                className="group relative size-20 sm:size-24 shrink-0 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 transition-all hover:scale-[1.04] hover:shadow-md active:scale-95"
                title={`Xem ảnh của ${item.review.customer_name}`}
              >
                <img
                  src={item.url}
                  alt={`Ảnh chụp từ khách hàng ${item.review.customer_name}`}
                  className="size-full object-cover transition-opacity duration-200 group-hover:opacity-95"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors" />
                <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 text-[10px] text-white">
                  {item.review.rating}★
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Filter & Sort Bar (Chips) */}
      <div className="mt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-neutral-200 pb-4">
        {/* Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 scrollbar-none" role="tablist">
          <button
            type="button"
            onClick={() => { setFilter("all"); setVisibleCount(PAGE_SIZE); }}
            className={cn(
              "shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-all",
              filter === "all"
                ? "bg-neutral-900 text-white shadow-sm"
                : "border border-neutral-200 text-neutral-600 hover:border-neutral-900 hover:text-neutral-900"
            )}
          >
            Tất cả ({counts.total})
          </button>

          {counts.withPhotos > 0 && (
            <button
              type="button"
              onClick={() => { setFilter("withPhotos"); setVisibleCount(PAGE_SIZE); }}
              className={cn(
                "inline-flex items-center gap-1.5 shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-all",
                filter === "withPhotos"
                  ? "bg-neutral-900 text-white shadow-sm"
                  : "border border-neutral-200 text-neutral-600 hover:border-neutral-900 hover:text-neutral-900"
              )}
            >
              <Camera className="size-3.5" />
              Có hình ảnh ({counts.withPhotos})
            </button>
          )}

          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = counts.byStar[star] ?? 0;
            if (count === 0 && star < 4) return null;
            return (
              <button
                key={star}
                type="button"
                onClick={() => { setFilter(star); setVisibleCount(PAGE_SIZE); }}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all inline-flex items-center gap-1",
                  filter === star
                    ? "bg-neutral-900 text-white shadow-sm"
                    : "border border-neutral-200 text-neutral-600 hover:border-neutral-900 hover:text-neutral-900"
                )}
              >
                <span>{star} sao</span>
                <span className={cn("text-[11px]", filter === star ? "text-white/80" : "text-neutral-400")}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Sort Select */}
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <label htmlFor="review-sort" className="text-xs text-neutral-500 font-medium">
            Sắp xếp theo:
          </label>
          <div className="relative">
            <select
              id="review-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortType)}
              className="appearance-none bg-white border border-neutral-200 text-neutral-800 text-xs rounded-md pl-3 pr-8 py-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-900 cursor-pointer"
            >
              <option value="newest">Mới nhất</option>
              <option value="highest">Đánh giá cao nhất</option>
              <option value="lowest">Đánh giá thấp nhất</option>
              <option value="photosFirst">Có hình ảnh trước</option>
            </select>
            <ChevronDown className="size-3.5 text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 5. Review Items List */}
      <div className="divide-y divide-neutral-200">
        {displayedReviews.length === 0 ? (
          <div className="py-16 text-center">
            <div className="size-12 rounded-full bg-neutral-100 text-neutral-400 flex items-center justify-center mx-auto mb-3">
              <Filter className="size-5" />
            </div>
            <p className="text-sm font-medium text-neutral-800">Không tìm thấy đánh giá phù hợp</p>
            <p className="text-xs text-neutral-500 mt-1">
              Thử chọn bộ lọc khác hoặc là người đầu tiên để lại đánh giá cho sản phẩm.
            </p>
            {filter !== "all" && (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-4 text-xs font-semibold uppercase tracking-wider text-neutral-900 underline underline-offset-4"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          displayedReviews.map((rev) => {
            const hasPhotos = rev.photos && rev.photos.length > 0;
            const isLiked = likedReviews.has(rev.id);
            const likesCount = (rev.likes_count ?? 0) + (isLiked ? 1 : 0);

            return (
              <article key={rev.id} className="py-7 sm:py-8">
                {/* Author row */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {/* Mishow circular initial icon */}
                    <div className="size-9 sm:size-10 rounded-full bg-neutral-900 text-white font-medium flex items-center justify-center text-xs sm:text-sm shrink-0 shadow-sm">
                      {initials(rev.customer_name)}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-neutral-900">
                          {rev.customer_name}
                        </span>

                        {rev.verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-white">
                            <BadgeCheck className="size-3 text-white" />
                            Đã mua hàng
                          </span>
                        )}
                      </div>

                      {rev.variant_info && (
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {rev.variant_info}
                        </p>
                      )}
                    </div>
                  </div>

                  <time
                    dateTime={rev.created_at}
                    className="text-xs shrink-0 tabular-nums"
                  >
                    {formatDate(rev.created_at)}
                  </time>
                </div>

                {/* Rating & Content */}
                <div className="mt-3.5 pl-0 sm:pl-12">
                  <div className="flex items-center gap-2">
                    <Stars value={rev.rating} size="size-4" />
                  </div>

                  {rev.title && (
                    <h4 className="mt-2 text-sm sm:text-base font-semibold text-neutral-900 leading-snug">
                      {rev.title}
                    </h4>
                  )}

                  {rev.comment && (
                    <p className="mt-1.5 text-sm sm:text-[15px] text-neutral-700 leading-relaxed whitespace-pre-line max-w-3xl">
                      {rev.comment}
                    </p>
                  )}

                  {/* Attached Photos Grid */}
                  {hasPhotos && (
                    <div className="mt-3.5 flex flex-wrap gap-2.5">
                      {rev.photos!.map((photoUrl, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() => handleOpenLightbox(photoUrl, rev)}
                          className="group relative size-16 sm:size-20 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-50 transition-all hover:scale-105 hover:shadow active:scale-95"
                          title="Bấm để phóng to ảnh"
                        >
                          <img
                            src={photoUrl}
                            alt={`Ảnh đánh giá của ${rev.customer_name}`}
                            className="size-full object-cover transition-opacity group-hover:opacity-90"
                            loading="lazy"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Actions Row: Social Share (Left) & Helpful Vote (Right) */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    {/* Mishow Social Share Buttons */}
                    <div className="flex items-center gap-1.5 text-neutral-700" aria-label="Chia sẻ đánh giá này">
                      <button
                        type="button"
                        onClick={() => shareReview("facebook", rev, productName)}
                        title="Chia sẻ lên Facebook"
                        aria-label="Chia sẻ lên Facebook"
                        className="p-1 text-neutral-800 transition-all duration-200 hover:text-[#3b5998] hover:scale-115 active:scale-95 cursor-pointer"
                      >
                        <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03.2-1.74 1.74-1.74H17.5V2.26c-.7-.09-1.84-.26-3.26-.26-3.23 0-5.24 1.97-5.24 5.38V9.5H6v4h3v10.5h5V13.5z" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        onClick={() => shareReview("twitter", rev, productName)}
                        title="Chia sẻ lên Twitter"
                        aria-label="Chia sẻ lên Twitter"
                        className="p-1 text-neutral-800 transition-all duration-200 hover:text-[#1da1f2] hover:scale-115 active:scale-95 cursor-pointer"
                      >
                        <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.936 9.936 0 0024 4.59z" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        onClick={() => shareReview("pinterest", rev, productName)}
                        title="Chia sẻ lên Pinterest"
                        aria-label="Chia sẻ lên Pinterest"
                        className="p-1 text-neutral-800 transition-all duration-200 hover:text-[#e60023] hover:scale-115 active:scale-95 cursor-pointer"
                      >
                        <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M12 0a12 12 0 0 0-4.37 23.18c-.06-.98-.12-2.48.02-3.55l.89-3.78s-.23-.46-.23-1.14c0-1.07.62-1.87 1.39-1.87.66 0 .97.49.97 1.08 0 .66-.42 1.65-.64 2.56-.18.77.38 1.39 1.14 1.39 1.37 0 2.42-1.44 2.42-3.53 0-1.85-1.33-3.14-3.22-3.14-2.19 0-3.48 1.65-3.48 3.35 0 .66.26 1.37.58 1.76a.23.23 0 0 1 .05.22c-.06.26-.2.82-.23.94-.04.16-.13.2-.3.12-1.12-.52-1.82-2.16-1.82-3.47 0-2.83 2.06-5.43 5.93-5.43 3.12 0 5.54 2.22 5.54 5.19 0 3.09-1.95 5.58-4.66 5.58-.91 0-1.77-.47-2.06-1.03l-.56 2.14c-.2.78-.75 1.75-1.12 2.35A12 12 0 1 0 12 0z" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        onClick={() => shareReview("linkedin", rev, productName)}
                        title="Chia sẻ lên LinkedIn"
                        aria-label="Chia sẻ lên LinkedIn"
                        className="p-1 text-neutral-800 transition-all duration-200 hover:text-[#0073b1] hover:scale-115 active:scale-95 cursor-pointer"
                      >
                        <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M4.98 3.5c0 1.381-1.11 2.5-2.48 2.5s-2.48-1.119-2.48-2.5c0-1.38 1.11-2.5 2.48-2.5s2.48 1.12 2.48 2.5zm.02 4.5h-5v16h5v-16zm7.982 0h-4.968v16h4.969v-8.399c0-4.67 6.029-5.052 6.029 0v8.399h4.988v-10.131c0-7.88-8.922-7.593-11.018-3.714v-2.155z" />
                        </svg>
                      </button>
                    </div>

                    {/* Upvote / Helpful Button */}
                    <button
                      type="button"
                      onClick={() => handleLike(rev.id)}
                      disabled={isLiked}
                      className={cn(
                        "inline-flex items-center gap-1.5 py-1 px-2.5 rounded border text-xs transition-colors",
                        isLiked
                          ? "border-neutral-900 bg-neutral-900 text-white font-medium"
                          : "border-neutral-200 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900"
                      )}
                    >
                      <ThumbsUp className="size-3.5" />
                      <span>Hữu ích ({likesCount})</span>
                    </button>
                  </div>

                  {/* Mishow / ÉLANE Store Reply */}
                  {rev.shop_reply && (
                    <div className="mt-4 rounded-lg bg-neutral-50 p-4 border border-neutral-200/80 max-w-2xl">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase">
                          ÉLANE
                        </span>
                        <span className="text-xs font-medium text-neutral-700">
                          Phản hồi từ người bán
                        </span>
                        {rev.replied_at && (
                          <span className="text-[11px] text-neutral-400 ml-auto">
                            {formatDate(rev.replied_at)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                        {rev.shop_reply}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* 6. Pagination / Load More */}
      {hasMore && (
        <div className="mt-8 pt-4 border-t border-neutral-100 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="rounded-md border border-neutral-900 bg-white px-8 py-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-900 transition-colors hover:bg-neutral-900 hover:text-white"
          >
            Xem thêm đánh giá ({filteredAndSorted.length - displayedReviews.length})
          </button>
        </div>
      )}

      {/* 7. Write Review Dialog Modal */}
      {isWriteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-modal-title"
        >
          <div
            className="relative w-full max-w-lg rounded-xl bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsWriteOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors"
            >
              <X className="size-5" />
            </button>

            <div className="text-center pb-4 border-b border-neutral-100">
              <h3 id="write-modal-title" className="font-serif text-xl sm:text-2xl text-neutral-900">
                Viết đánh giá
              </h3>
              <p className="mt-1 text-xs text-neutral-500">
                {productName ? `Chia sẻ cảm nhận về ${productName}` : "Đóng góp cảm nhận của bạn để ÉLANE hoàn thiện hơn"}
              </p>
            </div>

            <form onSubmit={handleSubmitReview} className="mt-6 space-y-4">
              {/* Star Rating Picker */}
              <div className="text-center py-2 bg-neutral-50 rounded-lg border border-neutral-100">
                <p className="text-xs font-medium text-neutral-500 mb-1.5">Đánh giá chung của bạn *</p>
                <Stars value={formRating} size="size-7" interactive onChange={setFormRating} />
                <p className="text-xs font-semibold text-neutral-700 mt-1.5">
                  {ratingFeedbackText}
                </p>
              </div>

              {/* Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Tên của bạn *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Tiêu đề đánh giá
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ví dụ: Áo rất đẹp, chất vải mềm mịn..."
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
                />
              </div>

              {/* Comment */}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nội dung đánh giá chi tiết *
                </label>
                <textarea
                  required
                  rows={4}
                  value={formComment}
                  onChange={(e) => setFormComment(e.target.value)}
                  placeholder="Chia sẻ trải nghiệm về kích thước, chất liệu, form dáng, cách phối đồ..."
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900 leading-relaxed"
                />
              </div>

              {/* Photo Attachment */}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Hình ảnh thực tế (đường link URL ảnh)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={formPhotoUrl}
                    onChange={(e) => setFormPhotoUrl(e.target.value)}
                    placeholder="https://example.com/hinh-anh.jpg"
                    className="flex-1 rounded-md border border-neutral-300 px-3 py-1.5 text-xs focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhoto}
                    className="rounded-md border border-neutral-300 bg-neutral-100 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-200"
                  >
                    Thêm ảnh
                  </button>
                </div>

                {formPhotos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {formPhotos.map((url, i) => (
                      <div key={i} className="relative size-14 rounded-md border border-neutral-200 overflow-hidden group">
                        <img src={url} alt={`Ảnh ${i + 1}`} className="size-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(i)}
                          className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsWriteOpen(false)}
                  className="flex-1 rounded-md border border-neutral-200 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-md bg-neutral-950 py-2.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 disabled:opacity-50"
                >
                  {submitting ? "Đang gửi..." : "Gửi đánh giá"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. Lightbox Modal */}
      {lightbox.open && lightbox.photos[lightbox.photoIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md animate-in fade-in"
          role="dialog"
          aria-modal="true"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={() => setLightbox((prev) => ({ ...prev, open: false }))}
            className="absolute right-4 top-4 z-50 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
          >
            <X className="size-6" />
          </button>

          {/* Navigation Prev/Next */}
          {lightbox.photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) => ({
                    ...prev,
                    photoIndex: (prev.photoIndex - 1 + prev.photos.length) % prev.photos.length,
                  }))
                }
                className="absolute left-4 top-1/2 -translate-y-1/2 z-50 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/25 transition-colors"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) => ({
                    ...prev,
                    photoIndex: (prev.photoIndex + 1) % prev.photos.length,
                  }))
                }
                className="absolute right-4 top-1/2 -translate-y-1/2 z-50 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/25 transition-colors"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}

          {/* Lightbox Content Container */}
          <div
            className="relative flex flex-col md:flex-row max-w-4xl w-full bg-neutral-900 rounded-xl overflow-hidden shadow-2xl max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Image display */}
            <div className="flex-1 bg-black flex items-center justify-center p-4 min-h-[300px] md:min-h-[500px]">
              <img
                src={lightbox.photos[lightbox.photoIndex]?.url}
                alt="Ảnh đánh giá phóng to"
                className="max-h-[75vh] max-w-full object-contain"
              />
            </div>

            {/* Review side details */}
            <div className="w-full md:w-80 bg-neutral-950 p-6 text-white flex flex-col justify-between border-t md:border-t-0 md:border-l border-neutral-800 overflow-y-auto">
              <div>
                <div className="flex items-center gap-3">
                  <div className="size-9 rounded-full bg-white/20 text-white font-medium flex items-center justify-center text-xs">
                    {initials(lightbox.photos[lightbox.photoIndex]?.review.customer_name ?? "K")}
                  </div>
                  <div>
                    <p className="font-semibold text-sm">
                      {lightbox.photos[lightbox.photoIndex]?.review.customer_name}
                    </p>
                    {lightbox.photos[lightbox.photoIndex]?.review.verified && (
                      <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                        <BadgeCheck className="size-3" /> Đã mua hàng
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3">
                  <Stars
                    value={lightbox.photos[lightbox.photoIndex]?.review.rating ?? 5}
                    size="size-4"
                  />
                  <time className="block text-xs text-neutral-400 mt-1">
                    {formatDate(lightbox.photos[lightbox.photoIndex]?.review.created_at)}
                  </time>
                </div>

                {lightbox.photos[lightbox.photoIndex]?.review.title && (
                  <h5 className="font-semibold text-sm mt-3 text-white">
                    {lightbox.photos[lightbox.photoIndex]?.review.title}
                  </h5>
                )}

                <p className="mt-2 text-xs sm:text-sm text-neutral-300 leading-relaxed">
                  {lightbox.photos[lightbox.photoIndex]?.review.comment}
                </p>

                {lightbox.photos[lightbox.photoIndex]?.review.variant_info && (
                  <p className="mt-3 text-xs text-neutral-400 bg-white/5 p-2 rounded">
                    {lightbox.photos[lightbox.photoIndex]?.review.variant_info}
                  </p>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-neutral-800 text-xs text-neutral-500 flex justify-between items-center">
                <span>
                  Ảnh {lightbox.photoIndex + 1} / {lightbox.photos.length}
                </span>
                <span>ÉLANE Official</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
