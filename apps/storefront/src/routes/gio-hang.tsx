import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2, Minus, Plus, X } from "lucide-react";
import { formatVND, products } from "@/lib/products";
import { useStore, getCartItemImage, getCartItemUnitPrice } from "@/lib/store";
import { toast } from "sonner";

export const Route = createFileRoute("/gio-hang")({
  head: () => ({
    meta: [
      { title: "Giỏ hàng — ÉLANE" },
      { name: "description", content: "Xem lại các sản phẩm trong giỏ hàng ÉLANE của bạn." },
      { property: "og:title", content: "Giỏ hàng — ÉLANE" },
      { property: "og:description", content: "Xem lại các sản phẩm trong giỏ hàng ÉLANE của bạn." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { user, sessionReady, cart, subtotal, updateQty, removeItem, setCartOpen, storeSettings } = useStore();

  useEffect(() => {
    setCartOpen(false);
  }, [setCartOpen]);
  const shipping = subtotal >= storeSettings.shipping.freeShippingFromVnd || subtotal === 0
    ? 0
    : storeSettings.shipping.feeVnd;
  if (!sessionReady) {
    return (
      <div className="py-32 text-center">
        <Loader2 className="mx-auto size-8 animate-spin text-foreground/70" />
        <p className="mt-4 text-xs uppercase tracking-widest text-muted-foreground">Đang tải giỏ hàng…</p>
      </div>
    );
  }
  if (!user || cart.length === 0)
    return (
      <div className="py-32 px-6 text-center">
        <h1 className="text-4xl">{!user ? "Đăng nhập để xem giỏ hàng" : "Giỏ hàng trống"}</h1>
        <p className="mt-3 text-muted-foreground">
          {!user
            ? "Giỏ hàng được lưu riêng theo tài khoản ÉLANE của bạn."
            : "Hãy khám phá những thiết kế mới nhất của chúng tôi."}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {!user && (
            <Link
              to="/dang-nhap"
              search={{ next: "/gio-hang" }}
              className="inline-block bg-primary px-10 py-4 text-xs uppercase tracking-widest text-primary-foreground"
            >
              Đăng nhập
            </Link>
          )}
          <Link
            to="/danh-muc/$slug"
            params={{ slug: "hang-moi" }}
            className={!user ? "inline-block border border-border px-10 py-4 text-xs uppercase tracking-widest hover:border-foreground" : "inline-block bg-primary px-10 py-4 text-xs uppercase tracking-widest text-primary-foreground"}
          >
            Tiếp tục mua sắm
          </Link>
        </div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1320px] px-6 py-12">
      <h1 className="text-4xl">Giỏ hàng</h1>
      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_360px]">
        <ul className="divide-y divide-border border-y border-border">
          {cart.map((it, i) => {
            const p = products.find((x) => x.id === it.productId);
            const itemImg = getCartItemImage(it, p);
            const itemName = p?.name ?? it.productName ?? "Sản phẩm";
            const itemPrice = getCartItemUnitPrice(it, p) * it.qty;
            const productSlug = p?.slug ?? it.productSlug;
            return (
              <li key={i} className="flex gap-5 py-6">
                {productSlug ? (
                  <Link to="/san-pham/$slug" params={{ slug: productSlug }}>
                    <img src={itemImg} alt={itemName} className="h-36 w-27 object-cover" />
                  </Link>
                ) : (
                  <div className="h-36 w-27 bg-secondary" />
                )}
                <div className="flex flex-1 flex-col">
                  <div className="flex justify-between gap-4">
                    <div>
                      {productSlug ? (
                        <Link to="/san-pham/$slug" params={{ slug: productSlug }} className="line-clamp-2 font-medium transition-opacity hover:opacity-65">
                          {itemName}
                        </Link>
                      ) : (
                        <p className="font-medium line-clamp-2">{itemName}</p>
                      )}
                      <p className="mt-1 text-sm text-muted-foreground">{it.colorName ? `${it.colorName} · ` : ""}{it.sku} · Size {it.size}</p>
                    </div>
                    <button onClick={() => removeItem(i)} aria-label="Xóa"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center border border-border">
                      <button className="p-2 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed" onClick={() => updateQty(i, it.qty - 1)} aria-label="Giảm"><Minus className="h-3 w-3" /></button>
                      <span className="w-8 text-center text-sm font-medium">{it.qty}</span>
                      <button
                        className="p-2 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        disabled={it.qty >= (p?.variants.find((x) => x.id === it.variantId)?.available ?? it.maxStock ?? 99)}
                        onClick={() => {
                          const maxAvail = p?.variants.find((x) => x.id === it.variantId)?.available ?? it.maxStock ?? 99;
                          if (it.qty >= maxAvail) {
                            toast.error(`Kho chỉ còn tối đa ${maxAvail} sản phẩm`);
                            return;
                          }
                          updateQty(i, it.qty + 1);
                        }}
                        aria-label="Tăng"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span>{formatVND(itemPrice)}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="h-fit bg-secondary p-8">
          <h2 className="text-xl">Tóm tắt đơn hàng</h2>
          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between"><dt>Tạm tính</dt><dd>{formatVND(subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Vận chuyển</dt><dd>{shipping ? formatVND(shipping) : "Miễn phí"}</dd></div>
            <div className="flex justify-between border-t border-border pt-3 text-base font-medium"><dt>Tổng cộng</dt><dd>{formatVND(subtotal + shipping)}</dd></div>
          </dl>
          <Link to="/thanh-toan" className="mt-6 block bg-primary py-4 text-center text-xs uppercase tracking-widest text-primary-foreground">Tiến hành thanh toán</Link>
        </aside>
      </div>
    </div>
  );
}
