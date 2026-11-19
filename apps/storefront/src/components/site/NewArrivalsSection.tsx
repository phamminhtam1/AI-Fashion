import { Link } from "@tanstack/react-router";
import { ProductCard } from "@/components/site/ProductCard";
import type { Product } from "@/lib/products";

interface NewArrivalsSectionProps {
  products: Product[];
  title?: string;
  viewAllSlug?: string;
}

export function NewArrivalsSection({
  products,
  title = "Hàng mới về",
  viewAllSlug = "hang-moi",
}: NewArrivalsSectionProps) {
  if (!products || products.length === 0) return null;

  // Display top 8 products (2 rows x 4 columns on desktop, 4 rows x 2 columns on mobile like Mishow)
  const items = products.slice(0, 8);

  return (
    <section className="relative w-full overflow-hidden pt-6 pb-6 md:pt-8 md:pb-8 bg-background">
      {/* Container: Khoảng cách lề 2 bên chuẩn Mishow (--container-gutter: 20px -> 32px -> 48px -> 64px) */}
      <div className="mx-auto w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
        {/* Title Header - Bold & Centered like Mishow */}
        <div data-reveal className="mb-4 text-center md:mb-6">
          <h2 className="text-xl sm:text-2xl md:text-[28px] font-bold text-foreground">
            {title}
          </h2>
        </div>

        {/* Product Grid: 4 items/row on desktop, 2 items/row on mobile (Exact 1:1 like Mishow - Lookbook Photo Tiles Only) */}
        <div
          data-reveal-group
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5"
        >
          {items.map((p) => (
            <div key={p.id}>
              <ProductCard product={p} hideInfo />
            </div>
          ))}
        </div>

        {/* Link to view all new arrivals */}
        {viewAllSlug && (
          <div data-reveal className="mt-4 text-center md:mt-6">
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
  );
}

export default NewArrivalsSection;
