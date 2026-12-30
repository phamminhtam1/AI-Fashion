import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { fetchProduct } from "@/lib/api";
import { formatVND, mapApiProduct, type Product } from "@/lib/products";
import { StockIndicator } from "./StockIndicator";
import { useStore } from "@/lib/store";

export function MobileQuickBuy({ product, initialColor }: { product: Product; initialColor?: string | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" aria-label={`Chọn size cho ${product.name}`}
          className="absolute bottom-1 right-1 z-10 grid size-11 place-items-center md:hidden tablet-touch:grid!">
          <span className="grid size-8 place-items-center bg-white text-black"><Plus size={18} /></span>
        </button>
      </SheetTrigger>
      {open && (
        <SheetContent side="bottom" className="tablet-touch:mx-auto tablet-touch:max-w-xl max-h-[85dvh] overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] [&>button:first-child]:size-11 [&>button:first-child]:grid [&>button:first-child]:place-items-center">
          <SheetTitle className="pr-14 text-base">{product.name}</SheetTitle>
          <QuickBuyOptions product={product} initialColor={initialColor} onAdded={() => setOpen(false)} />
        </SheetContent>
      )}
    </Sheet>
  );
}

function QuickBuyOptions({ product, initialColor, onAdded }: { product: Product; initialColor?: string | undefined; onAdded: () => void }) {
  const { addToCart } = useStore();
  const [colorId, setColorId] = useState(initialColor ?? "");
  const [size, setSize] = useState("");
  const { data, isError } = useQuery({
    queryKey: ["quick-buy-product", product.slug],
    queryFn: async ({ signal }) => mapApiProduct(await fetchProduct(product.slug, { signal })),
    staleTime: 0,
    retry: 1,
  });
  if (!data) return (
    <SheetDescription className="mt-4">
      {isError ? <Link to="/san-pham/$slug" params={{ slug: product.slug }}>Xem chi tiết để chọn size</Link> : "Đang tải màu và size…"}
    </SheetDescription>
  );
  const colors = [...new Set(data.variants.map((v) => v.colorwayId))];
  const selectedColor = colors.includes(colorId) ? colorId : colors[0] ?? "";
  const color = data.colorways.find((c) => c.id === selectedColor);
  const variants = data.variants.filter((v) => v.colorwayId === selectedColor);
  const selected = variants.find((v) => v.size === size && v.available > 0)
    ?? variants.find((v) => v.available > 0);
  return (
    <>
      <SheetDescription className="mt-2">{formatVND(selected?.price ?? data.salePrice ?? data.price)}</SheetDescription>
      <div className="mt-4 flex gap-4">
        <img src={color?.thumbnail || data.images[0]} alt="" className="h-28 w-20 shrink-0 object-cover" />
        <div className="min-w-0">
          {colors.some(Boolean) && <fieldset><legend className="mb-1 text-sm">Màu sắc</legend>
            <div className="flex flex-wrap gap-1">{colors.map((id, i) => {
              const option = data.colorways.find((c) => c.id === id);
              return <button key={id} type="button" aria-pressed={id === selectedColor}
                className="min-h-11 border px-3 text-sm aria-pressed:border-black"
                onClick={() => { setColorId(id); setSize(""); }}>{option?.name || id || `Màu ${i + 1}`}</button>;
            })}</div>
          </fieldset>}
          <fieldset className="mt-2"><legend className="mb-1 text-sm">Size</legend>
            <div className="flex flex-wrap gap-1">{variants.map((v) =>
              <button key={v.id} type="button" aria-pressed={selected?.id === v.id} disabled={v.available < 1}
                className="min-h-11 min-w-11 border px-2 text-sm aria-pressed:bg-black aria-pressed:text-white disabled:opacity-35 disabled:line-through"
                onClick={() => setSize(v.size)}>{v.size}</button>
            )}</div>
          </fieldset>
        </div>
      </div>
      <StockIndicator available={selected?.available ?? 0} />
      <button type="button" disabled={!selected || selected.available < 1}
        className="mt-5 min-h-12 w-full bg-black text-sm text-white disabled:bg-neutral-400"
        onClick={() => { if (selected && addToCart(data, selected.id, 1, { openDrawer: false })) onAdded(); }}>
        {selected ? "Thêm vào giỏ hàng" : "Tạm hết hàng"}
      </button>
    </>
  );
}
