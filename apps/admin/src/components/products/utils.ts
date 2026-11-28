import { API_URL, type AdminProduct } from "@/lib/api";
import type { ColorwayItem, ProductSpecification } from "./types";

export function productImageUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function getSharedProductImages(product: AdminProduct | null): string[] {
  if (!product) return [];

  const media = product.media ?? [];
  const assignedImages = new Set([
    ...media.filter((item) => item.colorway_id).map((item) => productImageUrl(item.url)),
    ...(product.colorways ?? []).flatMap((colorway) =>
      [colorway.thumbnail, ...(colorway.images ?? [])].map(productImageUrl),
    ),
  ]);
  const gallery = media.length
    ? media.filter((item) => !item.colorway_id).map((item) => item.url)
    : (product.images ?? []);

  return [...new Set(gallery.map(productImageUrl))].filter(
    (url): url is string => Boolean(url) && !assignedImages.has(url),
  );
}

export function formatDateTime(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const dateStr = d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const timeStr = d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dateStr}, ${timeStr}`;
}

export function slugify(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function parseSpecsFromHtml(html?: string | null): ProductSpecification[] {
  if (!html) return [];
  const specs: ProductSpecification[] = [];
  const trRegex = /<tr[^>]*>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<\/tr>/gi;
  let match;
  while ((match = trRegex.exec(html)) !== null) {
    const rawLabel = (match[1] ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    const rawValue = (match[2] ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    if (rawLabel && rawValue) {
      specs.push({ label: rawLabel, value: rawValue });
    }
  }
  return specs;
}

export function getNextColorName(colorways: ColorwayItem[]): string {
  let maxNum = 0;
  for (const cw of colorways) {
    const match = cw.name.match(/Màu\s+(\d+)/i);
    if (match?.[1]) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `Màu ${maxNum + 1}`;
}
