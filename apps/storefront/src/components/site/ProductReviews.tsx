import { useMemo, useState } from "react";
import { BadgeCheck, ChevronDown, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PublicProductReview } from "@/lib/api";

const GOLD = "#c28b42";
const PAGE_SIZE = 4;
const LONG_COMMENT = 220;

type Filter = "all" | "withComment" | 1 | 2 | 3 | 4 | 5;

type ProductReviewsProps = {
  summary: { count: number; average: number };
  items: PublicProductReview[];
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "K";
  return parts.slice(-2).map((part) => part[0]).join("").toLocaleUpperCase("vi-VN");
}

/** Five stars with support for fractional summary scores. */
function Stars({ value, className }: { value: number; className?: string }) {
  const percent = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = (filled: boolean) => (
    <span className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={cn("shrink-0", className ?? "size-3.5")}
          strokeWidth={1.4}
          style={filled ? { fill: GOLD, color: GOLD } : { color: "#ded8d0" }}
        />
      ))}
    </span>
  );

  return (
    <span className="relative inline-flex" role="img" aria-label={`${value.toFixed(1)} trên 5 sao`}>
      {row(false)}
      <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${percent}%` }}>
        {row(true)}
      </span>
    </span>
  );
}

function ReviewItem({ review }: { review: PublicProductReview }) {
  const [expanded, setExpanded] = useState(false);
  const name = review.customer_name?.trim() || "Khách hàng";
  const isLong = (review.comment?.length ?? 0) > LONG_COMMENT;

  return (
    <article className="grid gap-4 border-b border-[#e8e3dd] py-7 sm:grid-cols-[180px_1fr] sm:gap-8 sm:py-8">
      <div className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f1ece6] text-xs font-medium text-[#67594b]">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-[#211d19]">{name}</p>
          {review.verified && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#58836f]">
              <BadgeCheck className="size-3.5" strokeWidth={1.7} aria-hidden="true" />
              Đã mua hàng
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <Stars value={review.rating} />
        {review.title && <h3 className="mt-3 font-serif text-lg leading-snug text-[#211d19]">{review.title}</h3>}
        {review.comment && (
          <>
            <p className={cn("mt-2 max-w-[62ch] whitespace-pre-line text-[15px] leading-[1.8] text-[#5f574f]", isLong && !expanded && "line-clamp-4")}>
              {review.comment}
            </p>
            {isLong && (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                className="mt-2 inline-flex items-center gap-1 text-sm text-[#67594b] underline decoration-[#b7a58f] underline-offset-4 transition-colors hover:text-[#211d19]"
              >
                {expanded ? "Thu gọn" : "Đọc tiếp"}
                <ChevronDown className={cn("size-3.5 transition-transform duration-200 motion-reduce:transition-none", expanded && "rotate-180")} aria-hidden="true" />
              </button>
            )}
          </>
        )}
        {review.shop_reply && (
          <div className="mt-5 max-w-[62ch] rounded-sm bg-[#f6f2ec] px-5 py-4">
            <p className="text-sm font-medium text-[#67594b]">Phản hồi từ ÉLANE</p>
            <p className="mt-1.5 text-sm leading-[1.75] text-[#5f574f]">{review.shop_reply}</p>
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductReviews({ summary, items }: ProductReviewsProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const counts = useMemo(() => {
    const byStar: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let withComment = 0;
    for (const review of items) {
      const star = Math.min(5, Math.max(1, Math.round(review.rating)));
      byStar[star] += 1;
      if (review.comment?.trim()) withComment += 1;
    }
    return { byStar, withComment };
  }, [items]);

  const showDistribution = items.length > 0 && items.length >= summary.count;
  const filtered = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "withComment") return items.filter((review) => review.comment?.trim());
    return items.filter((review) => Math.round(review.rating) === filter);
  }, [items, filter]);
  const shown = filtered.slice(0, visible);
  const remaining = filtered.length - shown.length;

  const chips: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "Tất cả", count: items.length },
    ...([5, 4, 3, 2, 1] as const)
      .filter((star) => counts.byStar[star] > 0 || star === 1 || star === 2)
      .map((star) => ({ key: star as Filter, label: `${star} sao`, count: counts.byStar[star] })),
    ...(counts.withComment > 0 && counts.withComment < items.length
      ? [{ key: "withComment" as Filter, label: "Có nhận xét", count: counts.withComment }]
      : []),
  ];

  const selectFilter = (next: Filter) => {
    setFilter(next);
    setVisible(PAGE_SIZE);
  };

  return (
    <section className="mt-20 border-t border-[#ded8d0] pt-12 sm:mt-24 sm:pt-16" aria-labelledby="reviews-heading">
      <div className="grid gap-10 lg:grid-cols-[300px_1fr] lg:gap-16 xl:grid-cols-[340px_1fr]">
        <aside className="lg:sticky lg:top-40 lg:self-start">
          <h2 id="reviews-heading" className="font-serif text-3xl leading-tight tracking-[-0.02em] text-[#211d19]">Khách hàng nói gì</h2>
          <div className="mt-8 flex items-end gap-4">
            <p className="font-serif text-7xl font-light leading-none tracking-[-0.04em] text-[#211d19]">{summary.average.toFixed(1)}</p>
            <div className="pb-1.5">
              <Stars value={summary.average} className="size-4" />
              <p className="mt-1.5 text-sm text-[#81786f]">{summary.count} đánh giá đã xác thực</p>
            </div>
          </div>

          {showDistribution && (
            <ul className="mt-8 space-y-2.5" aria-label="Phân bố đánh giá">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = counts.byStar[star];
                const percent = items.length ? (count / items.length) * 100 : 0;
                return (
                  <li key={star} className="flex items-center gap-3 text-sm text-[#81786f]">
                    <span className="w-9 shrink-0 tabular-nums text-[#5f574f]">{star} sao</span>
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-[#ece6df]">
                      <span className="block h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: GOLD }} />
                    </span>
                    <span className="w-6 shrink-0 text-right tabular-nums">{count}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <div className="min-w-0">
          {chips.length > 2 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Lọc đánh giá">
              {chips.map((chip) => {
                const active = filter === chip.key;
                return (
                  <button
                    key={String(chip.key)}
                    type="button"
                    onClick={() => selectFilter(chip.key)}
                    aria-pressed={active}
                    className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors duration-200 motion-reduce:transition-none", active ? "border-[#211d19] bg-[#211d19] text-[#f6f2ec]" : "border-[#ded8d0] text-[#5f574f] hover:border-[#211d19] hover:text-[#211d19]")}
                  >
                    {chip.label}<span className={cn("ml-1.5 tabular-nums", active ? "text-[#f6f2ec]/70" : "text-[#a39a90]")}>{chip.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className={cn("border-t border-[#e8e3dd]", chips.length > 2 && "mt-5")} aria-live="polite">
            {shown.length === 0 ? (
              <p className="py-12 text-sm text-[#81786f]">Chưa có đánh giá nào phù hợp với bộ lọc này.</p>
            ) : shown.map((review) => <ReviewItem key={review.id} review={review} />)}
          </div>

          {remaining > 0 && (
            <div className="mt-8 flex justify-center sm:justify-start">
              <button type="button" onClick={() => setVisible((value) => value + PAGE_SIZE)} className="border border-[#211d19]/70 px-7 py-3 text-sm text-[#211d19] transition-colors duration-200 hover:bg-[#211d19] hover:text-[#f6f2ec] motion-reduce:transition-none">
                Xem thêm {Math.min(remaining, PAGE_SIZE)} đánh giá
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
