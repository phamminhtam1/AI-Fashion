import { useState, useRef, useEffect, useCallback, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductCard } from "@/components/site/ProductCard";
import type { Product } from "@/lib/products";

interface CategoryCollectionCarouselProps {
  products: Product[];
  title: string;
  showFavoriteBadge?: boolean;
  viewAllSlug?: string;
  banner?: {
    image: string;
    link?: string;
    alt?: string;
  };
}

export function CategoryCollectionCarousel({
  products,
  title,
  showFavoriteBadge = false,
  viewAllSlug,
  banner,
}: CategoryCollectionCarouselProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Drag handling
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
    const distance = el.clientWidth * 0.75;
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

  if (!products || products.length === 0) return null;

  return (
    <div className="w-full">
      {/* Optional Top Campaign / Category Banner (e.g. Váy Đầm campaign banner) */}
      {banner && (
        <div
          data-reveal-image
          className="relative w-full overflow-hidden min-[700px]:aspect-[25/9]"
        >
          {banner.link ? (
            <Link to={banner.link as any} className="block w-full min-[700px]:h-full">
              <img
                src={banner.image}
                alt={banner.alt || title}
                loading="lazy"
                className="block h-auto w-full min-[700px]:h-full min-[700px]:object-cover"
              />
            </Link>
          ) : (
            <img
              src={banner.image}
              alt={banner.alt || title}
              loading="lazy"
              className="block h-auto w-full min-[700px]:h-full min-[700px]:object-cover"
            />
          )}
        </div>
      )}

      {/* Collection Section: Chuẩn Mishow với 6 items/row desktop, 2 items/row mobile */}
      <section className="relative w-full overflow-hidden pt-6 pb-6 md:pt-8 md:pb-8 bg-background">
        <div className="mx-auto w-full sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
          {/* Title Header - Chữ đậm dày, căn giữa chuẩn Mishow */}
          <div data-reveal className="mb-4 text-center md:mb-6">
            <h2 className="text-xl sm:text-2xl md:text-[28px] font-bold text-foreground uppercase tracking-tight">
              {title}
            </h2>
          </div>

          {/* Carousel Container */}
          <div className="group/coll relative w-full">
            {/* Floating Prev Button */}
            <button
              type="button"
              onClick={() => scroll("left")}
              disabled={!canScrollLeft}
              aria-label="Xem sản phẩm trước"
              className={`absolute left-1 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_4px_16px_rgba(0,0,0,0.18)] transition-all duration-300 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-0 tablet-touch:hidden! md:flex sm:left-2 md:left-3 h-11 w-11 sm:h-12 sm:w-12 lg:h-[50px] lg:w-[50px] ${
                canScrollLeft ? "opacity-0 group-hover/coll:opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <ChevronLeft className="h-6 w-6" strokeWidth={1.75} />
            </button>

            {/* Scrollable Rail: 6 items/row desktop, 2 items/row mobile */}
            <div
              ref={railRef}
              data-reveal-group
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className="flex w-full gap-2 sm:gap-4 lg:gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory cursor-grab active:cursor-grabbing select-none"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {products.map((p) => (
                <div
                  key={p.id}
                  className="tablet-touch:w-[clamp(15rem,29vw,22rem)]! w-[59vw] max-sm:first:ml-5 max-sm:first:scroll-ml-5 sm:w-[calc((100%-2*1rem)/3)] md:w-[calc((100%-3*1rem)/4)] lg:w-[calc((100%-5*1rem)/6)] shrink-0 snap-start"
                >
                  <ProductCard homeMobile product={p} showFavoriteBadge={showFavoriteBadge} />
                </div>
              ))}
            </div>

            {/* Floating Next Button */}
            <button
              type="button"
              onClick={() => scroll("right")}
              disabled={!canScrollRight}
              aria-label="Xem sản phẩm tiếp theo"
              className={`absolute right-1 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_4px_16px_rgba(0,0,0,0.18)] transition-all duration-300 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-0 tablet-touch:hidden! md:flex sm:right-2 md:right-3 h-11 w-11 sm:h-12 sm:w-12 lg:h-[50px] lg:w-[50px] ${
                canScrollRight ? "opacity-0 group-hover/coll:opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <ChevronRight className="h-6 w-6" strokeWidth={1.75} />
            </button>
          </div>

          {/* Link Xem tất cả: button đen bo tròn gọn gàng chuẩn Mishow */}
          {viewAllSlug && (
            <div className="mt-4 text-center md:mt-6">
              <Link
                to="/danh-muc/$slug"
                params={{ slug: viewAllSlug }}
                className="inline-flex items-center justify-center rounded-full border border-[#1c1c1c] bg-[#1c1c1c] px-6 py-2 text-[13px] font-normal text-white transition-all duration-300 hover:bg-transparent hover:text-[#1c1c1c] active:scale-[0.98]"
              >
                Xem tất cả
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default CategoryCollectionCarousel;
