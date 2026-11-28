import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";

interface ReviewItem {
  id: string;
  name: string;
  rating: number;
  comment: string;
  image: string;
}

// 15 đánh giá thực tế kèm ảnh khách hàng từ Mishow Store (Judge.me Gallery Theme)
const MISHOW_REVIEWS: ReviewItem[] = [
  {
    id: "mishow-7",
    name: "Michelle Ferguson",
    rating: 5,
    comment: "Chất lượng thật tuyệt vời.",
    image: "https://review-images.judgeme.com/mishow/1791963328__mxf47c2608-3__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-8",
    name: "AB2623",
    rating: 5,
    comment: "Chất liệu mềm và nhẹ. Chắc chắn là thứ gì đó có thể kết hợp hoặc mặc riêng.",
    image: "https://review-images.judgeme.com/mishow/1791963180__mxf47c2608-1__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-9",
    name: "Jenn",
    rating: 5,
    comment: "Mềm mại và thoải mái",
    image: "https://review-images.judgeme.com/mishow/1791963108__mxf47t3323__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-10",
    name: "Leonard",
    rating: 5,
    comment: "Nó đã trở thành chiếc áo sơ mi hàng ngày của tôi.",
    image: "https://review-images.judgeme.com/mishow/1791963049__mxf48c2622-2__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-11",
    name: "Stanley",
    rating: 5,
    comment: "Chất liệu vải cho cảm giác tốt và vừa vặn hoàn hảo",
    image: "https://review-images.judgeme.com/mishow/1791962971__mxf49w1182-2__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-12",
    name: "Annette",
    rating: 5,
    comment: "Tôi nhận được rất nhiều lời khen ngợi khi mặc chiếc áo này. Nhẹ, mềm, màu đẹp, ít nhăn.",
    image: "https://review-images.judgeme.com/mishow/1791962797__mxf49z3345__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-13",
    name: "AM",
    rating: 5,
    comment: "Tôi rất thích những chiếc áo tay dài này, giá tốt, chất lượng tốt, co giãn và vừa vặn.",
    image: "https://review-images.judgeme.com/mishow/1791962656__mxf48z3269__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-14",
    name: "Beverly",
    rating: 5,
    comment: "Màu sắc và chiếc váy rất hoàn hảo. Nó rất đẹp giống như trong hình.",
    image: "https://review-images.judgeme.com/mishow/1791962480__mxf48b2611-2__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-15",
    name: "Eliza",
    rating: 5,
    comment: "Màu sắc tuyệt đẹp và chất vải mềm mại. Đã mặc đi chơi và nhận được nhiều lời khen.",
    image: "https://review-images.judgeme.com/mishow/1791962089__mxf47c2606__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-1",
    name: "Sumi",
    rating: 5,
    comment: "Sản phẩm tuyệt vời, mặc lên rất đẹp.",
    image: "https://review-images.judgeme.com/mishow/1791963816__mxf48b2611__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-2",
    name: "Wisconsin",
    rating: 5,
    comment: "Rất yêu thích thương hiệu này!",
    image: "https://review-images.judgeme.com/mishow/1791963748__mxf48w1138__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-3",
    name: "Tracy Milne",
    rating: 5,
    comment: "Mặc rất vừa vặn và tôn dáng.",
    image: "https://review-images.judgeme.com/mishow/1791963567__mxf51z3207__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-4",
    name: "Carla Weber",
    rating: 5,
    comment: "Áo sơ mi đẹp, chất vải mềm và dễ chịu.",
    image: "https://review-images.judgeme.com/mishow/1791963512__mxf51z3207-2__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-5",
    name: "Tina",
    rating: 5,
    comment: "Tôi rất thích chiếc áo này! Nhẹ, vải đẹp và thoải mái.",
    image: "https://review-images.judgeme.com/mishow/1791963444__mxf45c2583-2__original.jpg?quality=80&width=1024",
  },
  {
    id: "mishow-6",
    name: "Pamela",
    rating: 5,
    comment: "Đây thực sự là một chiếc quần tuyệt vời.",
    image: "https://review-images.judgeme.com/mishow/1791963400__mxf44k2753-2__original.jpg?quality=80&width=1024",
  },
];

interface CustomerReviewsCarouselProps {
  summary?: { count: number; average: number } | null;
  title?: string;
}

// ---------- Cấu hình hiệu ứng ----------
const AUTO_SCROLL_MS = 5000; // thời gian giữa 2 lần tự trượt
const ARROW_DURATION = 800; // thời gian trượt 1 thẻ (mũi tên / tự động)
const IDLE_SNAP_DELAY = 160; // sau khi ngừng cuộn tay, chờ bấy nhiêu ms rồi snap về thẻ gần nhất
const INERTIA_PROJECTION_MS = 260; // quãng quán tính khi thả chuột

// Easing
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

type Easing = (t: number) => number;

// Thẻ chỉ rộng ~210px nhưng ảnh gốc 1024px => trình duyệt phải giải mã + thu nhỏ ảnh cực nặng khi cuộn.
// Judge.me cho đổi width ngay trên URL, 480px là đủ nét cho màn hình retina.
const thumb = (url: string) => url.replace("width=1024", "width=480");

export function CustomerReviewsCarousel({
  summary = { count: 6164, average: 4.99 },
  title = "Để khách hàng nói thay chúng tôi",
}: CustomerReviewsCarouselProps) {
  const railRef = useRef<HTMLDivElement>(null);

  const reviews = MISHOW_REVIEWS;
  const total = reviews.length;

  // Nhân 3 danh sách để tạo vòng lặp vô hạn: luôn đứng ở bộ giữa, trượt tới đâu cũng có thẻ.
  const loopItems = useMemo(
    () =>
      [0, 1, 2].flatMap((copy) =>
        reviews.map((r) => ({ review: r, copy, key: `${copy}-${r.id}` }))
      ),
    [reviews]
  );

  // Trạng thái (dùng ref để không gây re-render khi cuộn)
  const animFrameRef = useRef<number | null>(null);
  const animatingRef = useRef(false);
  const animTargetRef = useRef<number | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHovered = useRef(false);
  const isVisibleRef = useRef(true);
  const isTouching = useRef(false);

  // Kéo bằng chuột
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollStartLeft = useRef(0);
  const lastX = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0); // px/ms (theo hướng scrollLeft)

  const [sectionReady] = useState(true);

  // ---------- Tiện ích đo đạc ----------
  const getMetrics = useCallback(() => {
    const el = railRef.current;
    if (!el || el.children.length < total * 2) return null;
    const children = Array.from(el.children) as HTMLElement[];
    const first = children[0];
    const repeat = children[total];
    if (!first || !repeat) return null;
    const base = first.offsetLeft;
    const inset = window.matchMedia("(max-width: 639px)").matches
      ? (el.clientWidth - first.offsetWidth) / 2
      : 0;
    const positions = children.map((c) => c.offsetLeft - base - inset);
    const setWidth = repeat.offsetLeft - base; // khoảng cách đúng bằng 1 bộ thẻ
    return { positions, setWidth, initialLeft: setWidth - inset };
  }, [total]);

  // Giữ scrollLeft trong khoảng bộ giữa (dịch lặng lẽ, nội dung giống hệt nên mắt không thấy).
  // Trả về độ dịch để các giá trị đang theo dõi (kéo chuột) bù lại.
  const normalize = useCallback((): number => {
    const el = railRef.current;
    if (!el || animatingRef.current) return 0;
    const m = getMetrics();
    if (!m || m.setWidth <= 0) return 0;

    const sl = el.scrollLeft;
    let shift = 0;
    if (sl < m.setWidth * 0.5) shift = m.setWidth;
    else if (sl >= m.setWidth * 1.5) shift = -m.setWidth;

    if (shift !== 0) el.scrollLeft = sl + shift;
    return shift;
  }, [getMetrics]);

  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    animatingRef.current = false;
    animTargetRef.current = null;
  }, []);

  // ---------- Animation chính (requestAnimationFrame) ----------
  const animateTo = useCallback(
    (targetLeft: number, duration = ARROW_DURATION, easing: Easing = easeInOutCubic) => {
      const el = railRef.current;
      if (!el) return;

      cancelAnimation();

      const startLeft = el.scrollLeft;
      const distance = targetLeft - startLeft;
      if (Math.abs(distance) < 1) return;

      const reduceMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion) {
        el.scrollLeft = targetLeft;
        normalize();
        return;
      }

      animatingRef.current = true;
      animTargetRef.current = targetLeft;
      const startTime = performance.now();

      const step = (now: number) => {
        const progress = Math.min((now - startTime) / duration, 1);
        el.scrollLeft = startLeft + distance * easing(progress);

        if (progress < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          el.scrollLeft = targetLeft;
          animFrameRef.current = null;
          animatingRef.current = false;
          animTargetRef.current = null;
          normalize(); // quay về bộ thẻ giữa để vòng lặp không bao giờ hết
        }
      };

      animFrameRef.current = requestAnimationFrame(step);
    },
    [cancelAnimation, normalize]
  );

  // Snap về thẻ gần nhất với vị trí "dự kiến" (có thể cộng quán tính)
  const snapToNearest = useCallback(
    (projected?: number, easing: Easing = easeOutCubic) => {
      const el = railRef.current;
      if (!el) return;
      const m = getMetrics();
      if (!m) return;

      const from = el.scrollLeft;
      const aim = projected ?? from;
      let best = from;
      let bestDiff = Infinity;
      for (const p of m.positions) {
        const diff = Math.abs(p - aim);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = p;
        }
      }

      const dist = Math.abs(best - from);
      if (dist < 2) {
        normalize();
        return;
      }
      const duration = Math.min(1000, Math.max(450, 350 + dist * 0.6));
      animateTo(best, duration, easing);
    },
    [animateTo, getMetrics, normalize]
  );

  // ---------- Trượt 1 thẻ (mũi tên + tự động) ----------
  const scrollOne = useCallback(
    (direction: "left" | "right") => {
      const el = railRef.current;
      if (!el) return;

      // Nếu đang animate dở thì lấy đích hiện tại làm gốc để bấm liên tiếp vẫn mượt
      if (!animatingRef.current) normalize();
      const m = getMetrics();
      if (!m) return;

      const base = animTargetRef.current ?? el.scrollLeft;

      let target = base;
      if (direction === "right") {
        const next = m.positions.find((p) => p > base + 5);
        if (next !== undefined) target = next;
      } else {
        for (let i = m.positions.length - 1; i >= 0; i--) {
          const previous = m.positions[i];
          if (previous !== undefined && previous < base - 5) {
            target = previous;
            break;
          }
        }
      }

      if (target === base) return;
      animateTo(target, ARROW_DURATION, easeInOutCubic);
    },
    [animateTo, getMetrics, normalize]
  );

  // ---------- Auto scroll ----------
  const startAutoScroll = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (
        document.hidden ||
        !isVisibleRef.current ||
        isHovered.current ||
        isDragging.current ||
        isTouching.current
      )
        return;
      scrollOne("right");
    }, AUTO_SCROLL_MS);
  }, [scrollOne]);

  const handleArrowClick = (direction: "left" | "right") => {
    scrollOne(direction);
    startAutoScroll();
  };

  // ---------- Khởi tạo: đặt vị trí ở bộ giữa + auto scroll ----------
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;

    const init = () => {
      const m = getMetrics();
      if (m) el.scrollLeft = m.initialLeft;
    };
    init();
    const raf = requestAnimationFrame(init);

    const onResize = () => {
      cancelAnimation();
      snapToNearest(undefined, easeOutCubic);
      normalize();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [getMetrics, cancelAnimation, snapToNearest, normalize]);

  useEffect(() => {
    startAutoScroll();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      cancelAnimation();
    };
  }, [startAutoScroll, cancelAnimation]);

  // Chỉ tự chạy khi carousel đang nằm trong màn hình
  useEffect(() => {
    const el = railRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // ---------- Cuộn tay (touch / trackpad / wheel): khi ngừng cuộn thì snap mượt ----------
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;

    const onScroll = () => {
      if (animatingRef.current || isDragging.current) return;

      // Bộ thẻ giữa luôn đủ rộng, dịch lặng lẽ khi tay đang cuộn
      normalize();

      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        if (animatingRef.current || isDragging.current || isTouching.current) return;
        snapToNearest(undefined, easeOutCubic);
      }, IDLE_SNAP_DELAY);
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [normalize, snapToNearest]);

  // ---------- Kéo bằng chuột (có quán tính) ----------
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return; // touch dùng cuộn gốc của trình duyệt
    const el = railRef.current;
    if (!el) return;

    cancelAnimation();
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    isDragging.current = true;
    startX.current = e.clientX;
    scrollStartLeft.current = el.scrollLeft;
    lastX.current = e.clientX;
    lastT.current = performance.now();
    velocity.current = 0;
    el.style.cursor = "grabbing";
    startAutoScroll();
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!isDragging.current) return;
      const el = railRef.current;
      if (!el) return;

      e.preventDefault();

      const walk = e.clientX - startX.current;
      el.scrollLeft = scrollStartLeft.current - walk;

      // Vòng lặp vô hạn khi đang kéo: dịch cả điểm gốc để không bị giật
      const m = getMetrics();
      if (m && m.setWidth > 0) {
        const sl = el.scrollLeft;
        let shift = 0;
        if (sl < m.setWidth * 0.5) shift = m.setWidth;
        else if (sl >= m.setWidth * 1.5) shift = -m.setWidth;
        if (shift !== 0) {
          el.scrollLeft = sl + shift;
          scrollStartLeft.current += shift;
        }
      }

      // Đo vận tốc (làm mượt) để tính quán tính
      const now = performance.now();
      const dt = now - lastT.current;
      if (dt > 0) {
        const instant = -(e.clientX - lastX.current) / dt;
        velocity.current = velocity.current * 0.7 + instant * 0.3;
      }
      lastX.current = e.clientX;
      lastT.current = now;
    };

    const onUp = () => {
      if (!isDragging.current) return;
      isDragging.current = false;
      const el = railRef.current;
      if (!el) return;
      el.style.cursor = "";

      // Nếu giữ yên chuột lâu trước khi thả thì không có quán tính
      const idle = performance.now() - lastT.current;
      const v = idle > 80 ? 0 : velocity.current;

      const projected = el.scrollLeft + v * INERTIA_PROJECTION_MS;
      snapToNearest(projected, easeOutCubic);
      startAutoScroll();
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [getMetrics, snapToNearest, startAutoScroll]);

  if (!sectionReady || total === 0) return null;

  return (
    <section className="relative w-full overflow-hidden pt-12 pb-8 sm:pt-6 md:pt-8 md:pb-12 bg-background">
      {/* Container: max-width 1080px như Mishow, không chiếm full width website */}
      <div className="mx-auto w-full max-w-[1080px] px-5 sm:px-6">
        {/* Tiêu đề */}
        <div data-reveal className="mb-1 text-center sm:mb-2 md:mb-3">
          <h2 className="text-xl sm:text-2xl md:text-[24px] font-bold text-stone-900 tracking-tight">
            {title}
          </h2>
          {summary && summary.count > 0 && (
            <p className="mt-1 text-sm">từ {summary.count} đánh giá</p>
          )}
        </div>

        {/* Carousel */}
        <div
          className="group/reviews relative w-full pb-14 sm:pb-0"
          onMouseEnter={() => {
            isHovered.current = true;
          }}
          onMouseLeave={() => {
            isHovered.current = false;
            startAutoScroll();
          }}
          onTouchStart={() => {
            isTouching.current = true;
            isHovered.current = true;
            cancelAnimation();
            if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
          }}
          onTouchEnd={() => {
            isTouching.current = false;
            isHovered.current = false;
            startAutoScroll();
            // Chờ quán tính cuộn gốc kết thúc rồi snap (xử lý trong sự kiện scroll)
            if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
            idleTimerRef.current = setTimeout(() => {
              if (!animatingRef.current && !isDragging.current) {
                snapToNearest(undefined, easeOutCubic);
              }
            }, IDLE_SNAP_DELAY);
          }}
        >
          {/* Mũi tên trái */}
          <button
            type="button"
            onClick={() => handleArrowClick("left")}
            aria-label="Xem đánh giá trước"
            className="absolute bottom-0 right-1/2 size-11 text-neutral-300 sm:right-auto sm:bottom-auto sm:size-auto sm:-left-6 lg:-left-8 sm:top-[38%] z-20 sm:-translate-y-1/2 flex items-center justify-center sm:text-stone-400 hover:text-stone-800 hover:scale-110 active:scale-90 transition-all duration-300 p-1.5 cursor-pointer"
          >
            <ChevronLeft className="h-7 w-7 sm:h-8 sm:w-8 stroke-[3] sm:stroke-[1.25]" />
          </button>

          {/* Rail: 5 thẻ/hàng trên desktop, ~2 thẻ trên mobile.
              Lưu ý: KHÔNG dùng scroll-smooth / snap của CSS vì sẽ xung đột với animation JS */}
          <div
            ref={railRef}
            data-reveal-group
            onPointerDown={handlePointerDown}
            onDragStart={(e) => e.preventDefault()}
            className="relative flex w-full gap-1.5 sm:gap-3.5 lg:gap-3.5 overflow-x-auto no-scrollbar overscroll-x-contain cursor-grab select-none py-3 sm:py-4 sm:px-1"
            style={{
              scrollbarWidth: "none",
              msOverflowStyle: "none",
              scrollBehavior: "auto",
              WebkitOverflowScrolling: "touch",
            }}
          >
            {loopItems.map(({ review: r, copy, key }) => (
              <div
                key={key}
                aria-hidden={copy !== 1}
                className="w-[68.5%] sm:w-[45vw] md:w-[30vw] lg:w-[calc((100%-4*0.875rem)/5)] shrink-0"
              >
                {/* Card: nền trắng, bo góc 8px, shadow nhẹ */}
                <div className="flex h-full transform-gpu flex-col overflow-hidden rounded-[8px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.10)]">
                  {/* Ảnh khách hàng: tỉ lệ 3:4 */}
                  <div className="relative aspect-[11/10] sm:aspect-[3/4] w-full overflow-hidden bg-stone-100">
                    <img
                      src={thumb(r.image)}
                      alt={copy === 1 ? r.name : ""}
                      width={480}
                      height={640}
                      decoding="async"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  {/* Nội dung đánh giá */}
                  <div className="flex flex-1 flex-col items-center justify-start min-h-[clamp(11.5rem,53vw,15rem)] px-6 pt-8 pb-5 sm:min-h-0 sm:p-4 text-center">
                    <div className="flex items-center justify-center gap-0.5 text-[#F9BB1B]">
                      {[...Array(r.rating || 5)].map((_, i) => (
                        <Star key={i} className="size-[18px] sm:size-3.5 fill-[#F9BB1B] text-[#F9BB1B]" />
                      ))}
                    </div>

                    <div className="mt-4 sm:mt-2 text-center w-full">
                      <span className="text-[14px] sm:text-[15px] font-medium text-stone-900 truncate block">
                        {r.name}
                      </span>
                    </div>

                    <div className="mt-4 sm:mt-1.5 text-center w-full">
                      <p className="line-clamp-3 text-[14px] sm:text-[13px] leading-[20px] sm:leading-[22px] text-stone-700">
                        {r.comment}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Mũi tên phải */}
          <button
            type="button"
            onClick={() => handleArrowClick("right")}
            aria-label="Xem đánh giá tiếp theo"
            className="absolute bottom-0 left-1/2 size-11 text-neutral-300 sm:left-auto sm:bottom-auto sm:size-auto sm:-right-6 lg:-right-8 sm:top-[38%] z-20 sm:-translate-y-1/2 flex items-center justify-center sm:text-stone-400 hover:text-stone-800 hover:scale-110 active:scale-90 transition-all duration-300 p-1.5 cursor-pointer"
          >
            <ChevronRight className="h-7 w-7 sm:h-8 sm:w-8 stroke-[3] sm:stroke-[1.25]" />
          </button>
        </div>
      </div>
    </section>
  );
}

export default CustomerReviewsCarousel;
