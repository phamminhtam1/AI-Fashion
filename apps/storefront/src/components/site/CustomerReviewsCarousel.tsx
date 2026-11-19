import { useState, useRef, useEffect, useCallback, type MouseEvent } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";

interface ReviewItem {
  id: string;
  name: string;
  rating: number;
  comment: string;
  image: string;
}

// 15 đánh giá thực tế kèm ảnh khách hàng chuẩn 1:1 từ Mishow Store (Judge.me Gallery Theme)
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
  summary?: { count: number; average: number };
  title?: string;
}

export function CustomerReviewsCarousel({
  summary = { count: 6164, average: 4.99 },
  title = "Để khách hàng nói thay chúng tôi",
}: CustomerReviewsCarouselProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Hiển thị chuẩn 1:1 danh sách 15 đánh giá từ Mishow Store (Michelle Ferguson, AB2623, Jenn, Leonard, Stanley, ...)
  const displayItems: ReviewItem[] = MISHOW_REVIEWS;

  // Mouse drag handling
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollStartLeft = useRef(0);
  const dragMoved = useRef(false);

  const updateScrollButtons = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 10);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 10);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = railRef.current;
    if (!el) return;

    const onScroll = () => updateScrollButtons();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [updateScrollButtons]);

  const scroll = (direction: "left" | "right") => {
    const el = railRef.current;
    if (!el) return;
    const distance = el.clientWidth * 0.8;
    el.scrollBy({
      left: direction === "left" ? -distance : distance,
      behavior: "smooth",
    });
  };

  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    const el = railRef.current;
    if (!el) return;
    isDragging.current = true;
    dragMoved.current = false;
    startX.current = e.pageX - el.offsetLeft;
    scrollStartLeft.current = el.scrollLeft;
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!isDragging.current) return;
    const el = railRef.current;
    if (!el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = x - startX.current;
    if (Math.abs(walk) > 6) {
      dragMoved.current = true;
    }
    el.scrollLeft = scrollStartLeft.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDragging.current = false;
  };

  if (!displayItems || displayItems.length === 0) return null;

  return (
    <section className="relative w-full overflow-hidden pt-6 pb-8 md:pt-8 md:pb-12 bg-background">
      {/* Container: Chuẩn Mishow với max-width 1080px (style="margin:0 auto;max-width:1080px;"), không chiếm full width website */}
      <div className="mx-auto w-full max-w-[1080px] px-4 sm:px-6">
        {/* Title Header - Y chang ảnh Mishow: Tiêu đề đậm + từ 6164 đánh giá (không có sao trên header) */}
        <div data-reveal className="mb-2 text-center md:mb-3">
          <h2 className="text-xl sm:text-2xl md:text-[24px] font-bold text-stone-900 tracking-tight">
            {title}
          </h2>
          <p className="text-sm">
            từ {summary?.count ? summary.count : "6164"} đánh giá
          </p>
        </div>

        {/* Carousel Container */}
        <div className="group/reviews relative w-full">
          {/* Subtle Chevron Left Arrow (Nằm sát cạnh ngoài của container 1080px như web gốc) */}
          <button
            type="button"
            onClick={() => scroll("left")}
            disabled={!canScrollLeft}
            aria-label="Xem đánh giá trước"
            className="absolute -left-4 sm:-left-6 lg:-left-8 top-[38%] z-20 -translate-y-1/2 flex items-center justify-center text-stone-300 hover:text-stone-700 transition-colors disabled:opacity-0 disabled:pointer-events-none p-1"
          >
            <ChevronLeft className="h-7 w-7 sm:h-8 sm:w-8 stroke-[1.25]" />
          </button>

          {/* Scrollable Rail: 5 items/row trên desktop (trong khung 1080px), 2 trên mobile */}
          <div
            ref={railRef}
            data-reveal-group
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className="flex w-full gap-3 sm:gap-3.5 lg:gap-3.5 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory cursor-grab active:cursor-grabbing select-none py-4 px-1"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {displayItems.map((r) => (
              <div
                key={r.id}
                className="w-[70vw] sm:w-[45vw] md:w-[30vw] lg:w-[calc((100%-4*0.875rem)/5)] shrink-0 snap-start"
              >
                {/* Review Card: Nền trắng, bo góc 8px, shadow 0 0 13px rgba(0,0,0,0.12), không border viền xám */}
                <div className="flex h-full flex-col overflow-hidden rounded-[8px] bg-white shadow-[0_0_13px_rgba(0,0,0,0.12)] transition-transform duration-300 hover:-translate-y-0.5">
                  {/* Customer Photo: Giữ đúng tỷ lệ gốc 3:4 (1024x1365) - KHÔNG CROP ẢNH */}
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-stone-100">
                    <img
                      src={r.image}
                      alt={r.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  </div>

                  {/* Review Content: Canh giữa toàn bộ, 5 sao vàng, tên, nội dung (không badge Đã mua, không tên SP) */}
                  <div className="flex flex-1 flex-col items-center justify-start p-3.5 sm:p-4 text-center">
                    {/* 5 Star Rating: Canh giữa, màu vàng #F9BB1B */}
                    <div className="flex items-center justify-center gap-0.5 text-[#F9BB1B]">
                      {[...Array(r.rating || 5)].map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-[#F9BB1B] text-[#F9BB1B]" />
                      ))}
                    </div>

                    {/* Reviewer Name: Canh giữa */}
                    <div className="mt-2 text-center w-full">
                      <span className="text-[14px] sm:text-[15px] font-medium text-stone-900 truncate block">
                        {r.name}
                      </span>
                    </div>

                    {/* Review Comment Body: Canh giữa, 3 dòng clamp */}
                    <div className="mt-1.5 text-center w-full">
                      <p className="line-clamp-3 text-[12px] sm:text-[13px] leading-[20px] sm:leading-[22px] text-stone-700">
                        {r.comment}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Subtle Chevron Right Arrow (Nằm sát cạnh ngoài của container 1080px như web gốc) */}
          <button
            type="button"
            onClick={() => scroll("right")}
            disabled={!canScrollRight}
            aria-label="Xem đánh giá tiếp theo"
            className="absolute -right-4 sm:-right-6 lg:-right-8 top-[38%] z-20 -translate-y-1/2 flex items-center justify-center text-stone-300 hover:text-stone-700 transition-colors disabled:opacity-0 disabled:pointer-events-none p-1"
          >
            <ChevronRight className="h-7 w-7 sm:h-8 sm:w-8 stroke-[1.25]" />
          </button>
        </div>
      </div>
    </section>
  );
}

export default CustomerReviewsCarousel;
