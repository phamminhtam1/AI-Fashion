import { Link } from "@tanstack/react-router";
import { MobileQuickBuy } from "./MobileQuickBuy";
import { Heart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatVND, type Product } from "@/lib/products";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

function getInvertedTitleLines(
  name: string,
  availableWidth: number,
  font: string,
  letterSpacing: number,
) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [name];

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return [name];
  context.font = font;

  let firstEnd = 0;
  for (let end = 1; end <= words.length; end++) {
    const candidate = words.slice(0, end).join(" ").toLocaleUpperCase("vi-VN");
    const measuredWidth =
      context.measureText(candidate).width + Math.max(0, candidate.length - 1) * letterSpacing;
    if (measuredWidth > availableWidth) break;
    firstEnd = end;
  }

  if (firstEnd === words.length) return [name];
  if (firstEnd === 0) firstEnd = 1;
  return [words.slice(0, firstEnd).join(" "), words.slice(firstEnd).join(" ")];
}

export function ProductCard({
  product: p,
  homeMobile = false,
  showFavoriteBadge = false,
  imageRevealOnScroll = false,
  hideInfo = false,
  listingLayout = "grid",
}: {
  product: Product;
  homeMobile?: boolean;
  showFavoriteBadge?: boolean;
  imageRevealOnScroll?: boolean;
  hideInfo?: boolean;
  listingLayout?: "grid" | "dense" | "list";
}) {
  const isList = listingLayout === "list";
  const { wishlist, toggleWishlist, addToCart } = useStore();
  const [selectedCwId, setSelectedCwId] = useState("");
  const titleRef = useRef<HTMLAnchorElement>(null);
  const [invertedTitleLines, setInvertedTitleLines] = useState([p.name]);

  const liked = wishlist.includes(p.id);
  const discount = p.salePrice
    ? Math.round((1 - p.salePrice / p.price) * 100)
    : 0;

  const activeCw =
    p.colorways.find((c) => c.id === selectedCwId) ?? p.colorways[0];

  const colorPreview = selectedCwId ? activeCw : undefined;
  const primaryImg = colorPreview?.images[0] ?? colorPreview?.thumbnail ?? p.images[0];

  const hoverImg =
    colorPreview?.images[1] ?? p.images.find((image) => image !== primaryImg) ?? primaryImg;

  useEffect(() => {
    const title = titleRef.current;
    if (!title || homeMobile) return;

    const updateTitleLines = () => {
      const style = window.getComputedStyle(title);
      const canvasFont = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      setInvertedTitleLines(
        getInvertedTitleLines(
          p.name,
          title.clientWidth,
          canvasFont,
          Number.parseFloat(style.letterSpacing) || 0,
        ),
      );
    };

    updateTitleLines();
    const observer = new ResizeObserver(updateTitleLines);
    observer.observe(title);
    return () => observer.disconnect();
  }, [p.name, homeMobile]);

  return (
    <article className={cn("group h-full min-w-0",
      isList ? "grid grid-cols-[5.5rem_minmax(0,1fr)] gap-4 border-b border-border pb-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6" : "flex flex-col",
    )}>
      <div
        data-category-image-reveal={imageRevealOnScroll ? "" : undefined}
        className={cn(
          "relative overflow-hidden bg-[#f4f3f1]",
          isList
            ? "aspect-[3/4] self-start"
            : hideInfo
              ? "aspect-[3/4] sm:aspect-[2/3]"
              : "aspect-[5/8]",
          homeMobile && "max-sm:aspect-[2/3]",
        )}
      >
        <Link
          to="/san-pham/$slug"
          params={{ slug: p.slug }}
          aria-label={p.name}
        >
          <img
            data-category-reveal-image={imageRevealOnScroll ? "" : undefined}
            src={primaryImg}
            alt={p.name}
            loading="lazy"
            width={768}
            height={1024}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500 group-hover:opacity-0"
          />

          <img
            src={hoverImg}
            alt=""
            loading="lazy"
            width={768}
            height={1024}
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-700 group-hover:opacity-100"
          />
        </Link>

        {/* Badges: Top Left */}
        <div className="pointer-events-none absolute left-2 top-2 z-10 flex flex-col items-start gap-1">
          {discount > 0 && (
            <span
              className={cn(
                "bg-sale font-semibold uppercase tracking-[0.05em] text-primary-foreground shadow-xs",
                hideInfo ? "px-1.5 py-0.5 text-[8px]" : "px-2 py-0.5 text-[9px]",
              )}
            >
              -{discount}%
            </span>
          )}
          {!hideInfo && (!homeMobile || (!discount && !showFavoriteBadge)) && p.isNew && (
            <span className="bg-background/95 px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-foreground">
              Mới
            </span>
          )}
          {!hideInfo && (!homeMobile || (!discount && !showFavoriteBadge)) && p.bestSeller && !p.isNew && (
            <span className="bg-foreground px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-background">
              Bán chạy
            </span>
          )}
          {showFavoriteBadge && (!homeMobile || !discount) && (
            <span className="bg-rose-100 px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-rose-800">
              Yêu thích
            </span>
          )}
        </div>

        {/* Wishlist Button: Top Right */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(p.id);
          }}
          aria-label={liked ? "Bỏ yêu thích" : "Yêu thích"}
          className={cn(
            "absolute z-10 grid cursor-pointer place-items-center rounded-full transition-all duration-200",
            homeMobile && "before:absolute before:-inset-2",
            hideInfo
              ? "right-2 top-2 h-6 w-6 text-foreground/75 hover:text-foreground hover:scale-110"
              : "right-2.5 top-2.5 h-7 w-7 sm:h-8 sm:w-8 bg-background/90 text-foreground/75 shadow-xs backdrop-blur-sm hover:bg-background hover:text-foreground tablet-touch:opacity-100! md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
          )}
        >
          <Heart
            className={cn(hideInfo ? "h-3.5 w-3.5" : "h-4 w-4", liked ? "fill-sale text-sale" : "text-foreground/80")}
            strokeWidth={1.25}
          />
        </button>

        {homeMobile && <MobileQuickBuy product={p} initialColor={activeCw?.id} />}

        {!hideInfo && !isList && (
          <div className={cn(homeMobile && "tablet-touch:hidden!", "absolute inset-x-0 bottom-0 hidden translate-y-2 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:block md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100")}>
            <div className="flex flex-wrap items-center justify-center gap-1.5 bg-background/95 px-3 py-3 backdrop-blur-sm">
              {p.sizes.map((s) => {
                const v =
                  p.variants.find(
                    (x) =>
                      x.size === s &&
                      (!activeCw || x.colorwayId === activeCw.id),
                  ) ?? p.variants.find((x) => x.size === s);

                const inStock = v && v.available > 0;

                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!inStock}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (v && inStock) addToCart(p, v.id);
                    }}
                    className="min-w-9 cursor-pointer border border-border/80 bg-background px-2 py-1.5 text-[11px] text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-35"
                    title={
                      !inStock
                        ? `Size ${s} hết hàng`
                        : `Chọn size ${s}`
                    }
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {!hideInfo && (
        <div className={cn("flex min-w-0 flex-1 flex-col bg-background", isList ? "justify-center py-2" : "pt-1.5 sm:pt-2")}>
          <div className="flex flex-1 flex-col">
            <Link
              to="/san-pham/$slug"
              params={{ slug: p.slug }}
              ref={titleRef}
              className={cn("text-[14px] font-medium uppercase leading-[1.35] tracking-[0.025em] text-neutral-600 transition-colors hover:text-neutral-800 xl:text-[15px]",
                isList ? "text-left" : homeMobile ? "text-center normal-case tracking-normal text-neutral-800" : "text-center xl:mx-8")}
              title={p.name}
            >
              {homeMobile ? <span className="line-clamp-2 min-h-[2.7em] text-balance">{p.name.replace(/\s+MX[A-Z0-9-]{5,}$/i, "")}</span> : isList ? <span className="block wrap-anywhere">{p.name}</span> : <>
              <span className="flex min-h-[2.7em] flex-col items-center xl:hidden">
                {invertedTitleLines.map((line, index) => (
                  <span
                    key={`${index}-${line}`}
                    className={cn(
                      "block max-w-full",
                      index === 0
                        ? "overflow-hidden text-clip whitespace-nowrap"
                        : "truncate",
                      index === 0 && "w-full",
                      index === 1 && "w-[82%]",
                    )}
                  >
                    {line}
                  </span>
                ))}
              </span>
              <span className="hidden truncate xl:block">{p.name}</span>
              </>}
            </Link>

            <div className={cn("flex min-h-5 flex-wrap items-baseline gap-x-2 leading-tight",
              isList ? "mt-2 justify-start" : homeMobile ? "mt-1 justify-center" : "mt-4 justify-center")}>
              {p.salePrice ? (
                <>
                  <span className="text-[15px] font-semibold tabular-nums text-sale sm:text-base">
                    {formatVND(p.salePrice)}
                  </span>

                  <span className="text-[14px] tabular-nums text-muted-foreground/80 line-through sm:text-[15px]">
                    {formatVND(p.price)}
                  </span>
                </>
              ) : (
                <span className="text-[15px] font-medium tabular-nums text-foreground sm:text-base">
                  {formatVND(p.price)}
                </span>
              )}
            </div>

            <div className={cn("mt-2.5 flex min-h-7 flex-wrap items-center gap-1.5", isList ? "justify-start" : "justify-center")}>
              {p.colorways.map((c) => {
                const isSelected =
                  c.id === (activeCw?.id ?? selectedCwId);

                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseEnter={() => setSelectedCwId(c.id)}
                    onClick={(e) => {
                      e.preventDefault();
                      setSelectedCwId(c.id);
                    }}
                    className={cn(
                      "relative h-7 w-6 overflow-hidden border border-transparent bg-secondary transition-all duration-200",
                      isSelected
                        ? "opacity-100 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-foreground/65"
                        : "opacity-55 hover:opacity-90",
                    )}
                    title={c.name}
                  >
                    <img
                      src={c.thumbnail}
                      alt={c.name ?? ""}
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
