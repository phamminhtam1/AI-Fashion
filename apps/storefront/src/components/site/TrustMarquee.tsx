import { memo } from "react";

export interface TrustItem {
  title: string;
  note: string;
}

interface TrustMarqueeProps {
  items: TrustItem[];
  speedSeconds?: number;
}

export const TrustMarquee = memo(function TrustMarquee({
  items,
  speedSeconds = 35,
}: TrustMarqueeProps) {
  if (!items || items.length === 0) return null;

  // Repeat items 4 times in one block to ensure full width on widescreen before repeating the second block for seamless infinite scrolling
  const repeatedItems = [...items, ...items, ...items, ...items];

  return (
    <section
      role="region"
      aria-label="Cam kết dịch vụ"
      className="relative w-full overflow-hidden border-b border-border bg-background py-5 text-[13px] tracking-wide select-none md:py-6 md:text-sm"
    >
      <div
        className="mishow-marquee-track flex items-center"
        style={{ animationDuration: `${speedSeconds}s` }}
      >
        {/* Set 1 */}
        <div className="flex shrink-0 items-center">
          {repeatedItems.map((item, idx) => (
            <div key={`set1-${idx}`} className="flex shrink-0 items-center">
              <span className="font-medium text-foreground">{item.title}</span>
              <span className="ml-1.5 text-muted-foreground">{item.note}</span>
              <span
                aria-hidden="true"
                className="mx-6 h-3.5 w-px bg-border sm:mx-8 md:mx-10"
              />
            </div>
          ))}
        </div>

        {/* Set 2 (Identical clone for seamless continuous -50% translateX loop) */}
        <div className="flex shrink-0 items-center" aria-hidden="true">
          {repeatedItems.map((item, idx) => (
            <div key={`set2-${idx}`} className="flex shrink-0 items-center">
              <span className="font-medium text-foreground">{item.title}</span>
              <span className="ml-1.5 text-muted-foreground">{item.note}</span>
              <span
                aria-hidden="true"
                className="mx-6 h-3.5 w-px bg-border sm:mx-8 md:mx-10"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});

export default TrustMarquee;
