import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ArrowRight, Heart, Minus, Plus, RefreshCw, Sparkles, Star, Truck } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { fetchProductsByIds, formatVND, getCategory, getProduct, products, type Product } from "@/lib/products";
import { useStore } from "@/lib/store";
import { ProductCard } from "@/components/site/ProductCard";
import { ProductReviews } from "@/components/site/ProductReviews";
import { SectionHeading } from "@/components/site/SectionHeading";
import { colorwayHasStock, findVariant, isSizeInStock } from "@/lib/variant-stock";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { VirtualTryOnDialog } from "@/components/tryon/VirtualTryOnDialog";
import { fetchProductReviews, trackProductView, type PublicProductReview } from "@/lib/api";
import hero from "@/assets/hero.jpg";

export const Route = createFileRoute("/san-pham/$slug")({
  loader: async ({ params }) => {
    const { loadProduct, getProduct } = await import("@/lib/products");
    let p = getProduct(params.slug);
    if (!p) {
      p = await loadProduct(params.slug);
    }
    if (!p) throw notFound();
    return { product: p, name: p.name, description: p.description, price: p.salePrice ?? p.price };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Không tìm thấy sản phẩm — ÉLANE" }, { name: "robots", content: "noindex" }] };
    const t = `${loaderData.name} — ÉLANE`;
    return {
      meta: [
        { title: t },
        { name: "description", content: loaderData.description.slice(0, 155) },
        { property: "og:title", content: t },
        { property: "og:description", content: loaderData.description.slice(0, 155) },
        { property: "og:type", content: "product" },
      ],
      scripts: [{ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@type": "Product", name: loaderData.name, brand: "ÉLANE", offers: { "@type": "Offer", priceCurrency: "VND", price: loaderData.price, availability: "https://schema.org/InStock" } }) }],
    };
  },
  component: ProductPage,
});

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const ADJACENT_MS = 800;
const JUMP_MS = 1000;

function filmDurationForSteps(steps: number) {
  return Math.abs(steps) <= 1 ? ADJACENT_MS : JUMP_MS;
}

function ProductPage() {
  const { slug } = Route.useParams();
  const loaderData = Route.useLoaderData();
  const p = getProduct(slug) || loaderData?.product;

  if (!p) {
    return (
      <div className="mx-auto max-w-[1600px] px-6 py-24 text-center">
        <h1 className="text-2xl font-serif">Không tìm thấy sản phẩm</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sản phẩm này có thể đã ngừng kinh doanh hoặc đường dẫn không đúng.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block bg-primary px-6 py-2.5 text-xs uppercase tracking-widest text-primary-foreground transition-opacity hover:opacity-90"
        >
          Về trang chủ
        </Link>
      </div>
    );
  }

  return <ProductDetail key={p.id} product={p} slug={slug} />;
}

function ProductDetail({ product: p, slug }: { product: Product; slug: string }) {
  const cat = getCategory(p.category);
  const { addToCart, toggleWishlist, wishlist, cart, setCartOpen, prepareBuyNow, storeSettings } = useStore();
  const navigate = useNavigate();

  const initialCw = p.colorways[0];
  const gallery = [...new Set([...p.images, ...p.colorways.flatMap((colorway) => colorway.images)])];

  const [colorwayId, setColorwayId] = useState(initialCw?.id ?? "");
  const cw = p.colorways.find((c) => c.id === colorwayId) ?? p.colorways[0];
  const sizesForCw = p.variants
    .filter((v) => !colorwayId || v.colorwayId === colorwayId)
    .map((v) => v.size);
  const uniqueSizes = [...new Set(sizesForCw.length ? sizesForCw : p.sizes)];
  const hasStock = colorwayHasStock(p.variants, colorwayId, uniqueSizes);
  const [size, setSize] = useState<string | null>(() => {
    if (uniqueSizes.length !== 1) return null;
    const only = uniqueSizes[0]!;
    return isSizeInStock(p.variants, colorwayId, only) ? only : null;
  });
  const [qty, setQty] = useState(1);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const [reviewData, setReviewData] = useState<{ summary: { count: number; average: number }; items: PublicProductReview[] } | null>(null);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const trackedViewRef = useRef<string | null>(null);

  const currentVariant = size ? findVariant(p.variants, colorwayId, size) : null;
  const currentStock = currentVariant ? currentVariant.available : null;
  const pricedVariants = p.variants.filter(
    (variant) => (!colorwayId || variant.colorwayId === colorwayId) && variant.price !== undefined,
  );
  const priceVariant = currentVariant ??
    pricedVariants.reduce<Product["variants"][number] | undefined>(
      (lowest, variant) => !lowest || variant.price! < lowest.price! ? variant : lowest,
      undefined,
    );
  const displayedPrice = priceVariant?.price ?? p.salePrice ?? p.price;
  const comparePrice = priceVariant?.price !== undefined ? priceVariant.compareAtPrice : p.salePrice ? p.price : null;
  const priceVaries = !currentVariant && pricedVariants.some((variant) => variant.price !== displayedPrice);

  useEffect(() => {
    if (trackedViewRef.current === p.id) return;
    trackedViewRef.current = p.id;
    void trackProductView(p.id).catch(() => undefined);
  }, [p.id]);

  useEffect(() => {
    let active = true;
    fetchProductReviews(p.id).then((data) => { if (active) setReviewData(data); }).catch(() => undefined);
    return () => { active = false; };
  }, [p.id]);

  useEffect(() => {
    const storageKey = "elane_recently_viewed_products";
    let previousIds: string[] = [];

    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) {
        previousIds = saved.filter((id): id is string => typeof id === "string");
      }
    } catch {
      previousIds = [];
    }

    const historyIds = [p.id, ...previousIds.filter((id) => id !== p.id)].slice(0, 12);
    try {
      localStorage.setItem(storageKey, JSON.stringify(historyIds));
    } catch {
      // Keep the product page usable when browser storage is unavailable.
    }

    const visibleIds = historyIds.slice(1, 5);
    if (!visibleIds.length) {
      setRecentlyViewed([]);
      return;
    }

    let cancelled = false;
    void fetchProductsByIds(visibleIds)
      .then((items) => {
        if (cancelled) return;
        const productsById = new Map(items.map((item) => [item.id, item]));
        setRecentlyViewed(
          visibleIds
            .map((id) => productsById.get(id))
            .filter((item): item is Product => Boolean(item)),
        );
      })
      .catch(() => {
        if (!cancelled) setRecentlyViewed([]);
      });

    return () => {
      cancelled = true;
    };
  }, [p.id]);

  // Auto-clamp qty if chosen size has lower stock than current qty
  useEffect(() => {
    if (currentStock !== null && currentStock > 0 && qty > currentStock) {
      setQty(currentStock);
    }
  }, [currentStock, qty]);
  const liked = wishlist.includes(p.id);
  const related = products
    .filter((x) => x.category === p.category && x.id !== p.id)
    .concat(products.filter((x) => x.bestSeller && x.id !== p.id))
    .slice(0, 4);

  const desktopThumbsRef = useRef<HTMLDivElement>(null);
  const mobileThumbsRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState(0);
  const [transitionMs, setTransitionMs] = useState(ADJACENT_MS);
  const [zooming, setZooming] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });

  useEffect(() => {
    setZooming(false);
    setZoomOrigin({ x: 50, y: 50 });
  }, [img]);

  const changeImage = (nextIndex: number, jump = false) => {
    if (nextIndex < 0 || nextIndex >= gallery.length) return;
    setTransitionMs(jump ? 0 : filmDurationForSteps(nextIndex - img));
    setImg(nextIndex);
    const behavior = jump || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    for (const [strip, vertical] of [[desktopThumbsRef.current, true], [mobileThumbsRef.current, false]] as const) {
      if (!strip?.clientWidth) continue;
      const thumbnail = strip.children[nextIndex];
      if (!thumbnail) continue;
      const bounds = strip.getBoundingClientRect();
      const item = thumbnail.getBoundingClientRect();
      const start = vertical ? item.top - bounds.top : item.left - bounds.left;
      const end = vertical ? item.bottom - bounds.bottom : item.right - bounds.right;
      const distance = start < 0 ? start : Math.max(0, end);
      if (distance) strip.scrollBy(vertical ? { top: distance, behavior } : { left: distance, behavior });
    }
  };

  const handleColorwayChange = (nextId: string) => {
    if (nextId !== colorwayId) {
      setColorwayId(nextId);
      setSize(null);
    }
    const nextCw = p.colorways.find((c) => c.id === nextId);
    const colorImage = nextCw?.images[0];
    if (colorImage) changeImage(gallery.indexOf(colorImage), true);
  };

  const onZoomMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    setZoomOrigin({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  const add = () => {
    if (!hasStock) return;
    if (!size) {
      toast.error("Vui lòng chọn kích cỡ");
      return;
    }
    const variant = findVariant(p.variants, colorwayId, size);
    if (!variant) {
      toast.error("Không tìm thấy biến thể sản phẩm");
      return;
    }
    if (variant.available <= 0) {
      toast.error("Size này tạm thời đã hết hàng");
      return;
    }
    if (qty > variant.available) {
      toast.error(`Kho chỉ còn ${variant.available} sản phẩm, bạn không thể chọn số lượng ${qty}`);
      return;
    }
    const inCart = cart.find((x) => x.variantId === variant.id);
    const currentInCart = inCart ? inCart.qty : 0;
    if (currentInCart + qty > variant.available) {
      const remaining = Math.max(0, variant.available - currentInCart);
      if (remaining <= 0) {
        toast.error(`Bạn đã có ${currentInCart} sản phẩm trong giỏ hàng (kho chỉ còn tối đa ${variant.available} sản phẩm)`);
      } else {
        toast.error(`Kho chỉ còn ${variant.available} sản phẩm. Bạn đã có ${currentInCart} trong giỏ và chỉ có thể thêm tối đa ${remaining} sản phẩm nữa.`);
      }
      return;
    }
    addToCart(p, variant.id, qty);
  };

  const buyNow = () => {
    if (!hasStock) return;
    if (!size) {
      toast.error("Vui lòng chọn kích cỡ");
      return;
    }
    const variant = findVariant(p.variants, colorwayId, size);
    if (!variant) {
      toast.error("Không tìm thấy biến thể sản phẩm");
      return;
    }
    if (variant.available <= 0) {
      toast.error("Size này tạm thời đã hết hàng");
      return;
    }
    if (qty > variant.available) {
      toast.error(`Kho chỉ còn ${variant.available} sản phẩm, bạn không thể chọn số lượng ${qty}`);
      return;
    }
    const ok = prepareBuyNow(p, variant.id, qty);
    if (ok) {
      void navigate({ to: "/thanh-toan", search: { buyNow: true } });
    }
  };

  const renderThumb = (src: string, logical: number, key: string) => (
    <button
      key={key}
      type="button"
      onClick={() => changeImage(logical)}
      aria-label={`Ảnh ${logical + 1}`}
      aria-current={img === logical ? "true" : undefined}
      className={cn(
        "aspect-[3/4] w-20 shrink-0 overflow-hidden border transition-[border-color,opacity,transform] duration-200 ease-out active:scale-[0.97] motion-reduce:transition-none",
        img === logical
          ? "border-foreground opacity-100"
          : "border-transparent opacity-75 hover:opacity-100",
      )}
    >
      <img src={src} alt="" className="h-full w-full object-cover" />
    </button>
  );

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4 md:px-6 md:py-8">
      <div className="grid gap-8 xl:grid-cols-[1.3fr_1fr] xl:gap-12">
        <div className="mx-auto grid w-full min-w-0 max-w-[760px] gap-3 xl:mx-0 xl:max-w-none xl:grid-cols-[80px_minmax(0,1fr)]">
          {/* Phones and tablets: horizontal strip */}
          <div
            ref={mobileThumbsRef}
            role="group"
            aria-label="Ảnh thu nhỏ sản phẩm"
            className="no-scrollbar order-2 flex min-w-0 gap-2 overflow-x-auto xl:hidden"
          >
            {gallery.map((src, i) => renderThumb(src, i, `m-${src}-${i}`))}
          </div>

          <div className="relative order-1 hidden xl:block">
            <div
              ref={desktopThumbsRef}
              role="region"
              aria-label="Ảnh thu nhỏ sản phẩm"
              tabIndex={0}
              className="no-scrollbar absolute inset-0 flex flex-col gap-2 overflow-x-hidden overflow-y-auto overscroll-y-contain [&>button]:w-full"
            >
              {gallery.map((src, i) => renderThumb(src, i, `d-${src}-${i}`))}
            </div>
          </div>

          <div
            className="relative order-1 aspect-[3/4] overflow-hidden bg-secondary xl:order-2"
            onMouseEnter={() => setZooming(true)}
            onMouseLeave={() => {
              setZooming(false);
              setZoomOrigin({ x: 50, y: 50 });
            }}
            onMouseMove={onZoomMove}
          >
            <div
              className="flex h-full w-full will-change-transform transition-transform motion-reduce:transition-none"
              style={{
                transform: `translate3d(-${img * 100}%, 0, 0)`,
                transitionDuration: `${transitionMs}ms`,
                transitionTimingFunction: EASE,
              }}
            >
              {gallery.map((src, i) => {
                return (
                  <div key={`${src}-${i}`} className="h-full w-full shrink-0 grow-0 basis-full overflow-hidden">
                    <img
                      src={src}
                      alt={i === img ? p.name : ""}
                      width={768}
                      height={1024}
                      draggable={false}
                      className="h-full w-full cursor-zoom-in object-cover transition-transform duration-500 ease-out motion-reduce:transition-none motion-reduce:scale-100"
                      style={
                        i === img
                          ? {
                            transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                            transform: zooming ? "scale(1.35)" : "scale(1)",
                          }
                          : undefined
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[760px] xl:sticky xl:top-40 xl:mx-0 xl:max-w-none xl:self-start">
          <h1 className="mt-2 text-2xl md:text-3xl">{p.name}</h1>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <div className="flex">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`h-3.5 w-3.5 ${i < Math.round(reviewData?.summary.average ?? p.rating) ? "fill-foreground text-foreground" : ""}`} />)}</div>
            {(reviewData?.summary.average ?? p.rating).toFixed(1)} · {reviewData?.summary.count ?? p.reviews} đánh giá
          </div>
          <div className="mt-5 flex items-baseline gap-3 text-xl">
            {priceVaries && <span className="text-sm text-muted-foreground">Từ</span>}
            {comparePrice != null && comparePrice > displayedPrice ? (
              <><span className="text-sale">{formatVND(displayedPrice)}</span><span className="text-base text-muted-foreground line-through">{formatVND(comparePrice)}</span></>
            ) : formatVND(displayedPrice)}
          </div>

          {p.colorways.length > 0 && (
            <div className="mt-8">
              <p className="text-xs uppercase tracking-widest">Màu sắc</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {p.colorways.map((c, i) => {
                  const selected = c.id === (cw?.id ?? colorwayId);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleColorwayChange(c.id)}
                      aria-label={c.name ?? `Màu ${i + 1}`}
                      title={c.name}
                      aria-pressed={selected}
                      className={cn(
                        "relative h-[68px] w-[52px] overflow-hidden border-2 transition-[border-color,transform,opacity] duration-200 active:scale-[0.96] motion-reduce:transition-none",
                        selected ? "border-[#8B1E2D]" : "border-border",
                      )}
                    >
                      <img src={c.thumbnail} alt="" className="h-full w-full object-cover" />
                      {selected && (
                        <span className="absolute bottom-0 right-0 border-b-[14px] border-l-[14px] border-b-[#8B1E2D] border-l-transparent" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6">
            <div className="flex justify-between text-xs uppercase tracking-widest">
              <span>Kích cỡ</span>
              <Link to="/huong-dan-chon-size" className="text-muted-foreground underline normal-case tracking-normal">Hướng dẫn chọn size</Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {uniqueSizes.map((s) => {
                const inStock = isSizeInStock(p.variants, colorwayId, s);
                const selected = size === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    aria-label={inStock ? undefined : `Size ${s} hết hàng`}
                    aria-pressed={selected}
                    className={cn(
                      "relative h-11 min-w-14 border px-3 text-sm transition",
                      !inStock && !selected && "opacity-50 text-muted-foreground",
                      selected ? "border-foreground bg-primary text-primary-foreground" : "border-border hover:border-foreground",
                    )}
                  >
                    <span className={cn(!inStock && "opacity-70")}>{s}</span>
                    {!inStock && (
                      <>
                        <span
                          aria-hidden
                          className="pointer-events-none absolute inset-x-2 top-1/2 h-px origin-center -rotate-45 bg-foreground/50"
                        />
                        <span
                          aria-hidden
                          className="pointer-events-none absolute inset-x-2 top-1/2 h-px origin-center rotate-45 bg-foreground/50"
                        />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stock status indicator */}
          {size && currentStock !== null && (
            <div className="mt-4 text-xs">
              {currentStock <= 0 ? (
                <span className="font-medium text-destructive">Size {size} hiện tại đã hết hàng</span>
              ) : currentStock <= 5 ? (
                <span className="font-medium text-amber-600">
                  Chỉ còn {currentStock} sản phẩm (Size {size}) trong kho, hãy nhanh tay nào
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Còn {currentStock} sản phẩm sẵn có trong kho (Size {size})
                </span>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <div className="flex gap-2.5 sm:gap-3">
              <div className="flex items-center border border-border shrink-0">
                <button
                  className="px-2.5 sm:px-3 py-3 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  disabled={qty <= 1}
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  aria-label="Giảm"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-7 sm:w-8 text-center text-xs sm:text-sm font-medium">{qty}</span>
                <button
                  className="px-2.5 sm:px-3 py-3 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  disabled={currentStock !== null && qty >= currentStock}
                  onClick={() => {
                    if (currentStock !== null && qty >= currentStock) {
                      toast.error(`Kho chỉ còn tối đa ${currentStock} sản phẩm cho kích cỡ này`);
                      return;
                    }
                    setQty(qty + 1);
                  }}
                  aria-label="Tăng"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={add}
                disabled={!hasStock || (currentStock !== null && currentStock <= 0)}
                className={cn(
                  "flex-1 border border-foreground/80 bg-background px-3 sm:px-4 py-3 text-xs uppercase tracking-wider sm:tracking-widest font-medium transition cursor-pointer text-foreground hover:bg-secondary/50",
                  (!hasStock || (currentStock !== null && currentStock <= 0)) && "cursor-not-allowed opacity-50",
                )}
              >
                {!hasStock || (currentStock !== null && currentStock <= 0)
                  ? "Sản phẩm tạm hết hàng"
                  : "Thêm vào giỏ hàng"}
              </button>

              {hasStock && (currentStock === null || currentStock > 0) && (
                <button
                  type="button"
                  onClick={buyNow}
                  className="hidden sm:flex flex-1 items-center justify-center bg-primary px-4 py-3 text-xs uppercase tracking-widest font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.99] cursor-pointer shadow-xs text-center"
                >
                  Mua ngay
                </button>
              )}

              <button onClick={() => toggleWishlist(p.id)} aria-label="Yêu thích" className="grid w-11 sm:w-12 shrink-0 place-items-center border border-border hover:border-foreground cursor-pointer">
                <Heart className={`h-5 w-5 ${liked ? "fill-foreground" : ""}`} strokeWidth={1.5} />
              </button>
            </div>

            {hasStock && (currentStock === null || currentStock > 0) && (
              <button
                type="button"
                onClick={buyNow}
                className="sm:hidden w-full bg-primary py-3.5 text-xs uppercase tracking-widest font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.99] cursor-pointer shadow-xs text-center"
              >
                Mua ngay
              </button>
            )}
          </div>

          {/* AI Virtual Try-On Button */}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setTryOnOpen(true)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                e.currentTarget.style.setProperty("--x", `${e.clientX - rect.left}px`)
                e.currentTarget.style.setProperty("--y", `${e.clientY - rect.top}px`)
              }}
              className="group/tryon relative flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-gradient-to-r from-[#07111f] via-[#4b5361] to-[#d6c2aa] px-4 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-white shadow-sm hover:shadow-lg hover:shadow-black/20 transition-all duration-300 active:scale-[0.99] cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#020617] via-[#7b6858] to-[#ead8c2] opacity-0 transition-opacity duration-300 ease-out group-hover/tryon:opacity-100 pointer-events-none"
              />

              <span
                aria-hidden="true"
                className="absolute inset-0 opacity-0 group-hover/tryon:opacity-100 transition-opacity duration-300 pointer-events-none"
                style={{
                  background:
                    "radial-gradient(120px circle at var(--x) var(--y), rgba(255,255,255,0.32), transparent 65%)",
                }}
              />

              <Sparkles className="relative z-10 h-4 w-4 text-[#f4e8da] transition-transform duration-300 group-hover/tryon:scale-110 group-hover/tryon:rotate-12 group-hover/tryon:text-white" />

              <span className="relative z-10 font-semibold tracking-[0.18em]">
                THỬ NGAY TRÊN ẢNH CỦA BẠN
              </span>

              <span className="relative z-10 rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-bold text-white tracking-normal">
                AI
              </span>
            </button>
          </div>

          <div className="mt-6 space-y-2 text-sm text-muted-foreground">
            <p className="flex items-center gap-2"><Truck className="h-4 w-4" strokeWidth={1.5} /> Miễn phí vận chuyển cho đơn từ {formatVND(storeSettings.shipping.freeShippingFromVnd)}</p>
            <p className="flex items-center gap-2"><RefreshCw className="h-4 w-4" strokeWidth={1.5} /> Đổi trả miễn phí trong {storeSettings.returns.returnWindowDays} ngày</p>
          </div>

          <Accordion type="single" collapsible defaultValue="desc" className="mt-8 border-t border-border">
            <AccordionItem value="desc">
              <AccordionTrigger className="text-xs uppercase tracking-widest font-semibold hover:no-underline">
                Mô tả
              </AccordionTrigger>
              <AccordionContent className="pt-2 pb-4 text-foreground">
                {/* Thông số sản phẩm từ backend */}
                {p.specifications && p.specifications.length > 0 ? (
                  <div className="w-full overflow-hidden border-t border-border/70 text-xs sm:text-[13px] my-1">
                    <table className="w-full border-collapse">
                      <tbody>
                        {p.specifications.map((spec, idx) => (
                          <tr key={idx} className="border-b border-border/70 last:border-b-0">
                            <td className="w-[30%] sm:w-[26%] py-3 pr-4 border-r border-border/70 text-muted-foreground font-normal">
                              {spec.label}
                            </td>
                            <td className="w-[70%] sm:w-[74%] py-3 pl-4 sm:pl-6 text-foreground font-medium">
                              {spec.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : p.description ? (
                  <div
                    className="prose prose-sm max-w-none text-xs sm:text-[13px] my-1 text-foreground"
                    dangerouslySetInnerHTML={{ __html: p.description }}
                  />
                ) : null}
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="mat">
              <AccordionTrigger className="text-xs uppercase tracking-widest font-semibold hover:no-underline">
                Chất liệu & bảo quản
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-xs leading-relaxed">
                Chất liệu: {p.material || "Vải cao cấp"}. Giặt tay hoặc giặt khô, không dùng chất tẩy, ủi ở nhiệt độ thấp.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="ship">
              <AccordionTrigger className="text-xs uppercase tracking-widest font-semibold hover:no-underline">
                Vận chuyển & đổi trả
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-xs leading-relaxed">
                Giao nội thành {storeSettings.shipping.cityDeliveryDays.toLowerCase()}, các tỉnh thành khác {storeSettings.shipping.otherDeliveryDays.toLowerCase()}. Đổi trả trong {storeSettings.returns.returnWindowDays} ngày: {storeSettings.returns.conditions}
              </AccordionContent>
            </AccordionItem>
          </Accordion>

        </div>
      </div>

      {reviewData && reviewData.items.length > 0 && (
        <ProductReviews summary={reviewData.summary} items={reviewData.items} />
      )}

      <VirtualTryOnDialog
        open={tryOnOpen}
        onOpenChange={setTryOnOpen}
        product={p}
        selectedColorwayId={colorwayId}
        selectedSize={size}
        onSelectSize={setSize}
      />

      <section className="mt-24">
        <SectionHeading title="Có thể bạn cũng thích" />
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 lg:grid-cols-4 lg:gap-y-10">
          {related.map((x) => <ProductCard key={x.id} product={x} />)}
        </div>
      </section>

      {recentlyViewed.length > 0 && (
        <section className="mt-24">
          <SectionHeading title="Sản phẩm bạn đã xem" />
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-4 lg:grid-cols-4 lg:gap-y-10">
            {recentlyViewed.map((item) => <ProductCard key={item.id} product={item} />)}
          </div>
        </section>
      )}

      <section className="mt-20 sm:mt-24" aria-label="Bộ sưu tập ÉLANE">
        <Link
          to="/bo-suu-tap"
          className="group relative isolate flex min-h-[380px] overflow-hidden rounded-tl-[3rem] rounded-br-[3rem] bg-[#e8dfd3] sm:min-h-[440px] lg:aspect-[2.4/1] lg:min-h-0"
        >
          <img
            src={hero}
            alt=""
            className="absolute inset-0 z-0 h-full w-full object-cover object-[72%_20%] transition-transform duration-1000 ease-out group-hover:scale-[1.025]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[1] bg-gradient-to-r from-[#eee7dd]/95 via-[#eee7dd]/75 to-transparent sm:via-[#eee7dd]/50 lg:via-[#eee7dd]/20"
          />
          <div className="relative z-10 flex w-full items-center px-7 py-12 sm:px-12 md:px-16 lg:w-[58%]">
            <div className="max-w-xl">
              <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#67594b] sm:text-xs">
                Bộ sưu tập Thu Đông 2026
              </p>
              <h2 className="mt-5 max-w-lg text-3xl font-light leading-[1.12] tracking-[-0.04em] text-[#211d19] sm:text-4xl md:text-5xl lg:text-6xl">
                Thanh lịch trong từng khoảnh khắc.
              </h2>
              <p className="mt-5 max-w-md text-sm leading-6 text-[#4c433b] sm:text-base sm:leading-7">
                Khám phá những thiết kế tinh tế, được tạo nên để đồng hành cùng phong cách riêng của bạn.
              </p>
              <span className="mt-8 inline-flex items-center gap-3 border-b border-[#211d19]/60 pb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#211d19] transition-all duration-300 group-hover:gap-5">
                Khám phá bộ sưu tập
                <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.5} />
              </span>
            </div>
          </div>
          <span className="absolute bottom-6 right-7 z-10 hidden text-[9px] uppercase tracking-[0.25em] text-white/90 drop-shadow sm:block md:bottom-8 md:right-10">
            ÉLANE · Modern Femininity
          </span>
        </Link>
      </section>
    </div>
  );
}
