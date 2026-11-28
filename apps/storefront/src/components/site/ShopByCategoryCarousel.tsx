import { useState, useRef, useEffect, useCallback, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface CategoryItem {
  id?: string;
  slug: string;
  name: string;
  image: string;
}

const MISHOW_DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    slug: "ao",
    name: "Áo",
    image: "/categories/cat-tops.png",
  },
  {
    slug: "ao-khoac",
    name: "Áo khoác ngoài",
    image: "/categories/cat-outerwear.png",
  },
  {
    slug: "vay-dam",
    name: "Váy đầm",
    image: "/categories/cat-dresses.png",
  },
  {
    slug: "quan",
    name: "Quần",
    image: "/categories/cat-bottoms.png",
  },
  {
    slug: "set-bo",
    name: "Bộ trang phục",
    image: "/categories/cat-sets.png",
  },
  {
    slug: "ao-so-mi",
    name: "Áo sơ mi",
    image: "/categories/cat-shirts.png",
  },
  {
    slug: "do-det-kim",
    name: "Đồ dệt kim",
    image: "/categories/cat-knitwear.png",
  },
];

interface ShopByCategoryCarouselProps {
  categories?: CategoryItem[];
  title?: string;
}

export function ShopByCategoryCarousel({
  categories,
  title = "MUA SẮM THEO THỂ LOẠI",
}: ShopByCategoryCarouselProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Mouse drag to scroll
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollStartLeft = useRef(0);
  const dragMoved = useRef(false);

  // Use provided categories or fallback to Mishow categories
  const displayCats =
    categories && categories.length > 0
      ? categories.map((c) => ({
          ...c,
          image:
            c.image ||
            MISHOW_DEFAULT_CATEGORIES.find((d) => d.slug === c.slug)?.image ||
            "/categories/cat-dresses.png",
        }))
      : MISHOW_DEFAULT_CATEGORIES;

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

  // Drag handlers for desktop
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

  return (
    <section className="relative w-full overflow-hidden border-b border-border pt-6 pb-8 md:pt-8 md:pb-10">
      {/* Title Header - Bold & Centered like Mishow */}
      <div data-reveal className="mb-4 text-center md:mb-6 px-4">
        <h2 className="text-xl sm:text-2xl md:text-[28px] font-bold text-foreground">
          {title}
        </h2>
      </div>

      {/* Full-width Carousel Container */}
      <div className="group/carousel relative w-full">
        {/* Floating Prev Button */}
        <button
          type="button"
          onClick={() => scroll("left")}
          disabled={!canScrollLeft}
          aria-label="Xem danh mục trước"
          className={`absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_4px_14px_rgba(0,0,0,0.18)] transition-all duration-300 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-0 md:flex sm:left-6 md:left-8 h-12 w-12 ${
            canScrollLeft ? "opacity-0 group-hover/carousel:opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <ChevronLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>

        {/* Scrollable Track - Full Edge-to-Edge Bleed with ZERO GAP (Exact 1:1 like Mishow) */}
        <div
          ref={railRef}
          data-reveal-group
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          className="flex w-full gap-0 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory px-0 cursor-grab active:cursor-grabbing select-none"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {displayCats.map((cat) => (
            <Link
              key={cat.slug}
              to="/danh-muc/$slug"
              params={{ slug: cat.slug }}
              onClick={(e) => {
                if (dragMoved.current) {
                  e.preventDefault();
                }
              }}
              className="group/card relative shrink-0 snap-start overflow-hidden bg-secondary select-none block tablet-touch:w-[39vw]! w-[84vw] min-[700px]:w-[62vw] min-[1150px]:w-[20vw] h-[clamp(15rem,65vw,25rem)] outline-none"
            >
              {/* Category Image */}
              <img
                src={cat.image}
                alt={cat.name}
                loading="lazy"
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover object-center select-none transition-transform duration-700 ease-out group-hover/card:scale-105"
              />

              {/* Dark subtle overlay identical to Mishow (--content-over-media-overlay: 0 0 0 / 0.09) */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-black/[0.12] transition-colors duration-300 group-hover/card:bg-black/25"
              />

              {/* Centered Category Title (Identical to Mishow) */}
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center pointer-events-none">
                <p className="text-xl font-bold uppercase tracking-wider text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)] font-sans italic sm:text-2xl">
                  <em>
                    <strong>{cat.name}</strong>
                  </em>
                </p>
              </div>
            </Link>
          ))}
        </div>

        {/* Floating Next Button */}
        <button
          type="button"
          onClick={() => scroll("right")}
          disabled={!canScrollRight}
          aria-label="Xem danh mục tiếp theo"
          className={`absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_4px_14px_rgba(0,0,0,0.18)] transition-all duration-300 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-0 md:flex sm:right-6 md:right-8 h-12 w-12 ${
            canScrollRight ? "opacity-0 group-hover/carousel:opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <ChevronRight className="h-6 w-6" strokeWidth={1.75} />
        </button>
      </div>
    </section>
  );
}

export default ShopByCategoryCarousel;
