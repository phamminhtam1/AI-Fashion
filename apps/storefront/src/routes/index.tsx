import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ensureCategories,
  mapApiProduct,
  isAccessory,
  formatVND,
} from "@/lib/products";
import {
  fetchProducts,
  fetchHighlyRatedBestSellers,
  fetchFeaturedReviews,
  fetchCollections,
  fetchHomepage,
  mediaUrl,
} from "@/lib/api";
import { HomeHeroBanner, type BannerSlide } from "@/components/site/HomeHeroBanner";
import { TrustMarquee } from "@/components/site/TrustMarquee";
import { ShopByCategoryCarousel } from "@/components/site/ShopByCategoryCarousel";
import { SuperSaleCarousel } from "@/components/site/SuperSaleCarousel";
import { BestSellersCarousel } from "@/components/site/BestSellersCarousel";
import { NewArrivalsSection } from "@/components/site/NewArrivalsSection";
import { CustomerReviewsCarousel } from "@/components/site/CustomerReviewsCarousel";
import { CategoryCollectionCarousel } from "@/components/site/CategoryCollectionCarousel";
import { CampaignBanner } from "@/components/site/CampaignBanner";
import { CollectionSplitBanner } from "@/components/site/CollectionSplitBanner";
import { HomeTrustFeatures } from "@/components/site/HomeTrustFeatures";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [
      cats,
      saleRes,
      newArrivalsRes,
      bestSellersRes,
      reviewsRes,
      highlyRatedBestSellersRes,
      bottomsRes,
      topCollectionsRes,
      homepageRes,
    ] = await Promise.all([
      ensureCategories(true),
      fetchProducts({ listing: "sale", limit: "18" }),
      fetchProducts({ listing: "hang-moi", limit: "16", exclude_category: "phu-kien" }),
      fetchProducts({ listing: "ban-chay", limit: "16", exclude_category: "phu-kien" }),
      fetchFeaturedReviews().catch(() => ({ summary: { count: 155, average: 4.95 }, items: [] })),
      fetchHighlyRatedBestSellers(12),
      fetchProducts({ category: "quan", limit: "12" }),
      fetchCollections({ sort: "views", limit: 3 }).catch(() => ({ items: [], categories: [] })),
      fetchHomepage().catch(() => ({ brand: {}, blocks: {}, banners: [] })),
    ]);

    const saleProducts = (saleRes.items ?? []).map(mapApiProduct);

    const newArrivals = (newArrivalsRes.items ?? [])
      .map(mapApiProduct)
      .filter((p) => !isAccessory(p))
      .slice(0, 8);

    const bestSellers = (bestSellersRes.items ?? [])
      .map(mapApiProduct)
      .filter((p) => !isAccessory(p))
      .slice(0, 16);

    const highlyRatedBestSellers = (highlyRatedBestSellersRes.items ?? []).map(mapApiProduct);
    const bottomProducts = (bottomsRes.items ?? []).map(mapApiProduct);

    return {
      categories: cats.filter((c) => !c.parent_id),
      saleProducts,
      newArrivals,
      bestSellers,
      featuredReviews: reviewsRes?.items ?? [],
      reviewSummary: reviewsRes?.summary ?? { count: 6164, average: 4.99 },
      highlyRatedBestSellers,
      bottomProducts,
      topCollections: (topCollectionsRes?.items ?? []).slice(0, 3),
      banners: homepageRes?.banners ?? [],
    };
  },
  head: () => ({
    meta: [
      { title: "ÉLANE — Thời trang nữ cao cấp | Bộ sưu tập Thu Đông 2026" },
      { name: "description", content: "Khám phá thời trang nữ ÉLANE: váy đầm, áo, quần, set bộ, áo khoác và phụ kiện thanh lịch. Miễn phí vận chuyển từ 1.000.000₫." },
      { property: "og:title", content: "ÉLANE — Thời trang nữ cao cấp" },
      { property: "og:description", content: "Timeless femininity, redefined. Bộ sưu tập Thu Đông 2026." },
    ],
  }),
  component: Home,
});

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

function Home() {
  const loaderData = Route.useLoaderData();
  const { storeSettings } = useStore();
  const cats = loaderData?.categories ?? [];
  const saleProducts = loaderData?.saleProducts ?? [];
  const newIn = loaderData?.newArrivals ?? [];
  const best = loaderData?.bestSellers ?? [];
  const reviewSummary = loaderData?.reviewSummary;
  const highlyRatedBestSellers = loaderData?.highlyRatedBestSellers ?? [];
  const bottomProducts = loaderData?.bottomProducts ?? [];
  const topCollections = loaderData?.topCollections ?? [];
  const dynamicBanners = loaderData?.banners ?? [];

  const resolveBannerSrc = (src: string | null | undefined) => {
    if (!src) return "";
    if (src.startsWith("http://") || src.startsWith("https://")) return src;
    if (src.startsWith("/media/")) return mediaUrl(src);
    if (src.startsWith("/")) return src;
    return mediaUrl(src);
  };

  const heroSlides: BannerSlide[] = dynamicBanners
    .filter((b) => b.placement === "home_hero" && b.desktop_image_url)
    .map((b, idx) => {
      const desktopSrc = resolveBannerSrc(b.desktop_image_url);
      const mobileSrc = resolveBannerSrc(b.mobile_image_url) || desktopSrc;
      return {
        id: b.id,
        desktopSrc,
        mobileSrc,
        alt: b.title || `ÉLANE Banner ${idx + 1}`,
        href: b.target_url || "/danh-muc/hang-moi",
      };
    });

  const midBanner = dynamicBanners.find(
    (b) => b.placement === "home_mid_campaign" && b.desktop_image_url,
  );
  const editorialBanner = dynamicBanners.find(
    (b) => b.placement === "home_editorial" && b.desktop_image_url,
  );
  const freeShippingThreshold =
    storeSettings.shipping.freeShippingFromVnd > 0
      ? formatVND(storeSettings.shipping.freeShippingFromVnd)
      : undefined;
  const paymentMethods = [
    storeSettings.payments.codEnabled ? "COD" : null,
    storeSettings.payments.bankEnabled ? "VietQR" : null,
  ].filter(Boolean).join(", ");

  useEffect(() => {
    const allRevealElements = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-reveal], [data-reveal-group], [data-reveal-image], [data-reveal-split], [data-reveal-trust], [data-home-reveal]",
      ),
    );
    if (allRevealElements.length === 0) return;

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      allRevealElements.forEach((el) => {
        el.classList.add("reveal-visible");
        if (el.hasAttribute("data-reveal-group") || el.hasAttribute("data-reveal-trust")) {
          Array.from(el.children).forEach((child) => child.classList.add("reveal-visible"));
        }
      });
      return;
    }

    // Set --stagger-index on children of data-reveal-group
    document.querySelectorAll<HTMLElement>("[data-reveal-group]").forEach((group) => {
      Array.from(group.children).forEach((child, idx) => {
        if (child instanceof HTMLElement) {
          child.style.setProperty("--stagger-index", String(idx % 8));
        }
      });
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("reveal-visible");
          if (entry.target.hasAttribute("data-reveal-group") || entry.target.hasAttribute("data-reveal-trust")) {
            Array.from(entry.target.children).forEach((c) => {
              c.classList.add("reveal-visible");
            });
          }
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -40px 0px" },
    );

    allRevealElements.forEach((el) => {
      el.classList.add("reveal-ready");
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const trustItems = [
    {
      title: "Miễn phí vận chuyển",
      note:
        storeSettings.shipping.freeShippingFromVnd > 0
          ? `cho đơn từ ${formatVND(storeSettings.shipping.freeShippingFromVnd)}`
          : "cho mọi đơn hàng",
    },
    {
      title: `Đổi trả ${storeSettings.returns.returnWindowDays} ngày`,
      note: "theo điều kiện của cửa hàng",
    },
    {
      title: "Thanh toán an toàn",
      note: paymentMethods || "liên hệ cửa hàng để được hướng dẫn",
    },
  ];

  return (
    <>
      {/* ===== Hero Banner: Phong cách Mishow Store ===== */}
      <HomeHeroBanner slides={heroSlides.length > 0 ? heroSlides : undefined} />

      {/* ===== Dải cam kết: Chạy chữ vô tận (Marquee) phong cách Mishow ===== */}
      <TrustMarquee items={trustItems} />

      {/* ===== Danh mục: Mua sắm theo thể loại (Full chiều rộng phong cách Mishow) ===== */}
      <ShopByCategoryCarousel categories={cats} title="Mua sắm theo thể loại" />

      {/* ===== Chương trình khuyến mãi siêu sale (Phong cách Mishow Featured Collections) ===== */}
      <SuperSaleCarousel products={saleProducts} title="Đang giảm giá" />

      {/* ===== Bán chạy nhất (Phong cách Mishow Featured Collections: 5 items/row) ===== */}
      <BestSellersCarousel products={best} title="Bán chạy nhất" />

      {/* ===== Hàng mới về (Phong cách Mishow Featured Collections: lưới 4 cột) ===== */}
      <NewArrivalsSection products={newIn} title="Hàng mới về" />

      {/* ===== Để khách hàng nói thay chúng tôi (Phong cách Mishow Judge.me Reviews Carousel) ===== */}
      <CustomerReviewsCarousel
        summary={reviewSummary}
        title="Để khách hàng nói thay chúng tôi"
      />

      {/* ===== Banners Top 3 Bộ Sưu Tập chuẩn editorial split Mishow (Tên BST + COLLECTION + SEE MORE) ===== */}
      {topCollections.length > 0 && (
        <div className="flex flex-col gap-0 w-full">
          {topCollections.map((col) => (
            <CollectionSplitBanner
              key={col.slug}
              collection={col}
            />
          ))}
        </div>
      )}

      <CampaignBanner
        image={
          midBanner?.desktop_image_url
            ? resolveBannerSrc(midBanner.desktop_image_url)
            : "https://mishowstore.com/cdn/shop/files/1_e876497e-4e5b-4873-8a29-fee92579f046.jpg?v=1784965137&width=2500"
        }
        mobileImage={midBanner?.mobile_image_url ? resolveBannerSrc(midBanner.mobile_image_url) : undefined}
        link={midBanner?.target_url || "/danh-muc/vay-dam"}
        alt={midBanner?.title || "Ready Stock Items"}
        aspectRatioMobile="aspect-[25/9]"
      />

      <div className="empty:hidden max-md:pt-3">
        <CategoryCollectionCarousel
          products={highlyRatedBestSellers}
          title="Sản phẩm được yêu thích nhất"
          showFavoriteBadge
        />
      </div>

      {/* ===== Bộ sưu tập: ĐÁY (Bottoms / Quần & Chân váy - 6 items/row carousel) ===== */}
      <CategoryCollectionCarousel
        products={bottomProducts}
        title="QUẦN"
        viewAllSlug="quan"
      />

      {/* ===== Editorial Banner cuối trang: ÉLANE Brand Story & Concept (Full-width tràn viền chuẩn Mishow) ===== */}
      <CampaignBanner
        image={
          editorialBanner?.desktop_image_url
            ? resolveBannerSrc(editorialBanner.desktop_image_url)
            : "/banners/elane-brand-editorial.jpg"
        }
        mobileImage={
          editorialBanner?.mobile_image_url
            ? resolveBannerSrc(editorialBanner.mobile_image_url)
            : undefined
        }
        link={editorialBanner?.target_url || "/danh-muc/hang-moi"}
        alt={editorialBanner?.title || "ÉLANE Brand Story & Concept"}
        aspectRatioMobile="aspect-square"
        aspectRatioDesktop="min-[700px]:aspect-square"
        bg="bg-white"
      />

      {/* ===== Cam kết thương hiệu & Dịch vụ khách hàng (Chuẩn 1:1 Mishow Text-with-icons) ===== */}
      <HomeTrustFeatures freeShippingThreshold={freeShippingThreshold} />
    </>
  );
}
