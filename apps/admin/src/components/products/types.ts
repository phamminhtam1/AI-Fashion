import type { ProductMeta } from "@/lib/api";
import type { ProductCategoryNode as CategoryNode } from "@/components/CategoryTreePicker";

export type StockFilter = "" | "in" | "out" | "low";
export type StatusCounts = { all: number; published: number; draft: number; archived: number };

export type ProductFilterCategory = Pick<
  ProductMeta["categories"][number],
  "id" | "name" | "slug" | "parent_id" | "linked_child_ids"
> & {
  depth?: number;
  child_count?: number;
  is_leaf?: boolean;
};

export type ProductCategoryNode = CategoryNode<ProductFilterCategory>;

export type FormState = {
  name: string;
  slug: string;
  description: string;
  material: string;
  primary_category_id: string;
  collection_id: string;
  occasion_id: string;
  size_chart_id: string;
  status: "draft" | "published" | "archived";
  price_vnd: string;
  compare_at_price_vnd: string;
  cost_vnd: string;
  sku: string;
  brand: string;
};

export const emptyForm: FormState = {
  name: "",
  slug: "",
  description: "",
  material: "",
  primary_category_id: "",
  collection_id: "",
  occasion_id: "",
  size_chart_id: "",
  status: "draft",
  price_vnd: "",
  compare_at_price_vnd: "",
  cost_vnd: "",
  sku: "",
  brand: "ÉLANE",
};

export type ProductSpecification = {
  label: string;
  value: string;
};

export type ColorwayItem = {
  id: string;
  name: string;
  colorHex: string;
  images: string[];
};

export type ProductVariantItem = {
  id: string;
  color: string;
  colorHex: string;
  size: string;
  sku: string;
  stock: number;
  price: number;
  status: "in_stock" | "low_stock" | "out_of_stock";
  swatch?: string | undefined;
  colorwayId?: string | undefined;
};

export type ChannelItem = {
  name: string;
  status: "published" | "draft" | "scheduled";
  scheduledDate?: string | undefined;
};

export type RecentActivityItem = {
  id: string;
  title: string;
  actor: string;
  time: string;
  type: "published" | "updated" | "variant" | "images" | "synced";
};

export type ProductDetailData = {
  subtitle: string;
  keyFeatures: string[];
  brand: string;
  season: string;
  material: string;
  tags: string[];
  images: string[];
  colorways: ColorwayItem[];
  selectedColorwayId?: string | undefined;
  variants: ProductVariantItem[];
  channels: ChannelItem[];
  pageTitle: string;
  urlSlug: string;
  metaDescription: string;
  sku: string;
  categoryPath: string;
};

export const emptyDetailData: ProductDetailData = {
  subtitle: "",
  keyFeatures: [],
  brand: "ÉLANE",
  season: "Thu / Đông 2024",
  material: "",
  tags: [],
  images: [],
  colorways: [],
  selectedColorwayId: undefined,
  variants: [],
  channels: [
    { name: "Online Store", status: "draft" },
    { name: "Instagram Shop", status: "draft" },
    { name: "Marketplace", status: "draft" },
  ],
  pageTitle: "",
  urlSlug: "",
  metaDescription: "",
  sku: "",
  categoryPath: "",
};
