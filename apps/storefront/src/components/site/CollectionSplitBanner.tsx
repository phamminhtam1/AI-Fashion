import { Link } from "@tanstack/react-router";
import type { StoreCollection } from "@/lib/api";

const defaultAlbumFirstImages: Record<string, string> = {
  "noir-de-vin": "/pantio-collections/noir-de-vin/01.jpg",
  "verdant-muse": "/pantio-collections/verdant-muse/01.jpg",
  "soft-pillars": "/pantio-collections/soft-pillars/03.jpg",
};

interface CollectionSplitBannerProps {
  collection: StoreCollection;
}

function isValidImageUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed !== "" && trimmed !== "null" && trimmed !== "undefined";
}

export function CollectionSplitBanner({ collection }: CollectionSplitBannerProps) {
  // Clean collection name, e.g. "BST Soft Pillars" -> "SOFT PILLARS"
  const cleanTitle = (collection.name || "")
    .replace(/^(BST|Bộ sưu tập)\s+/i, "")
    .replace(/\s+collection$/i, "")
    .trim()
    .toUpperCase();

  // Ưu tiên Ảnh 01 trong Album ảnh của bộ sưu tập (theo thứ tự hiển thị trong Admin)
  const firstAlbumImage =
    Array.isArray(collection.gallery_images) && collection.gallery_images.length > 0
      ? collection.gallery_images[0]?.url
      : null;

  const albumFirstImg = isValidImageUrl(firstAlbumImage) ? firstAlbumImage : null;
  const defaultFirstImg = defaultAlbumFirstImages[collection.slug];
  const heroImg = isValidImageUrl(collection.hero_image_url) ? collection.hero_image_url : null;
  const coverImg = isValidImageUrl(collection.cover_image_url) ? collection.cover_image_url : null;

  const imageUrl =
    albumFirstImg ||
    defaultFirstImg ||
    heroImg ||
    coverImg ||
    "/pantio-collections/01-noir-de-vin.jpg";

  return (
    <Link
      to={`/bo-suu-tap/${collection.slug}` as any}
      className="group block w-full outline-none"
    >
      <div
        data-reveal-split
        data-reveal-image
        className="relative flex w-full flex-row overflow-hidden aspect-[2.3/1] min-[700px]:aspect-[25/9] bg-[#e4e1d7]"
      >
        {/* Left Editorial Text Block: Chuẩn màu #E4E1D7, font Playfair Serif Didone & SEE MORE underline */}
        <div className="editorial-split-text flex h-full w-[46.5%] select-none flex-col justify-center bg-[#e4e1d7] pl-4 sm:pl-8 md:pl-12 lg:pl-20 xl:pl-28 pr-2 sm:pr-4 md:pr-8">
          <h3
            style={{ fontFamily: "'Playfair Display', Didot, 'Bodoni MT', Georgia, serif" }}
            className="font-normal uppercase text-black leading-[1.06] tracking-tight text-sm min-[380px]:text-base sm:text-2xl md:text-3xl lg:text-4xl xl:text-5xl 2xl:text-[54px]"
          >
            <span className="block">{cleanTitle}</span>
            <span className="block mt-0.5 sm:mt-1 md:mt-2">COLLECTION</span>
          </h3>

          <div className="mt-2.5 sm:mt-4 md:mt-6 lg:mt-9">
            <span className="inline-block border-b border-black pb-0.5 text-[9px] min-[380px]:text-[10px] sm:text-xs md:text-sm font-medium tracking-[0.16em] uppercase text-black font-sans">
              Xem bộ sưu tập
            </span>
          </div>
        </div>

        {/* Right Photo Block: 53.5% chiều rộng chuẩn layout Mishow, không hiệu ứng hover */}
        <div className="h-full w-[53.5%] overflow-hidden bg-stone-200">
          <img
            src={imageUrl}
            alt={collection.name}
            loading="lazy"
            onError={(e) => {
              const target = e.currentTarget;
              if (coverImg && !target.src.includes(coverImg)) {
                target.src = coverImg;
              }
            }}
            className="h-full w-full object-cover object-center select-none"
          />
        </div>
      </div>
    </Link>
  );
}

export default CollectionSplitBanner;
