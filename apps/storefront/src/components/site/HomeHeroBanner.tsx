import { useState, useRef, useEffect, useCallback, type PointerEvent, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";

export interface BannerSlide {
  id: string | number;
  desktopSrc: string;
  mobileSrc: string;
  alt: string;
  href: string;
}

const DEFAULT_SLIDES: BannerSlide[] = [
  {
    id: 1,
    desktopSrc: "/banners/banner-desktop-1.jpg",
    mobileSrc: "/banners/banner-mobile-1.jpg",
    alt: "Mishow Collection Banner 1",
    href: "/danh-muc/hang-moi",
  },
  {
    id: 2,
    desktopSrc: "/banners/banner-desktop-2.jpg",
    mobileSrc: "/banners/banner-mobile-2.jpg",
    alt: "Mishow Collection Banner 2",
    href: "/danh-muc/hang-moi",
  },
  {
    id: 3,
    desktopSrc: "/banners/banner-desktop-3.jpg",
    mobileSrc: "/banners/banner-mobile-3.jpg",
    alt: "Mishow Collection Banner 3",
    href: "/danh-muc/hang-moi",
  },
  {
    id: 4,
    desktopSrc: "/banners/banner-desktop-4.jpg",
    mobileSrc: "/banners/banner-mobile-4.jpg",
    alt: "Mishow Collection Banner 4",
    href: "/danh-muc/ban-chay",
  },
];

// Only the bundled campaign artwork has dated offers embedded in the left half.
// Custom CMS slides retain their own mobile and desktop art direction.
const campaigns = [
  { title: "Sắc đông", tone: "#efe6da" },
  { title: "Những ngày se lạnh", tone: "#e9e6e0" },
  { title: "Hồng phấn", tone: "#f2e5dc" },
  { title: "Được yêu thích", tone: "#e6e2da" },
];

function getCampaign(slide?: BannerSlide) {
  const index = DEFAULT_SLIDES.findIndex(
    (item) => item.desktopSrc === slide?.desktopSrc && item.mobileSrc === slide.mobileSrc,
  );
  return campaigns[index];
}

interface HomeHeroBannerProps {
  slides?: BannerSlide[];
  autoplayDurationMs?: number;
}

export function HomeHeroBanner({
  slides = DEFAULT_SLIDES,
}: HomeHeroBannerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [progressKey, setProgressKey] = useState(0);

  // Drag / swipe detection
  const pointerStartPos = useRef<{ x: number; y: number } | null>(null);
  const dragDistance = useRef(0);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalSlides = slides.length;

  const goToSlide = useCallback(
    (nextIdx: number) => {
      if (nextIdx === currentIndex || isTransitioning || totalSlides <= 1) return;

      if (transitionTimer.current) {
        clearTimeout(transitionTimer.current);
      }

      setPrevIndex(currentIndex);
      setCurrentIndex(nextIdx);
      setIsTransitioning(true);
      setProgressKey((k) => k + 1);

      // Duration matches the entering zoom sequence (800ms)
      transitionTimer.current = setTimeout(() => {
        setIsTransitioning(false);
        setPrevIndex(null);
      }, 800);
    },
    [currentIndex, isTransitioning, totalSlides],
  );

  const nextSlide = useCallback(() => {
    goToSlide((currentIndex + 1) % totalSlides);
  }, [currentIndex, goToSlide, totalSlides]);

  const prevSlide = useCallback(() => {
    goToSlide((currentIndex - 1 + totalSlides) % totalSlides);
  }, [currentIndex, goToSlide, totalSlides]);

  useEffect(() => {
    if (currentIndex >= totalSlides && totalSlides > 0) {
      setCurrentIndex(0);
    }
  }, [currentIndex, totalSlides]);

  useEffect(() => {
    return () => {
      if (transitionTimer.current) {
        clearTimeout(transitionTimer.current);
      }
    };
  }, []);

  // Pointer / Touch gestures for swipe
  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    pointerStartPos.current = { x: e.clientX, y: e.clientY };
    dragDistance.current = 0;
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointerStartPos.current) return;
    const diffX = e.clientX - pointerStartPos.current.x;
    // Track horizontal displacement
    dragDistance.current = Math.abs(diffX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointerStartPos.current) return;
    const diffX = e.clientX - pointerStartPos.current.x;
    const diffY = e.clientY - pointerStartPos.current.y;

    if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX < 0) {
        nextSlide();
      } else {
        prevSlide();
      }
    }

    pointerStartPos.current = null;
  };

  const handlePointerCancel = () => {
    pointerStartPos.current = null;
    dragDistance.current = 0;
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      prevSlide();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      nextSlide();
    }
  };

  const bundled = getCampaign(slides[currentIndex] ?? slides[0]);

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Khuyến mãi và bộ sưu tập nổi bật"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className={`group relative w-full overflow-hidden bg-black ${bundled ? "home-hero" : "aspect-[3/4] min-[700px]:aspect-[8/3]"} select-none touch-pan-y outline-none focus-visible:ring-1 focus-visible:ring-white/40`}
    >
      {/* Slides container */}
      <div className="relative h-full w-full">
        {slides.map((slide, index) => {
          const isCurrent = index === currentIndex;
          const isPrev = index === prevIndex;
          const isVisible = isCurrent || isPrev;

          if (!isVisible) return null;

          const campaign = getCampaign(slide);
          const artwork = campaign ? (
            <div className="home-campaign" style={{ backgroundColor: campaign.tone }}>
              <div className="home-campaign-photo">
                <img
                  src={slide.desktopSrc}
                  alt=""
                  draggable={false}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  className="size-full object-cover object-[88%_center]"
                />
              </div>
              <div className="home-campaign-copy">
                <span>{campaign.title}</span>
                <span className="home-campaign-link">
                  {slide.href.endsWith("/ban-chay") ? "Xem sản phẩm bán chạy" : "Khám phá hàng mới"}
                </span>
              </div>
            </div>
          ) : (
            <>
              <picture className="block h-full w-full">
                <source media="(max-width: 699px)" srcSet={slide.mobileSrc} />
                <img
                  src={slide.desktopSrc}
                  alt={slide.alt}
                  loading={index === 0 ? "eager" : "lazy"}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  draggable={false}
                  className={`h-full w-full object-cover object-center select-none ${
                    isCurrent ? "mishow-slide-zoom" : ""
                  }`}
                />
              </picture>

              {/* Subtle bottom gradient overlay for readability of indicators, identical to Mishow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-80"
              />
            </>
          );

          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`Mục ${index + 1} trên ${totalSlides}`}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 h-full w-full transition-opacity duration-300 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] ${
                isCurrent
                  ? "z-10 opacity-100"
                  : isPrev
                    ? "z-0 opacity-0 pointer-events-none ease-[cubic-bezier(0.55,0.055,0.675,0.19)]"
                    : "opacity-0 pointer-events-none"
              }`}
            >
              {slide.href.startsWith("http") ? (
                <a
                  href={slide.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={isCurrent ? 0 : -1}
                  onClick={(e) => {
                    if (dragDistance.current > 6) {
                      e.preventDefault();
                    }
                  }}
                  className="relative block h-full w-full outline-none"
                >
                  {artwork}
                </a>
              ) : (
                <Link
                  to={slide.href}
                  tabIndex={isCurrent ? 0 : -1}
                  onClick={(e) => {
                    // Prevent navigation if the user dragged or swiped
                    if (dragDistance.current > 6) {
                      e.preventDefault();
                    }
                  }}
                  className="relative block h-full w-full outline-none"
                >
                  {artwork}
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination / Page Dots with Circular Progress (identically styled from Mishow) */}
      {totalSlides > 1 && (
        <div
          role="tablist"
          aria-label="Chuyển slide banner"
          className="absolute bottom-4 right-4 z-20 flex items-center gap-3 sm:bottom-6 sm:right-6 md:bottom-7 md:right-8"
        >
          {slides.map((_, dotIdx) => {
            const isActive = dotIdx === currentIndex;

            return (
              <button
                key={dotIdx}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-current={isActive}
                aria-label={`Đi đến mục ${dotIdx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  goToSlide(dotIdx);
                }}
                className="tap-area relative flex h-2 w-2 items-center justify-center cursor-pointer text-white before:absolute before:-inset-2.5 before:content-[''] focus-visible:outline-none"
              >
                {/* Inactive state: small solid dot with 0.4 opacity */}
                <span
                  className={`absolute inset-0 rounded-full bg-white transition-opacity duration-250 ${
                    isActive ? "opacity-0" : "opacity-40 hover:opacity-80"
                  }`}
                />

                {/* Active state: Circular progress SVG identical to Mishow */}
                <svg
                  key={`progress-${progressKey}-${dotIdx}`}
                  className={`circular-progress mishow-circular-progress -rotate-90 transition-opacity duration-250 ${
                    isActive ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                  width="10"
                  height="10"
                  viewBox="0 0 8 8"
                  style={{
                    strokeDasharray: "20.420352248335",
                  }}
                  onAnimationEnd={() => {
                    // When the circular progress finishes 4s, proceed to next slide
                    if (isActive) {
                      nextSlide();
                    }
                  }}
                >
                  {/* Background track circle */}
                  <circle
                    cx="50%"
                    cy="50%"
                    r="3.25"
                    fill="none"
                    strokeWidth="1.5"
                    stroke="currentColor"
                    strokeOpacity="0.25"
                  />
                  {/* Animated filling circle */}
                  {isActive && (
                    <circle
                      className="progress-ring"
                      cx="50%"
                      cy="50%"
                      r="3.25"
                      fill="none"
                      strokeWidth="1.5"
                      stroke="currentColor"
                      strokeOpacity="1"
                      strokeLinecap="round"
                    />
                  )}
                </svg>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
export default HomeHeroBanner;
