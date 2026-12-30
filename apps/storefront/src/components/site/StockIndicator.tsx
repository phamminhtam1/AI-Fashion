import { useEffect, useRef, useState } from "react";

export function StockIndicator({ available }: { available: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const soldOut = available <= 0;
  const low = available < 20;
  const color = soldOut ? "text-destructive" : low ? "text-yellow-700" : "text-[#307a07]";

  return (
    <div ref={ref} className={`mt-4 font-sans text-sm leading-[1.65] font-normal italic tracking-normal ${color}`} role="status" aria-atomic="true">
      {soldOut ? "Tạm hết hàng" : `Còn ${available} sản phẩm`}
      <div aria-hidden="true" className="mt-2 h-0.5 overflow-hidden bg-black/10">
        <div
          className={`h-full origin-left ${low && !soldOut ? "bg-yellow-400" : "bg-current"} transition-transform duration-[450ms] ease-in-out motion-reduce:transition-none`}
          style={{ transform: `scaleX(${visible ? Math.min(100, Math.max(0, available)) / 100 : 0})` }}
        />
      </div>
    </div>
  );
}
