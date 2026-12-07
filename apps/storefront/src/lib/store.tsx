import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { fetchProductsByIds, products, registerProducts, type Product } from "./products";
import { fetchStorefrontSettings, storeApi, ApiError, type StoreOrderItem, type StoreOrderSummary, type StorefrontSettings } from "./api";
import {
  clearPendingAuthAction,
  consumePendingAuthAction,
  getCurrentReturnUrl,
  isAuthRoute,
  savePendingAuthAction,
} from "./pending-auth";

/** Free-shipping threshold (VND) — matches announcement bar. */
export const FREE_SHIP = 1_000_000;

const DEFAULT_STOREFRONT_SETTINGS: StorefrontSettings = {
  brand: { name: "ÉLANE", tagline: "Modern Femininity", supportEmail: "hello@elane.vn", supportPhone: "1900 0000" },
  payments: { codEnabled: true, bankEnabled: true },
  shipping: { freeShippingFromVnd: FREE_SHIP, feeVnd: 30_000, cityDeliveryDays: "1–2 ngày làm việc", otherDeliveryDays: "2–4 ngày làm việc" },
  returns: { returnWindowDays: 30, refundWindow: "5–7 ngày làm việc", conditions: "Sản phẩm còn nguyên tem mác, chưa qua sử dụng, giặt tẩy." },
};

export type User = { id: string; name: string; email: string; phone?: string };
export type Order = {
  id: string;
  orderNumber: string;
  date: string;
  items: CartItem[];
  total: number;
  status: string;
  address: string;
  paymentMethod?: string;
  paymentStatus?: string;
  fulfillmentStatus?: string;
  paidAt?: string | null;
  itemsCount?: number;
  itemsPreview?: StoreOrderItem[];
};
export type CartItem = {
  productId: string;
  variantId: string;
  sku: string;
  size: string;
  qty: number;
  colorwayId?: string;
  colorName?: string;
  image?: string;
  maxStock?: number;
  productName?: string;
  productSlug?: string;
  unitPrice?: number;
};

export function getCartItemImage(it: CartItem, p?: Product): string {
  if (it.image) return it.image;
  if (!p) return "";
  const v = p.variants.find((x) => x.id === it.variantId);
  const cwId = it.colorwayId || v?.colorwayId;
  const cw = p.colorways.find((c) => c.id === cwId);
  return cw?.thumbnail || cw?.images?.[0] || p.images[0] || "";
}

/** Resolve the actual SKU price. Product.price is a catalog-level minimum and
 * can be zero when another size/color variant is configured without a price. */
export function getCartItemUnitPrice(it: CartItem, p?: Product): number {
  const variant = p?.variants.find((x) => x.id === it.variantId);
  if (typeof variant?.price === "number") return variant.price;
  return it.unitPrice ?? (p ? p.salePrice ?? p.price : 0);
}

export type PlaceOrderInput = {
  fullName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  district: string;
  note?: string;
  paymentMethod: "cod" | "bank";
  total: number;
  couponCode?: string;
  rewardsPoints?: number;
  isBuyNow?: boolean;
};

export type PlaceOrderResult = {
  id: string;
  orderNumber: string;
  grandTotalVnd: number;
  paymentMethod: "cod" | "bank";
  paymentStatus: string;
};

type Store = {
  storeSettings: StorefrontSettings;
  storeSettingsReady: boolean;
  refreshStoreSettings: (force?: boolean) => Promise<void>;
  user: User | null;
  sessionReady: boolean;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  orders: Order[];
  refreshOrders: () => Promise<void>;
  placeOrder: (o: PlaceOrderInput) => Promise<PlaceOrderResult>;
  cart: CartItem[];
  wishlist: string[];
  cartOpen: boolean;
  setCartOpen: (v: boolean) => void;
  addToCart: (
    p: Product,
    variantId: string,
    qty?: number,
    options?: { openDrawer?: boolean; showToast?: boolean }
  ) => boolean;
  buyNowItem: CartItem | null;
  setBuyNowItem: (item: CartItem | null) => void;
  prepareBuyNow: (p: Product, variantId: string, qty?: number) => boolean;
  clearBuyNow: () => void;
  updateQty: (i: number, qty: number) => void;
  removeItem: (i: number) => void;
  clearCart: () => void;
  toggleWishlist: (id: string) => void;
  cartCount: number;
  subtotal: number;
};

const Ctx = createContext<Store | null>(null);

function parseCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (x): x is CartItem =>
      !!x &&
      typeof x === "object" &&
      typeof (x as CartItem).productId === "string" &&
      typeof (x as CartItem).variantId === "string" &&
      typeof (x as CartItem).sku === "string" &&
      typeof (x as CartItem).size === "string" &&
      typeof (x as CartItem).qty === "number",
  );
}

function mapOrders(items: StoreOrderSummary[]): Order[] {
  return items.map((o) => ({
    id: o.id,
    orderNumber: o.order_number,
    date: o.placed_at,
    items: [],
    total: o.grand_total_vnd,
    status: o.status,
    address: "",
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    ...(o.fulfillment_status ? { fulfillmentStatus: o.fulfillment_status } : {}),
    paidAt: o.paid_at,
    itemsCount: o.items_count,
    itemsPreview: o.items_preview,
  }));
}

const cartStorageKey = (userId: string) => `elane-cart:${userId}`;
const wishStorageKey = (userId: string) => `elane-wish:${userId}`;
const buyNowStorageKey = (userId: string) => `elane_buy_now_item:${userId}`;

function clearLegacyGuestStorage() {
  try {
    localStorage.removeItem("elane-cart");
    localStorage.removeItem("elane-wish");
    localStorage.removeItem("elane-user");
    localStorage.removeItem("elane-orders");
    sessionStorage.removeItem("elane_buy_now_item");
  } catch {}
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const pathname = useLocation({ select: (l) => l.pathname });
  const [storeSettings, setStoreSettings] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);
  const [storeSettingsReady, setStoreSettingsReady] = useState(false);
  const storeSettingsRequestRef = useRef<Promise<StorefrontSettings> | null>(null);
  const storeSettingsFetchedAtRef = useRef(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [buyNowItem, setBuyNowItem] = useState<CartItem | null>(null);
  const [ready, setReady] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  const refreshSession = useCallback(async () => {
    const me = await storeApi.me();
    clearLegacyGuestStorage();
    if (!me) {
      setUser(null);
      setCart([]);
      setWishlist([]);
      setBuyNowItem(null);
      return;
    }
    setUser({
      id: me.customer_id,
      name: me.full_name,
      email: me.email ?? "",
      phone: me.phone ?? undefined,
    });
    try {
      setCart(parseCart(JSON.parse(localStorage.getItem(cartStorageKey(me.customer_id)) || "[]")));
    } catch {
      setCart([]);
    }
    try {
      const rawBuyNow = sessionStorage.getItem(buyNowStorageKey(me.customer_id));
      setBuyNowItem(rawBuyNow ? (JSON.parse(rawBuyNow) as CartItem) : null);
    } catch {
      setBuyNowItem(null);
    }
    try {
      const wish = await storeApi.wishlist();
      setWishlist(wish.items.map((x) => x.product_id));
    } catch {
      try {
        setWishlist(JSON.parse(localStorage.getItem(wishStorageKey(me.customer_id)) || "[]"));
      } catch {
        setWishlist([]);
      }
    }
  }, []);

  const refreshStoreSettings = useCallback(async (force = false) => {
    if (!force && Date.now() - storeSettingsFetchedAtRef.current < 60_000) return;
    setStoreSettingsReady(false);
    const request = storeSettingsRequestRef.current ?? fetchStorefrontSettings();
    storeSettingsRequestRef.current = request;
    try {
      const settings = await request;
      setStoreSettings(settings);
      storeSettingsFetchedAtRef.current = Date.now();
    } catch {
      // Keep the last known/default values available when the public settings endpoint is offline.
    } finally {
      if (storeSettingsRequestRef.current === request) storeSettingsRequestRef.current = null;
      setStoreSettingsReady(true);
    }
  }, []);

  const inFlightOrdersRef = useRef<Promise<void> | null>(null);
  const lastOrdersFetchRef = useRef<number>(0);

  const refreshOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    const now = Date.now();
    if (inFlightOrdersRef.current) {
      return inFlightOrdersRef.current;
    }
    // Throttle duplicate calls within 2000ms
    if (now - lastOrdersFetchRef.current < 2000) {
      return;
    }
    lastOrdersFetchRef.current = now;
    const p = (async () => {
      try {
        const res = await storeApi.orders();
        setOrders(mapOrders(res.items));
      } catch (err: unknown) {
        if (
          (err instanceof ApiError && err.status === 401) ||
          (typeof err === "object" && err !== null && "status" in err && (err as { status: number }).status === 401)
        ) {
          setUser(null);
          setOrders([]);
        }
      } finally {
        inFlightOrdersRef.current = null;
      }
    })();
    inFlightOrdersRef.current = p;
    return p;
  }, [user]);

  useEffect(() => {
    clearLegacyGuestStorage();
    setReady(true);
    void (async () => {
      try {
        await refreshSession();
      } catch {
        setUser(null);
        setCart([]);
        setWishlist([]);
        setBuyNowItem(null);
      } finally {
        setSessionReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    void refreshStoreSettings();
  }, [refreshStoreSettings]);

  useEffect(() => {
    if (!ready || !sessionReady || !user) return;
    try {
      localStorage.setItem(cartStorageKey(user.id), JSON.stringify(cart));
    } catch {}
  }, [cart, ready, sessionReady, user]);

  // Refresh persisted cart snapshots from the canonical SKU price. Older cart
  // entries may contain the product-level minimum (which can be 0) instead of
  // the selected variant's price.
  useEffect(() => {
    if (!ready || !sessionReady || !user || cart.length === 0) return;
    let cancelled = false;
    void fetchProductsByIds([...new Set(cart.map((item) => item.productId))])
      .then((loaded) => {
        if (cancelled) return;
        const byId = new Map(loaded.map((product) => [product.id, product]));
        setCart((current) => {
          let changed = false;
          const next = current.map((item) => {
            const product = byId.get(item.productId);
            const variant = product?.variants.find((entry) => entry.id === item.variantId);
            if (!product || !variant || typeof variant.price !== "number" || item.unitPrice === variant.price) return item;
            changed = true;
            return { ...item, unitPrice: variant.price, productName: product.name, productSlug: product.slug };
          });
          return changed ? next : current;
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [cart, ready, sessionReady, user]);
  useEffect(() => {
    if (!ready || !sessionReady || !user) return;
    try {
      localStorage.setItem(wishStorageKey(user.id), JSON.stringify(wishlist));
    } catch {}
  }, [wishlist, ready, sessionReady, user]);

  useEffect(() => {
    if (!sessionReady || !user) return;
    void refreshOrders().catch(() => setOrders([]));
  }, [sessionReady, user?.id]);

  useEffect(() => {
    if (!sessionReady) return;
    if (!user) {
      if (!isAuthRoute(pathname)) {
        clearPendingAuthAction();
      }
      return;
    }

    const action = consumePendingAuthAction(["add_to_cart", "buy_now", "toggle_wishlist"]);
    if (!action) return;

    if (action.type === "toggle_wishlist") {
      if (wishlist.includes(action.productId)) {
        toast.info("Thiết kế đã có trong danh sách yêu thích");
        return;
      }
      setWishlist((w) => (w.includes(action.productId) ? w : [...w, action.productId]));
      void (async () => {
        try {
          await storeApi.addWishlist(action.productId);
          toast.success("Đã thêm vào danh sách yêu thích");
        } catch (e) {
          setWishlist((w) => w.filter((x) => x !== action.productId));
          toast.error(e instanceof Error ? e.message : "Không cập nhật được yêu thích");
        }
      })();
      return;
    }

    if (action.type === "add_to_cart" || action.type === "buy_now") {
      void (async () => {
        try {
          const [p] = await fetchProductsByIds([action.productId]);
          if (!p) {
            toast.error("Không tìm thấy sản phẩm");
            return;
          }
          const v = p.variants.find((x) => x.id === action.variantId);
          if (!v || v.available <= 0) {
            toast.error("Sản phẩm này tạm thời đã hết hàng");
            return;
          }
          const cw = p.colorways.find((c) => c.id === v.colorwayId);
          const cwIndex = p.colorways.findIndex((c) => c.id === v.colorwayId);
          const colorName = cw?.name ?? (cwIndex >= 0 ? p.colors[cwIndex]?.name : undefined);
          const image = cw?.thumbnail || cw?.images?.[0] || p.images[0];
          registerProducts([p]);
          const unitPrice = typeof v.price === "number" ? v.price : p.salePrice ?? p.price;

          if (action.type === "buy_now") {
            const qty = Math.min(action.qty, v.available);
            const item: CartItem = {
              productId: p.id,
              variantId: v.id,
              sku: v.sku,
              size: v.size,
              qty,
              colorwayId: v.colorwayId,
              colorName,
              image,
              maxStock: v.available,
              productName: p.name,
              productSlug: p.slug,
              unitPrice,
            };
            setBuyNowItem(item);
            try {
              sessionStorage.setItem(buyNowStorageKey(user.id), JSON.stringify(item));
            } catch {}
            setCartOpen(false);
            void navigate({ to: "/thanh-toan", search: { buyNow: true } });
            return;
          }

          setCart((c) => {
            const i = c.findIndex((x) => x.variantId === v.id);
            const currentQty = i >= 0 ? c[i]!.qty : 0;
            const nextQty = Math.min(currentQty + action.qty, v.available);
            if (i >= 0) {
              return c.map((x, j) =>
                j === i
                  ? {
                      ...x,
                      qty: nextQty,
                      maxStock: v.available,
                      productName: p.name,
                      productSlug: p.slug,
                      unitPrice,
                      image,
                      colorName,
                    }
                  : x,
              );
            }
            return [
              ...c,
              {
                productId: p.id,
                variantId: v.id,
                sku: v.sku,
                size: v.size,
                qty: nextQty,
                colorwayId: v.colorwayId,
                colorName,
                image,
                maxStock: v.available,
                productName: p.name,
                productSlug: p.slug,
                unitPrice,
              },
            ];
          });
          toast.success("Đã thêm vào giỏ hàng", {
            description: `${p.name}${colorName ? ` · ${colorName}` : ""} · Size ${v.size} (SL: ${action.qty})`,
          });
          setCartOpen(true);
        } catch {
          toast.error("Không thể khôi phục thao tác trước đó");
        }
      })();
    }
  }, [sessionReady, user, pathname, navigate, wishlist]);

  const value: Store = {
    storeSettings,
    storeSettingsReady,
    refreshStoreSettings,
    user,
    sessionReady,
    refreshSession,
    login: async (email, password) => {
      await storeApi.login({ email, password });
      await refreshSession();
      toast.success("Đăng nhập thành công");
    },
    register: async ({ fullName, email, phone, password }) => {
      await storeApi.register({
        full_name: fullName,
        email,
        phone,
        password,
      });
      await refreshSession();
      toast.success(`Chào mừng, ${fullName}`);
    },
    logout: async () => {
      try {
        await storeApi.logout();
      } catch {
        /* still clear local */
      }
      setUser(null);
      setOrders([]);
      setCart([]);
      setWishlist([]);
      setBuyNowItem(null);
      clearLegacyGuestStorage();
      toast("Đã đăng xuất");
    },
    orders,
    refreshOrders,
    placeOrder: async (o) => {
      const isDirectBuy = Boolean(o.isBuyNow && buyNowItem);
      const itemsToOrder =
        isDirectBuy && buyNowItem
          ? [{ variant_id: buyNowItem.variantId, qty: buyNowItem.qty }]
          : cart.map((x) => ({ variant_id: x.variantId, qty: x.qty }));

      const res = await storeApi.placeOrder({
        items: itemsToOrder,
        shipping: {
          full_name: o.fullName,
          phone: o.phone,
          email: o.email,
          address_line: o.address,
          city: o.city,
          district: o.district,
          note: o.note,
        },
        payment_method: o.paymentMethod,
        note: o.note,
        ...(o.couponCode ? { coupon_code: o.couponCode } : {}),
        ...(o.rewardsPoints ? { rewards_points: o.rewardsPoints } : {}),
      });
      if (isDirectBuy) {
        setBuyNowItem(null);
        try {
          if (user) sessionStorage.removeItem(buyNowStorageKey(user.id));
          sessionStorage.removeItem("elane_buy_now_item");
        } catch {}
      } else {
        setCart([]);
      }
      await refreshOrders().catch(() => {});
      return {
        id: res.id,
        orderNumber: res.order_number,
        grandTotalVnd: res.grand_total_vnd,
        paymentMethod: o.paymentMethod,
        paymentStatus: res.payment_status,
      };
    },
    cart,
    wishlist,
    cartOpen,
    setCartOpen,
    buyNowItem,
    setBuyNowItem,
    prepareBuyNow: (p, variantId, qty = 1): boolean => {
      if (!user) {
        const returnTo = getCurrentReturnUrl();
        savePendingAuthAction({
          type: "buy_now",
          returnTo,
          productId: p.id,
          variantId,
          qty,
        });
        toast.info("Vui lòng đăng nhập để mua hàng");
        setCartOpen(false);
        void navigate({ to: "/dang-nhap", search: { next: returnTo } });
        return false;
      }
      const v = p.variants.find((x) => x.id === variantId);
      if (!v) {
        toast.error("Không tìm thấy biến thể sản phẩm");
        return false;
      }
      if (v.available <= 0) {
        toast.error("Sản phẩm này tạm thời đã hết hàng");
        return false;
      }
      if (qty > v.available) {
        toast.error(`Kho chỉ còn ${v.available} sản phẩm, bạn không thể chọn số lượng ${qty}`);
        return false;
      }
      const cw = p.colorways.find((c) => c.id === v.colorwayId);
      const cwIndex = p.colorways.findIndex((c) => c.id === v.colorwayId);
      const colorName = cw?.name ?? (cwIndex >= 0 ? p.colors[cwIndex]?.name : undefined);
      const image = cw?.thumbnail || cw?.images?.[0] || p.images[0];
      registerProducts([p]);
      const item: CartItem = {
        productId: p.id,
        variantId,
        sku: v.sku,
        size: v.size,
        qty,
        colorwayId: v.colorwayId,
        colorName,
        image,
        maxStock: v.available,
        productName: p.name,
        productSlug: p.slug,
        unitPrice: typeof v.price === "number" ? v.price : p.salePrice ?? p.price,
      };
      setBuyNowItem(item);
      try {
        sessionStorage.setItem(buyNowStorageKey(user.id), JSON.stringify(item));
      } catch {}
      setCartOpen(false);
      return true;
    },
    clearBuyNow: () => {
      setBuyNowItem(null);
      try {
        if (user) sessionStorage.removeItem(buyNowStorageKey(user.id));
        sessionStorage.removeItem("elane_buy_now_item");
      } catch {}
    },
    addToCart: (
      p,
      variantId,
      qty = 1,
      options?: { openDrawer?: boolean; showToast?: boolean }
    ): boolean => {
      if (!user) {
        const returnTo = getCurrentReturnUrl();
        savePendingAuthAction({
          type: "add_to_cart",
          returnTo,
          productId: p.id,
          variantId,
          qty,
        });
        toast.info("Vui lòng đăng nhập để thêm vào giỏ hàng");
        setCartOpen(false);
        void navigate({ to: "/dang-nhap", search: { next: returnTo } });
        return false;
      }
      const v = p.variants.find((x) => x.id === variantId);
      if (!v) {
        toast.error("Không tìm thấy biến thể sản phẩm");
        return false;
      }
      if (v.available <= 0) {
        toast.error("Sản phẩm này tạm thời đã hết hàng");
        return false;
      }
      const existing = cart.find((x) => x.variantId === variantId);
      const currentQty = existing ? existing.qty : 0;
      if (currentQty + qty > v.available) {
        const remaining = Math.max(0, v.available - currentQty);
        if (remaining <= 0) {
          toast.error(`Bạn đã có ${currentQty} sản phẩm trong giỏ hàng (kho chỉ còn tối đa ${v.available} sản phẩm)`);
        } else {
          toast.error(`Kho chỉ còn ${v.available} sản phẩm. Bạn đã có ${currentQty} trong giỏ và chỉ có thể thêm tối đa ${remaining} sản phẩm.`);
        }
        return false;
      }
      const cw = p.colorways.find((c) => c.id === v.colorwayId);
      const cwIndex = p.colorways.findIndex((c) => c.id === v.colorwayId);
      const colorName = cw?.name ?? (cwIndex >= 0 ? p.colors[cwIndex]?.name : undefined);
      const image = cw?.thumbnail || cw?.images?.[0] || p.images[0];
      // Quick add may receive a product outside the first page of the catalog cache.
      registerProducts([p]);
      const unitPrice = typeof v.price === "number" ? v.price : p.salePrice ?? p.price;
      setCart((c) => {
        const i = c.findIndex((x) => x.variantId === variantId);
        if (i >= 0) {
          return c.map((x, j) =>
            j === i
              ? {
                  ...x,
                  qty: x.qty + qty,
                  maxStock: v.available,
                  productName: p.name,
                  productSlug: p.slug,
                  unitPrice,
                  image,
                  colorName,
                }
              : x,
          );
        }
        return [
          ...c,
          {
            productId: p.id,
            variantId,
            sku: v.sku,
            size: v.size,
            qty,
            colorwayId: v.colorwayId,
            colorName,
            image,
            maxStock: v.available,
            productName: p.name,
            productSlug: p.slug,
            unitPrice,
          },
        ];
      });
      if (options?.showToast !== false) {
        toast.success("Đã thêm vào giỏ hàng", {
          description: `${p.name}${colorName ? ` · ${colorName}` : ""} · Size ${v.size} (SL: ${qty})`,
        });
      }
      if (options?.openDrawer ?? true) {
        setCartOpen(true);
      } else {
        setCartOpen(false);
      }
      return true;
    },
    updateQty: (i, qty) => {
      setCart((c) => {
        const it = c[i];
        if (!it) return c;
        if (qty <= 0) return c.filter((_, j) => j !== i);
        const p = products.find((x) => x.id === it.productId);
        const v = p?.variants.find((x) => x.id === it.variantId);
        const maxAvail = v?.available ?? it.maxStock ?? 99;
        if (qty > maxAvail) {
          toast.error(`Kho chỉ còn tối đa ${maxAvail} sản phẩm`);
          return c.map((x, j) => (j === i ? { ...x, qty: maxAvail, maxStock: maxAvail } : x));
        }
        return c.map((x, j) => (j === i ? { ...x, qty, maxStock: maxAvail } : x));
      });
    },
    removeItem: (i) => setCart((c) => c.filter((_, j) => j !== i)),
    clearCart: () => setCart([]),
    toggleWishlist: (id) => {
      if (!user) {
        const returnTo = getCurrentReturnUrl();
        savePendingAuthAction({
          type: "toggle_wishlist",
          returnTo,
          productId: id,
        });
        toast.info("Vui lòng đăng nhập để lưu yêu thích");
        void navigate({ to: "/dang-nhap", search: { next: returnTo } });
        return;
      }
      const has = wishlist.includes(id);
      setWishlist((w) => (has ? w.filter((x) => x !== id) : [...w, id]));
      void (async () => {
        try {
          if (has) await storeApi.removeWishlist(id);
          else await storeApi.addWishlist(id);
          toast(has ? "Đã xóa khỏi danh sách yêu thích" : "Đã thêm vào danh sách yêu thích");
        } catch (e) {
          setWishlist((w) => (has ? [...w, id] : w.filter((x) => x !== id)));
          toast.error(e instanceof Error ? e.message : "Không cập nhật được yêu thích");
        }
      })();
    },
    cartCount: cart.reduce((s, x) => s + x.qty, 0),
    subtotal: cart.reduce((s, x) => {
      const cached = products.find((p) => p.id === x.productId);
      const unitPrice = getCartItemUnitPrice(x, cached);
      return s + unitPrice * x.qty;
    }, 0),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside provider");
  return v;
}
