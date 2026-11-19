import { useState, useRef, useEffect } from "react";

interface TrustFeatureItem {
  icon: "truck" | "support" | "shield";
  title: string;
  description: string;
}

interface HomeTrustFeaturesProps {
  freeShippingThreshold?: string;
}

export function HomeTrustFeatures({ freeShippingThreshold }: HomeTrustFeaturesProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);

  const items: TrustFeatureItem[] = [
    {
      icon: "truck",
      title: "Miễn phí vận chuyển",
      description: freeShippingThreshold
        ? `Miễn phí vận chuyển tiêu chuẩn trên ${freeShippingThreshold}`
        : "Miễn phí vận chuyển tiêu chuẩn trên $99",
    },
    {
      icon: "support",
      title: "Dịch vụ khách hàng",
      description: "Chúng tôi có mặt từ thứ hai đến thứ sáu để trả lời câu hỏi của bạn.",
    },
    {
      icon: "shield",
      title: "Thanh toán an toàn",
      description: "Thông tin thanh toán của bạn được xử lý an toàn.",
    },
  ];

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;

    const handleScroll = () => {
      const scrollLeft = el.scrollLeft;
      const width = el.clientWidth;
      if (width > 0) {
        const index = Math.round(scrollLeft / width);
        setActiveSlide(Math.min(Math.max(index, 0), items.length - 1));
      }
    };

    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => el.removeEventListener("scroll", handleScroll);
  }, [items.length]);

  const scrollToSlide = (index: number) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
    setActiveSlide(index);
  };

  const renderIcon = (type: TrustFeatureItem["icon"]) => {
    switch (type) {
      case "truck":
        return (
          <svg
            aria-hidden="true"
            focusable="false"
            fill="none"
            strokeWidth="1.2"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            className="text-foreground"
          >
            <path
              d="M23.25 13.5V6a1.5 1.5 0 0 0-1.5-1.5h-12A1.5 1.5 0 0 0 8.25 6v6m0 0V6h-3a4.5 4.5 0 0 0-4.5 4.5v6a1.5 1.5 0 0 0 1.5 1.5H3"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M.75 12h3a1.5 1.5 0 0 0 1.5-1.5V6"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              clipRule="evenodd"
              d="M7.5 19.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm12 0a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12 18h3"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case "support":
        return (
          <svg
            aria-hidden="true"
            focusable="false"
            fill="none"
            strokeWidth="1.2"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            className="text-foreground"
          >
            <path
              d="M12.75 15.75h3v4.5l4.5-4.5h1.494c.832 0 1.506-.674 1.506-1.506V2.25a1.5 1.5 0 0 0-1.5-1.5h-12a1.5 1.5 0 0 0-1.5 1.5v4.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M19.875 7.875a.375.375 0 1 0 0 .75.375.375 0 0 0 0-.75m-7.5 0a.375.375 0 1 0 0 .75.375.375 0 0 0 0-.75m3.75 0a.375.375 0 1 0 0 .75.375.375 0 0 0 0-.75"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              clipRule="evenodd"
              d="M6.75 16.5a3.375 3.375 0 1 0 0-6.75 3.375 3.375 0 0 0 0 6.75Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12.75 23.25a6.054 6.054 0 0 0-12 0"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case "shield":
        return (
          <svg
            aria-hidden="true"
            focusable="false"
            fill="none"
            strokeWidth="1.2"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            className="text-foreground"
          >
            <path
              d="M12 1.254V22.75M21 11H3"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              clipRule="evenodd"
              d="M3 4.285v7.274c0 4.708 2.284 8.928 6.882 10.618l1.041.382a3.13 3.13 0 0 0 2.154 0l1.041-.382C18.716 20.487 21 16.267 21 11.559V4.285a1.418 1.418 0 0 0-.868-1.301A18.248 18.248 0 0 0 12 1.254a18.248 18.248 0 0 0-8.132 1.73A1.418 1.418 0 0 0 3 4.285Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
    }
  };

  return (
    <section className="w-full bg-background pt-10 pb-12 sm:pt-6 sm:pb-6 md:pt-6 md:pb-12">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        {/* Carousel on mobile, Grid on desktop (chuẩn 1:1 Mishow) */}
        <div
          ref={railRef}
          data-reveal-trust
          className="flex overflow-x-auto snap-x snap-mandatory scrollbar-none sm:grid sm:grid-cols-3 sm:gap-6 lg:gap-10 sm:overflow-visible"
        >
          {items.map((item, idx) => (
            <div
              key={idx}
              className="w-full shrink-0 snap-center sm:w-auto px-4 sm:px-0"
              role="group"
              aria-label={`Mục ${idx + 1} của ${items.length}`}
            >
              <div className="flex flex-col items-center justify-center text-center">
                <div className="mb-4 sm:mb-5 flex h-10 w-10 items-center justify-center text-foreground">
                  {renderIcon(item.icon)}
                </div>
                <h3 className="text-sm sm:text-base font-semibold text-foreground tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-1.5 sm:mt-2 text-xs sm:text-[13px] text-muted-foreground leading-relaxed max-w-[280px]">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Mobile Carousel Pagination Dots */}
        <div className="mt-6 flex justify-center gap-2 sm:hidden" aria-hidden="true">
          {items.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToSlide(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 ${activeSlide === idx ? "w-6 bg-foreground" : "w-1.5 bg-foreground/25"
                }`}
              aria-label={`Đi đến mục ${idx + 1}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default HomeTrustFeatures;
