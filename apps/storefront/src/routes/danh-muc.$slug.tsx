import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  fetchListingPage,
  formatVND,
  isAccessory,
  type Product,
} from "@/lib/products";
import { fetchFeaturedReviews, type FeaturedReview } from "@/lib/api";
import { ProductCard } from "@/components/site/ProductCard";
import { SuperSaleCarousel } from "@/components/site/SuperSaleCarousel";
import { CustomerReviewsCarousel } from "@/components/site/CustomerReviewsCarousel";
import { HomeTrustFeatures } from "@/components/site/HomeTrustFeatures";
import { Slider } from "@/components/ui/slider";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/danh-muc/$slug")({
  loader: async ({ params }) => {
    const { fetchListingPage, mapApiProduct } = await import("@/lib/products");
    const { fetchFeaturedReviews, fetchProducts } = await import("@/lib/api");
    const [data, reviewsRes, saleRes] = await Promise.all([
      fetchListingPage({ slug: params.slug, page: 1, limit: 36 }),
      fetchFeaturedReviews().catch(() => ({ summary: { count: 6164, average: 4.99 }, items: [] })),
      fetchProducts({ sort: "sale", limit: "18" }).catch(() => ({ items: [], total: 0 })),
    ]);
    if (!data) throw notFound();
    const rawSaleItems = (saleRes.items ?? []).map(mapApiProduct);
    const discounts = [30, 35, 25, 40, 30, 50, 35, 20];
    const blackFridayProducts = rawSaleItems.slice(0, 18).map((p, idx) => {
      if (p.salePrice) return p;
      const pct = discounts[idx % discounts.length]!;
      return {
        ...p,
        salePrice: Math.round((p.price * (100 - pct)) / 1000) * 10,
      };
    });
    return {
      ...data,
      reviewsSummary: reviewsRes?.summary ?? { count: 6164, average: 4.99 },
      featuredReviews: (reviewsRes?.items as FeaturedReview[]) ?? [],
      blackFridayProducts,
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData)
      return { meta: [{ title: "Không tìm thấy — ÉLANE" }, { name: "robots", content: "noindex" }] };
    const t = `${loaderData.title} nữ cao cấp — ÉLANE`;
    return {
      meta: [
        { title: t },
        { name: "description", content: loaderData.description },
        { property: "og:title", content: t },
        { property: "og:description", content: loaderData.description },
      ],
    };
  },
  component: Listing,
});

/* Sắp xếp chuẩn Mishow Store */
const sortOptions = [
  { id: "new", label: "Mới nhất (Mới đến cũ)" },
  { id: "best", label: "Bán chạy nhất" },
  { id: "asc", label: "Giá: Thấp đến cao" },
  { id: "desc", label: "Giá: Cao đến thấp" },
  { id: "title-asc", label: "Bảng chữ cái: A-Z" },
  { id: "title-desc", label: "Bảng chữ cái: Z-A" },
] as const;

type SortId = (typeof sortOptions)[number]["id"];

function Listing() {
  const { slug } = Route.useParams();
  const loaderData = Route.useLoaderData();

  if (!loaderData) {
    return (
      <div className="mx-auto max-w-[1600px] px-6 py-24 text-center">
        <h1 className="text-2xl font-serif">Danh mục không tồn tại</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Danh mục bạn đang tìm kiếm không tồn tại hoặc đã được thay đổi.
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

  return <ListingContent key={slug} initialData={loaderData} slug={slug} />;
}

/* Ô nhập khoảng giá */
function PriceField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="flex min-w-0 items-center gap-1 rounded-sm border border-border px-2 focus-within:border-foreground">
      <span aria-hidden="true" className="shrink-0 text-[11px] text-muted-foreground font-medium">
        ₫
      </span>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={draft ?? value.toLocaleString("vi-VN")}
        onChange={(event) => setDraft(event.target.value.replace(/[^0-9]/g, ""))}
        onBlur={() => {
          if (draft !== null && draft !== "") onCommit(Number(draft));
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="h-8 w-full min-w-0 bg-transparent text-right text-xs tabular-nums outline-none"
      />
    </label>
  );
}

function ListingContent({
  initialData,
  slug,
}: {
  initialData: Awaited<ReturnType<typeof fetchListingPage>> & {
    reviewsSummary: { count: number; average: number };
    featuredReviews: FeaturedReview[];
    blackFridayProducts?: Product[];
  };
  slug: string;
}) {
  const { storeSettings } = useStore();
  const blackFridayProducts: Product[] = initialData.blackFridayProducts ?? [];
  const freeShippingThreshold =
    storeSettings.shipping.freeShippingFromVnd > 0
      ? formatVND(storeSettings.shipping.freeShippingFromVnd)
      : undefined;

  const [rawItems, setRawItems] = useState<Product[]>(initialData.items);
  const [page, setPage] = useState(initialData.page);
  const [total, setTotal] = useState(initialData.total);
  const [hasMore, setHasMore] = useState(initialData.hasMore);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Sort & Layout state
  const [sort, setSort] = useState<SortId>("new");
  const [showSortPopover, setShowSortPopover] = useState(false);
  const sortPopoverRef = useRef<HTMLDivElement>(null);

  // Layout switches: Desktop (2 / 3 / 4 cols), Mobile (1 / 2 cols)
  const [layoutDesktop, setLayoutDesktop] = useState<"large" | "medium" | "compact">("medium");
  const [layoutMobile, setLayoutMobile] = useState<"large" | "medium">("medium");

  // Filters state
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);

  // Sidebar & Drawer visibility
  const [showFilterDesktop, setShowFilterDesktop] = useState(true);
  const [showFilterMobile, setShowFilterMobile] = useState(false);

  const [loadedFilters, setLoadedFilters] = useState("");
  const [filterError, setFilterError] = useState(false);
  const [retry, setRetry] = useState(0);

  const filterRequest = useRef<AbortController | null>(null);
  const loadingPage = useRef(false);

  const ceiling = Math.max(
    10000,
    Math.ceil((initialData.facets?.max_price_vnd ?? 4000000) / 10000) * 10000,
  );
  const upper = maxPrice ?? ceiling;
  const priceActive = minPrice > 0 || maxPrice !== null;
  const serverFilters = Boolean(initialData.facets);

  function updatePrices(min: number, max: number) {
    setMinPrice(min);
    setMaxPrice(max === ceiling ? null : max);
  }

  function resetFilters() {
    setSelectedCategory(null);
    setSize(null);
    setInStockOnly(false);
    updatePrices(0, ceiling);
  }

  // Click outside to close sort popover
  useEffect(() => {
    if (!showSortPopover) return;
    function handleClickOutside(event: MouseEvent) {
      if (sortPopoverRef.current && !sortPopoverRef.current.contains(event.target as Node)) {
        setShowSortPopover(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showSortPopover]);

  // Mobile Escape key handler
  useEffect(() => {
    if (!showFilterMobile) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setShowFilterMobile(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showFilterMobile]);

  // Category counts (Product types) extracted from current products
  const categoryOptions = useMemo(() => {
    const counts = new Map<string, { slug: string; name: string; count: number }>();
    for (const p of rawItems) {
      if (p.category?.name) {
        const catKey = p.category.slug || p.category.name;
        const existing = counts.get(catKey);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(catKey, {
            slug: p.category.slug,
            name: p.category.name,
            count: 1,
          });
        }
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [rawItems]);

  // Size options
  const sizeOptions = useMemo(() => {
    if (initialData.facets?.sizes) return initialData.facets.sizes;
    const counts = new Map<string, number>();
    for (const product of rawItems) {
      for (const label of new Set(product.sizes)) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const standardSizes = ["XS", "S", "M", "L", "XL", "XXL", "F"];
    const labels = [
      ...standardSizes,
      ...[...counts.keys()].filter((label) => !standardSizes.includes(label)),
    ];
    return labels.flatMap((label) =>
      counts.has(label) ? [{ size: label, count: counts.get(label)! }] : [],
    );
  }, [rawItems, initialData.facets]);

  // Filtered & Sorted items
  const items = useMemo(() => {
    const price = (p: Product) => p.salePrice ?? p.price;
    let r = rawItems.filter((product) => {
      // Category filter
      if (
        selectedCategory &&
        product.category?.slug !== selectedCategory &&
        product.category?.name !== selectedCategory
      ) {
        return false;
      }
      // In stock filter
      if (
        inStockOnly &&
        product.variants.length > 0 &&
        !product.variants.some((v) => v.available > 0)
      ) {
        return false;
      }
      // Size filter
      if (
        size &&
        !product.sizes.includes(size) &&
        !product.variants.some((v) => v.size === size)
      ) {
        return false;
      }
      // Price filter
      const pVal = price(product);
      if (pVal < minPrice || (maxPrice !== null && pVal > maxPrice)) {
        return false;
      }
      return true;
    });

    if (sort === "asc") r = [...r].sort((a, b) => price(a) - price(b));
    else if (sort === "desc") r = [...r].sort((a, b) => price(b) - price(a));
    else if (sort === "best")
      r = [...r].sort(
        (a, b) =>
          Number(!!b.bestSeller) - Number(!!a.bestSeller) || b.reviews - a.reviews,
      );
    else if (sort === "title-asc") r = [...r].sort((a, b) => a.name.localeCompare(b.name, "vi"));
    else if (sort === "title-desc") r = [...r].sort((a, b) => b.name.localeCompare(a.name, "vi"));
    else if (sort === "new") {
      if (slug === "hang-moi") {
        r = [...r].sort((a, b) => Number(isAccessory(a)) - Number(isAccessory(b)));
      } else {
        r = [...r].sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew));
      }
    }
    return r;
  }, [rawItems, sort, selectedCategory, inStockOnly, size, minPrice, maxPrice, slug]);

  const activeFilterCount =
    Number(Boolean(selectedCategory)) +
    Number(Boolean(size)) +
    Number(priceActive) +
    Number(inStockOnly);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(total / initialData.limit));
  const currentPage = page;

  const handlePageChange = (pNum: number) => {
    if (pNum === currentPage || pNum < 1 || pNum > totalPages) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
    fetchListingPage({
      slug,
      page: pNum,
      limit: initialData.limit,
      filters: { minPrice, maxPrice, size },
    }).then((listing) => {
      setRawItems(listing.items);
      setPage(listing.page);
      setTotal(listing.total);
      setHasMore(listing.hasMore);
    });
  };

  const paginationPages = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | string)[] = [];
    if (currentPage <= 3) {
      pages.push(1, 2, 3, 4, "...", totalPages);
    } else if (currentPage >= totalPages - 2) {
      pages.push(1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages);
    }
    return pages;
  }, [totalPages, currentPage]);

  // Load more (Infinite scroll)
  const loadMore = useCallback(async () => {
    if (loadingPage.current || !hasMore || filterError) return;
    loadingPage.current = true;
    setIsLoadingMore(true);
    try {
      const res = await fetchListingPage({
        slug,
        page: page + 1,
        limit: initialData.limit,
        filters: { minPrice, maxPrice, size },
      });
      setRawItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
      });
      setPage(res.page);
      setTotal(res.total);
      setHasMore(res.hasMore);
    } catch (err) {
      console.error("Lỗi tải thêm sản phẩm:", err);
    } finally {
      loadingPage.current = false;
      setIsLoadingMore(false);
    }
  }, [hasMore, filterError, slug, page, initialData.limit, minPrice, maxPrice, size]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const productGridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  // Scroll reveal observer
  useEffect(() => {
    const targets = Array.from(
      productGridRef.current?.querySelectorAll<HTMLElement>("[data-category-image-reveal]") ?? [],
    );
    if (targets.length === 0) return;

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      targets.forEach((target) => target.classList.add("reveal-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("reveal-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" },
    );

    targets.forEach((target) => {
      target.classList.add("reveal-ready");
      observer.observe(target);
    });

    return () => observer.disconnect();
  }, [items]);

  return (
    <div className="w-full bg-background min-h-screen">
      {/* =========================================================================
          BLACK FRIDAY FEATURED SECTION (Chuẩn 1:1 Mishow Collections Page Header)
      ========================================================================== */}
      {blackFridayProducts.length > 0 && (
        <div className="border-b border-border/40">
          <SuperSaleCarousel
            products={blackFridayProducts}
            title="BLACK FRIDAY"
            viewAllSlug="sale"
          />
        </div>
      )}

      {/* =========================================================================
          STICKY COLLECTION TOOLBAR (Chuẩn 1:1 Mishow collection-toolbar)
      ========================================================================== */}
      <header
        className="sticky z-30 bg-background/95 backdrop-blur-md border-y border-border transition-[top] duration-200"
        style={{ top: "var(--header-height, 146px)" }}
      >
        <div className="mx-auto w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 flex h-12 items-center justify-between">
          {/* Left Buttons: Filter (mobile only) + Sort by Popover */}
          <div className="flex items-center gap-0 divide-x divide-border">
            {/* Mobile Filter Button */}
            <div className="lg:hidden pr-1">
              <button
                type="button"
                onClick={() => setShowFilterMobile(true)}
                className="flex items-center gap-1.5 py-2.5 px-2 sm:px-3 text-[11px] sm:text-xs font-medium uppercase tracking-[0.16em] text-foreground hover:opacity-75 transition-opacity"
              >
                <SlidersHorizontal className="size-3.5" />
                <span>Lọc</span>
                {activeFilterCount > 0 && (
                  <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-[9px] font-bold text-background">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Desktop Filter Toggle Button */}
            <div className="hidden lg:block pr-1">
              <button
                type="button"
                onClick={() => setShowFilterDesktop((v) => !v)}
                className="flex items-center gap-1.5 py-2.5 px-3 text-xs font-medium uppercase tracking-[0.16em] text-foreground hover:opacity-75 transition-opacity cursor-pointer"
              >
                <SlidersHorizontal className="size-3.5" />
                <span>{showFilterDesktop ? "Ẩn bộ lọc" : "Hiện bộ lọc"}</span>
                {activeFilterCount > 0 && (
                  <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-[9px] font-bold text-background">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Sort by Popover */}
            <div className="relative pl-1" ref={sortPopoverRef}>
              <button
                type="button"
                onClick={() => setShowSortPopover((v) => !v)}
                className="flex items-center gap-1.5 py-2.5 px-2.5 sm:px-4 text-[11px] sm:text-xs font-medium uppercase tracking-[0.16em] text-foreground hover:opacity-75 transition-opacity cursor-pointer"
              >
                <span>Sắp xếp</span>
                <ChevronDown
                  className={cn("size-3.5 transition-transform duration-200", showSortPopover && "rotate-180")}
                />
              </button>

              {showSortPopover && (
                <div className="absolute left-0 top-full z-40 mt-1 min-w-[220px] rounded-xs border border-border bg-background py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground border-b border-border/40">
                    Sắp xếp theo
                  </div>
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSort(opt.id);
                        setShowSortPopover(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between px-3.5 py-2 text-left text-xs transition-colors hover:bg-secondary/60 cursor-pointer",
                        sort === opt.id ? "font-semibold text-foreground bg-secondary/40" : "text-muted-foreground",
                      )}
                    >
                      <span>{opt.label}</span>
                      {sort === opt.id && <Check className="size-3.5 text-foreground" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center: Product Count (hidden on small mobile) */}
          <div className="hidden sm:block text-xs uppercase tracking-[0.16em] text-muted-foreground select-none">
            {(activeFilterCount > 0 ? items.length : total).toLocaleString("vi-VN")} sản phẩm
          </div>

          {/* Right: Layout Switcher (Chuẩn 1:1 Mishow layout switch) */}
          <div className="flex items-center gap-1">
            {/* Mobile Switch: 1 col or 2 cols */}
            <div className="flex items-center gap-1 sm:hidden">
              <button
                type="button"
                onClick={() => setLayoutMobile("large")}
                className={cn(
                  "p-2 text-foreground/50 hover:text-foreground transition-colors cursor-pointer",
                  layoutMobile === "large" && "text-foreground",
                )}
                aria-label="1 cột lớn"
              >
                <svg role="presentation" width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path fill="currentColor" d="M0 0h18v18H0z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMobile("medium")}
                className={cn(
                  "p-2 text-foreground/50 hover:text-foreground transition-colors cursor-pointer",
                  layoutMobile === "medium" && "text-foreground",
                )}
                aria-label="2 cột lưới"
              >
                <svg role="presentation" width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path
                    fill="currentColor"
                    d="M0 0h8v8H0zM0 10h8v8H0zM10 0h8v8h-8zM10 10h8v8h-8z"
                  />
                </svg>
              </button>
            </div>

            {/* Desktop Switch: 2 cols, 3/4 cols, or 6 cols (Lookbook) */}
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLayoutDesktop("large")}
                className={cn(
                  "p-2 text-foreground/40 hover:text-foreground transition-colors cursor-pointer",
                  layoutDesktop === "large" && "text-foreground",
                )}
                aria-label="Lưới 2 cột lớn"
                title="2 cột"
              >
                <svg role="presentation" width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path
                    fill="currentColor"
                    d="M0 0h8v8H0zM0 10h8v8H0zM10 0h8v8h-8zM10 10h8v8h-8z"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setLayoutDesktop("medium")}
                className={cn(
                  "p-2 text-foreground/40 hover:text-foreground transition-colors cursor-pointer",
                  layoutDesktop === "medium" && "text-foreground",
                )}
                aria-label="Lưới 4 cột chuẩn"
                title="4 cột"
              >
                <svg role="presentation" width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path
                    fill="currentColor"
                    d="M0 0h4v4H0zM0 7h4v4H0zM0 14h4v4H0zM7 0h4v4H7zM7 7h4v4H7zM7 14h4v4H7zM14 0h4v4h-4zM14 7h4v4h-4zM14 14h4v4h-4z"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setLayoutDesktop("compact")}
                className={cn(
                  "p-2 text-foreground/40 hover:text-foreground transition-colors cursor-pointer",
                  layoutDesktop === "compact" && "text-foreground",
                )}
                aria-label="Lưới 6 cột compact (Lookbook)"
                title="6 cột (Lookbook)"
              >
                <svg role="presentation" width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path
                    fill="currentColor"
                    d="M0 0h18v2H0zm0 4h18v2H0zm0 4h18v2H0zm0 4h18v2H0zm0 4h18v2H0z"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* =========================================================================
          MAIN COLLECTION CONTENT (Sidebar + Product Grid)
      ========================================================================== */}
          <div
            className={cn(
              "mx-auto w-full pt-6 pb-16 transition-all duration-300",
              layoutDesktop === "compact"
                ? "px-3 sm:px-6 lg:px-8 xl:px-10"
                : "px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20",
            )}
          >
            <div
              className={cn(
                "flex items-start transition-all duration-300",
                layoutDesktop === "compact" ? "gap-4 lg:gap-6 xl:gap-8" : "gap-8 xl:gap-12",
              )}
            >
              {/* =====================================================================
              DESKTOP SIDEBAR (safe-sticky.facets-sidebar)
          ====================================================================== */}
              {showFilterDesktop && (
                <aside className="hidden lg:block w-64 xl:w-72 shrink-0 sticky top-[calc(var(--header-height,146px)+64px)] max-h-[calc(100vh-var(--header-height,146px)-84px)] overflow-y-auto no-scrollbar pr-4">


                  <div className="divide-y divide-border text-xs">
                    {/* 1. Loại sản phẩm (Category / Product type) */}
                    {categoryOptions.length > 0 && (
                      <details open className="group py-4">
                        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                          <span>Loại sản phẩm</span>
                          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="mt-3 space-y-1">
                          {categoryOptions.map((cat) => {
                            const isSelected = selectedCategory === cat.slug;
                            return (
                              <button
                                key={cat.slug}
                                type="button"
                                onClick={() => setSelectedCategory(isSelected ? null : cat.slug)}
                                className={cn(
                                  "flex w-full items-center justify-between py-1.5 px-2 rounded-xs text-left transition-colors hover:bg-secondary/60 cursor-pointer",
                                  isSelected
                                    ? "font-semibold text-foreground bg-secondary/80"
                                    : "text-muted-foreground",
                                )}
                              >
                                <span className="truncate">{cat.name}</span>
                                <span className="text-[11px] tabular-nums opacity-75">
                                  ({cat.count})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </details>
                    )}

                    {/* 2. Tình trạng tồn kho (Availability) */}
                    <details open className="group py-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                        <span>Tình trạng hàng</span>
                        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-3">
                        <label className="flex items-center justify-between py-1 cursor-pointer text-xs text-foreground">
                          <span>Chỉ hiện còn hàng</span>
                          <input
                            type="checkbox"
                            checked={inStockOnly}
                            onChange={(e) => setInStockOnly(e.target.checked)}
                            className="size-4 rounded-xs border-border accent-foreground cursor-pointer"
                          />
                        </label>
                      </div>
                    </details>

                    {/* 3. Khoảng giá (Price range) */}
                    <details open className="group py-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                        <span>Khoảng giá</span>
                        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-3 space-y-3">
                        <Slider
                          minimal
                          min={0}
                          max={ceiling}
                          step={10000}
                          value={[minPrice, upper]}
                          thumbLabels={["Giá thấp nhất", "Giá cao nhất"]}
                          className="h-6"
                          onValueChange={([min, max]) => {
                            if (min !== undefined && max !== undefined) updatePrices(min, max);
                          }}
                        />
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                          <PriceField
                            label="Giá thấp nhất"
                            value={minPrice}
                            onCommit={(val) => updatePrices(Math.min(val, upper), upper)}
                          />
                          <span className="text-[11px] text-muted-foreground text-center">đến</span>
                          <PriceField
                            label="Giá cao nhất"
                            value={upper}
                            onCommit={(val) =>
                              updatePrices(minPrice, Math.max(minPrice, Math.min(val, ceiling)))
                            }
                          />
                        </div>
                      </div>
                    </details>

                    {/* 4. Kích cỡ (Size) */}
                    {sizeOptions.length > 0 && (
                      <details open className="group py-4">
                        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                          <span>Kích cỡ</span>
                          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {sizeOptions.map(({ size: label, count }) => {
                            const isSelected = size === label;
                            return (
                              <button
                                key={label}
                                type="button"
                                onClick={() => setSize(isSelected ? null : label)}
                                className={cn(
                                  "h-8 min-w-8 px-2 rounded-xs border text-xs transition-all cursor-pointer flex items-center justify-center gap-1",
                                  isSelected
                                    ? "border-foreground bg-foreground text-background font-semibold"
                                    : "border-border/80 bg-background text-foreground hover:border-foreground/60",
                                )}
                              >
                                <span>{label}</span>
                                <span className="text-[10px] opacity-60">({count})</span>
                              </button>
                            );
                          })}
                        </div>
                      </details>
                    )}
                  </div>
                </aside>
              )}

              {/* =====================================================================
              PRODUCT LIST AREA (.collection__main)
          ====================================================================== */}
              <main className="flex-1 min-w-0">
                {/* Active Filter Chips */}
                {activeFilterCount > 0 && (
                  <div className="mb-6 flex flex-wrap items-center gap-2">
                    {selectedCategory && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs text-foreground">
                        <span>
                          Loại:{" "}
                          <strong>
                            {categoryOptions.find((c) => c.slug === selectedCategory)?.name ||
                              selectedCategory}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory(null)}
                          className="hover:opacity-75 cursor-pointer"
                          aria-label="Xóa lọc loại"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    )}

                    {inStockOnly && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs text-foreground">
                        <span>Còn hàng</span>
                        <button
                          type="button"
                          onClick={() => setInStockOnly(false)}
                          className="hover:opacity-75 cursor-pointer"
                          aria-label="Xóa lọc còn hàng"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    )}

                    {size && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs text-foreground">
                        <span>
                          Size: <strong>{size}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSize(null)}
                          className="hover:opacity-75 cursor-pointer"
                          aria-label="Xóa lọc size"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    )}

                    {priceActive && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs text-foreground">
                        <span>
                          <strong>
                            {formatVND(minPrice)} – {formatVND(upper)}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => updatePrices(0, ceiling)}
                          className="hover:opacity-75 cursor-pointer"
                          aria-label="Xóa lọc giá"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors cursor-pointer ml-1"
                    >
                      Xóa tất cả
                    </button>
                  </div>
                )}

                {/* Product Grid */}
                {items.length === 0 ? (
                  <div className="py-24 text-center">
                    <p className="font-serif text-2xl text-foreground">Không có sản phẩm phù hợp</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Hãy thử điều chỉnh hoặc xóa bớt các tiêu chí lọc.
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-6 inline-block rounded-full bg-foreground px-6 py-2.5 text-xs uppercase tracking-widest text-background transition-opacity hover:opacity-90 cursor-pointer"
                    >
                      Xóa bộ lọc
                    </button>
                  </div>
                ) : (
                  <div
                    ref={productGridRef}
                    className={cn(
                      "grid w-full transition-all duration-300",
                      // Mobile Layout
                      layoutMobile === "large"
                        ? "grid-cols-1 gap-y-6"
                        : "grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4",
                      // Desktop Layout
                      layoutDesktop === "large" && "sm:grid-cols-2 sm:gap-x-6 sm:gap-y-10",
                      layoutDesktop === "medium" &&
                      (showFilterDesktop
                        ? "sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 sm:gap-x-5 sm:gap-y-9"
                        : "sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-x-5 sm:gap-y-9"),
                      layoutDesktop === "compact" &&
                      "grid-cols-3 sm:grid-cols-6 md:grid-cols-6 lg:grid-cols-6 xl:grid-cols-6 2xl:grid-cols-6 gap-x-2 sm:gap-x-2.5 lg:gap-x-3 gap-y-4 sm:gap-y-6",
                    )}
                  >
                    {items.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        imageRevealOnScroll
                        hideInfo={layoutDesktop === "compact"}
                      />
                    ))}
                  </div>
                )}

                {/* Numbered Pagination (Chuẩn 1:1 Mishow Navigation) */}
                {totalPages > 1 && (
                  <nav
                    aria-label="Pagination"
                    className="mt-14 mb-8 flex items-center justify-center gap-1.5 select-none"
                  >
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => handlePageChange(currentPage - 1)}
                      className="flex size-9 items-center justify-center rounded-sm text-foreground hover:bg-secondary disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      aria-label="Trang trước"
                    >
                      <ChevronLeft className="size-4" />
                    </button>

                    {paginationPages.map((pNum, idx) =>
                      pNum === "..." ? (
                        <span
                          key={`dots-${idx}`}
                          className="flex size-9 items-center justify-center text-xs text-muted-foreground"
                        >
                          &hellip;
                        </span>
                      ) : (
                        <button
                          key={`page-${pNum}`}
                          type="button"
                          onClick={() => handlePageChange(pNum as number)}
                          className={cn(
                            "flex size-9 items-center justify-center text-xs font-medium rounded-sm transition-all cursor-pointer",
                            currentPage === pNum
                              ? "bg-foreground text-background font-bold shadow-xs"
                              : "text-foreground hover:bg-secondary/70",
                          )}
                        >
                          {pNum}
                        </button>
                      ),
                    )}

                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => handlePageChange(currentPage + 1)}
                      className="flex size-9 items-center justify-center rounded-sm text-foreground hover:bg-secondary disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      aria-label="Trang sau"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </nav>
                )}

                {/* Infinite Scroll Sentinel / Load More Status */}
                {hasMore && (
                  <div
                    ref={sentinelRef}
                    className="py-6 flex flex-col items-center justify-center gap-3"
                  >
                    {isLoadingMore ? (
                      <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span>Đang tải thêm sản phẩm...</span>
                      </div>
                    ) : (
                      <button
                        onClick={loadMore}
                        className="rounded-full border border-border px-8 py-2.5 text-xs uppercase tracking-widest text-foreground transition-all hover:border-foreground hover:bg-secondary cursor-pointer"
                      >
                        Xem thêm sản phẩm ({rawItems.length}/{total})
                      </button>
                    )}
                  </div>
                )}
              </main>
            </div>
          </div>

          {/* =========================================================================
          MOBILE SLIDE-OVER DRAWER (facets-drawer)
      ========================================================================== */}
          {showFilterMobile && (
            <div className="fixed inset-0 z-50 lg:hidden">
              {/* Backdrop */}
              <div
                className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
                onClick={() => setShowFilterMobile(false)}
              />

              {/* Drawer Body */}
              <aside className="fixed inset-y-0 left-0 z-50 w-[min(340px,88vw)] bg-background flex flex-col shadow-2xl animate-in slide-in-from-left duration-300">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
                      Bộ lọc
                    </span>
                    {activeFilterCount > 0 && (
                      <span className="flex size-4.5 items-center justify-center rounded-full bg-foreground text-[10px] font-bold text-background">
                        {activeFilterCount}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFilterMobile(false)}
                    className="rounded-full p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Đóng bộ lọc"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {/* Scrollable Filters */}
                <div className="flex-1 overflow-y-auto px-5 py-2 divide-y divide-border text-xs">
                  {/* Category */}
                  {categoryOptions.length > 0 && (
                    <details open className="group py-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                        <span>Loại sản phẩm</span>
                        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-3 space-y-1">
                        {categoryOptions.map((cat) => {
                          const isSelected = selectedCategory === cat.slug;
                          return (
                            <button
                              key={cat.slug}
                              type="button"
                              onClick={() => setSelectedCategory(isSelected ? null : cat.slug)}
                              className={cn(
                                "flex w-full items-center justify-between py-1.5 px-2 rounded-xs text-left transition-colors hover:bg-secondary/60 cursor-pointer",
                                isSelected
                                  ? "font-semibold text-foreground bg-secondary/80"
                                  : "text-muted-foreground",
                              )}
                            >
                              <span className="truncate">{cat.name}</span>
                              <span className="text-[11px] tabular-nums opacity-75">({cat.count})</span>
                            </button>
                          );
                        })}
                      </div>
                    </details>
                  )}

                  {/* Availability */}
                  <details open className="group py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                      <span>Tình trạng hàng</span>
                      <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-3">
                      <label className="flex items-center justify-between py-1 cursor-pointer text-xs text-foreground">
                        <span>Chỉ hiện còn hàng</span>
                        <input
                          type="checkbox"
                          checked={inStockOnly}
                          onChange={(e) => setInStockOnly(e.target.checked)}
                          className="size-4 rounded-xs border-border accent-foreground cursor-pointer"
                        />
                      </label>
                    </div>
                  </details>

                  {/* Price */}
                  <details open className="group py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                      <span>Khoảng giá</span>
                      <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-3 space-y-3">
                      <Slider
                        minimal
                        min={0}
                        max={ceiling}
                        step={10000}
                        value={[minPrice, upper]}
                        thumbLabels={["Giá thấp nhất", "Giá cao nhất"]}
                        className="h-6"
                        onValueChange={([min, max]) => {
                          if (min !== undefined && max !== undefined) updatePrices(min, max);
                        }}
                      />
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <PriceField
                          label="Giá thấp nhất"
                          value={minPrice}
                          onCommit={(val) => updatePrices(Math.min(val, upper), upper)}
                        />
                        <span className="text-[11px] text-muted-foreground text-center">đến</span>
                        <PriceField
                          label="Giá cao nhất"
                          value={upper}
                          onCommit={(val) =>
                            updatePrices(minPrice, Math.max(minPrice, Math.min(val, ceiling)))
                          }
                        />
                      </div>
                    </div>
                  </details>

                  {/* Size */}
                  {sizeOptions.length > 0 && (
                    <details open className="group py-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground uppercase tracking-wider text-[11px] [&::-webkit-details-marker]:hidden">
                        <span>Kích cỡ</span>
                        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {sizeOptions.map(({ size: label, count }) => {
                          const isSelected = size === label;
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => setSize(isSelected ? null : label)}
                              className={cn(
                                "h-8 min-w-8 px-2 rounded-xs border text-xs transition-all cursor-pointer flex items-center justify-center gap-1",
                                isSelected
                                  ? "border-foreground bg-foreground text-background font-semibold"
                                  : "border-border/80 bg-background text-foreground hover:border-foreground/60",
                              )}
                            >
                              <span>{label}</span>
                              <span className="text-[10px] opacity-60">({count})</span>
                            </button>
                          );
                        })}
                      </div>
                    </details>
                  )}
                </div>

                {/* Bottom actions */}
                <div className="p-4 border-t border-border bg-background flex items-center gap-2.5">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-full border border-border px-4 py-2.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                    >
                      Xóa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowFilterMobile(false)}
                    className="flex-1 rounded-full bg-foreground py-2.5 text-xs font-semibold uppercase tracking-wider text-background cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    Xem {items.length} sản phẩm
                  </button>
                </div>
              </aside>
            </div>
          )}

          {/* =========================================================================
          BOTTOM SECTION 1: CUSTOMER REVIEWS CAROUSEL (Judge.me Gallery Chuẩn Mishow)
      ========================================================================== */}
          <section className="border-t border-border mt-12">
            <CustomerReviewsCarousel
              summary={initialData.reviewsSummary}
              title="Để khách hàng nói thay chúng tôi"
            />
          </section>

          {/* =========================================================================
          BOTTOM SECTION 2: TRUST FEATURES (Text-with-icons Chuẩn Mishow)
      ========================================================================== */}
          <section className="border-t border-border">
            <HomeTrustFeatures freeShippingThreshold={freeShippingThreshold} />
          </section>
        </div>
        );
}
