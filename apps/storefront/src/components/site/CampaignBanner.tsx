import { Link } from "@tanstack/react-router";

interface CampaignBannerProps {
  image: string;
  link?: string;
  alt?: string;
  aspectRatioDesktop?: string;
  aspectRatioMobile?: string;
  bg?: string;
}

export function CampaignBanner({
  image,
  link,
  alt = "Campaign Banner",
  aspectRatioDesktop = "min-[700px]:aspect-[25/9]",
  aspectRatioMobile = "aspect-[4/3]",
  bg = "bg-stone-950",
}: CampaignBannerProps) {
  const content = (
    <div
      data-reveal-image
      className={`relative w-full overflow-hidden ${aspectRatioMobile} ${aspectRatioDesktop} ${bg}`}
    >
      <img
        src={image}
        alt={alt}
        loading="lazy"
        className="h-full w-full object-cover select-none"
      />
    </div>
  );

  if (link) {
    if (link.startsWith("http")) {
      return (
        <a href={link} target="_blank" rel="noopener noreferrer" className="block w-full">
          {content}
        </a>
      );
    }
    return (
      <Link to={link as any} className="block w-full">
        {content}
      </Link>
    );
  }

  return content;
}

export default CampaignBanner;
