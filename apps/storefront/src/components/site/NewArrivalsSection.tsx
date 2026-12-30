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

  const items = products.slice(0, 8);

  return (
    <section className="relative w-full overflow-hidden home-section bg-background">
      {/* Container: Khoảng cách lề 2 bên chuẩn Mishow (--container-gutter: 20px -> 32px -> 48px -> 64px) */}
      <div className="home-products home-arrivals">
        {/* Title Header - Bold & Centered like Mishow */}
        <div data-reveal className="mb-4 text-center md:mb-6">
          <h2 className="home-heading">
            {title}
          </h2>
        </div>

        <div
          data-reveal-group
          className="grid grid-cols-2 gap-1.5 sm:gap-4 min-[700px]:grid-cols-4"
        >
          {items.map((p) => (
            <div key={p.id}>
              <ProductCard homeMobile product={p} hideInfo />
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
