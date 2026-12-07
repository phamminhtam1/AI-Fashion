const PUBLIC_API_URL =
  (import.meta.env["VITE_API_URL"] as string | undefined) ?? "http://localhost:3001";

/** Browser → localhost in dev or relative /api in prod; SSR trong Docker → http://api:3001 */
function apiBase() {
  if (typeof window === "undefined") {
    return process.env["API_INTERNAL_URL"] ?? (PUBLIC_API_URL || "http://localhost:3001");
  }
  if (PUBLIC_API_URL.includes("localhost") || PUBLIC_API_URL.includes("127.0.0.1")) {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return "";
    }
  }
  return PUBLIC_API_URL;
}

export type ApiProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  specifications?: Array<{ label: string; value: string }>;
  material: string | null;
  category: { slug: string; name: string } | null;
  occasion: string | null;
  is_new: boolean;
  best_seller: boolean;
  sold_count?: number;
  price_vnd: number;
  sale_compare_vnd: number | null;
  images: string[];
  colorways?: Array<{
    id: string;
    name?: string;
    sort_order: number;
    thumbnail: string | null;
    images: string[];
  }>;
  colors: { name: string; hex: string | null; code: string }[];
  sizes: { code: string; label: string }[];
  variants: Array<{
    id: string;
    sku: string;
    price_vnd: number;
    compare_at_price_vnd: number | null;
    colorway_id?: string;
    status?: string;
    color: { code: string; name: string; hex: string | null };
    size: { code: string; label: string };
    available: number;
  }>;
};

export type ReviewStatus = {
  has_orders: boolean;
  has_delivered_orders: boolean;
  reviews_count: number;
  can_claim: boolean;
  is_claimed: boolean;
};

export type StoreRewards = {
  balance: number;
  tier_points: number;
  tier?: string;
  rules: { earn_per_vnd: number; redeem_value_vnd: number; max_discount_percent: number; tiers?: Array<{ name: string; min_points: number }> };
  items: Array<{
    id: string;
    kind: "earned" | "redeemed" | "released" | "reversed";
    points: number;
    created_at: string;
    order_number: string | null;
  }>;
  claimed_actions?: string[];
  vouchers?: Array<{
    code: string;
    points: number;
    discount_vnd: number;
    created_at: string;
    expires_at: string;
    is_used?: boolean;
    usage_count?: number;
    usage_limit?: number;
    status?: string;
  }>;
  review_status?: ReviewStatus;
};

export function fetchRewardRules() {
  return get<StoreRewards["rules"]>("/rewards/rules");
}

export type StoreMe = {
  customer_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
};

export type StoreOrderItem = {
  id: string;
  variant_id?: string;
  product_id: string;
  product_slug?: string | null;
  sku?: string;
  product_name: string;
  size_label: string;
  color_label?: string | null;
  unit_price_vnd: number;
  qty: number;
  line_total_vnd: number;
  image_url?: string | null;
  review?: StoreReview | null;
};

export type StoreReview = {
  id: string;
  order_item_id?: string;
  rating: number;
  title?: string | null;
  comment: string;
  created_at: string;
};

export type StoreOrderSummary = {
  id: string;
  order_number: string;
  status: string;
  grand_total_vnd: number;
  payment_method: string;
  payment_status?: string;
  fulfillment_status?: string;
  paid_at?: string | null;
  placed_at: string;
  items_count?: number;
  items_preview?: StoreOrderItem[];
};

export type StoreOrderDetail = {
  id: string;
  order_number: string;
  status: string;
  currency: string;
  subtotal_vnd: number;
  shipping_vnd: number;
  discount_vnd: number;
  discount_code?: string | null;
  grand_total_vnd: number;
  payment_method: string;
  payment_status: string;
  paid_at?: string | null;
  payment_ref?: string | null;
  fulfillment_status?: string;
  recipient?: {
    full_name?: string;
    phone?: string;
    email?: string;
    recipient_name?: string;
  } | null;
  shipping_address?: {
    address_line?: string;
    city?: string;
    district?: string;
    full_address?: string;
    note?: string;
  } | null;
  placed_at: string;
  items: StoreOrderItem[];
};

export type BankInfo = {
  account_number: string;
  account_name: string;
  bank_name: string;
  bank_bin: string;
  bank_code?: string;
};

export class ApiError extends Error {
  status: number;
  code?: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

async function get<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase()}/api/v1${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, (body as { message?: string }).message ?? `API ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function storeReq<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase()}/api/v1${path}`, {
    credentials: "include",
    cache: "no-store",
    ...init,
    headers: {
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { message?: string }).message ?? `API ${res.status}`,
      (data as { code?: string }).code,
    );
  }
  return data as T;
}

export function mediaUrl(path: string) {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const relativePath = path.startsWith("/") ? path : `/${path}`;
  if (import.meta.env.DEV && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(PUBLIC_API_URL)) {
    return relativePath;
  }
  return `${PUBLIC_API_URL}${relativePath}`;
}

export type CatalogFacets = { max_price_vnd: number; sizes: Array<{ size: string; count: number }> };

export async function fetchProducts(
  params: Record<string, string | undefined> = {},
  init?: RequestInit,
) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const qs = q.toString();
  return get<{ items: ApiProduct[]; total: number; facets?: CatalogFacets }>(`/products${qs ? `?${qs}` : ""}`, init);
}

export async function fetchProduct(slug: string, init?: RequestInit) {
  return get<ApiProduct>(`/products/${slug}`, init);
}

export function fetchHighlyRatedBestSellers(limit: number) {
  return fetchProducts({ listing: "danh-gia-cao-ban-chay", limit: String(limit) });
}

export async function trackProductView(productId: string) {
  await storeReq<{ view_count: number }>(`/products/${encodeURIComponent(productId)}/view`, {
    method: "POST",
  });
}

export type StoreCollection = {
  id?: string;
  name: string;
  slug: string;
  category: string;
  cover_image_url: string | null;
  hero_image_url: string | null;
  gallery_images?: Array<{ url: string; layout: "half" | "wide" }>;
  sort_order?: number;
  is_featured: boolean;
  view_count?: number;
  items?: ApiProduct[];
};

export async function fetchCollections(params?: { sort?: string; limit?: number }) {
  const query = new URLSearchParams();
  if (params?.sort) query.set("sort", params.sort);
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString() ? `?${query.toString()}` : "";
  return get<{ items: StoreCollection[]; categories: string[] }>(`/collections${qs}`, {
    cache: "no-store",
  });
}

export async function fetchCollectionBySlug(slug: string) {
  return get<StoreCollection>(`/collections/${slug}`, { cache: "no-store" }).catch(() => null);
}

export async function trackCollectionView(slug: string) {
  await storeReq<{ view_count: number }>(`/collections/${encodeURIComponent(slug)}/view`, {
    method: "POST",
  });
}

export type PublicProductReview = StoreReview & {
  customer_name: string;
  verified: boolean;
  shop_reply?: string | null;
  replied_at?: string | null;
  photos?: string[];
  variant_info?: string | null;
  likes_count?: number;
};

export type FeaturedReview = {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  customer_name: string;
  product_name: string;
  product_slug: string;
  image_url: string | null;
  created_at: string;
};

export async function fetchFeaturedReviews() {
  return get<{
    summary: { count: number; average: number };
    items: FeaturedReview[];
  }>("/featured-reviews");
}

export async function fetchProductReviews(productId: string) {
  return get<{ summary: { count: number; average: number }; items: PublicProductReview[] }>(
    `/products/${productId}/reviews`,
  );
}

export async function submitProductReview(productId: string, data: {
  rating: number;
  customer_name: string;
  title?: string;
  comment: string;
  photos?: string[];
  variant_info?: string;
}) {
  const res = await fetch(`${apiBase()}/api/v1/products/${productId}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Không thể gửi đánh giá");
  }
  return res.json() as Promise<PublicProductReview>;
}

export async function likeProductReview(reviewId: string) {
  const res = await fetch(`${apiBase()}/api/v1/reviews/${reviewId}/like`, {
    method: "POST",
  });
  if (!res.ok) return null;
  return res.json() as Promise<{ id: string; likes_count: number }>;
}

export async function fetchCategories() {
  return get<{
    items: Array<{
      id: string;
      slug: string;
      name: string;
      description: string | null;
      image_url?: string | null;
      parent_id: string | null;
      additional_parent_ids?: string[];
    }>;
  }>("/categories");
}

export async function fetchFaqs() {
  return get<{ items: Array<{ id: string; group: string; question: string; answer: string }> }>(
    "/faqs",
  );
}

export type HomepageBanner = {
  id: string;
  placement: string;
  title: string | null;
  cta_label: string | null;
  target_url: string | null;
  sort_order?: number;
  desktop_image_url: string | null;
  mobile_image_url: string | null;
};

export async function fetchHomepage() {
  return get<{
    brand: Record<string, unknown>;
    blocks: Record<string, unknown>;
    banners?: HomepageBanner[];
  }>("/homepage", { cache: "no-store" });
}

export type StorefrontSettings = {
  brand: { name: string; tagline: string; supportEmail: string; supportPhone: string };
  payments: { codEnabled: boolean; bankEnabled: boolean };
  shipping: {
    freeShippingFromVnd: number;
    feeVnd: number;
    cityDeliveryDays: string;
    otherDeliveryDays: string;
  };
  returns: { returnWindowDays: number; refundWindow: string; conditions: string };
};

export function fetchStorefrontSettings() {
  return get<StorefrontSettings>("/storefront-settings", { cache: "no-store" });
}

export type ApiSizeChart = {
  id: string;
  name: string;
  unit: string;
  instructions: string | null;
  columns: string[];
  rows: Array<Record<string, string>>;
  measurements: Array<{
    size_code: string;
    size_label: string;
    measurement_code: string;
    min_value: number;
    max_value: number;
  }>;
};

export async function fetchDefaultSizeChart() {
  return get<ApiSizeChart>("/size-charts/default");
}

export async function fetchSizeChart(id: string) {
  return get<ApiSizeChart>(`/size-charts/${id}`);
}

export const storeApi = {
  register: (body: { full_name: string; email: string; phone?: string; password: string }) =>
    storeReq<{ ok: boolean }>("/store/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  requestRegisterOtp: (body: { full_name: string; email: string; phone: string; password: string }) =>
    storeReq<{
      ok: boolean;
      cooldown_seconds: number;
      delivery: "smtp" | "dev";
      dev_otp?: string;
    }>("/store/auth/register/request-otp", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  verifyRegisterOtp: (body: { email: string; code: string }) =>
    storeReq<{ ok: boolean; full_name?: string }>("/store/auth/register/verify-otp", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    storeReq<{ ok: boolean }>("/store/auth/login", { method: "POST", body: JSON.stringify(body) }),
  requestLoginOtp: (body: { email: string; password: string }) =>
    storeReq<{
      ok: boolean;
      cooldown_seconds: number;
      delivery: "smtp" | "dev";
      dev_otp?: string;
    }>("/store/auth/login/request-otp", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  verifyLoginOtp: (body: { email: string; code: string }) =>
    storeReq<{ ok: boolean }>("/store/auth/login/verify-otp", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  forgotPassword: (body: { email: string }) =>
    storeReq<{
      ok: boolean;
      cooldown_seconds: number;
      delivery: "smtp" | "dev";
      dev_otp?: string;
    }>("/store/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  verifyResetOtp: (body: { email: string; code: string }) =>
    storeReq<{ ok: boolean }>("/store/auth/verify-reset-otp", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resetPassword: (body: { email: string; code: string; new_password: string }) =>
    storeReq<{ ok: boolean }>("/store/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  logout: () => storeReq<{ ok: boolean }>("/store/auth/logout", { method: "POST" }),
  me: async (): Promise<StoreMe | null> => {
    try {
      const res = await storeReq<StoreMe | null>("/store/auth/me");
      return res ?? null;
    } catch {
      return null;
    }
  },
  patchMe: (body: { full_name?: string; phone?: string | null }) =>
    storeReq<StoreMe>("/store/auth/me", { method: "PATCH", body: JSON.stringify(body) }),
  wishlist: () => storeReq<{ items: Array<{ product_id: string }> }>("/me/wishlist"),
  addWishlist: (productId: string) =>
    storeReq<{ ok: boolean }>(`/me/wishlist/${productId}`, { method: "PUT" }),
  removeWishlist: (productId: string) =>
    storeReq<{ ok: boolean }>(`/me/wishlist/${productId}`, { method: "DELETE" }),
  orders: () => storeReq<{ items: StoreOrderSummary[] }>("/me/orders"),
  rewards: () => storeReq<StoreRewards>("/me/rewards", { cache: "no-store" }),
  getBirthday: () => storeReq<{ birthday: string | null }>("/me/rewards/birthday"),
  setBirthday: (birthday: string) =>
    storeReq<{ ok: boolean; birthday: string }>("/me/rewards/birthday", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ birthday }),
    }),
  claimReward: (action: string, points: number) =>
    storeReq<StoreRewards>("/me/rewards/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, points }),
    }),
  redeemRewards: (points: number) =>
    storeReq<{ ok: boolean; code: string; discount_vnd: number; notice?: string; rewards: StoreRewards }>("/me/rewards/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ points }),
    }),
  order: (id: string) => storeReq<StoreOrderDetail>(`/me/orders/${id}`),
  submitReview: (body: {
    order_item_id: string;
    rating: number;
    title?: string;
    comment: string;
  }) => storeReq<StoreReview>("/me/reviews", { method: "POST", body: JSON.stringify(body) }),
  cancelOrder: (id: string) =>
    storeReq<{ id: string; order_number: string; status: string }>(`/me/orders/${id}/cancel`, {
      method: "POST",
    }),
  previewCoupon: (body: { code: string; subtotal_vnd: number }) =>
    storeReq<{ code: string; type: string; value: number; discount_vnd: number }>(
      "/store/coupons/preview",
      { method: "POST", body: JSON.stringify(body) },
    ),
  placeOrder: (body: {
    items: Array<{ variant_id: string; qty: number }>;
    shipping: {
      full_name: string;
      phone: string;
      email: string;
      address_line: string;
      city: string;
      district: string;
      note?: string;
    };
    payment_method: "cod" | "bank";
    note?: string;
    coupon_code?: string;
    rewards_points?: number;
  }) =>
    storeReq<{
      id: string;
      order_number: string;
      status: string;
      grand_total_vnd: number;
      payment_method: string;
      payment_status: string;
    }>("/me/orders", { method: "POST", body: JSON.stringify(body) }),
  createTryOn: async (formData: FormData): Promise<{ id: string; status: string }> => {
    const res = await fetch(`${apiBase()}/api/v1/store/try-ons`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(
        res.status,
        (data as { message?: string }).message ?? `API ${res.status}`,
        (data as { code?: string }).code,
      );
    }
    return data as { id: string; status: string };
  },
  getTryOn: (id: string): Promise<StoreTryOnJob> => storeReq<StoreTryOnJob>(`/store/try-ons/${id}`),
  listTryOns: (): Promise<{ items: StoreTryOnHistoryItem[] }> =>
    storeReq<{ items: StoreTryOnHistoryItem[] }>("/store/try-ons"),
  deleteTryOn: (id: string): Promise<{ ok: boolean }> =>
    storeReq<{ ok: boolean }>(`/store/try-ons/${id}`, { method: "DELETE" }),
};

export type StoreTryOnHistoryItem = {
  id: string;
  status: string;
  created_at: string;
  completed_at?: string | null;
  product: {
    id: string;
    name: string;
    slug: string;
    price_vnd: number;
    price?: number;
    compare_at_price_vnd?: number | null;
    image_url?: string | null;
    imageUrl?: string | null;
  };
  variant: {
    id: string;
    sku: string;
    size?: string | null;
  };
  result_url?: string | null;
  resultUrl?: string | null;
  resultImageUrl?: string | null;
  user_image_url?: string | null;
  userImageUrl?: string | null;
  userPhotoUrl?: string | null;
};

export type StoreTryOnJob = {
  id: string;
  status:
    | "CREATED"
    | "QUEUED"
    | "CLASSIFYING_USER"
    | "USER_CLASSIFIED"
    | "PREPARING_GARMENT"
    | "SUBMITTING"
    | "PROCESSING"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED"
    | "EXPIRED";
  visibility_flag?: string | null;
  result?: { url: string } | null;
  user_image?: { url: string } | null;
  error_code?: string | null;
  error_message?: string | null;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
};

export type OrderPaymentStatus = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string;
  grand_total_vnd: number;
  paid_at?: string | null;
  is_paid: boolean;
};

export async function checkPaymentStatus(orderIdOrNumber: string): Promise<OrderPaymentStatus> {
  const url = `${apiBase()}/api/v1/payments/order-status/${encodeURIComponent(orderIdOrNumber)}?_t=${Date.now()}`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { message?: string }).message ?? `API ${res.status}`);
  }
  return res.json() as Promise<OrderPaymentStatus>;
}

export function fetchBankInfo() {
  return get<BankInfo>("/payments/bank-info");
}

export { PUBLIC_API_URL as API_URL };
