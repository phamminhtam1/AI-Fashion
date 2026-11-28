import { API_URL, clearAdminApiCache, req } from "./client";
import type {
  AdminBanner,
  AdminCollection,
  AdminProduct,
  BannerPlacement,
  Category,
  ColorRow,
  ProductMeta,
  SizeChart,
  SizeRow,
} from "./types";

export const catalogApi = {
  products: (params?: {
    status?: string;
    q?: string;
    category_id?: string;
    occasion_slug?: string;
    price_min?: number;
    price_max?: number;
    stock?: "in" | "out" | "low";
    sort_by?: string;
    page?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.q) q.set("q", params.q);
    if (params?.category_id) q.set("category_id", params.category_id);
    if (params?.occasion_slug) q.set("occasion_slug", params.occasion_slug);
    if (params?.price_min != null) q.set("price_min", String(params.price_min));
    if (params?.price_max != null) q.set("price_max", String(params.price_max));
    if (params?.stock) q.set("stock", params.stock);
    if (params?.sort_by) q.set("sort_by", params.sort_by);
    if (params?.page) q.set("page", String(params.page));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return req<{
      items: AdminProduct[];
      total: number;
      page: number;
      limit: number;
      status_counts: { all: number; published: number; draft: number; archived: number };
    }>(`/admin/products${qs ? `?${qs}` : ""}`);
  },
  /** Walk pages when a caller needs the full catalog (inventory matrix, overview). */
  productsAll: async () => {
    const items: AdminProduct[] = [];
    let page = 1;
    for (;;) {
      const res = await catalogApi.products({ page, limit: 100 });
      items.push(...res.items);
      if (items.length >= res.total || !res.items.length) break;
      page += 1;
    }
    return { items };
  },
  product: (id: string) => req<AdminProduct>(`/admin/products/${id}`),
  productMeta: () => req<ProductMeta>("/admin/products/meta"),
  createProduct: (body: Record<string, unknown>) =>
    req<AdminProduct>("/admin/products", { method: "POST", body: JSON.stringify(body) }),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    req<AdminProduct>(`/admin/products/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  publishProduct: (id: string) =>
    req<AdminProduct>(`/admin/products/${id}/publish`, { method: "POST" }),
  deleteProduct: (id: string, hard = false) =>
    req<{ id: string; archived?: boolean; deleted?: boolean }>(
      `/admin/products/${id}${hard ? "?hard=1" : ""}`,
      { method: "DELETE" },
    ),
  uploadProductMedia: async (
    id: string,
    file: File,
    opts: { colorwayId: string; isCover?: boolean } | boolean = true,
  ) => {
    const colorwayId = typeof opts === "boolean" ? "" : opts.colorwayId;
    const isCover = typeof opts === "boolean" ? opts : (opts.isCover ?? true);
    if (!colorwayId) throw new Error("Thiếu mã bộ màu");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("colorway_id", colorwayId);
    if (isCover) fd.append("is_cover", "true");
    const res = await fetch(`${API_URL}/api/v1/admin/products/${id}/media`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { message?: string }).message ?? `API ${res.status}`);
    clearAdminApiCache();
    return data as AdminProduct;
  },
  createColorway: (productId: string, body?: { size_ids?: string[] }) =>
    req<AdminProduct>(`/admin/products/${productId}/colorways`, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    }),
  deleteColorway: (productId: string, colorwayId: string) =>
    req<AdminProduct>(`/admin/products/${productId}/colorways/${colorwayId}`, { method: "DELETE" }),
  deleteProductMedia: (id: string, assetId: string) =>
    req<AdminProduct>(`/admin/products/${id}/media/${assetId}`, { method: "DELETE" }),
  uploadCategoryMedia: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_URL}/api/v1/admin/categories/upload`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { message?: string }).message ?? `API ${res.status}`);
    const result = data as { url: string; object_key: string };
    return { ...result, url: result.url.startsWith("/") ? `${API_URL}${result.url}` : result.url };
  },
  categories: (status?: string) =>
    req<{ items: Category[] }>(`/admin/categories${status ? `?status=${status}` : ""}`),
  categoryOptions: (status?: string) =>
    req<{ items: Category[] }>(`/admin/categories/options${status ? `?status=${status}` : ""}`),
  createCategory: (body: {
    name: string;
    slug?: string;
    description?: string | null;
    sort_order?: number;
    status?: "active" | "archived";
    parent_id?: string | null;
    linked_child_ids?: string[];
    image_url?: string | null;
  }) => req<Category>("/admin/categories", { method: "POST", body: JSON.stringify(body) }),
  updateCategory: (
    id: string,
    body: Partial<{
      name: string;
      slug: string;
      description: string | null;
      sort_order: number;
      status: "active" | "archived";
      parent_id: string | null;
      linked_child_ids: string[];
      image_url: string | null;
    }>,
  ) => req<Category>(`/admin/categories/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteCategory: (id: string, hard = false) =>
    req<{ id: string; deleted?: boolean; archived?: boolean; product_count?: number }>(
      `/admin/categories/${id}${hard ? "?hard=1" : ""}`,
      { method: "DELETE" },
    ),
  sizes: () => req<{ items: SizeRow[] }>("/admin/sizes"),
  createSize: (body: { code?: string; label: string; sort_order?: number }) =>
    req<SizeRow>("/admin/sizes", { method: "POST", body: JSON.stringify(body) }),
  updateSize: (id: string, body: Partial<{ code: string; label: string; sort_order: number }>) =>
    req<SizeRow>(`/admin/sizes/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteSize: (id: string) =>
    req<{ id: string; deleted: boolean }>(`/admin/sizes/${id}`, { method: "DELETE" }),
  colors: () => req<{ items: ColorRow[] }>("/admin/colors"),
  createColor: (body: { code?: string; name: string; hex?: string | null }) =>
    req<ColorRow>("/admin/colors", { method: "POST", body: JSON.stringify(body) }),
  updateColor: (id: string, body: Partial<{ code: string; name: string; hex: string | null }>) =>
    req<ColorRow>(`/admin/colors/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteColor: (id: string) =>
    req<{ id: string; deleted: boolean }>(`/admin/colors/${id}`, { method: "DELETE" }),
  sizeCharts: () => req<{ items: SizeChart[] }>("/admin/size-charts"),
  createSizeChart: (body: Record<string, unknown>) =>
    req<SizeChart>("/admin/size-charts", { method: "POST", body: JSON.stringify(body) }),
  updateSizeChart: (id: string, body: Record<string, unknown>) =>
    req<SizeChart>(`/admin/size-charts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteSizeChart: (id: string) =>
    req<{ id: string; deleted: boolean }>(`/admin/size-charts/${id}`, { method: "DELETE" }),
  collections: () => req<{ items: AdminCollection[]; categories: string[] }>("/admin/collections"),
  createCollection: (body: Partial<AdminCollection>) =>
    req<AdminCollection>("/admin/collections", { method: "POST", body: JSON.stringify(body) }),
  updateCollection: (id: string, body: Partial<AdminCollection>) =>
    req<AdminCollection>(`/admin/collections/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  archiveCollection: (id: string) =>
    req<{ id: string; success: boolean }>(`/admin/collections/${id}`, { method: "DELETE" }),
  reorderCollections: (items: Array<{ id: string; sort_order: number }>) =>
    req<{ success: boolean; count: number }>("/admin/collections/reorder", {
      method: "POST",
      body: JSON.stringify({ items }),
    }),
  uploadCollectionImage: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_URL}/api/v1/admin/collections/upload`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { message?: string }).message ?? `API ${res.status}`);
    const result = data as { url: string; object_key: string };
    return { ...result, url: result.url.startsWith("/") ? `${API_URL}${result.url}` : result.url };
  },
  banners: () => req<{ items: AdminBanner[]; placements: BannerPlacement[] }>("/admin/banners"),
  createBanner: (body: Record<string, unknown>) =>
    req<AdminBanner>("/admin/banners", { method: "POST", body: JSON.stringify(body) }),
  updateBanner: (id: string, body: Record<string, unknown>) =>
    req<AdminBanner>(`/admin/banners/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteBanner: (id: string) =>
    req<{ id: string; success: boolean }>(`/admin/banners/${id}`, { method: "DELETE" }),
  reorderBanners: (items: Array<{ id: string; sort_order: number }>) =>
    req<{ success: boolean; count: number }>("/admin/banners/reorder", {
      method: "POST",
      body: JSON.stringify({ items }),
    }),
  uploadBannerImage: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_URL}/api/v1/admin/banners/upload`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { message?: string }).message ?? `API ${res.status}`);
    const result = data as { asset_id: string; url: string; object_key: string };
    return { ...result, url: result.url.startsWith("/") ? `${API_URL}${result.url}` : result.url };
  },
};
