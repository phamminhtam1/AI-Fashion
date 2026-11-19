import { adminErrorMessage, adminLabel } from "@/lib/admin-language";
import { AdminPagination } from "@/components/AdminPagination";
import { AnimatedPanel } from "@/components/ui/AnimatedPanel";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import {
  Archive,
  ArrowLeft,
  ArrowUpDown,
  Bold,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Folder,
  Globe,
  Heart,
  Image as ImageIcon,
  Instagram,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  MoreHorizontal,
  Package,
  PackagePlus,
  PenLine,
  Pencil,
  Percent,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  TrendingDown,
  Underline,
  Upload,
  UploadCloud,
  User,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { resolveAdminPath } from "@/lib/routes";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductTableEditor } from "@/components/ProductTableEditor";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { adminApi, API_URL, type AdminProduct, type Overview, type ProductMeta } from "@/lib/api";
import { buildCategoryTree, getCategoryPath, type ProductCategoryNode as CategoryNode } from "@/components/CategoryTreePicker";
import { useConfirmDialog } from "@/components/ConfirmDialog";

type StockFilter = "" | "in" | "out" | "low";
type StatusCounts = { all: number; published: number; draft: number; archived: number };
type ProductFilterCategory = Pick<
  ProductMeta["categories"][number],
  "id" | "name" | "slug" | "parent_id" | "linked_child_ids"
> & {
  depth?: number;
  child_count?: number;
  is_leaf?: boolean;
};
type ProductCategoryNode = CategoryNode<ProductFilterCategory>;

function CategoryTreeSelect({
  value,
  onChange,
  categories,
  placeholder = "Chọn danh mục",
  className,
}: {
  value: string;
  onChange: (id: string, path: string) => void;
  categories: ProductFilterCategory[];
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    return new Set(categories.filter((c) => !c.is_leaf || (c.child_count ?? 0) > 0).map((c) => c.id));
  });

  useEffect(() => {
    if (categories.length > 0) {
      setExpandedIds(new Set(categories.filter((c) => !c.is_leaf || (c.child_count ?? 0) > 0).map((c) => c.id)));
    }
  }, [categories]);

  const tree = useMemo(() => buildCategoryTree(categories), [categories]);

  const selectedCategory = useMemo(() => {
    return categories.find((c) => c.id === value || c.slug === value);
  }, [value, categories]);

  const selectedPath = useMemo(() => {
    return getCategoryPath(value, categories);
  }, [value, categories]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    return categories.filter((c) => {
      const path = getCategoryPath(c.id, categories).toLowerCase();
      return path.includes(q) || c.name.toLowerCase().includes(q);
    });
  }, [search, categories]);

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedIds(new Set(categories.map((c) => c.id)));
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleSelect = (category: ProductFilterCategory) => {
    if (!category.is_leaf && (category.child_count ?? 0) > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(category.id);
        return next;
      });
      return;
    }
    const path = getCategoryPath(category.id, categories);
    onChange(category.id, path);
    setOpen(false);
    setSearch("");
  };

  const renderTreeNodes = (nodes: ProductCategoryNode[], depth = 0): ReactNode => {
    return (
      <ul className={cn("space-y-0.5", depth > 0 && "ml-3.5 border-l border-slate-200/90 pl-2 mt-0.5")}>
        {nodes.map(({ category, children }) => {
          const hasChildren = children.length > 0 || (!category.is_leaf && (category.child_count ?? 0) > 0);
          const isExpanded = expandedIds.has(category.id);
          const isSelected = value === category.id || value === category.slug;

          return (
            <li key={category.id}>
              {hasChildren ? (
                <div
                  onClick={(e) => toggleExpand(category.id, e)}
                  className="group flex items-center justify-between gap-1.5 rounded-xs px-2 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer select-none transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      aria-label={isExpanded ? "Thu gọn" : "Mở rộng"}
                      className="flex size-4 shrink-0 items-center justify-center rounded-xs text-slate-400 group-hover:text-slate-600 transition-colors"
                    >
                      <ChevronRight
                        className={cn("size-3.5 transition-transform duration-150", isExpanded && "rotate-90 text-slate-700")}
                      />
                    </button>
                    <Folder className="size-3.5 shrink-0 text-amber-600" />
                    <span className="truncate tracking-wide">{category.name}</span>
                  </div>
                  <span className="text-[11px] font-normal text-slate-400 shrink-0">
                    {children.length} mục con
                  </span>
                </div>
              ) : (
                <div
                  onClick={() => handleSelect(category)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xs px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer select-none",
                    isSelected
                      ? "bg-[#243B53] text-white shadow-2xs"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag className={cn("size-3 shrink-0", isSelected ? "text-white" : "text-slate-400")} />
                    <span className="truncate">{category.name}</span>
                  </div>
                  {isSelected && <Check className="size-3.5 shrink-0 text-white" />}
                </div>
              )}

              {hasChildren && isExpanded && children.length > 0 && (
                renderTreeNodes(children, depth + 1)
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 w-full items-center justify-between rounded-xs border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900 outline-none transition-colors hover:border-slate-300 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53] cursor-pointer text-left",
            className,
          )}
        >
          <span className="flex items-center gap-2 min-w-0 truncate">
            {selectedCategory ? (
              <>
                <Tag className="size-3.5 shrink-0 text-slate-500" />
                <span className="truncate">{selectedPath || selectedCategory.name}</span>
              </>
            ) : (
              <span className="font-normal text-slate-400">{placeholder}</span>
            )}
          </span>
          <ChevronDown className="size-3.5 text-slate-400 shrink-0 ml-1.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[320px] sm:w-[360px] p-2.5 rounded-xs border border-slate-200 bg-white shadow-xl z-50"
      >
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm danh mục..."
            className="h-8 rounded-xs pl-8 pr-7 text-xs font-semibold border-slate-200 focus:border-[#243B53]"
            autoFocus
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {!search && (
          <div className="flex items-center justify-between px-1 pb-1.5 mb-1.5 border-b border-slate-100 text-[11px] text-slate-500 font-medium">
            <span>Cây phân cấp danh mục</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAll}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Mở rộng
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={collapseAll}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Thu gọn
              </button>
            </div>
          </div>
        )}

        {searchResults ? (
          <div className="max-h-64 overflow-y-auto pr-1 space-y-0.5">
            {searchResults.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Không tìm thấy danh mục phù hợp
              </div>
            ) : (
              searchResults.map((cat) => {
                const path = getCategoryPath(cat.id, categories);
                const isSelected = value === cat.id || value === cat.slug;
                const isLeaf = cat.is_leaf ?? true;
                return (
                  <div
                    key={cat.id}
                    onClick={() => isLeaf && handleSelect(cat)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xs px-2 py-1.5 text-xs transition-colors select-none",
                      !isLeaf ? "opacity-60 cursor-not-allowed bg-slate-50 text-slate-500" : "cursor-pointer",
                      isLeaf && isSelected && "bg-[#243B53] text-white font-semibold",
                      isLeaf && !isSelected && "hover:bg-slate-100 text-slate-700",
                    )}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isLeaf ? (
                        <Tag className={cn("size-3 shrink-0", isSelected ? "text-white" : "text-slate-400")} />
                      ) : (
                        <Folder className="size-3.5 shrink-0 text-amber-600" />
                      )}
                      <span className="truncate">
                        {path}
                        {!isLeaf && " (Mục cha)"}
                      </span>
                    </div>
                    {isLeaf && isSelected && <Check className="size-3.5 shrink-0 text-white" />}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto pr-1">
            {tree.length > 0 ? (
              renderTreeNodes(tree)
            ) : (
              <div className="py-6 text-center text-xs text-slate-500">
                Chưa có danh mục nào
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function productImageUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function getSharedProductImages(product: AdminProduct | null): string[] {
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

function VariantPriceInput({
  value,
  label,
  onChange,
}: {
  value: number;
  label: string;
  onChange: (price: number) => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="relative">
      <Input
        type="text"
        inputMode="numeric"
        value={focused ? (value === 0 ? "" : String(value)) : value.toLocaleString("vi-VN")}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          const amount = event.currentTarget.value.trim().replace(/\s*(?:₫|đ|vn[đd])$/iu, "");
          if (!/^(?:\d*|\d{1,3}(?:[. \u00a0\u202f]\d{3})+)$/.test(amount)) return;

          const price = Number(amount.replace(/[. \u00a0\u202f]/g, ""));
          if (Number.isSafeInteger(price)) onChange(price);
        }}
        aria-label={label}
        className="rounded-md pr-7 text-right tabular-nums shadow-none"
        placeholder="0"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground"
      >
        ₫
      </span>
    </div>
  );
}

function formatDateTime(value?: string | null) {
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

type FormState = {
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

const emptyForm: FormState = {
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

type DraftColorway = {
  key: string;
  files: { file: File; preview: string }[];
  size_ids: string[];
};

function slugify(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export type ProductSpecification = {
  label: string;
  value: string;
};

export function parseSpecsFromHtml(html?: string | null): ProductSpecification[] {
  if (!html) return [];
  const specs: ProductSpecification[] = [];
  const trRegex = /<tr[^>]*>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<\/tr>/gi;
  let match;
  while ((match = trRegex.exec(html)) !== null) {
    const rawLabel = match[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    const rawValue = match[2].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    if (rawLabel && rawValue) {
      specs.push({ label: rawLabel, value: rawValue });
    }
  }
  return specs;
}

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
  swatch?: string;
  colorwayId?: string;
};

export type ChannelItem = {
  name: string;
  status: "published" | "draft" | "scheduled";
  scheduledDate?: string;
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
  selectedColorwayId?: string;
  variants: ProductVariantItem[];
  channels: ChannelItem[];
  pageTitle: string;
  urlSlug: string;
  metaDescription: string;
  sku: string;
  categoryPath: string;
};

const emptyDetailData: ProductDetailData = {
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

const COLORWAY_PRESETS = [
  { name: "Nâu vàng", hex: "#c19a6b", sku: "CAM" },
  { name: "Đen", hex: "#111111", sku: "BLK" },
  { name: "Xanh đậm", hex: "#1b2a4a", sku: "NVY" },
  { name: "Be", hex: "#e8d8c8", sku: "BGE" },
  { name: "Xám than", hex: "#4b5563", sku: "GRY" },
  { name: "Đỏ rượu", hex: "#800020", sku: "BUR" },
  { name: "Xanh ô liu", hex: "#556b2f", sku: "OLV" },
  { name: "Trắng ngà", hex: "#f5f5f0", sku: "WHT" },
];

const SAMPLE_IMAGE_SETS: Record<string, string[]> = {
  Camel: [
    "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1544441893-675973e31985?w=800&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80",
  ],
  Black: [
    "https://images.unsplash.com/photo-1548624313-039e222d730b?w=800&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&auto=format&fit=crop&q=80",
  ],
  Navy: [
    "https://images.unsplash.com/photo-1544441893-675973e31985?w=800&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=80",
  ],
  Beige: [
    "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&auto=format&fit=crop&q=80",
  ],
  Default: [
    "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1548624313-039e222d730b?w=800&auto=format&fit=crop&q=80",
  ],
};

const COLORWAY_PALETTE = [
  "#243B53", // Navy / Chàm
  "#D97706", // Hổ phách / Cam
  "#059669", // Xanh ngọc / Lục
  "#DC2626", // Đỏ đun
  "#7C3AED", // Tím violet
  "#0891B2", // Xanh cyan
  "#475569", // Xám than
  "#DB2777", // Hồng sen
];

function getNextColorName(colorways: ColorwayItem[]): string {
  let maxNum = 0;
  for (const cw of colorways) {
    const match = cw.name.match(/Màu\s+(\d+)/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `Màu ${maxNum + 1}`;
}

const DEFAULT_COLORWAYS: ColorwayItem[] = [
  {
    id: "cw-1",
    name: "Màu 1",
    colorHex: "#243B53",
    images: [
      "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1544441893-675973e31985?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    id: "cw-2",
    name: "Màu 2",
    colorHex: "#D97706",
    images: [
      "https://images.unsplash.com/photo-1548624313-039e222d730b?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&auto=format&fit=crop&q=80",
    ],
  },
];

const DEFAULT_KEY_FEATURES = [
  "Vải len pha cao cấp",
  "Phom dáng vừa vặn",
  "Lót toàn bộ, mang lại cảm giác thoải mái",
  "Dáng dài vừa",
];

const DEFAULT_IMAGES = [
  "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1544441893-675973e31985?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&auto=format&fit=crop&q=80",
];

const DEFAULT_VARIANTS: ProductVariantItem[] = [
  {
    id: "var-1",
    color: "Màu 1",
    colorHex: "#243B53",
    size: "S",
    sku: "EL-COAT-M1-S",
    stock: 42,
    price: 349,
    status: "in_stock",
    swatch: DEFAULT_COLORWAYS[0].images[0],
    colorwayId: "cw-1",
  },
  {
    id: "var-2",
    color: "Màu 1",
    colorHex: "#243B53",
    size: "M",
    sku: "EL-COAT-M1-M",
    stock: 38,
    price: 349,
    status: "in_stock",
    swatch: DEFAULT_COLORWAYS[0].images[0],
    colorwayId: "cw-1",
  },
  {
    id: "var-3",
    color: "Màu 2",
    colorHex: "#D97706",
    size: "S",
    sku: "EL-COAT-M2-S",
    stock: 28,
    price: 349,
    status: "in_stock",
    swatch: DEFAULT_COLORWAYS[1].images[0],
    colorwayId: "cw-2",
  },
  {
    id: "var-4",
    color: "Màu 2",
    colorHex: "#D97706",
    size: "M",
    sku: "EL-COAT-M2-M",
    stock: 22,
    price: 349,
    status: "low_stock",
    swatch: DEFAULT_COLORWAYS[1].images[0],
    colorwayId: "cw-2",
  },
];

const DEFAULT_CHANNELS: ChannelItem[] = [
  { name: "Online Store", status: "published" },
  { name: "Instagram Shop", status: "draft" },
  { name: "Marketplace", status: "scheduled", scheduledDate: "15/01/2025" },
];

const DEFAULT_ACTIVITIES: RecentActivityItem[] = [
  {
    id: "act-1",
    title: "Đã đăng trên cửa hàng trực tuyến",
    actor: "Rayan Anderson",
    time: "2 giờ trước",
    type: "published",
  },
  {
    id: "act-2",
    title: "Đã cập nhật mô tả",
    actor: "Sarah Chen",
    time: "5 giờ trước",
    type: "updated",
  },
  {
    id: "act-3",
    title: "Đã thêm biến thể (Đen / M)",
    actor: "Sarah Chen",
    time: "1 ngày trước",
    type: "variant",
  },
  {
    id: "act-4",
    title: "Đã cập nhật hình ảnh sản phẩm",
    actor: "Rayan Anderson",
    time: "2 ngày trước",
    type: "images",
  },
  {
    id: "act-5",
    title: "Đã đồng bộ tồn kho",
    actor: "Hệ thống",
    time: "3 ngày trước",
    type: "synced",
  },
];

// Reference demonstration items matching the design mockup when backend catalog is empty
const DEMO_PRODUCTS: AdminProduct[] = [
  {
    id: "demo-1",
    name: "Áo khoác len cổ điển",
    slug: "the-classic-wool-coat",
    description: "Áo khoác len pha với phom dáng cổ điển",
    material: "Áo khoác len pha với phom dáng cổ điển",
    status: "published",
    price_vnd: 349,
    sale_compare_vnd: null,
    cost_vnd: 120,
    is_new: true,
    best_seller: true,
    occasion: "Công sở",
    category: { slug: "outerwear", name: "Áo khoác" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-1",
        sku: "EL-COAT-001",
        price_vnd: 349,
        available: 48,
        on_hand: 48,
        reserved: 0,
        color: { code: "CAMEL", name: "Nâu vàng", hex: "#c19a6b" },
        size: { code: "M", label: "M" },
      },
    ],
    stock_total: 48,
  },
  {
    id: "demo-2",
    name: "Đầm lụa dáng lửng",
    slug: "silk-midi-dress",
    description: "Đầm lụa thanh lịch với thiết kế hở lưng",
    material: "Đầm lụa thanh lịch với thiết kế hở lưng",
    status: "published",
    price_vnd: 289,
    sale_compare_vnd: null,
    cost_vnd: 95,
    is_new: false,
    best_seller: true,
    occasion: "Dự tiệc",
    category: { slug: "dresses", name: "Váy / Đầm" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-2",
        sku: "EL-DRESS-002",
        price_vnd: 289,
        available: 12,
        on_hand: 12,
        reserved: 0,
        color: { code: "BLACK", name: "Noir", hex: "#111111" },
        size: { code: "S", label: "S" },
      },
    ],
    stock_total: 12,
  },
  {
    id: "demo-3",
    name: "Áo len dệt gân",
    slug: "ribbed-knit-sweater",
    description: "Áo len cashmere mềm mại",
    material: "Áo len cashmere mềm mại",
    status: "published",
    price_vnd: 149,
    sale_compare_vnd: null,
    cost_vnd: 45,
    is_new: false,
    best_seller: false,
    occasion: "Dạo phố",
    category: { slug: "knitwear", name: "Đồ len" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-3",
        sku: "EL-KNIT-003",
        price_vnd: 149,
        available: 76,
        on_hand: 76,
        reserved: 0,
        color: { code: "CREAM", name: "Kem", hex: "#fdfbf7" },
        size: { code: "M", label: "M" },
      },
    ],
    stock_total: 76,
  },
  {
    id: "demo-4",
    name: "Túi xách da dáng lớn",
    slug: "leather-tote-bag",
    description: "Túi xách da Ý thủ công",
    material: "Túi xách da Ý thủ công",
    status: "published",
    price_vnd: 320,
    sale_compare_vnd: null,
    cost_vnd: 110,
    is_new: true,
    best_seller: true,
    occasion: "Công sở",
    category: { slug: "bags", name: "Túi xách" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-4",
        sku: "EL-BAG-004",
        price_vnd: 320,
        available: 34,
        on_hand: 34,
        reserved: 0,
        color: { code: "BLACK", name: "Đen", hex: "#000000" },
        size: { code: "ONE_SIZE", label: "Một cỡ" },
      },
    ],
    stock_total: 34,
  },
  {
    id: "demo-5",
    name: "Giày thể thao trắng tối giản",
    slug: "minimal-white-sneakers",
    description: "Giày thể thao da cao cấp",
    material: "Giày thể thao da cao cấp",
    status: "published",
    price_vnd: 180,
    sale_compare_vnd: null,
    cost_vnd: 60,
    is_new: false,
    best_seller: false,
    occasion: "Thường ngày",
    category: { slug: "footwear", name: "Giày dép" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1560769629-975ec94e6a86?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-5",
        sku: "EL-SHOE-005",
        price_vnd: 180,
        available: 8,
        on_hand: 8,
        reserved: 0,
        color: { code: "WHITE", name: "Trắng", hex: "#ffffff" },
        size: { code: "38", label: "38" },
      },
    ],
    stock_total: 8,
  },
  {
    id: "demo-6",
    name: "Kính mát đặc trưng",
    slug: "signature-sunglasses",
    description: "Chống tia UV, gọng acetate",
    material: "Chống tia UV, gọng acetate",
    status: "published",
    price_vnd: 129,
    sale_compare_vnd: null,
    cost_vnd: 40,
    is_new: false,
    best_seller: false,
    occasion: "Phụ kiện",
    category: { slug: "accessories", name: "Phụ kiện" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-6",
        sku: "EL-ACC-006",
        price_vnd: 129,
        available: 52,
        on_hand: 52,
        reserved: 0,
        color: { code: "TORTOISE", name: "Đồi mồi", hex: "#3e2723" },
        size: { code: "ONE_SIZE", label: "Một cỡ" },
      },
    ],
    stock_total: 52,
  },
  {
    id: "demo-7",
    name: "Quần ống rộng thanh lịch",
    slug: "tailored-wide-leg-pants",
    description: "Quần cạp cao với phom dáng thanh lịch",
    material: "Quần cạp cao với phom dáng thanh lịch",
    status: "published",
    price_vnd: 199,
    sale_compare_vnd: null,
    cost_vnd: 70,
    is_new: false,
    best_seller: false,
    occasion: "Công sở",
    category: { slug: "bottoms", name: "Quần / Chân váy" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-7",
        sku: "EL-PANT-007",
        price_vnd: 199,
        available: 0,
        on_hand: 0,
        reserved: 0,
        color: { code: "BEIGE", name: "Be", hex: "#d7ccc8" },
        size: { code: "M", label: "M" },
      },
    ],
    stock_total: 0,
  },
  {
    id: "demo-8",
    name: "Áo khoác công sở thanh lịch",
    slug: "the-power-blazer",
    description: "Áo khoác công sở đứng phom từ len cao cấp",
    material: "Áo khoác công sở đứng phom từ len cao cấp",
    status: "published",
    price_vnd: 299,
    sale_compare_vnd: null,
    cost_vnd: 100,
    is_new: true,
    best_seller: true,
    occasion: "Công sở",
    category: { slug: "outerwear", name: "Áo khoác" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1548624313-039e222d730b?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-8",
        sku: "EL-BLAZ-008",
        price_vnd: 299,
        available: 28,
        on_hand: 28,
        reserved: 0,
        color: { code: "BLACK", name: "Đen", hex: "#000000" },
        size: { code: "L", label: "L" },
      },
    ],
    stock_total: 28,
  },
  {
    id: "demo-9",
    name: "Khuyên tai tròn mạ vàng",
    slug: "gold-hoop-earrings",
    description: "Khuyên tai tròn mạ vàng 18K",
    material: "Khuyên tai tròn mạ vàng 18K",
    status: "published",
    price_vnd: 89,
    sale_compare_vnd: null,
    cost_vnd: 25,
    is_new: false,
    best_seller: false,
    occasion: "Phụ kiện",
    category: { slug: "accessories", name: "Phụ kiện" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1630019852942-f89202989a59?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-9",
        sku: "EL-ACC-009",
        price_vnd: 89,
        available: 95,
        on_hand: 95,
        reserved: 0,
        color: { code: "GOLD", name: "Vàng", hex: "#ffd700" },
        size: { code: "ONE_SIZE", label: "Một cỡ" },
      },
    ],
    stock_total: 95,
  },
  {
    id: "demo-10",
    name: "Đầm hai dây satin",
    slug: "satin-slip-dress",
    description: "Đầm satin mềm rủ với dây vai mảnh",
    material: "Đầm satin mềm rủ với dây vai mảnh",
    status: "published",
    price_vnd: 259,
    sale_compare_vnd: null,
    cost_vnd: 85,
    is_new: false,
    best_seller: false,
    occasion: "Dự tiệc",
    category: { slug: "dresses", name: "Váy / Đầm" },
    size_chart: null,
    images: [
      "https://images.unsplash.com/photo-1568252542512-9fe8fe9c87bb?w=300&auto=format&fit=crop&q=80",
    ],
    variants: [
      {
        id: "v-10",
        sku: "EL-DRESS-010",
        price_vnd: 259,
        available: 15,
        on_hand: 15,
        reserved: 0,
        color: { code: "BLACK", name: "Đen", hex: "#000000" },
        size: { code: "S", label: "S" },
      },
    ],
    stock_total: 15,
  },
];

export function ProductsManager({
  permissions = [],
  onNavigate,
}: {
  permissions?: string[];
  onNavigate?: (section: string, opts?: { productId?: string; productName?: string }) => void;
} = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const route = resolveAdminPath(location.pathname);
  const hasPermission = (permission: string) =>
    permissions.includes("*") || permissions.includes(permission);
  const canWrite = hasPermission("product.write");
  const canPublish = hasPermission("product.publish");
  const canDelete = hasPermission("product.delete");
  const canReadInventory = hasPermission("inventory.read");

  const [items, setItems] = useState<AdminProduct[]>([]);
  const [meta, setMeta] = useState<ProductMeta | null>(null);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryId, setCategoryId] = useState("");
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Set<string>>(new Set());
  const [occasionId, setOccasionId] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [stock, setStock] = useState<StockFilter>("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [priceMinDraft, setPriceMinDraft] = useState("");
  const [priceMaxDraft, setPriceMaxDraft] = useState("");
  const [stockDraft, setStockDraft] = useState<StockFilter>("");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [statusCounts, setStatusCounts] = useState<StatusCounts>({
    all: 0,
    published: 0,
    draft: 0,
    archived: 0,
  });
  const [salesOverview, setSalesOverview] = useState<Pick<Overview, "top_products" | "top_wishlisted_products" | "wishlist_total" | "category_performance" | "period_items_sold" | "period_revenue_vnd" | "previous_period_items_sold" | "previous_period_revenue_vnd" | "items_sold_by_day"> | null>(null);
  const [salesPeriod, setSalesPeriod] = useState<"7" | "30" | "90" | "all">("7");
  const [salesMetric, setSalesMetric] = useState<"sold" | "revenue_vnd" | "favorites">("sold");
  const [availableCollections, setAvailableCollections] = useState<
    Array<{ id: string; name: string; slug: string; category?: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<"list" | "detail" | "form">("list");
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const pendingFilesRef = useRef<Map<string, { file: File; colorwayId: string }>>(new Map());
  const fetchingProductRef = useRef<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const viewRef = useRef(view);
  viewRef.current = view;
  const [uploading, setUploading] = useState(false);
  const [draftColorways, setDraftColorways] = useState<DraftColorway[]>([
    { key: "d0", files: [], size_ids: [] },
  ]);
  const [activeDraftKey, setActiveDraftKey] = useState("d0");
  const [activeColorwayId, setActiveColorwayId] = useState<string | null>(null);
  const [colorwaySizes, setColorwaySizes] = useState<Record<string, string[]>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [stockDetail, setStockDetail] = useState<AdminProduct | null>(null);
  const { confirm, dialog: confirmDialog } = useConfirmDialog();

  // State for Product Detail & Edit View
  const [detailData, setDetailData] = useState<ProductDetailData>({
    subtitle: "Áo khoác len cổ điển mang vẻ thanh lịch hiện đại.",
    keyFeatures: DEFAULT_KEY_FEATURES,
    brand: "ÉLANE",
    season: "Thu / Đông 2024",
    material: "70% len, 30% polyester",
    tags: ["len", "áo khoác", "mùa đông", "tối giản"],
    images: DEFAULT_COLORWAYS[0].images,
    colorways: DEFAULT_COLORWAYS,
    selectedColorwayId: DEFAULT_COLORWAYS[0].id,
    variants: DEFAULT_VARIANTS,
    channels: DEFAULT_CHANNELS,
    pageTitle: "Áo khoác len cổ điển | ÉLANE",
    urlSlug: "elane.com/products/the-classic-wool-coat",
    metaDescription:
      "Áo khoác len pha cao cấp với phom dáng vừa vặn và lớp lót toàn bộ. Thiết kế thanh lịch hiện đại, phù hợp cho mùa thu đông.",
    sku: "EL-COAT-001",
    categoryPath: "Áo khoác > Áo khoác dài",
  });
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [mediaFit, setMediaFit] = useState<"contain" | "cover">("contain");
  const [salesTimeframe, setSalesTimeframe] = useState("30 ngày qua");
  const [editProductModalOpen, setEditProductModalOpen] = useState(false);
  const [editOverviewModalOpen, setEditOverviewModalOpen] = useState(false);
  const [editSummaryModalOpen, setEditSummaryModalOpen] = useState(false);
  const [addVariantModalOpen, setAddVariantModalOpen] = useState(false);
  const [manageChannelsModalOpen, setManageChannelsModalOpen] = useState(false);
  const [viewAllActivityOpen, setViewAllActivityOpen] = useState(false);
  const [addTagPopoverOpen, setAddTagPopoverOpen] = useState(false);
  const [newTagInput, setNewTagInput] = useState("");
  const [selectedVariantIds, setSelectedVariantIds] = useState<Set<string>>(new Set());
  const [channelOnline, setChannelOnline] = useState(true);
  const [channelInstagram, setChannelInstagram] = useState(true);
  const [channelMarketplace, setChannelMarketplace] = useState(false);
  const [stockInModalOpen, setStockInModalOpen] = useState(false);
  const [stockInTarget, setStockInTarget] = useState<ProductVariantItem | null>(null);
  const [stockInQty, setStockInQty] = useState<number | string>(50);
  const [stockInNote, setStockInNote] = useState("Nhập kho bổ sung");
  const [newColorwayForm, setNewColorwayForm] = useState({
    name: "",
    colorHex: "#111111",
    images: [] as string[],
    newImageUrl: "",
    selectedSizes: [] as string[],
    skuPrefix: "",
    pricePerSize: 0,
  });

  const handleOpenAddVariant = () => {
    const defaultPrefix = form.slug
      ? `EL-${form.slug.slice(0, 4).toUpperCase()}`
      : detailData.sku
        ? detailData.sku
        : "EL-PROD";
    // Đồng bộ: kế thừa ảnh đã có trên trang nếu bộ màu chưa có ảnh
    const initialImages =
      detailData.images && detailData.images.length > 0 ? [...detailData.images] : [];
    setNewColorwayForm({
      name: "",
      colorHex: "#111111",
      images: initialImages,
      newImageUrl: "",
      selectedSizes: [],
      skuPrefix: defaultPrefix,
      pricePerSize: Number(form.price_vnd) || 0,
    });
    setAddVariantModalOpen(true);
  };

  const metaRef = useRef<ProductMeta | null>(null);

  useEffect(() => {
    let cancelled = false;
    const range = salesPeriod === "all" ? undefined : (() => {
      const to = new Date();
      const from = new Date(to);
      from.setDate(from.getDate() - Number(salesPeriod) + 1);
      const toDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return { from: toDate(from), to: toDate(to) };
    })();
    adminApi.overview(range)
      .then((overview) => {
        if (!cancelled) setSalesOverview(overview);
      })
      .catch(() => {
        if (!cancelled) setSalesOverview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [salesPeriod]);

  // Fetch static metadata (categories, sizes, colors, occasions, collections) once on mount.
  useEffect(() => {
    let cancelled = false;
    adminApi
      .productMeta()
      .catch(() => null)
      .then((m) => {
        if (cancelled) return;
        if (m) {
          metaRef.current = m;
          setMeta(m);
          if (m.collections?.length) {
            setAvailableCollections(m.collections);
          }
        }
      });
    adminApi
      .collections()
      .then((res) => {
        if (!cancelled && res?.items) {
          setAvailableCollections(
            res.items.map((c) => ({
              id: c.id,
              name: c.name,
              slug: c.slug,
              category: c.category,
            })),
          );
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch products strictly by pagination & query filters
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const params: {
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
      } = { page, limit };
      if (query.trim()) params.q = query.trim();
      if (
        statusFilter !== "all" &&
        statusFilter !== "low_stock" &&
        statusFilter !== "out_of_stock"
      ) {
        params.status = statusFilter;
      }
      if (categoryId) params.category_id = categoryId;
      if (occasionId) {
        const slug = (metaRef.current || meta)?.occasions.find((o) => o.id === occasionId)?.slug;
        if (slug) params.occasion_slug = slug;
      }
      if (priceMin.trim()) params.price_min = Number(priceMin);
      if (priceMax.trim()) params.price_max = Number(priceMax);
      if (stock) params.stock = stock;
      if (sortBy) params.sort_by = sortBy;

      const prods = await adminApi.products(params).catch(() => null);

      if (prods) {
        setItems(prods.items);
        setTotal(prods.total);
        setStatusCounts(prods.status_counts);
      } else {
        setLoadError(true);
        setItems([]);
        setTotal(0);
        setStatusCounts({ all: 0, published: 0, draft: 0, archived: 0 });
      }
    } catch {
      setLoadError(true);
      setItems([]);
      setTotal(0);
      setStatusCounts({ all: 0, published: 0, draft: 0, archived: 0 });
    } finally {
      setLoading(false);
    }
  }, [page, limit, query, statusFilter, categoryId, occasionId, priceMin, priceMax, stock, sortBy]);

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => setQuery(queryInput.trim()), 300);
    return () => clearTimeout(t);
  }, [queryInput]);

  // Handle filter changes and pagination without double-fetching
  const prevFiltersRef = useRef({
    statusFilter,
    query,
    categoryId,
    occasionId,
    priceMin,
    priceMax,
    stock,
    limit,
    sortBy,
  });

  useEffect(() => {
    const prev = prevFiltersRef.current;
    const filterChanged =
      prev.statusFilter !== statusFilter ||
      prev.query !== query ||
      prev.categoryId !== categoryId ||
      prev.occasionId !== occasionId ||
      prev.priceMin !== priceMin ||
      prev.priceMax !== priceMax ||
      prev.stock !== stock ||
      prev.limit !== limit ||
      prev.sortBy !== sortBy;

    prevFiltersRef.current = {
      statusFilter,
      query,
      categoryId,
      occasionId,
      priceMin,
      priceMax,
      stock,
      limit,
      sortBy,
    };

    if (filterChanged && page !== 1) {
      setPage(1);
      setSelected(new Set());
      return; // Re-runs cleanly with page = 1
    }

    if (filterChanged) {
      setSelected(new Set());
    }

    void load();
  }, [
    page,
    limit,
    query,
    statusFilter,
    categoryId,
    occasionId,
    priceMin,
    priceMax,
    stock,
    sortBy,
    load,
  ]);

  const allFilteredSelected = items.length > 0 && items.every((p) => selected.has(p.id));
  const someFilteredSelected = items.some((p) => selected.has(p.id));
  const selectedCount = items.filter((p) => selected.has(p.id)).length;

  const toggleAllFiltered = () => {
    if (allFilteredSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(items.map((p) => p.id)));
    }
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filterCategories = useMemo<ProductFilterCategory[]>(() => {
    const fromMeta = meta?.categories ?? [];
    if (fromMeta.length > 0) return fromMeta;
    return [
      { id: "outerwear", name: "Áo khoác", slug: "outerwear", is_leaf: true },
      { id: "dresses", name: "Váy / Đầm", slug: "dresses", is_leaf: true },
      { id: "knitwear", name: "Đồ len", slug: "knitwear", is_leaf: true },
      { id: "bags", name: "Túi xách", slug: "bags", is_leaf: true },
      { id: "footwear", name: "Giày dép", slug: "footwear", is_leaf: true },
      { id: "accessories", name: "Phụ kiện", slug: "accessories", is_leaf: true },
      { id: "bottoms", name: "Quần / Chân váy", slug: "bottoms", is_leaf: true },
    ];
  }, [meta]);

  const categoryTree = useMemo(() => buildCategoryTree(filterCategories, true), [filterCategories]);

  useEffect(() => {
    setExpandedCategoryIds(new Set(categoryTree.map((node) => node.category.id)));
  }, [categoryTree]);

  const renderCategoryTree = (nodes: ProductCategoryNode[], ancestors: string[] = []): ReactNode => (
    <ul className="space-y-1 text-sm">
      {nodes.map(({ category, children }) => {
        if (ancestors.includes(category.id)) return null;
        const path = [...ancestors, category.id];
        const branchKey = path.join("/");
        const isExpanded = expandedCategoryIds.has(branchKey);
        const isSelected = categoryId === category.id || categoryId === category.slug;
        return (
          <li key={category.id}>
            <div className="flex items-center gap-1">
              {children.length ? (
                <button
                  type="button"
                  aria-label={`${isExpanded ? "Thu gọn" : "Mở rộng"} ${category.name}`}
                  aria-expanded={isExpanded}
                  onClick={() => {
                    setExpandedCategoryIds((current) => {
                      const next = new Set(current);
                      if (next.has(branchKey)) next.delete(branchKey);
                      else next.add(branchKey);
                      return next;
                    });
                  }}
                  className="flex size-8 shrink-0 items-center justify-center rounded-xs text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]/40"
                >
                  <ChevronRight
                    className={cn(
                      "size-4 transition-transform duration-300 ease-in-out",
                      isExpanded && "rotate-90",
                    )}
                  />
                </button>
              ) : (
                <span
                  className="flex size-8 shrink-0 items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="size-4" />
                </span>
              )}
              <button
                type="button"
                aria-pressed={isSelected}
                title={category.name}
                onClick={() => {
                  setCategoryId(category.id);
                  setPage(1);
                  setCategoryPickerOpen(false);
                }}
                className={cn(
                  "min-w-0 h-8 flex-1 truncate rounded-xs px-2 text-left text-sm transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53]/40",
                  isSelected ? "bg-slate-100 font-medium text-slate-900" : "text-slate-700",
                )}
              >
                {category.name}
              </button>
            </div>
            {children.length > 0 && (
              <div
                className={cn(
                  "grid transition-[grid-template-rows] duration-200",
                  isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                )}
              >
                <div className="min-h-0 overflow-hidden">
                  <div inert={!isExpanded}>
                    <div className="ml-4 border-l border-slate-200 pl-2 pt-1">
                      {isExpanded && renderCategoryTree(children, path)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  const activeCategoryLabel = useMemo(() => {
    if (!categoryId) return "Danh mục";
    const found = filterCategories.find((c) => c.id === categoryId || c.slug === categoryId);
    return found ? found.name : "Danh mục";
  }, [categoryId, filterCategories]);

  const itemsSoldTrend = useMemo(() => {
    const source = salesOverview?.items_sold_by_day ?? [];
    if (salesPeriod === "all") {
      const byMonth = new Map<string, { label: string; sold: number }>();
      for (const item of source) {
        const month = item.date.slice(0, 7);
        const value = byMonth.get(month) ?? {
          label: new Date(`${month}-01T00:00:00`).toLocaleDateString("vi-VN", { month: "short", year: "2-digit" }),
          sold: 0,
        };
        value.sold += item.sold;
        byMonth.set(month, value);
      }
      return [...byMonth.values()];
    }
    const dayCount = Number(salesPeriod);
    const byDay = new Map(source.map((item) => [item.date, item]));
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - dayCount + 1);
    return Array.from({ length: dayCount }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      return {
        label: day.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }),
        sold: Number(byDay.get(date)?.sold ?? 0),
      };
    });
  }, [salesOverview?.items_sold_by_day, salesPeriod]);

  const collectionsList = useMemo(() => {
    if (availableCollections.length > 0) return availableCollections;
    if (meta?.collections?.length) return meta.collections;
    return [];
  }, [availableCollections, meta?.collections]);

  const moreFilterCount = (priceMin || priceMax ? 1 : 0) + (stock ? 1 : 0);
  const priceRangeInvalid =
    Boolean(priceMinDraft && priceMaxDraft) && Number(priceMinDraft) > Number(priceMaxDraft);

  function resetAdvancedFilters() {
    setPriceMinDraft("");
    setPriceMaxDraft("");
    setStockDraft("");
    setPriceMin("");
    setPriceMax("");
    setStock("");
  }

  function applyAdvancedFilters() {
    if (priceRangeInvalid) return;
    setPriceMin(priceMinDraft);
    setPriceMax(priceMaxDraft);
    setStock(stockDraft);
    setFiltersOpen(false);
  }

  function clearAllFilters() {
    setCategoryId("");
    setStatusFilter("all");
    setOccasionId("");
    setPriceMin("");
    setPriceMax("");
    setStock("");
    setPriceMinDraft("");
    setPriceMaxDraft("");
    setStockDraft("");
    setSortBy("newest");
    setQueryInput("");
  }

  function openCreateInternal() {
    pendingFilesRef.current.clear();
    setEditing(null);
    setActiveColorwayId(null);
    setColorwaySizes({});
    setDraftColorways([{ key: "d0", files: [], size_ids: [] }]);
    const initialLeaf = filterCategories.find((c) => c.is_leaf) || filterCategories[0];
    const initialCatId = initialLeaf?.id ?? "";
    const initialPath = getCategoryPath(initialCatId, filterCategories);
    setForm({
      ...emptyForm,
      primary_category_id: initialCatId,
      collection_id: "",
    });

    const initCwId = "cw-1";
    const initCw: ColorwayItem = {
      id: initCwId,
      name: "Màu 1",
      colorHex: COLORWAY_PALETTE[0],
      images: [],
    };
    const defaultSizes = ["S", "M", "L"];
    const initVariants: ProductVariantItem[] = defaultSizes.map((sz, idx) => ({
      id: `var-${Date.now()}-${idx}`,
      color: "Màu 1",
      colorHex: COLORWAY_PALETTE[0],
      size: sz,
      sku: `EL-PROD-M1-${sz}`,
      stock: 0,
      price: 0,
      status: "out_of_stock",
      swatch: "",
      colorwayId: initCwId,
    }));

    setDetailData({
      ...emptyDetailData,
      categoryPath: initialPath || initialLeaf?.name || "",
      season: "Không theo bộ sưu tập",
      colorways: [initCw],
      selectedColorwayId: initCwId,
      variants: initVariants,
      images: [],
    });
    setActiveMediaIndex(0);
    setSelectedVariantIds(new Set());
    setView("form");
  }

  function populateProductData(p: AdminProduct) {
    pendingFilesRef.current.clear();
    setEditing(p);
    setActiveColorwayId(null);
    setColorwaySizes({});
    const collName = p.collection_name
      ? `${p.collection_name}${p.collection?.category ? ` — ${p.collection.category}` : ""}`
      : "Không theo bộ sưu tập";
    const primarySku = p.variants?.[0]?.sku || (p.id ? `EL-${p.id.slice(0, 6).toUpperCase()}` : "");
    const initialCatId =
      p.primary_category_id ??
      filterCategories.find((category) => category.slug === p.category?.slug)?.id ??
      filterCategories.find((c) => c.is_leaf)?.id ??
      filterCategories[0]?.id ??
      "";
    const initialPath = getCategoryPath(initialCatId, filterCategories);
    setForm({
      name: p.name,
      slug: p.slug,
      description: p.description ?? "",
      material: p.material ?? "",
      primary_category_id: initialCatId,
      collection_id: p.collection_id ?? "",
      occasion_id: p.occasion_id ?? "",
      size_chart_id: p.size_chart?.id ?? "",
      status: (p.status as FormState["status"]) || "published",
      price_vnd: p.price_vnd != null && p.price_vnd > 0 ? String(p.price_vnd) : "",
      compare_at_price_vnd:
        p.sale_compare_vnd != null && p.sale_compare_vnd > 0 ? String(p.sale_compare_vnd) : "",
      cost_vnd:
        p.cost_vnd != null && p.cost_vnd > 0
          ? String(p.cost_vnd)
          : p.price_vnd && p.price_vnd > 0
            ? String(Math.round(p.price_vnd * 0.3))
            : "",
      sku: primarySku,
      brand: "ÉLANE",
    });

    // Collect all media across images, colorways, and media assets
    const pImages = (p.images || [])
      .map((img) => productImageUrl(img) || img)
      .filter(Boolean) as string[];
    const mediaUrls = (p.media || [])
      .map((m) => productImageUrl(m.url) || m.url)
      .filter(Boolean) as string[];
    const cwUrls = (p.colorways || [])
      .flatMap((cw) => [cw.thumbnail, ...(cw.images || [])])
      .map((img) => (img ? productImageUrl(img) || img : null))
      .filter(Boolean) as string[];
    const allImages = Array.from(new Set([...pImages, ...mediaUrls, ...cwUrls])).filter(Boolean);
    const imgList = allImages.length > 0 ? allImages : DEFAULT_IMAGES;

    // Colorway image lookup: colorway_id -> primary image url
    const colorwayImageMap = new Map<string, string>();
    if (p.colorways) {
      for (const cw of p.colorways) {
        const thumb = cw.thumbnail || cw.images?.[0];
        if (thumb) {
          colorwayImageMap.set(cw.id, productImageUrl(thumb) || thumb);
        }
      }
    }
    if (p.media) {
      const sortedMedia = [...p.media].sort((a, b) => Number(b.is_cover) - Number(a.is_cover));
      for (const m of sortedMedia) {
        if (m.colorway_id && !colorwayImageMap.has(m.colorway_id) && m.url) {
          colorwayImageMap.set(m.colorway_id, productImageUrl(m.url) || m.url);
        }
      }
    }

    const vars: ProductVariantItem[] =
      p.variants && p.variants.length > 0
        ? p.variants.map((v, idx) => {
          const rawImg =
            v.image_url ||
            (v.colorway_id ? colorwayImageMap.get(v.colorway_id) : null) ||
            imgList[0];
          const swatch = rawImg ? productImageUrl(rawImg) || rawImg : imgList[0];

          const stockVal = Number(v.available ?? v.on_hand ?? 0);
          return {
            id: v.id || `var-${idx}`,
            color: v.color?.name || `Màu ${idx + 1}`,
            colorHex: v.color?.hex || (idx % 2 === 0 ? "#c19a6b" : "#111111"),
            size: v.size?.label || (idx % 2 === 0 ? "S" : "M"),
            sku: v.sku || `EL-COAT-00${idx + 1}`,
            stock: stockVal,
            price: Number(v.price_vnd) || Number(p.price_vnd) || 0,
            status: (stockVal >= 25
              ? "in_stock"
              : stockVal > 0
                ? "low_stock"
                : "out_of_stock") as "in_stock" | "low_stock" | "out_of_stock",
            swatch,
            colorwayId: v.colorway_id,
          };
        })
        : DEFAULT_VARIANTS;

    // Construct colorways list with their respective image sets
    let colorwaysList: ColorwayItem[] = [];
    if (p.colorways && p.colorways.length > 0) {
      colorwaysList = p.colorways.map((cw, idx) => {
        const matchingVars = (p.variants || []).filter((v) => v.colorway_id === cw.id);
        const name =
          matchingVars[0]?.color?.name || matchingVars[0]?.color_name || `Màu ${idx + 1}`;
        const hex = matchingVars[0]?.color?.hex || (idx % 2 === 0 ? "#c19a6b" : "#111111");
        const cwImgs = [
          cw.thumbnail,
          ...(cw.images || []),
          ...(p.media?.filter((m) => m.colorway_id === cw.id).map((m) => m.url) || []),
        ]
          .map((img) => (img ? productImageUrl(img) || img : null))
          .filter(Boolean) as string[];
        const uniqueImgs = Array.from(new Set(cwImgs));
        return {
          id: cw.id,
          name,
          colorHex: hex,
          images: uniqueImgs,
        };
      });
    }

    if (colorwaysList.length === 0) {
      const uniqueColors = Array.from(
        new Set((p.variants || []).map((v) => v.color?.name || v.color_name).filter(Boolean)),
      );
      if (uniqueColors.length > 0) {
        colorwaysList = uniqueColors.map((cName, idx) => {
          const matchingVar = (p.variants || []).find(
            (v) => (v.color?.name || v.color_name) === cName,
          );
          const hex = matchingVar?.color?.hex || (idx % 2 === 0 ? "#c19a6b" : "#111111");
          return {
            id: `cw-${slugify(cName!)}-${idx}`,
            name: cName!,
            colorHex: hex,
            images:
              imgList.length > idx * 2
                ? imgList.slice(idx * 2, idx * 2 + 2)
                : DEFAULT_COLORWAYS[idx % DEFAULT_COLORWAYS.length].images,
          };
        });
      } else {
        colorwaysList = DEFAULT_COLORWAYS;
      }
    }

    const catName = p.category?.name || "Áo khoác";
    setDetailData({
      subtitle: p.material || "Áo khoác len cổ điển mang vẻ thanh lịch hiện đại.",
      keyFeatures: DEFAULT_KEY_FEATURES,
      brand: "ÉLANE",
      season: collName,
      material: p.material || "70% len, 30% polyester",
      tags: ["len", "áo khoác", "mùa đông", "tối giản"],
      images: imgList,
      colorways: colorwaysList,
      selectedColorwayId: colorwaysList[0]?.id,
      variants: vars,
      channels: [
        { name: "Online Store", status: p.status === "published" ? "published" : "draft" },
        { name: "Instagram Shop", status: "draft" },
        { name: "Marketplace", status: "scheduled", scheduledDate: "15/01/2025" },
      ],
      pageTitle: `${p.name} | ÉLANE`,
      urlSlug: `elane.com/products/${p.slug || slugify(p.name)}`,
      metaDescription:
        (p.description ? p.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "") ||
        "Áo khoác len pha cao cấp với phom dáng vừa vặn và lớp lót toàn bộ. Thiết kế thanh lịch hiện đại, phù hợp cho mùa thu đông.",
      sku: primarySku,
      categoryPath: initialPath || catName || "Danh mục",
    });
    setActiveMediaIndex(0);
  }

  function openDetailInternal(p: AdminProduct) {
    populateProductData(p);
    setView("detail");
  }

  function openDetail(p: AdminProduct) {
    openDetailInternal(p);
    navigate({ to: `/sanpham/chitiet/${p.id}` as unknown as "/" });
  }

  function openEditInternal(p: AdminProduct) {
    populateProductData(p);
    setView("form");
  }

  function openEdit(p: AdminProduct) {
    openEditInternal(p);
    navigate({ to: `/sanpham/sua/${p.id}` as unknown as "/" });
  }

  function backToListInternal() {
    setView("list");
    setEditing(null);
    setForm(emptyForm);
  }

  function openCreate() {
    openCreateInternal();
    navigate({ to: "/sanpham/themsanpham" as unknown as "/" });
  }

  function backToList() {
    backToListInternal();
    navigate({ to: "/sanpham" as unknown as "/" });
  }

  // URL route sync
  useEffect(() => {
    if (route.tabId !== "products") return;

    if ((route.action === "create" || route.action === "edit") && !canWrite) {
      navigate({ to: "/sanpham" as unknown as "/" });
      return;
    }

    if (route.action === "create") {
      fetchingProductRef.current = null;
      if (viewRef.current !== "form" || editingRef.current !== null) {
        openCreateInternal();
      }
      return;
    }

    if (
      route.action === "edit" ||
      route.action === "detail" ||
      (route.subParam && route.subParam !== "themsanpham")
    ) {
      const param = route.subParam;
      if (!param) return;
      const targetView = route.action === "edit" ? "form" : "detail";

      const currentEditing = editingRef.current;
      const isAlreadyTarget =
        currentEditing &&
        (currentEditing.id === param ||
          currentEditing.slug.toLowerCase() === param.toLowerCase()) &&
        viewRef.current === targetView;

      if (isAlreadyTarget) return;

      // Check if product is already in editing state
      if (
        currentEditing &&
        (currentEditing.id === param || currentEditing.slug.toLowerCase() === param.toLowerCase())
      ) {
        fetchingProductRef.current = null;
        if (targetView === "form") {
          openEditInternal(currentEditing);
        } else {
          openDetailInternal(currentEditing);
        }
        return;
      }

      // Check if product is already in items list
      const match = itemsRef.current.find(
        (p) => p.id === param || p.slug.toLowerCase() === param.toLowerCase(),
      );
      if (match) {
        fetchingProductRef.current = null;
        if (targetView === "form") {
          openEditInternal(match);
        } else {
          openDetailInternal(match);
        }
        return;
      }

      // If already fetching this exact target, don't duplicate
      if (fetchingProductRef.current === `${targetView}:${param}`) {
        return;
      }
      fetchingProductRef.current = `${targetView}:${param}`;

      let active = true;
      adminApi
        .product(param)
        .then((product) => {
          fetchingProductRef.current = null;
          if (!active) return;
          if (targetView === "form") {
            openEditInternal(product);
          } else {
            openDetailInternal(product);
          }
        })
        .catch(() => {
          fetchingProductRef.current = null;
          if (!active) return;
          toast.error("Không tìm thấy thông tin sản phẩm");
          navigate({ to: "/sanpham" as unknown as "/" });
        });

      return () => {
        active = false;
        if (fetchingProductRef.current === `${targetView}:${param}`) {
          fetchingProductRef.current = null;
        }
      };
    }

    fetchingProductRef.current = null;
    if (viewRef.current !== "list") {
      backToListInternal();
    }
  }, [canWrite, route.tabId, route.action, route.subParam, navigate]);

  async function save(
    customStatus?: "published" | "draft" | "archived",
    andReturnToList: boolean = false,
  ) {
    if (!canWrite) {
      toast.error("Bạn không có quyền tạo hoặc chỉnh sửa sản phẩm");
      return;
    }
    if (!form.name.trim()) {
      toast.error("Vui lòng nhập tên sản phẩm");
      return;
    }
    setSaving(true);
    const targetStatus = customStatus || form.status;
    try {
      const price = form.price_vnd ? Number(form.price_vnd) : 0;
      const compareAt = form.compare_at_price_vnd ? Number(form.compare_at_price_vnd) : null;
      const cost = form.cost_vnd ? Number(form.cost_vnd) : null;
      const colId = form.collection_id || null;
      const skuVal = (form.sku || detailData.sku || "").trim();
      const selectedCol = collectionsList.find((c) => c.id === colId);

      // Resolve size IDs from active variants and meta
      const activeSizeLabels = Array.from(
        new Set((detailData.variants || []).map((v) => v.size).filter(Boolean)),
      );
      const availableSizes = meta?.sizes || [];
      const resolvedSizeIds = activeSizeLabels
        .map((lbl) => {
          const norm = lbl.trim().toUpperCase();
          const found = availableSizes.find(
            (s) =>
              s.code.toUpperCase() === norm ||
              s.label.toUpperCase() === norm ||
              (norm === "MỘT CỠ" && (s.code === "ONE_SIZE" || s.label.toLowerCase().includes("free"))),
          );
          return found?.id;
        })
        .filter((id): id is string => Boolean(id));

      let targetProduct: AdminProduct;

      if (editing) {
        const originalVariants = new Map(editing.variants.map((variant) => [variant.id, variant]));
        const variantPrices = detailData.variants.flatMap((variant) => {
          const original = originalVariants.get(variant.id);
          return original && variant.price !== original.price_vnd
            ? [{ variant_id: variant.id, price_vnd: variant.price }]
            : [];
        });
        const originalSizes = new Set(editing.variants.map((variant) => variant.size_id).filter(Boolean));
        const sizesChanged = resolvedSizeIds.length !== originalSizes.size ||
          resolvedSizeIds.some((id) => !originalSizes.has(id));
        const originalCost = editing.cost_vnd || (editing.price_vnd > 0 ? Math.round(editing.price_vnd * 0.3) : null);
        const updated = await adminApi.updateProduct(editing.id, {
          name: form.name.trim(),
          slug: form.slug.trim() || undefined,
          description: form.description,
          material: form.material.trim() || null,
          primary_category_id: form.primary_category_id,
          collection_id: colId,
          size_ids: sizesChanged && resolvedSizeIds.length > 0 ? resolvedSizeIds : undefined,
          status: targetStatus,
          price_vnd: price === editing.price_vnd ? undefined : price,
          compare_at_price_vnd: compareAt === editing.sale_compare_vnd ? undefined : compareAt,
          cost_vnd: cost === originalCost ? undefined : cost,
          sku: skuVal && skuVal !== editing.variants[0]?.sku ? skuVal : undefined,
          variant_prices: variantPrices.length ? variantPrices : undefined,
        });
        targetProduct = updated;
      } else {
        const created = await adminApi.createProduct({
          name: form.name.trim(),
          slug: form.slug.trim() || slugify(form.name),
          description: form.description,
          material: form.material.trim() || undefined,
          primary_category_id: form.primary_category_id,
          collection_id: colId,
          size_ids: resolvedSizeIds,
          status: targetStatus,
          price_vnd: price,
          compare_at_price_vnd: compareAt,
          cost_vnd: cost,
          sku: skuVal || undefined,
        });
        targetProduct = created;
      }

      // Map frontend colorways to backend colorways
      const cwMap = new Map<string, string>(); // feCw.id -> dbCw.id
      let currentDbColorways = targetProduct.colorways || [];
      const frontendCws = detailData.colorways || [];

      for (let i = 0; i < frontendCws.length; i++) {
        const feCw = frontendCws[i];
        if (currentDbColorways[i]) {
          cwMap.set(feCw.id, currentDbColorways[i].id);
        } else {
          try {
            const res = await adminApi.createColorway(targetProduct.id, {
              size_ids: resolvedSizeIds,
            });
            if (res.colorways && res.colorways.length > i) {
              currentDbColorways = res.colorways;
              cwMap.set(feCw.id, currentDbColorways[i].id);
            }
          } catch (cwErr) {
            console.error("Failed to create colorway", feCw.name, cwErr);
          }
        }
      }

      // If editing, delete any colorways that were removed in the UI
      if (editing && editing.colorways) {
        const keptDbIds = new Set(cwMap.values());
        for (const oldCw of editing.colorways) {
          if (!keptDbIds.has(oldCw.id)) {
            try {
              await adminApi.deleteColorway(targetProduct.id, oldCw.id);
            } catch (delErr) {
              console.warn("Failed to delete removed colorway", oldCw.id, delErr);
            }
          }
        }
      }

      // Upload all pending images
      let hasSetCover = false;
      for (let cIdx = 0; cIdx < frontendCws.length; cIdx++) {
        const feCw = frontendCws[cIdx];
        const dbCwId = cwMap.get(feCw.id) || currentDbColorways[cIdx]?.id;
        if (!dbCwId) continue;

        for (let imgIdx = 0; imgIdx < feCw.images.length; imgIdx++) {
          const imgUrl = feCw.images[imgIdx];
          const pending = pendingFilesRef.current.get(imgUrl);
          if (pending) {
            const isCover = !hasSetCover;
            try {
              await adminApi.uploadProductMedia(targetProduct.id, pending.file, {
                colorwayId: dbCwId,
                isCover,
              });
              if (isCover) hasSetCover = true;
            } catch (uploadErr) {
              console.error("Upload image failed:", uploadErr);
              toast.error(
                `Tải ảnh thất bại: ${uploadErr instanceof Error ? uploadErr.message : "Lỗi server"}`,
              );
            }
            pendingFilesRef.current.delete(imgUrl);
            try {
              URL.revokeObjectURL(imgUrl);
            } catch { }
          }
        }
      }

      // Upload any leftover pending files not in feCw.images
      if (pendingFilesRef.current.size > 0) {
        const defaultDbCwId = currentDbColorways[0]?.id;
        for (const [url, item] of Array.from(pendingFilesRef.current.entries())) {
          const targetDbCwId = cwMap.get(item.colorwayId) || defaultDbCwId;
          if (targetDbCwId) {
            const isCover = !hasSetCover;
            try {
              await adminApi.uploadProductMedia(targetProduct.id, item.file, {
                colorwayId: targetDbCwId,
                isCover,
              });
              if (isCover) hasSetCover = true;
            } catch (uploadErr) {
              console.error("Upload leftover image failed:", uploadErr);
            }
          }
          pendingFilesRef.current.delete(url);
          try {
            URL.revokeObjectURL(url);
          } catch { }
        }
      }

      // Fetch refreshed product with all media assets and populated images
      let finalProduct = targetProduct;
      try {
        const refreshed = await adminApi.product(targetProduct.id);
        if (refreshed) {
          finalProduct = refreshed;
        }
      } catch (refErr) {
        console.warn("Failed to fetch refreshed product", refErr);
      }

      if (editing) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === targetProduct.id ? { ...item, ...finalProduct } : item,
          ),
        );
        setEditing(finalProduct);
        toast.success("Cập nhật sản phẩm thành công!");
      } else {
        setItems((prev) => [
          {
            ...finalProduct,
            collection_id: colId,
            collection_name: selectedCol?.name ?? null,
            collection: selectedCol ?? null,
          },
          ...prev,
        ]);
        setTotal((prev) => prev + 1);
        toast.success("Thêm sản phẩm thành công!");
      }

      if (andReturnToList) {
        backToList();
      }
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Thao tác thất bại");
    } finally {
      setSaving(false);
    }
  }

  function duplicateProduct() {
    if (!canWrite) {
      toast.error("Bạn không có quyền tạo sản phẩm");
      return;
    }
    const clonedName = `${form.name || "Áo khoác len cổ điển"} (Bản sao)`;
    const price = form.price_vnd ? Number(form.price_vnd) : 0;
    const newProd: AdminProduct = {
      id: `demo-${Date.now()}`,
      name: clonedName,
      slug: slugify(clonedName),
      description: form.description,
      material: form.material,
      status: "draft",
      price_vnd: price,
      sale_compare_vnd: form.compare_at_price_vnd ? Number(form.compare_at_price_vnd) : null,
      cost_vnd: form.cost_vnd ? Number(form.cost_vnd) : null,
      is_new: true,
      best_seller: false,
      occasion: "Thường ngày",
      category: editing?.category || { slug: "outerwear", name: "Áo khoác" },
      size_chart: null,
      images: detailData.images,
      variants: detailData.variants.map((v, i) => ({
        id: `v-dup-${Date.now()}-${i}`,
        sku: `${v.sku}-COPY`,
        price_vnd: v.price,
        available: v.stock,
        on_hand: v.stock,
        reserved: 0,
        color: { code: v.color.toUpperCase(), name: v.color, hex: v.colorHex },
        size: { code: v.size, label: v.size },
      })),
      stock_total: detailData.variants.reduce((a, b) => a + b.stock, 0),
    };
    setItems((prev) => [newProd, ...prev]);
    setTotal((t) => t + 1);
    toast.success("Đã nhân bản sản phẩm thành bản nháp!");
    openEdit(newProd);
  }

  async function remove(p: AdminProduct) {
    if (!canDelete) {
      toast.error("Bạn không có quyền xóa sản phẩm");
      return;
    }
    const ok = await confirm({
      title: "Xóa sản phẩm?",
      description: `Bạn có chắc chắn muốn xóa "${p.name}"? Thao tác này không thể hoàn tác.`,
      confirmLabel: "Xóa sản phẩm",
      destructive: true,
    });
    if (!ok) return;
    try {
      await adminApi.deleteProduct(p.id, true).catch(() => { });
      setItems((prev) => prev.filter((item) => item.id !== p.id));
      setTotal((t) => Math.max(0, t - 1));
      toast.success("Đã xóa sản phẩm");
    } catch {
      toast.error("Không thể xóa sản phẩm");
    }
  }

  async function updateStatus(p: AdminProduct, newStatus: FormState["status"]) {
    if (newStatus === "published" && !canPublish) {
      toast.error("Bạn không có quyền đăng bán sản phẩm");
      return;
    }
    if (newStatus !== "published" && !canWrite) {
      toast.error("Bạn không có quyền cập nhật sản phẩm");
      return;
    }
    try {
      if (newStatus === "published") {
        await adminApi.publishProduct(p.id);
      } else {
        await adminApi.updateProduct(p.id, { status: newStatus });
      }
      await load();
      toast.success(`Đã chuyển trạng thái sang: ${adminLabel(newStatus)}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? adminErrorMessage(error) : "Cập nhật trạng thái thất bại",
      );
    }
  }

  // Export products to CSV
  function exportCSV() {
    const headers = ["ID", "Tên", "SKU", "Danh mục", "Tồn kho", "Giá bán", "Trạng thái", "Mô tả"];
    const rows = items.map((p) => {
      const sku = p.variants?.[0]?.sku ?? `EL-${p.id.slice(0, 6).toUpperCase()}`;
      const cat = p.category?.name ?? "Chung";
      const stockTotal = p.stock_total ?? 0;
      const price = `${Number(p.price_vnd).toLocaleString("vi-VN")} ₫`;
      return [
        `"${p.id}"`,
        `"${p.name.replace(/"/g, '""')}"`,
        `"${sku}"`,
        `"${cat}"`,
        stockTotal,
        `"${price}"`,
        `"${p.status}"`,
        `"${(p.description || "").replace(/"/g, '""')}"`,
      ];
    });
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `elane_products_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Đã xuất danh sách sản phẩm thành công!");
  }

  // Bulk actions
  async function bulkPublish() {
    if (!canPublish) {
      toast.error("Bạn không có quyền đăng bán sản phẩm");
      return;
    }
    setBulkBusy(true);
    try {
      for (const id of selected) {
        await adminApi.publishProduct(id).catch(() => { });
      }
      setItems((prev) =>
        prev.map((item) => (selected.has(item.id) ? { ...item, status: "published" } : item)),
      );
      toast.success(`Đã xuất bản ${selected.size} sản phẩm`);
      setSelected(new Set());
    } finally {
      setBulkBusy(false);
    }
  }

  async function bulkDraft() {
    if (!canWrite) {
      toast.error("Bạn không có quyền cập nhật sản phẩm");
      return;
    }
    const ids = Array.from(selected);
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => adminApi.updateProduct(id, { status: "draft" })),
      );
      const succeeded = results.filter((result) => result.status === "fulfilled").length;
      await load();
      setSelected(new Set());
      if (succeeded === ids.length) {
        toast.success(`Đã chuyển ${succeeded} sản phẩm sang bản nháp`);
      } else {
        toast.error(
          `Đã chuyển ${succeeded}/${ids.length} sản phẩm. Một số sản phẩm chưa cập nhật được.`,
        );
      }
    } finally {
      setBulkBusy(false);
    }
  }

  async function bulkArchive() {
    if (!canWrite) {
      toast.error("Bạn không có quyền lưu trữ sản phẩm");
      return;
    }
    setBulkBusy(true);
    try {
      for (const id of selected) {
        await adminApi.deleteProduct(id, false).catch(() => { });
      }
      setItems((prev) =>
        prev.map((item) => (selected.has(item.id) ? { ...item, status: "archived" } : item)),
      );
      toast.success(`Đã ẩn ${selected.size} sản phẩm`);
      setSelected(new Set());
    } finally {
      setBulkBusy(false);
    }
  }

  async function bulkDestroy() {
    if (!canDelete) {
      toast.error("Bạn không có quyền xóa sản phẩm");
      return;
    }
    const ok = await confirm({
      title: `Xóa ${selected.size} sản phẩm?`,
      description: "Thao tác này sẽ xóa vĩnh viễn các sản phẩm đã chọn.",
      confirmLabel: "Xóa tất cả",
      destructive: true,
    });
    if (!ok) return;
    setBulkBusy(true);
    try {
      for (const id of selected) {
        await adminApi.deleteProduct(id, true).catch(() => { });
      }
      setItems((prev) => prev.filter((item) => !selected.has(item.id)));
      setTotal((t) => Math.max(0, t - selected.size));
      toast.success(`Đã xóa ${selected.size} sản phẩm`);
      setSelected(new Set());
    } finally {
      setBulkBusy(false);
    }
  }

  // Format price helper
  const formatPrice = (val: number) => {
    return `${Number(val).toLocaleString("vi-VN")} ₫`;
  };

  const getDetailGallery = (colorwayId: string | null) => {
    const colorway = detailData.colorways.find((c) => c.id === colorwayId);
    return [...new Set([...(colorway?.images ?? []), ...detailData.images])];
  };
  const detailGallery = view === "detail" ? getDetailGallery(activeColorwayId) : [];
  const previewImage = detailGallery[activeMediaIndex] ?? detailGallery[0];
  const coverImage = editing?.images[0];
  const coverPreview = coverImage ? productImageUrl(coverImage) || coverImage : detailData.images[0];

  const handleSelectColorway = (colorwayId: string) => {
    const cw = detailData.colorways.find((c) => c.id === colorwayId);
    if (cw) {
      if (view === "detail") setActiveColorwayId(colorwayId);
      setDetailData((d) => ({
        ...d,
        selectedColorwayId: colorwayId,
      }));
      setActiveMediaIndex(0);
    }
  };

  const handleSelectVariantRow = (v: ProductVariantItem) => {
    const matchedCw = detailData.colorways.find(
      (cw) => cw.id === v.colorwayId || cw.name.toLowerCase() === v.color.toLowerCase(),
    );
    if (matchedCw) {
      const images = view === "detail" ? getDetailGallery(matchedCw.id) : matchedCw.images;
      if (view === "detail") setActiveColorwayId(matchedCw.id);
      setDetailData((prev) => ({
        ...prev,
        selectedColorwayId: matchedCw.id,
      }));
      setActiveMediaIndex(v.swatch ? Math.max(0, images.indexOf(v.swatch)) : 0);
    } else if (v.swatch) {
      const images = view === "detail" ? detailGallery : detailData.images;
      const idx = images.indexOf(v.swatch);
      if (idx >= 0) {
        setActiveMediaIndex(idx);
      } else {
        if (view === "detail") setActiveColorwayId(null);
        setDetailData((prev) => ({ ...prev, images: [v.swatch!, ...prev.images] }));
        setActiveMediaIndex(0);
      }
    }
  };

  const handleAddColorwayAndVariants = () => {
    if (!newColorwayForm.name.trim()) {
      toast.error("Vui lòng nhập tên bộ màu");
      return;
    }
    if (newColorwayForm.selectedSizes.length === 0) {
      toast.error("Vui lòng chọn ít nhất một kích cỡ cho bộ màu");
      return;
    }

    const imgs = newColorwayForm.images.length > 0 ? newColorwayForm.images : [DEFAULT_IMAGES[0]];

    const newCwId = `cw-${slugify(newColorwayForm.name)}-${Date.now()}`;
    const newCw: ColorwayItem = {
      id: newCwId,
      name: newColorwayForm.name.trim(),
      colorHex: newColorwayForm.colorHex,
      images: imgs,
    };

    const newVars: ProductVariantItem[] = newColorwayForm.selectedSizes.map((sz) => ({
      id: `var-${Date.now()}-${sz}`,
      color: newColorwayForm.name.trim(),
      colorHex: newColorwayForm.colorHex,
      size: sz === "ONE_SIZE" ? "Một cỡ" : sz,
      sku: `${newColorwayForm.skuPrefix.trim() || "EL-PROD"}-${sz}`,
      stock: 0,
      price: Number(newColorwayForm.pricePerSize) || Number(form.price_vnd) || 0,
      status: "out_of_stock",
      swatch: imgs[0],
      colorwayId: newCwId,
    }));

    setDetailData((prev) => ({
      ...prev,
      colorways: [...(prev.colorways || []), newCw],
      variants: [...prev.variants, ...newVars],
      selectedColorwayId: newCwId,
      images: imgs,
    }));

    setActiveMediaIndex(0);
    setAddVariantModalOpen(false);
    toast.success(
      `Đã thêm bộ màu "${newColorwayForm.name}" với ${newVars.length} biến thể (tồn kho: 0) và ${imgs.length} ảnh!`,
    );
  };

  const handleOpenStockIn = (v: ProductVariantItem) => {
    setStockInTarget(v);
    setStockInQty(50);
    setStockInNote("Nhập kho bổ sung");
    setStockInModalOpen(true);
  };

  const handleConfirmStockIn = () => {
    if (!stockInTarget) return;
    const qty = Math.max(1, Number(stockInQty) || 0);
    const newStock = stockInTarget.stock + qty;
    const newStatus: ProductVariantItem["status"] =
      newStock === 0 ? "out_of_stock" : newStock < 25 ? "low_stock" : "in_stock";

    setDetailData((prev) => ({
      ...prev,
      variants: prev.variants.map((v) =>
        v.id === stockInTarget.id ? { ...v, stock: newStock, status: newStatus } : v,
      ),
    }));

    if (editing) {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id === editing.id) {
            return {
              ...item,
              stock_total: (item.stock_total ?? 0) + qty,
              variants: item.variants?.map((v) =>
                v.id === stockInTarget.id || v.sku === stockInTarget.sku
                  ? { ...v, available: (v.available ?? 0) + qty, on_hand: (v.on_hand ?? 0) + qty }
                  : v,
              ),
            };
          }
          return item;
        }),
      );
    }

    toast.success(
      `Nhập kho thành công: +${qty} sản phẩm cho ${stockInTarget.color} - Kích cỡ ${stockInTarget.size}. Tồn kho mới: ${newStock}`,
    );
    setStockInModalOpen(false);
    setStockInTarget(null);
  };

  const handleDeleteVariant = (varId: string) => {
    setDetailData((d) => ({ ...d, variants: d.variants.filter((v) => v.id !== varId) }));
    toast.success("Đã xóa biến thể!");
  };

  const toggleAllVariants = () => {
    if (selectedVariantIds.size === detailData.variants.length) {
      setSelectedVariantIds(new Set());
    } else {
      setSelectedVariantIds(new Set(detailData.variants.map((v) => v.id)));
    }
  };

  const toggleVariant = (id: string) => {
    setSelectedVariantIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddTag = () => {
    if (!newTagInput.trim()) return;
    const t = newTagInput.trim().toLowerCase();
    if (!detailData.tags.includes(t)) {
      setDetailData((d) => ({ ...d, tags: [...d.tags, t] }));
    }
    setNewTagInput("");
    setAddTagPopoverOpen(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setDetailData((d) => ({ ...d, tags: d.tags.filter((t) => t !== tagToRemove) }));
  };

  // Shared Add Colorway & Variants Modal JSX
  const renderAddColorwayModal = () => (
    <Dialog open={addVariantModalOpen} onOpenChange={setAddVariantModalOpen}>
      <DialogContent className="max-h-[92vh] w-[95vw] md:w-[80vw] lg:w-[67vw] max-w-6xl overflow-y-auto rounded-xs bg-white p-6 sm:p-7 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-slate-950 flex items-center gap-2 admin-section-title">
            <span>Thêm bộ màu & biến thể</span>
          </DialogTitle>
          <p className="text-sm font-medium text-slate-500">
            Mỗi bộ màu sở hữu một bộ ảnh riêng biệt và các kích cỡ tương ứng.
          </p>
        </DialogHeader>

        <div className="mt-4 space-y-4 text-sm">
          {/* 1. Thông tin bộ màu */}
          <div className="rounded-xs border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-900 text-sm">1. Thông tin bộ màu</label>
              <span className="text-sm font-medium text-slate-500">Chọn gợi ý hoặc nhập tên</span>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {COLORWAY_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    const prefix = form.slug
                      ? `EL-${form.slug.slice(0, 4).toUpperCase()}-${preset.sku}`
                      : detailData.sku
                        ? `${detailData.sku}-${preset.sku}`
                        : `EL-${preset.sku}`;
                    setNewColorwayForm((f) => ({
                      ...f,
                      name: preset.name,
                      colorHex: preset.hex,
                      skuPrefix: prefix,
                    }));
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xs border px-2.5 py-1 text-sm transition-colors cursor-pointer",
                    newColorwayForm.name === preset.name
                      ? "border-[#243B53] bg-[#EAF0F6] text-[#243B53] font-semibold shadow-none"
                      : "border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-100",
                  )}
                >
                  <span
                    className="size-2.5 rounded-full border border-black/10 shrink-0"
                    style={{ backgroundColor: preset.hex }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-slate-700 font-semibold text-sm">Tên bộ màu</label>
                <Input
                  className="mt-1 h-9 rounded-xs text-sm font-semibold text-slate-900"
                  value={newColorwayForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setNewColorwayForm((f) => ({
                      ...f,
                      name,
                      skuPrefix: `EL-COAT-${name.slice(0, 3).toUpperCase()}`,
                    }));
                  }}
                  placeholder="VD: Nâu vàng, Xanh đậm, Đỏ rượu..."
                />
              </div>
              <div>
                <label className="text-slate-700 font-semibold text-sm">Màu đại diện mẫu màu</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={newColorwayForm.colorHex}
                    onChange={(e) =>
                      setNewColorwayForm((f) => ({ ...f, colorHex: e.target.value }))
                    }
                    className="size-9 rounded-xs border border-slate-200 cursor-pointer p-0.5"
                  />
                  <Input
                    className="h-9 tabular-nums text-sm font-semibold text-slate-900 rounded-xs"
                    value={newColorwayForm.colorHex}
                    onChange={(e) =>
                      setNewColorwayForm((f) => ({ ...f, colorHex: e.target.value }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Bộ ảnh của bộ màu */}
          <div className="rounded-xs border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-900 text-sm">
                2. Bộ ảnh của bộ màu ({newColorwayForm.images.length} ảnh)
              </label>
            </div>

            {/* Images grid */}
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-8 gap-2.5">
              {newColorwayForm.images.map((imgUrl, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "group relative aspect-3/4 rounded-xs overflow-hidden border bg-slate-100",
                    idx === 0 ? "border-[#243B53] ring-2 ring-[#243B53]/30" : "border-slate-200",
                  )}
                >
                  <img
                    src={imgUrl}
                    alt={`Ảnh ${idx + 1}`}
                    className="h-full w-full object-cover object-top"
                  />
                  {idx === 0 && (
                    <span className="absolute left-1 top-1 rounded bg-slate-900/85 px-1 py-0.5 text-xs font-semibold text-white shadow-xs">
                      Bìa
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNewColorwayForm((f) => ({
                        ...f,
                        images: f.images.filter((_, i) => i !== idx),
                      }));
                    }}
                    className="absolute right-1 top-1 size-5 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Xóa ảnh"
                  >
                    <X className="size-3" />
                  </button>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const newArr = [...newColorwayForm.images];
                        const [target] = newArr.splice(idx, 1);
                        newArr.unshift(target);
                        setNewColorwayForm((f) => ({ ...f, images: newArr }));
                      }}
                      className="absolute bottom-1 inset-x-1 py-0.5 rounded bg-white/90 text-slate-800 text-xs font-medium text-center opacity-0 group-hover:opacity-100 transition-opacity shadow-xs"
                    >
                      Đặt làm bìa
                    </button>
                  )}
                </div>
              ))}

              {/* Upload image button */}
              <label className="flex aspect-3/4 flex-col items-center justify-center rounded-xs border border-dashed border-slate-300 bg-white p-2 text-center text-xs font-medium text-slate-500 hover:border-[#243B53] hover:bg-[#EAF0F6]/30 hover:text-[#243B53] transition-colors cursor-pointer">
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length > 0) {
                      const urls = files.map((file) => URL.createObjectURL(file));
                      setNewColorwayForm((f) => ({
                        ...f,
                        images: [...f.images, ...urls],
                      }));
                      toast.success(`Đã thêm ${files.length} ảnh vào bộ màu!`);
                    }
                  }}
                />
                <Upload className="size-4 mb-1 text-slate-400 group-hover:text-[#243B53]" />
                <span className="leading-tight">Tải ảnh lên</span>
              </label>
            </div>

            {/* Direct URL input */}
            <div className="flex gap-2 pt-1">
              <Input
                value={newColorwayForm.newImageUrl}
                onChange={(e) => setNewColorwayForm((f) => ({ ...f, newImageUrl: e.target.value }))}
                placeholder="Hoặc dán link ảnh trực tuyến..."
                className="h-8 text-sm rounded-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newColorwayForm.newImageUrl.trim()) {
                    e.preventDefault();
                    setNewColorwayForm((f) => ({
                      ...f,
                      images: [...f.images, f.newImageUrl.trim()],
                      newImageUrl: "",
                    }));
                  }
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (newColorwayForm.newImageUrl.trim()) {
                    setNewColorwayForm((f) => ({
                      ...f,
                      images: [...f.images, f.newImageUrl.trim()],
                      newImageUrl: "",
                    }));
                  }
                }}
                className="h-8 px-3 text-sm rounded-xs shrink-0"
              >
                Thêm URL
              </Button>
            </div>
          </div>

          {/* 3. Kích cỡ & biến thể */}
          <div className="rounded-xs border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-800 text-sm">
                3. Kích cỡ & biến thể ({newColorwayForm.selectedSizes.length} kích cỡ đã chọn)
              </label>
              <span className="text-xs text-slate-400">Chọn các kích cỡ áp dụng</span>
            </div>

            {/* Size pills */}
            <div className="flex flex-wrap gap-1.5">
              {["XS", "S", "M", "L", "XL", "XXL", "ONE_SIZE"].map((sz) => {
                const isSelected = newColorwayForm.selectedSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setNewColorwayForm((f) => ({
                        ...f,
                        selectedSizes: isSelected
                          ? f.selectedSizes.filter((s) => s !== sz)
                          : [...f.selectedSizes, sz],
                      }));
                    }}
                    className={cn(
                      "h-8 min-w-10 rounded-xs px-2.5 text-sm font-semibold transition-colors cursor-pointer",
                      isSelected
                        ? "bg-[#243B53] text-white shadow-xs"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    {sz === "ONE_SIZE" ? "Một cỡ" : sz}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-slate-600 font-medium">Tiền tố SKU</label>
                <Input
                  className="mt-1 h-8.5 tabular-nums text-sm rounded-xs"
                  value={newColorwayForm.skuPrefix}
                  onChange={(e) => setNewColorwayForm((f) => ({ ...f, skuPrefix: e.target.value }))}
                  placeholder="EL-COAT-CAM"
                />
              </div>
              <div>
                <label className="text-slate-600 font-medium">Giá bán (₫)</label>
                <Input
                  type="number"
                  className="mt-1 h-8.5 tabular-nums text-sm rounded-xs"
                  value={newColorwayForm.pricePerSize}
                  onChange={(e) =>
                    setNewColorwayForm((f) => ({ ...f, pricePerSize: Number(e.target.value) }))
                  }
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="mt-5 sm:justify-end gap-2">
          <Button variant="outline" onClick={() => setAddVariantModalOpen(false)}>
            Hủy
          </Button>
          <Button
            onClick={handleAddColorwayAndVariants}
            className="bg-[#243B53] text-white hover:bg-[#1B2E42]"
          >
            Thêm bộ màu & biến thể
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  // Shared Stock-In Modal JSX
  const renderStockInModal = () => {
    if (!stockInTarget) return null;
    const currentStock = stockInTarget.stock;
    const addQty = Math.max(0, Number(stockInQty) || 0);
    const afterStock = currentStock + addQty;

    return (
      <Dialog open={stockInModalOpen} onOpenChange={setStockInModalOpen}>
        <DialogContent className="max-w-md rounded-xs p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 admin-section-title">
              <div className="flex size-9 items-center justify-center rounded-xs bg-slate-100 text-slate-700">
                <PackagePlus className="size-5" />
              </div>
              <span>Nhập kho biến thể sản phẩm</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-sm">
            {/* Target Variant Card */}
            <div className="flex items-center gap-3.5 rounded-xs border border-slate-200/90 bg-slate-50/70 p-3">
              {stockInTarget.swatch ? (
                <img
                  src={stockInTarget.swatch}
                  alt={stockInTarget.color}
                  className="size-12 rounded-xs object-cover border border-slate-200 shadow-2xs"
                />
              ) : (
                <div
                  className="size-12 rounded-xs border border-slate-200 shadow-2xs"
                  style={{ backgroundColor: stockInTarget.colorHex || "#e2e8f0" }}
                />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-950 text-base">
                    {stockInTarget.color}
                  </span>
                  <span className="rounded-xs bg-white px-2 py-0.5 font-semibold text-slate-800 border border-slate-200 text-sm">
                    Kích cỡ {stockInTarget.size}
                  </span>
                </div>
                <div className="tabular-nums text-slate-700 text-sm font-semibold truncate">
                  SKU: {stockInTarget.sku}
                </div>
                <div className="text-sm text-slate-600 font-medium pt-0.5">
                  Tồn kho hiện tại:{" "}
                  <span className="font-semibold text-slate-950">{currentStock}</span> sản phẩm
                </div>
              </div>
              <div>
                {currentStock === 0 ? (
                  <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-sm font-semibold text-rose-700 border border-rose-200">
                    Hết hàng
                  </span>
                ) : currentStock < 25 ? (
                  <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-700 border border-amber-200">
                    Sắp hết
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700 border border-emerald-200">
                    Còn hàng
                  </span>
                )}
              </div>
            </div>

            {/* Quantity to Stock In */}
            <div className="space-y-2">
              <label className="font-semibold text-slate-900 text-sm flex items-center justify-between">
                <span>Số lượng nhập thêm</span>
                <span className="text-sm font-medium text-slate-500">Đơn vị: chiếc/sản phẩm</span>
              </label>
              <div className="relative">
                <Input
                  type="number"
                  min={1}
                  value={stockInQty}
                  onChange={(e) => setStockInQty(e.target.value)}
                  className="h-10 text-lg font-semibold tabular-nums pr-12 rounded-xs text-slate-950"
                  placeholder="Nhập số lượng..."
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500 font-semibold">
                  cái
                </span>
              </div>
              {/* Quick qty buttons */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-sm font-semibold text-slate-500 mr-1">Nhanh:</span>
                {[10, 20, 50, 100, 200].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setStockInQty(num)}
                    className={cn(
                      "rounded-xs px-2.5 py-1 text-sm font-semibold transition cursor-pointer border",
                      Number(stockInQty) === num
                        ? "bg-[#243B53] text-white border-[#243B53]"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
                    )}
                  >
                    +{num}
                  </button>
                ))}
              </div>
            </div>

            {/* Note / Reason */}
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-900 text-sm">
                Ghi chú nhập kho / Lý do
              </label>
              <Input
                value={stockInNote}
                onChange={(e) => setStockInNote(e.target.value)}
                placeholder="VD: Nhập hàng đợt 1 từ xưởng, hàng về thêm..."
                className="h-9 text-sm font-semibold text-slate-900 rounded-xs"
              />
            </div>

            {/* Summary preview */}
            <div className="rounded-xs border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between text-sm">
              <span className="text-slate-700 font-semibold">Tồn kho sau khi nhập:</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-semibold line-through">{currentStock}</span>
                <span className="text-slate-400 font-semibold">→</span>
                <span className="text-lg font-semibold text-[#243B53] tabular-nums">
                  {afterStock}
                </span>
                <span className="text-slate-700 font-semibold">sản phẩm</span>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-5 sm:justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setStockInModalOpen(false)}
              className="text-sm font-semibold"
            >
              Hủy
            </Button>
            <Button
              onClick={handleConfirmStockIn}
              disabled={addQty <= 0}
              className="bg-[#243B53] text-white hover:bg-[#1B2E42] flex items-center gap-1.5 text-sm font-semibold cursor-pointer"
            >
              <PackagePlus className="size-4" />
              Xác nhận nhập kho
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  };

  if (
    route.tabId === "products" &&
    (route.action === "detail" ||
      route.action === "edit" ||
      (route.subParam && route.subParam !== "themsanpham")) &&
    (!editing ||
      (editing.id !== route.subParam &&
        editing.slug.toLowerCase() !== route.subParam?.toLowerCase()))
  ) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[460px] gap-3.5 text-slate-500 bg-white rounded-xl border border-slate-200/80 p-12 shadow-2xs">
        <RefreshCw className="size-7 animate-spin text-slate-400" />
        <span className="text-sm font-medium text-slate-600">Đang tải thông tin sản phẩm...</span>
      </div>
    );
  }

  if (view === "detail") {
    const totalStockUnits = detailData.variants.reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
    const categoryDisplay = detailData.categoryPath || "Áo khoác > Áo khoác dài";

    const copyUrlSlug = () => {
      navigator.clipboard?.writeText(`https://${detailData.urlSlug}`);
      toast.success("Đã sao chép liên kết sản phẩm!");
    };

    return (
      <div className="products-manager-view products-manager-detail space-y-5 font-sans pb-12">
        {/* Top Header Bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={backToList}
              className="mt-1 size-9 shrink-0 rounded-xs border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="size-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="max-w-5xl break-words text-slate-950 admin-page-title">
                {form.name || "Áo khoác len cổ điển"}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-start">
            {/* Edit product button */}
            {canWrite && (
              <Button
                variant="outline"
                onClick={() => (editing ? openEdit(editing) : setView("form"))}
                className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
              >
                <Pencil className="size-3.5 text-slate-500" />
                Chỉnh sửa sản phẩm
              </Button>
            )}

            {/* Duplicate button */}
            {canWrite && (
              <Button
                variant="outline"
                onClick={duplicateProduct}
                className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
              >
                <Copy className="size-3.5 text-slate-500" />
                Nhân bản
              </Button>
            )}

            {/* Update ⌵ Dropdown */}
            {canWrite && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    disabled={saving}
                    className="h-9 gap-1.5 rounded-xs bg-[#243B53] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#1B2E42] transition-colors"
                  >
                    {saving ? "Đang cập nhật…" : "Cập nhật"}
                    <ChevronDown className="size-3.5 opacity-80" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 rounded-xs p-1 shadow-lg">
                  <DropdownMenuItem
                    onClick={() => save("published", false)}
                    className="cursor-pointer text-sm font-semibold text-slate-900"
                  >
                    Cập nhật và tiếp tục hiển thị
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => save("draft", false)}
                    className="cursor-pointer text-sm font-semibold text-slate-700"
                  >
                    Lưu bản nháp
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => save(undefined, true)}
                    className="cursor-pointer text-sm font-semibold text-slate-700"
                  >
                    Cập nhật và về danh sách
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => save("archived", false)}
                    className="cursor-pointer text-sm font-semibold text-rose-600"
                  >
                    Lưu trữ sản phẩm
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Two-Column Grid: Left (Cards 1-3) & Right (Cards 5-7, sticky) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          {/* Left Column (8 cols) */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            {/* Top Row: Product media (left, 4/7) & Product overview (right, 3/7) side-by-side */}
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-7 items-stretch">
              {/* Card 1: Product media (4/7) */}
              <div className="2xl:col-span-4 min-w-0 rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col h-full">
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h2 className="text-slate-950 admin-section-title">Hình ảnh sản phẩm</h2>
                      {detailData.selectedColorwayId && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-sm font-semibold text-slate-800">
                          <span
                            className="size-2 rounded-full border border-black/10 shrink-0"
                            style={{
                              backgroundColor:
                                detailData.colorways?.find(
                                  (c) => c.id === detailData.selectedColorwayId,
                                )?.colorHex || "#c19a6b",
                            }}
                          />
                          {detailData.colorways?.find((c) => c.id === detailData.selectedColorwayId)
                            ?.name || "Bộ màu"}
                        </span>
                      )}
                    </div>
                    {canWrite && editing && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(editing)}
                        className="h-7.5 px-2.5 rounded-xs border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 gap-1 shadow-2xs"
                      >
                        <Plus className="size-3.5 text-[#243B53]" />
                        <span>Chỉnh sửa màu</span>
                      </Button>
                    )}
                  </div>

                  {/* Colorway Pills Bar */}
                  {detailData.colorways && detailData.colorways.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pb-0.5">
                      <span className="text-sm font-semibold text-slate-500 mr-0.5">Bộ màu:</span>
                      {detailData.colorways.map((cw) => {
                        const isSelected =
                          (detailData.selectedColorwayId || detailData.colorways[0]?.id) === cw.id;
                        return (
                          <button
                            key={cw.id}
                            type="button"
                            onClick={() => handleSelectColorway(cw.id)}
                            aria-pressed={isSelected}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-xs px-2.5 py-1 text-sm font-semibold transition-colors cursor-pointer",
                              isSelected
                                ? "bg-slate-900 text-white shadow-xs"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-950",
                            )}
                          >
                            <span
                              className="size-2.5 rounded-full border border-white/20 shrink-0"
                              style={{ backgroundColor: cw.colorHex || "#c19a6b" }}
                            />
                            <span>{cw.name}</span>
                            <span
                              className={cn(
                                "text-xs font-semibold",
                                isSelected ? "text-slate-300" : "text-slate-500",
                              )}
                            >
                              ({cw.images.length})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-3.5 flex gap-3 items-stretch flex-1 min-h-0">
                    {/* Vertical Thumbnails */}
                    <div className="flex shrink-0 flex-col gap-2.5 w-14 sm:w-16 h-full max-h-[560px] overflow-y-auto pr-0.5 select-none [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300">
                      {detailGallery.map((img, idx) => {
                        const isActive = activeMediaIndex === idx;
                        return (
                          <button
                            type="button"
                            key={img}
                            onClick={() => setActiveMediaIndex(idx)}
                            className={cn(
                              "relative aspect-3/4 w-full shrink-0 overflow-hidden rounded-xs border bg-slate-100 transition-colors focus:outline-hidden",
                              isActive
                                ? "border-[#243B53] ring-2 ring-[#243B53]/30 shadow-xs"
                                : "border-slate-200/80 opacity-75 hover:opacity-100 hover:border-slate-300",
                            )}
                          >
                            <img
                              src={img}
                              alt={`Ảnh thu nhỏ ${idx + 1}`}
                              className="h-full w-full object-cover object-top"
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Large Preview */}
                    <div className="relative flex-1 overflow-hidden rounded-xs border border-slate-200/70 bg-slate-100 h-full min-h-[460px] max-h-[560px] flex items-center justify-center">
                      <img
                        src={previewImage}
                        alt={form.name}
                        className="h-full w-full object-cover object-top"
                      />

                      {/* Cover Image badge */}
                      {previewImage && previewImage === coverPreview && (
                        <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-semibold text-slate-900 shadow-sm">
                          <Star className="size-3 fill-slate-900 text-slate-900" />
                          Ảnh bìa
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Product overview (3/7) */}
              <div className="2xl:col-span-3 min-w-0 rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-slate-950 admin-section-title">Tổng quan sản phẩm</h2>
                    {canWrite && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => (editing ? openEdit(editing) : setView("form"))}
                        className="h-7.5 px-3 rounded-xs border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                      >
                        Chỉnh sửa
                      </Button>
                    )}
                  </div>

                  {/* Description */}
                  <div className="mt-3.5">
                    <h3 className="text-slate-950 admin-subsection-title">Mô tả</h3>
                    {(() => {
                      const desc = form.description || "";
                      const hasHtml = /<[a-z][\s\S]*>/i.test(desc);
                      if (!desc) {
                        return (
                          <p className="mt-1 text-sm font-medium text-slate-600 leading-relaxed">
                            Chưa có mô tả cho sản phẩm này.
                          </p>
                        );
                      }
                      if (hasHtml) {
                        const specs = parseSpecsFromHtml(desc);
                        const otherHtml = desc.replace(/<table[\s\S]*?<\/table>/gi, "").trim();
                        return (
                          <div className="mt-2 space-y-2.5">
                            {otherHtml && (
                              <div
                                className="text-sm font-medium text-slate-600 leading-relaxed prose prose-sm max-w-none"
                                dangerouslySetInnerHTML={{ __html: otherHtml }}
                              />
                            )}
                            {specs.length > 0 ? (
                              <div className="overflow-hidden rounded-xs border border-slate-200">
                                <table className="w-full text-sm">
                                  <tbody className="divide-y divide-slate-100">
                                    {specs.map((s, idx) => (
                                      <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/60"}>
                                        <td className="w-1/3 px-3 py-2 font-medium text-slate-500 border-r border-slate-100">
                                          {s.label}
                                        </td>
                                        <td className="px-3 py-2 font-semibold text-slate-800">
                                          {s.value}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div
                                className="text-sm font-medium text-slate-600 leading-relaxed prose prose-sm max-w-none"
                                dangerouslySetInnerHTML={{ __html: desc }}
                              />
                            )}
                          </div>
                        );
                      }
                      return (
                        <p className="mt-1 text-sm font-medium text-slate-600 leading-relaxed whitespace-pre-line">
                          {desc}
                        </p>
                      );
                    })()}
                  </div>

                  {/* Key features */}
                  <div className="mt-3.5">
                    <h3 className="text-slate-950 admin-subsection-title">Đặc điểm nổi bật</h3>
                    <div className="mt-2 space-y-1.5">
                      {detailData.keyFeatures.map((feat, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 text-sm font-semibold text-slate-800"
                        >
                          <Check className="size-3.5 text-slate-900 stroke-[2.5] shrink-0" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Metadata rows */}
                <div className="border-t border-slate-200/70 pt-3.5 mt-3.5 space-y-2.5 text-sm">
                  <div className="flex items-center">
                    <span className="w-28 sm:w-32 shrink-0 font-semibold text-slate-600">
                      Danh mục
                    </span>
                    <span className="font-semibold text-slate-950 flex items-center gap-1.5">
                      {categoryDisplay.includes(">")
                        ? categoryDisplay.split(">").map((s, idx, arr) => (
                          <span key={idx} className="flex items-center gap-1.5">
                            {s.trim()}
                            {idx < arr.length - 1 && (
                              <ChevronRight className="size-3 text-slate-400" />
                            )}
                          </span>
                        ))
                        : categoryDisplay}
                    </span>
                  </div>

                  <div className="flex items-center">
                    <span className="w-28 sm:w-32 shrink-0 font-semibold text-slate-600">
                      Mùa / Bộ sưu tập
                    </span>
                    <span className="font-semibold text-slate-900">{detailData.season}</span>
                  </div>
                  <div className="flex items-center">
                    <span className="w-28 sm:w-32 shrink-0 font-semibold text-slate-600">
                      Chất liệu
                    </span>
                    <span className="font-semibold text-slate-900">
                      {form.material || detailData.material}
                    </span>
                  </div>


                  {/* Available channels */}
                  <div className="flex items-center pt-0.5">
                    <span className="w-28 sm:w-32 shrink-0 font-semibold text-slate-600">
                      Kênh bán hàng
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-800">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        Cửa hàng trực tuyến
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-800">
                        <Instagram className="size-3 text-[#d62976]" />
                        Cửa hàng Instagram
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-800">
                        <Store className="size-3 text-slate-500" />
                        Sàn thương mại điện tử
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Variants & inventory */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-950 admin-section-title">
                  Biến thể và tồn kho ({detailData.variants.length})
                </h2>
                {canWrite && editing && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(editing)}
                    className="h-7.5 rounded-xs border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 gap-1.5 shadow-2xs"
                  >
                    <Plus className="size-3.5 text-[#243B53]" />
                    Chỉnh sửa biến thể
                  </Button>
                )}
              </div>

              {/* Table */}
              <div className="mt-3 overflow-hidden rounded-xs border border-slate-200/90">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left">
                    <thead className="border-y border-slate-200 bg-slate-50/80 text-sm font-semibold tracking-tight text-slate-700">
                      <tr>
                        <th className="w-9 px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={
                              detailData.variants.length > 0 &&
                              selectedVariantIds.size === detailData.variants.length
                            }
                            onChange={toggleAllVariants}
                            className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                          />
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-slate-700">Màu sắc</th>
                        <th className="px-3 py-2.5 font-semibold text-slate-700">Kích cỡ</th>
                        <th className="px-3 py-2.5 font-semibold text-slate-700">SKU</th>
                        <th className="px-3 py-2.5 font-semibold text-slate-700">Tồn kho</th>
                        <th className="px-3 py-2.5 font-semibold text-slate-700">Giá bán</th>
                        <th className="px-3 py-2.5 font-semibold text-slate-700">Trạng thái</th>
                        <th className="w-9 px-3 py-2.5 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailData.variants.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                            <Boxes className="mx-auto size-8 text-slate-300 mb-2" />
                            <p className="font-semibold text-slate-900 text-sm">
                              Chưa có biến thể nào
                            </p>
                            <p className="text-sm font-medium text-slate-500 mt-0.5">
                              Bấm "Thêm biến thể / bộ màu" để tạo bộ màu và kích cỡ
                            </p>
                            {canWrite && editing && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openEdit(editing)}
                                className="mt-3 text-sm font-semibold gap-1 border-slate-200 text-[#243B53] hover:bg-[#EAF0F6]"
                              >
                                <Plus className="size-3.5" />
                                <span>Chỉnh sửa biến thể</span>
                              </Button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        detailData.variants.map((v) => {
                          const isChecked = selectedVariantIds.has(v.id);
                          return (
                            <tr
                              key={v.id}
                              onClick={() => handleSelectVariantRow(v)}
                              className={cn(
                                "cursor-pointer transition-colors hover:bg-slate-50/80",
                                isChecked && "bg-slate-50",
                              )}
                            >
                              <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleVariant(v.id)}
                                  className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                                />
                              </td>
                              {/* Color Swatch + Name */}
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <div className="size-8.5 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-100 shadow-xs">
                                    {v.swatch ? (
                                      <img
                                        src={v.swatch}
                                        alt={v.color}
                                        className="h-full w-full object-cover object-top"
                                      />
                                    ) : (
                                      <div
                                        className="h-full w-full"
                                        style={{ backgroundColor: v.colorHex || "#c19a6b" }}
                                      />
                                    )}
                                  </div>
                                  <span className="text-sm font-semibold text-slate-950">
                                    {v.color}
                                  </span>
                                </div>
                              </td>
                              {/* Size */}
                              <td className="px-3 py-2.5 text-sm font-semibold text-slate-800">
                                {v.size}
                              </td>
                              {/* SKU */}
                              <td className="px-3 py-2.5 tabular-nums text-slate-600 font-semibold text-sm">
                                {v.sku}
                              </td>
                              {/* Stock */}
                              <td className="px-3 py-2.5 text-sm font-semibold text-slate-900 tabular-nums">
                                {v.stock}
                              </td>
                              {/* Price */}
                              <td className="px-3 py-2.5 text-sm font-semibold text-slate-950 tabular-nums">
                                {formatPrice(v.price)}
                              </td>
                              {/* Status */}
                              <td className="px-3 py-2.5">
                                {Number(v.stock) <= 0 || v.status === "out_of_stock" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-200/80 bg-rose-50 px-2 py-0.5 text-sm font-semibold text-rose-700">
                                    <span className="size-1.5 rounded-full bg-rose-500" />
                                    Hết hàng
                                  </span>
                                ) : Number(v.stock) < 25 || v.status === "low_stock" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-sm font-semibold text-amber-700">
                                    <span className="size-1.5 rounded-full bg-amber-500" />
                                    Sắp hết hàng
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-sm font-semibold text-emerald-700">
                                    <span className="size-1.5 rounded-full bg-emerald-500" />
                                    Còn hàng
                                  </span>
                                )}
                              </td>
                              {/* Actions */}
                              <td className="px-3 py-2.5 text-right">
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      className="p-1 text-slate-400 hover:text-slate-700 rounded-xs"
                                    >
                                      <MoreHorizontal className="size-4" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent
                                    align="end"
                                    className="w-40 rounded-xs p-1 shadow-lg"
                                  >
                                    {canReadInventory && (
                                      <DropdownMenuItem
                                        onClick={() => handleOpenStockIn(v)}
                                        className="cursor-pointer text-sm text-slate-800 flex items-center gap-1.5 font-semibold"
                                      >
                                        <PackagePlus className="size-3.5 text-[#243B53]" />
                                        <span>Nhập kho</span>
                                      </DropdownMenuItem>
                                    )}
                                    {canWrite && <DropdownMenuSeparator />}
                                    {canWrite && (
                                      <DropdownMenuItem
                                        onClick={() => handleDeleteVariant(v.id)}
                                        className="cursor-pointer text-sm font-semibold text-rose-600"
                                      >
                                        Xóa biến thể
                                      </DropdownMenuItem>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols, sticky trượt theo khi lướt) */}
          <div className="space-y-4 lg:col-span-4 lg:sticky lg:top-20 self-start">
            {/* Card 5: Product summary */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-950 admin-section-title">Tóm tắt sản phẩm</h2>
                {canWrite && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => (editing ? openEdit(editing) : setView("form"))}
                    className="h-7.5 rounded-xs border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                  >
                    Chỉnh sửa
                  </Button>
                )}
              </div>

              <div className="mt-3.5 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">SKU</span>
                  <span className="tabular-nums font-semibold text-slate-900">
                    {detailData.sku}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Danh mục</span>
                  <span className="font-semibold text-slate-950">{categoryDisplay}</span>
                </div>


                <div className="pt-1.5 flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Giá bán</span>
                  <span className="text-sm font-semibold text-slate-950">
                    {formatPrice(Number(form.price_vnd || 0))}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Giá gốc</span>
                  <span className="font-semibold text-slate-800">
                    {form.compare_at_price_vnd
                      ? formatPrice(Number(form.compare_at_price_vnd))
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Giá vốn mỗi sản phẩm</span>
                  <span className="font-semibold text-slate-800">
                    {form.cost_vnd ? formatPrice(Number(form.cost_vnd)) : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Tổng tồn kho</span>
                  <span className="text-sm font-semibold text-slate-950">
                    {totalStockUnits} sản phẩm
                  </span>
                </div>

                <div className="my-2 border-t border-slate-200/80" />

                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-500">Ngày tạo</span>
                  <span className="font-semibold text-slate-700">
                    {formatDateTime(editing?.created_at)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-500">Cập nhật gần nhất</span>
                  <span className="font-semibold text-slate-700">
                    {formatDateTime(editing?.updated_at || editing?.created_at)}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 6: Sales performance */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-950 admin-section-title">Hiệu quả bán hàng</h2>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 hover:text-slate-950"
                    >
                      {salesTimeframe}
                      <ChevronDown className="size-3.5 opacity-70" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40 rounded-xs p-1 shadow-lg">
                    {["7 ngày qua", "30 ngày qua", "90 ngày qua", "Toàn bộ thời gian"].map((tf) => (
                      <DropdownMenuItem
                        key={tf}
                        onClick={() => setSalesTimeframe(tf)}
                        className="cursor-pointer text-sm font-semibold"
                      >
                        {tf}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="mt-3.5 space-y-3">
                {/* Orders */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs bg-[#EAF0F6] text-[#243B53]">
                      <ShoppingBag className="size-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-800">Đơn hàng</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-slate-950">
                      {editing ? Number(editing.sold_count ?? 0).toLocaleString("vi-VN") : "—"}
                    </span>
                  </div>
                </div>

                {/* Revenue */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs bg-[#EAF0F6] text-[#243B53]">
                      <DollarSign className="size-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-800">Doanh thu</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-slate-950">
                      {editing
                        ? formatPrice(Number(editing.sold_count ?? 0) * (editing.price_vnd ?? 0))
                        : "—"}
                    </span>
                  </div>
                </div>

                {/* Conversion rate */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs bg-[#EAF0F6] text-[#243B53]">
                      <Percent className="size-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-800">Tỷ lệ chuyển đổi</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-slate-950">
                      {editing
                        ? Number(editing.view_count ?? 0) > 0
                          ? `${((Number(editing.sold_count ?? 0) / Number(editing.view_count)) * 100).toFixed(1)}%`
                          : "0%"
                        : "—"}
                    </span>
                  </div>
                </div>

                {/* Product views */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs bg-[#EAF0F6] text-[#243B53]">
                      <Eye className="size-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-800">Lượt xem sản phẩm</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-slate-950">
                      {Number(editing?.view_count ?? 0).toLocaleString("vi-VN")}
                    </span>
                  </div>
                </div>

                {/* Wishlist saves */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs bg-[#EAF0F6] text-[#243B53]">
                      <Heart className="size-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-800">
                      Lượt thêm vào yêu thích
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-slate-950">
                      {editing ? Number(editing.wishlist_count ?? 0).toLocaleString("vi-VN") : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 7: Channels & status */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-950 admin-section-title">Kênh bán và trạng thái</h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setManageChannelsModalOpen(true)}
                  className="h-7.5 rounded-xs border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                >
                  Quản lý
                </Button>
              </div>

              <div className="mt-3.5 space-y-3">
                {/* Online Store */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-slate-700">
                      <Store className="size-4" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900">
                      Cửa hàng trực tuyến
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Đang bán
                  </span>
                </div>

                {/* Instagram Shop */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-slate-700">
                      <Instagram className="size-4 text-[#d62976]" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900">Cửa hàng Instagram</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700">
                    <span className="size-1.5 rounded-full bg-slate-400" />
                    Bản nháp
                  </span>
                </div>

                {/* Marketplace */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-slate-700">
                      <ShoppingBag className="size-4" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-slate-900">
                        Sàn thương mại điện tử
                      </span>
                      <p className="text-sm font-semibold text-slate-500">15/01/2025</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-700">
                    <span className="size-1.5 rounded-full bg-amber-500" />
                    Đã lên lịch
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modals for Detail View */}
        {renderAddColorwayModal()}
        {renderStockInModal()}
      </div>
    );
  }

  if (view === "form") {
    const totalVariants = detailData.variants.length;
    const totalStockUnits = detailData.variants.reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
    const inStockUnits = detailData.variants
      .filter((v) => v.status === "in_stock" || (Number(v.stock) || 0) >= 25)
      .reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
    const lowStockUnits = detailData.variants
      .filter(
        (v) =>
          v.status === "low_stock" || ((Number(v.stock) || 0) > 0 && (Number(v.stock) || 0) < 25),
      )
      .reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
    const outOfStockUnits = detailData.variants
      .filter((v) => v.status === "out_of_stock" || (Number(v.stock) || 0) === 0)
      .reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
    const categoryDisplay = detailData.categoryPath || "Áo khoác > Áo khoác dài";

    const isMediaDone = (detailData.images?.length || 0) > 0;
    const isDetailsDone = Boolean(form.name?.trim() && form.price_vnd?.trim());
    const isVariantsDone = (detailData.variants?.length || 0) > 0;
    const isSeoDone = Boolean(
      detailData.pageTitle?.trim() ||
      detailData.metaDescription?.trim() ||
      form.description?.trim(),
    );

    const ALL_SIZE_OPTIONS = ["XS", "S", "M", "L", "XL", "XXL", "Một cỡ"];

    const activeColorway = detailData.colorways?.find(
      (c) => c.id === (detailData.selectedColorwayId || detailData.colorways[0]?.id),
    );
    const sharedImages = getSharedProductImages(editing);
    const getFormGallery = (colorImages: string[]) => [...new Set([...colorImages, ...sharedImages])];
    const activeColorImages = activeColorway?.images ?? [];
    const activeCwImages = getFormGallery(activeColorImages);
    const previewIndex = activeCwImages[activeMediaIndex] ? activeMediaIndex : 0;
    const previewColorIndex = activeColorImages.indexOf(activeCwImages[previewIndex] ?? "");

    const handleAddColorDirectly = () => {
      setDetailData((d) => {
        const cws = [...(d.colorways || [])];
        const nextNumName = getNextColorName(cws);
        const nextIdx = cws.length;
        const newCwId = `cw-${Date.now()}`;
        const newColorHex = COLORWAY_PALETTE[nextIdx % COLORWAY_PALETTE.length];
        const newCw: ColorwayItem = {
          id: newCwId,
          name: nextNumName,
          colorHex: newColorHex,
          images: [],
        };

        // Determine target sizes from current variants
        const activeSizes = Array.from(new Set((d.variants || []).map((v) => v.size)));
        const targetSizes = activeSizes.length > 0 ? activeSizes : ["S", "M", "L"];

        const prefix = (form.sku || d.sku || "EL-PROD").trim();
        const colorNum = nextNumName.replace(/\D+/g, "") || String(nextIdx + 1);
        const priceVal = form.price_vnd ? Number(form.price_vnd) : 0;

        const newVariants: ProductVariantItem[] = targetSizes.map((sz, sIdx) => ({
          id: `var-${Date.now()}-${sIdx}`,
          color: nextNumName,
          colorHex: newColorHex,
          size: sz,
          sku: `${prefix}-M${colorNum}-${sz === "Một cỡ" ? "OS" : sz}`,
          stock: 0,
          price: priceVal,
          status: "out_of_stock",
          swatch: "",
          colorwayId: newCwId,
        }));

        toast.success(`Đã thêm ${nextNumName}!`);

        return {
          ...d,
          colorways: [...cws, newCw],
          selectedColorwayId: newCwId,
          variants: [...(d.variants || []), ...newVariants],
        };
      });
      setActiveMediaIndex(0);
    };

    const handleRemoveColorDirectly = (cwId: string, cwName: string) => {
      // Clean up pending files for this colorway
      for (const [url, item] of Array.from(pendingFilesRef.current.entries())) {
        if (item.colorwayId === cwId) {
          pendingFilesRef.current.delete(url);
          try {
            URL.revokeObjectURL(url);
          } catch { }
        }
      }
      setDetailData((d) => {
        const cws = [...(d.colorways || [])];
        if (cws.length <= 1) {
          toast.error("Cần giữ lại ít nhất một màu!");
          return d;
        }

        const remainingCws = cws.filter((c) => c.id !== cwId);
        const nextActiveId =
          d.selectedColorwayId === cwId ? remainingCws[0]?.id : d.selectedColorwayId;
        const remainingVariants = (d.variants || []).filter(
          (v) => v.colorwayId !== cwId && v.color !== cwName,
        );

        toast.success(`Đã xóa ${cwName}!`);

        return {
          ...d,
          colorways: remainingCws,
          selectedColorwayId: nextActiveId,
          variants: remainingVariants,
        };
      });
      setActiveMediaIndex(0);
    };

    const handleDeleteImageFromActiveCw = (imgIndex: number) => {
      setDetailData((d) => {
        const activeCwId = d.selectedColorwayId || d.colorways[0]?.id;
        let coverImg = "";

        const updatedCws = (d.colorways || []).map((cw) => {
          if (cw.id === activeCwId) {
            const removedUrl = cw.images[imgIndex];
            if (removedUrl && pendingFilesRef.current.has(removedUrl)) {
              pendingFilesRef.current.delete(removedUrl);
              try {
                URL.revokeObjectURL(removedUrl);
              } catch { }
            }
            const nextImgs = cw.images.filter((_, i) => i !== imgIndex);
            coverImg = nextImgs[0] || "";
            return {
              ...cw,
              images: nextImgs,
            };
          }
          return cw;
        });

        // Sync swatch thumbnail to variants of this color
        const updatedVariants = (d.variants || []).map((v) =>
          v.colorwayId === activeCwId || v.color === activeColorway?.name
            ? { ...v, swatch: coverImg }
            : v,
        );

        return {
          ...d,
          colorways: updatedCws,
          variants: updatedVariants,
        };
      });
      if (activeMediaIndex >= imgIndex && activeMediaIndex > 0) {
        setActiveMediaIndex((idx) => idx - 1);
      }
      toast.success("Đã xóa ảnh khỏi màu!");
    };

    const handleSetCoverImage = (imgIndex: number) => {
      if (imgIndex === 0) return;
      setDetailData((d) => {
        const activeCwId = d.selectedColorwayId || d.colorways[0]?.id;
        let chosenCover = "";

        const updatedCws = (d.colorways || []).map((cw) => {
          if (cw.id === activeCwId) {
            const cwImgs = [...cw.images];
            const [chosen] = cwImgs.splice(imgIndex, 1);
            if (chosen) {
              cwImgs.unshift(chosen);
              chosenCover = chosen;
            }
            return { ...cw, images: cwImgs };
          }
          return cw;
        });

        const updatedVariants = (d.variants || []).map((v) =>
          v.colorwayId === activeCwId || v.color === activeColorway?.name
            ? { ...v, swatch: chosenCover }
            : v,
        );

        return {
          ...d,
          colorways: updatedCws,
          variants: updatedVariants,
        };
      });
      setActiveMediaIndex(0);
      toast.success("Đã đặt làm ảnh bìa của màu!");
    };

    const handleMediaFilesUpload = (files: FileList | File[]) => {
      if (!files || files.length === 0) return;
      const currentCws = detailData.colorways || [];
      const targetCwId = detailData.selectedColorwayId || currentCws[0]?.id || "cw-1";
      const newUrls: string[] = [];
      Array.from(files).forEach((file) => {
        if (file.type.startsWith("image/") || file.type.startsWith("video/")) {
          const blobUrl = URL.createObjectURL(file);
          newUrls.push(blobUrl);
          pendingFilesRef.current.set(blobUrl, { file, colorwayId: targetCwId });
        }
      });
      if (newUrls.length > 0) {
        setDetailData((d) => {
          let cws = [...(d.colorways || [])];
          let activeCwId = d.selectedColorwayId || cws[0]?.id;

          if (cws.length === 0) {
            const initialCwId = "cw-1";
            activeCwId = initialCwId;
            cws = [
              {
                id: initialCwId,
                name: "Màu 1",
                colorHex: COLORWAY_PALETTE[0],
                images: newUrls,
              },
            ];
          } else {
            cws = cws.map((cw) =>
              cw.id === activeCwId ? { ...cw, images: [...cw.images, ...newUrls] } : cw,
            );
          }

          const activeCw = cws.find((c) => c.id === activeCwId);
          const coverImg = activeCw?.images[0] || newUrls[0] || "";

          // Automatically sync swatch on all variants belonging to active colorway
          const updatedVariants = (d.variants || []).map((v) =>
            v.colorwayId === activeCwId || v.color === activeCw?.name
              ? { ...v, swatch: coverImg }
              : v,
          );

          return {
            ...d,
            colorways: cws,
            selectedColorwayId: activeCwId,
            variants: updatedVariants,
          };
        });
        toast.success(`Đã thêm ${newUrls.length} ảnh vào ${activeColorway?.name || "màu đang chọn"}!`);
      }
    };

    const handleToggleSizeDirectly = (szLabel: string) => {
      setDetailData((d) => {
        const currentVariants = d.variants || [];
        const isCurrentlyActive = currentVariants.some((v) => v.size === szLabel);

        if (isCurrentlyActive) {
          // Turn OFF
          return {
            ...d,
            variants: currentVariants.filter((v) => v.size !== szLabel),
          };
        }

        // Turn ON: Add variant for every colorway
        const cws = (d.colorways || []).length > 0
          ? d.colorways
          : [{ id: "cw-1", name: "Màu 1", colorHex: COLORWAY_PALETTE[0], images: [] }];
        const prefix = (form.sku || d.sku || "EL-PROD").trim();
        const priceVal = form.price_vnd ? Number(form.price_vnd) : 0;

        const newVars: ProductVariantItem[] = cws.map((cw, cIdx) => {
          const colorNum = cw.name.replace(/\D+/g, "") || String(cIdx + 1);
          return {
            id: `var-${Date.now()}-${cIdx}`,
            color: cw.name,
            colorHex: cw.colorHex || COLORWAY_PALETTE[cIdx % COLORWAY_PALETTE.length],
            size: szLabel,
            sku: `${prefix}-M${colorNum}-${szLabel === "Một cỡ" ? "OS" : szLabel}`,
            stock: 0,
            price: priceVal,
            status: "out_of_stock",
            swatch: cw.images[0] || "",
            colorwayId: cw.id,
          };
        });

        return {
          ...d,
          variants: [...currentVariants, ...newVars],
        };
      });
    };

    const handleSelectStandardSizes = () => {
      setDetailData((d) => {
        let currentVariants = [...(d.variants || [])];
        const cws = (d.colorways || []).length > 0
          ? d.colorways
          : [{ id: "cw-1", name: "Màu 1", colorHex: COLORWAY_PALETTE[0], images: [] }];
        const prefix = (form.sku || d.sku || "EL-PROD").trim();
        const priceVal = form.price_vnd ? Number(form.price_vnd) : 0;

        ["S", "M", "L"].forEach((sz) => {
          if (!currentVariants.some((v) => v.size === sz)) {
            const addedVars = cws.map((cw, cIdx) => {
              const colorNum = cw.name.replace(/\D+/g, "") || String(cIdx + 1);
              return {
                id: `var-${Date.now()}-${sz}-${cIdx}`,
                color: cw.name,
                colorHex: cw.colorHex || COLORWAY_PALETTE[cIdx % COLORWAY_PALETTE.length],
                size: sz,
                sku: `${prefix}-M${colorNum}-${sz}`,
                stock: 0,
                price: priceVal,
                status: "out_of_stock" as const,
                swatch: cw.images[0] || "",
                colorwayId: cw.id,
              };
            });
            currentVariants = [...currentVariants, ...addedVars];
          }
        });

        return {
          ...d,
          variants: currentVariants,
        };
      });
      toast.success("Đã chọn chuẩn kích cỡ S, M, L!");
    };

    const handleClearAllVariants = () => {
      setDetailData((d) => ({
        ...d,
        variants: [],
      }));
      toast.success("Đã bỏ chọn tất cả biến thể!");
    };

    const handleSyncPriceToAllVariants = () => {
      const priceVal = Number(form.price_vnd) || 0;
      if (!priceVal) {
        toast.error("Vui lòng nhập giá bán trong phần Thông tin sản phẩm trước");
        return;
      }
      setDetailData((d) => ({
        ...d,
        variants: (d.variants || []).map((v) => ({ ...v, price: priceVal })),
      }));
      toast.success(
        `Đã đồng bộ giá bán (${priceVal.toLocaleString("vi-VN")} ₫) cho ${detailData.variants.length} biến thể!`,
      );
    };

    const handleBulkStockApply = (qty: number) => {
      const num = Math.max(0, qty);
      setDetailData((d) => ({
        ...d,
        variants: (d.variants || []).map((v) => ({
          ...v,
          stock: num,
          status: num >= 25 ? "in_stock" : num > 0 ? "low_stock" : "out_of_stock",
        })),
      }));
      toast.success(`Đã áp dụng số lượng tồn kho ${num} cho tất cả biến thể!`);
    };

    const handleUpdateVariantField = (
      variantId: string,
      field: "sku" | "stock" | "price",
      value: string | number,
    ) => {
      setDetailData((d) => ({
        ...d,
        variants: (d.variants || []).map((v) => {
          if (v.id !== variantId) return v;
          if (field === "sku") {
            return { ...v, sku: String(value) };
          }
          if (field === "stock") {
            const stockNum = Math.max(0, Number(value) || 0);
            return {
              ...v,
              stock: stockNum,
              status: stockNum >= 25 ? "in_stock" : stockNum > 0 ? "low_stock" : "out_of_stock",
            };
          }
          if (field === "price") {
            return { ...v, price: Math.max(0, Number(value) || 0) };
          }
          return v;
        }),
      }));
    };

    const handleDeleteSingleVariant = (variantId: string) => {
      setDetailData((d) => ({
        ...d,
        variants: (d.variants || []).filter((v) => v.id !== variantId),
      }));
      toast.success("Đã xóa biến thể!");
    };

    return (
      <div className="products-manager-view products-manager-form space-y-5 font-sans pb-12">
        {/* Hidden File Input for Image Upload */}
        <input
          ref={mediaFileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              handleMediaFilesUpload(e.target.files);
            }
          }}
        />

        {/* Top Header Bar */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                if (editing) {
                  openDetail(editing);
                } else {
                  backToList();
                }
              }}
              className="size-8.5 rounded-xs border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="size-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-slate-950 admin-page-title">
                  {editing ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm"}
                </h1>
                {form.status === "published" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700 shadow-2xs">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Đang bán
                  </span>
                ) : form.status === "archived" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-sm font-semibold text-rose-700 shadow-2xs">
                    <span className="size-1.5 rounded-full bg-rose-400" />
                    Đã lưu trữ
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700 shadow-2xs">
                    <span className="size-1.5 rounded-full bg-slate-400" />
                    Bản nháp
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm font-medium text-slate-600">
                {editing
                  ? "Cập nhật thông tin, hình ảnh, biến thể và cài đặt sản phẩm."
                  : "Tạo sản phẩm mới với hình ảnh, biến thể và các cài đặt."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {/* Preview button */}
            <Button
              variant="outline"
              onClick={() => {
                window.open(
                  `/sanpham/${editing?.slug || form.slug || "the-classic-wool-coat"}`,
                  "_blank",
                );
              }}
              className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <Eye className="size-3.5 text-slate-500" />
              Xem trước
            </Button>

            {canWrite && (
              <>
                {/* Save draft button */}
                <Button
                  variant="outline"
                  onClick={() => save("draft", false)}
                  disabled={saving}
                  className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
                >
                  <Archive className="size-3.5 text-slate-500" />
                  Lưu bản nháp
                </Button>

                {/* Create product or Update product dropdown */}
                {!editing ? (
                  <Button
                    onClick={() => save(form.status as any, false)}
                    disabled={saving}
                    className="h-9 gap-1.5 rounded-xs bg-[#243B53] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#1B2E42] transition-colors cursor-pointer"
                  >
                    {saving ? "Đang tạo…" : "Tạo sản phẩm"}
                  </Button>
                ) : (
                  <div className="inline-flex rounded-xs shadow-xs">
                    <Button
                      onClick={() => save(form.status as any, false)}
                      disabled={saving}
                      className="h-9 rounded-r-none bg-[#243B53] px-3.5 text-sm font-semibold text-white hover:bg-[#1B2E42] transition-colors shadow-xs"
                    >
                      {saving ? "Đang cập nhật…" : "Cập nhật sản phẩm"}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          disabled={saving}
                          className="h-9 rounded-l-none border-l border-white/20 bg-[#243B53] px-2 text-white hover:bg-[#1B2E42] transition-colors shadow-xs"
                        >
                          <ChevronDown className="size-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52 rounded-xs p-1 shadow-lg">
                        <DropdownMenuItem
                          onClick={() => save("published", false)}
                          className="cursor-pointer text-sm font-medium"
                        >
                          Cập nhật và tiếp tục hiển thị
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => save("draft", false)}
                          className="cursor-pointer text-sm font-medium text-slate-700"
                        >
                          Lưu bản nháp
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => save(undefined, true)}
                          className="cursor-pointer text-sm font-medium text-slate-700"
                        >
                          Cập nhật và về danh sách
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => save("archived", false)}
                          className="cursor-pointer text-sm font-medium text-rose-600"
                        >
                          Lưu trữ sản phẩm
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Main Grid: Left 8 cols & Right 4 cols */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          {/* Left Column (8 cols): Media + Details row, then Variants row */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            {/* Top Row: Media (50%) & Details (50%) */}
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2 items-stretch">
              {/* Card 1: Product images / Media (Đồng bộ theo Màu 1, Màu 2...) */}
              <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col h-full">
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-slate-950 admin-section-title">
                        Hình ảnh sản phẩm theo màu
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sharedImages.length > 0
                          ? "Ảnh chung hiển thị ở mọi màu. Bạn có thể tải thêm ảnh riêng cho từng màu."
                          : "Tải ảnh riêng cho từng màu sắc"}
                      </p>
                    </div>
                    {canWrite && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddColorDirectly}
                        className="h-8 px-3 rounded-xs border-slate-200 text-sm font-semibold text-slate-800 hover:bg-slate-50 gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <Plus className="size-4 text-[#243B53]" />
                        <span>Thêm màu</span>
                      </Button>
                    )}
                  </div>

                  {/* Colorway Tabs Bar */}
                  {detailData.colorways && detailData.colorways.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">
                        Màu sắc:
                      </span>
                      {detailData.colorways.map((cw) => {
                        const isSelected =
                          (detailData.selectedColorwayId || detailData.colorways[0]?.id) === cw.id;
                        return (
                          <div
                            key={cw.id}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full pl-3 pr-2 py-1 text-sm font-semibold transition-all border",
                              isSelected
                                ? "bg-[#243B53] text-white border-[#243B53] shadow-xs"
                                : "bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100 hover:text-slate-950",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectColorway(cw.id)}
                              className="inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span
                                className="size-2.5 rounded-full border border-white/30 shrink-0"
                                style={{ backgroundColor: cw.colorHex || "#243B53" }}
                              />
                              <span>{cw.name}</span>
                              <span
                                className={cn(
                                  "text-xs px-1.5 py-0.2 rounded-full font-semibold",
                                  isSelected ? "bg-white/20 text-white" : "bg-slate-200/70 text-slate-600",
                                )}
                              >
                                {getFormGallery(cw.images).length} ảnh
                              </span>
                            </button>

                            {/* Delete color button if > 1 colorway */}
                            {detailData.colorways.length > 1 && canWrite && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveColorDirectly(cw.id, cw.name);
                                }}
                                title={`Xóa ${cw.name}`}
                                className={cn(
                                  "size-4 rounded-full flex items-center justify-center transition-colors cursor-pointer ml-0.5",
                                  isSelected
                                    ? "text-white/70 hover:bg-white/20 hover:text-white"
                                    : "text-slate-400 hover:bg-slate-200 hover:text-rose-600",
                                )}
                              >
                                <X className="size-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}

                      {/* Quick inline '+ Thêm màu' button */}
                      {canWrite && (
                        <button
                          type="button"
                          onClick={handleAddColorDirectly}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-[#243B53] hover:text-[#243B53] hover:bg-[#EAF0F6]/30 transition-colors cursor-pointer"
                        >
                          <Plus className="size-3" />
                          <span>Thêm màu</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Media Content Area */}
                  {activeCwImages.length === 0 ? (
                    /* Trạng thái chưa có ảnh trong màu này */
                    <div className="mt-3.5 flex gap-3.5 items-stretch flex-1 min-h-[460px]">
                      {/* Left Strip: Empty slot + Add image button */}
                      <div className="flex w-20 sm:w-24 shrink-0 flex-col gap-2.5 select-none">
                        <div
                          onClick={() => mediaFileInputRef.current?.click()}
                          className="relative aspect-square w-full rounded-xs border-2 border-dashed border-[#243B53]/50 bg-[#EAF0F6]/20 flex flex-col items-center justify-center overflow-hidden cursor-pointer shadow-2xs hover:border-[#243B53] hover:bg-[#EAF0F6]/40 transition-colors"
                          title={`Tải ảnh lên cho ${activeColorway?.name || "màu này"}`}
                        >
                          <ImageIcon className="size-6 text-[#243B53] stroke-1" />
                        </div>

                        <button
                          type="button"
                          onClick={() => mediaFileInputRef.current?.click()}
                          className="flex aspect-square w-full flex-col items-center justify-center rounded-xs border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-600 hover:border-[#243B53] hover:bg-[#EAF0F6]/30 hover:text-[#243B53] transition-colors cursor-pointer"
                        >
                          <Plus className="size-4 mb-0.5 text-slate-500" />
                          <span>Thêm ảnh</span>
                        </button>
                      </div>

                      {/* Right Large Dropzone */}
                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (e.dataTransfer.files) handleMediaFilesUpload(e.dataTransfer.files);
                        }}
                        className="min-w-0 flex-1 flex flex-col items-center justify-center rounded-xs border border-dashed border-slate-200/90 bg-slate-50/40 p-6 text-center h-full min-h-[460px]"
                      >
                        <div className="mb-2.5 flex size-12 items-center justify-center rounded-full bg-[#EAF0F6] text-[#243B53]">
                          <UploadCloud className="size-6 stroke-[1.5]" />
                        </div>
                        <p className="text-sm font-semibold text-slate-900">
                          Kéo thả hình ảnh cho {activeColorway?.name || "màu đang chọn"} vào đây
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          JPG, PNG, WebP hoặc MP4. Tối đa 10 MB mỗi tệp.
                        </p>
                        <div className="mt-4 flex items-center gap-2.5">
                          <Button
                            type="button"
                            onClick={() => mediaFileInputRef.current?.click()}
                            className="h-8.5 rounded-xs bg-[#243B53] px-4 text-sm font-semibold text-white hover:bg-[#1B2E42] transition-colors shadow-xs cursor-pointer"
                          >
                            <UploadCloud className="size-4 mr-1.5" />
                            Tải ảnh lên {activeColorway?.name || ""}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Trạng thái đã có bộ ảnh của màu đang chọn */
                    <div className="mt-3.5 flex gap-3.5 items-stretch flex-1 min-h-0">
                      {/* Vertical Thumbnails List của màu */}
                      <div className="flex w-16 sm:w-20 shrink-0 flex-col gap-2 h-full max-h-[540px] overflow-y-auto select-none pr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300">
                        {activeCwImages.map((img, idx) => {
                          const isActive = previewIndex === idx;
                          const colorImageIndex = activeColorImages.indexOf(img);
                          return (
                            <div key={img} className="group relative">
                              <button
                                type="button"
                                onClick={() => setActiveMediaIndex(idx)}
                                className={cn(
                                  "relative aspect-square w-full shrink-0 overflow-hidden rounded-xs border bg-slate-100 transition-colors focus:outline-hidden",
                                  isActive
                                    ? "border-[#243B53] ring-2 ring-[#243B53]/30 shadow-xs"
                                    : "border-slate-200/80 opacity-80 hover:opacity-100 hover:border-slate-300",
                                )}
                              >
                                <img
                                  src={img}
                                  alt={`Ảnh ${idx + 1}`}
                                  className="h-full w-full object-cover object-top"
                                />
                                {colorImageIndex === 0 && (
                                  <span className="absolute bottom-0 inset-x-0 bg-amber-500/90 py-0.5 text-[9px] font-bold text-white text-center">
                                    Bìa
                                  </span>
                                )}
                              </button>
                              {colorImageIndex >= 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteImageFromActiveCw(colorImageIndex)}
                                  className="absolute -top-1 -right-1 size-4 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-xs"
                                  title="Xóa ảnh này"
                                >
                                  <X className="size-2.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}

                        {/* Nút thêm ảnh vào màu hiện tại */}
                        <button
                          type="button"
                          onClick={() => mediaFileInputRef.current?.click()}
                          className="flex aspect-square w-full shrink-0 flex-col items-center justify-center rounded-xs border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-500 hover:border-[#243B53] hover:bg-[#EAF0F6]/30 hover:text-[#243B53] transition-colors cursor-pointer"
                          title={`Thêm ảnh vào ${activeColorway?.name || "màu này"}`}
                        >
                          <Plus className="size-3.5 mb-0.5 text-slate-400" />
                          <span>Thêm ảnh</span>
                        </button>
                      </div>

                      {/* Preview lớn của ảnh đang chọn */}
                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (e.dataTransfer.files) handleMediaFilesUpload(e.dataTransfer.files);
                        }}
                        className="relative flex-1 rounded-xs border border-slate-200/80 bg-slate-100 overflow-hidden h-full min-h-[460px] max-h-[540px] flex items-center justify-center group"
                      >
                        <img
                          src={activeCwImages[previewIndex]}
                          alt="Ảnh sản phẩm"
                          className="h-full w-full object-cover object-top"
                        />

                        {previewColorIndex < 0 ? (
                          <span className="absolute right-2.5 top-2.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-sm">
                            Ảnh chung của sản phẩm
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetCoverImage(previewColorIndex)}
                            className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <Star
                              className={cn(
                                "size-3",
                                previewColorIndex === 0 ? "fill-amber-400 text-amber-500" : "text-slate-400",
                              )}
                            />
                            {previewColorIndex === 0 ? "Ảnh bìa của màu" : "Đặt làm ảnh bìa"}
                          </button>
                        )}

                        {/* Nút nhanh thêm ảnh */}
                        <button
                          type="button"
                          onClick={() => mediaFileInputRef.current?.click()}
                          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-xs bg-slate-900/80 px-2.5 py-1 text-sm font-medium text-white shadow-xs hover:bg-slate-900 transition-colors cursor-pointer"
                        >
                          <Plus className="size-3" />
                          <span>Thêm ảnh vào {activeColorway?.name || ""}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Product details */}
              <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3.5">
                <div>
                  <h2 className="text-slate-950 admin-section-title">Thông tin sản phẩm</h2>

                  {/* Product name */}
                  <div className="mt-3">
                    <label className="text-sm font-semibold text-slate-700">Tên sản phẩm</label>
                    <Input
                      value={form.name}
                      onChange={(e) => {
                        const name = e.target.value;
                        setForm((f) => ({ ...f, name, slug: editing ? f.slug : slugify(name) }));
                        setDetailData((d) => ({ ...d, pageTitle: `${name} | ÉLANE` }));
                      }}
                      placeholder="VD: Áo khoác len cổ điển"
                      className="mt-1 h-9 rounded-xs border-slate-200 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                    />
                  </div>

                  {/* SKU */}
                  <div className="mt-2.5">
                    <label className="text-sm font-semibold text-slate-700">SKU</label>
                    <Input
                      value={form.sku || detailData.sku}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((f) => ({ ...f, sku: val }));
                        setDetailData((d) => ({ ...d, sku: val }));
                      }}
                      placeholder="VD: EL-COAT-001"
                      className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                    />
                  </div>

                  {/* Category & Status */}
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-semibold text-slate-700">Danh mục</label>
                      <div className="mt-1">
                        <CategoryTreeSelect
                          value={form.primary_category_id}
                          categories={filterCategories}
                          onChange={(catId, path) => {
                            setForm((f) => ({ ...f, primary_category_id: catId }));
                            setDetailData((d) => ({ ...d, categoryPath: path }));
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-slate-700">Trạng thái</label>
                      <div className="mt-1">
                        <Select
                          value={form.status}
                          onValueChange={(val) =>
                            setForm((f) => ({
                              ...f,
                              status: val as FormState["status"],
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 w-full rounded-xs border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]">
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "size-2 rounded-full shrink-0",
                                  form.status === "published"
                                    ? "bg-emerald-500"
                                    : form.status === "draft"
                                      ? "bg-amber-500"
                                      : "bg-slate-400",
                                )}
                              />
                              <span>
                                {form.status === "published"
                                  ? "Đang bán"
                                  : form.status === "draft"
                                    ? "Bản nháp"
                                    : "Đã lưu trữ"}
                              </span>
                            </div>
                          </SelectTrigger>
                          <SelectContent className="rounded-xs bg-white border-slate-200 shadow-lg z-50">
                            <SelectItem value="draft" className="text-sm font-semibold cursor-pointer">
                              <div className="flex items-center gap-2">
                                <span className="size-2 rounded-full bg-amber-500 shrink-0" />
                                <span>Bản nháp</span>
                              </div>
                            </SelectItem>
                            <SelectItem value="published" className="text-sm font-semibold cursor-pointer">
                              <div className="flex items-center gap-2">
                                <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                                <span>Đang bán</span>
                              </div>
                            </SelectItem>
                            <SelectItem value="archived" className="text-sm font-semibold cursor-pointer">
                              <div className="flex items-center gap-2">
                                <span className="size-2 rounded-full bg-slate-400 shrink-0" />
                                <span>Đã lưu trữ</span>
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* Price & Compare at price */}
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-semibold text-slate-700">Giá bán</label>
                      <div className="relative mt-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400 font-semibold">
                          ₫
                        </span>
                        <Input
                          value={form.price_vnd}
                          onChange={(e) => setForm((f) => ({ ...f, price_vnd: e.target.value }))}
                          placeholder="0.00"
                          className="h-9 pl-6 rounded-xs border-slate-200 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-slate-700">Giá gốc</label>
                      <div className="relative mt-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400 font-semibold">
                          ₫
                        </span>
                        <Input
                          value={form.compare_at_price_vnd}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, compare_at_price_vnd: e.target.value }))
                          }
                          placeholder="0.00"
                          className="h-9 pl-6 rounded-xs border-slate-200 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Cost per item & Season */}
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-semibold text-slate-700">
                        Giá vốn mỗi sản phẩm
                      </label>
                      <div className="relative mt-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400 font-semibold">
                          ₫
                        </span>
                        <Input
                          value={form.cost_vnd}
                          onChange={(e) => setForm((f) => ({ ...f, cost_vnd: e.target.value }))}
                          placeholder="0.00"
                          className="h-9 pl-6 rounded-xs border-slate-200 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-slate-700">
                        Mùa / Bộ sưu tập
                      </label>
                      <div className="relative mt-1">
                        <select
                          value={form.collection_id}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((f) => ({ ...f, collection_id: val }));
                            const found = collectionsList.find((c) => c.id === val);
                            setDetailData((d) => ({
                              ...d,
                              season: found
                                ? `${found.name}${found.category ? ` — ${found.category}` : ""}`
                                : "Không theo bộ sưu tập",
                            }));
                          }}
                          className="h-9 w-full appearance-none rounded-xs border border-slate-200 bg-white px-2.5 pr-7 text-sm font-semibold text-slate-900 outline-none focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                        >
                          <option value="">Không theo bộ sưu tập / Không theo mùa</option>
                          {collectionsList.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.name} {col.category ? `— ${col.category}` : ""}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  {/* Material */}
                  <div className="mt-2.5">
                    <label className="text-sm font-semibold text-slate-700">Chất liệu</label>
                    <Input
                      value={form.material}
                      onChange={(e) => setForm((f) => ({ ...f, material: e.target.value }))}
                      placeholder="VD: 70% len, 30% polyester"
                      className="mt-1 h-9 rounded-xs border-slate-200 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
                    />
                  </div>
                </div>

                {/* Bottom Section: Tags & Channels */}
                <div className="border-t border-slate-200/70 pt-3.5 space-y-3">
                  {/* Tags row */}
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-600 mr-1">Thẻ</span>
                      {detailData.tags && detailData.tags.length > 0 ? (
                        detailData.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-xs bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-800"
                          >
                            {tag}
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(tag)}
                              className="text-slate-400 hover:text-slate-700"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-xs bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-500">
                            VD: len <X className="size-3 text-slate-400" />
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-xs bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-500">
                            áo khoác <X className="size-3 text-slate-400" />
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-xs bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-500">
                            mùa đông <X className="size-3 text-slate-400" />
                          </span>
                        </>
                      )}

                      <Popover open={addTagPopoverOpen} onOpenChange={setAddTagPopoverOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 rounded-xs bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                          >
                            <Plus className="size-3" />
                            <span>Thêm thẻ</span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-56 p-3 rounded-xs shadow-lg" align="start">
                          <p className="text-sm font-semibold text-slate-900">Thêm thẻ mới</p>
                          <div className="mt-2 flex gap-1.5">
                            <Input
                              value={newTagInput}
                              onChange={(e) => setNewTagInput(e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && handleAddTag()}
                              placeholder="Tên thẻ..."
                              className="h-8 text-sm font-semibold"
                            />
                            <Button
                              size="sm"
                              onClick={handleAddTag}
                              className="h-8 bg-[#243B53] text-sm font-semibold text-white"
                            >
                              Thêm
                            </Button>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  {/* Available Channels checkboxes */}
                  <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-slate-700 pt-0.5">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={channelOnline}
                        onChange={(e) => setChannelOnline(e.target.checked)}
                        className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                      />
                      <span>Cửa hàng trực tuyến</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={channelInstagram}
                        onChange={(e) => setChannelInstagram(e.target.checked)}
                        className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                      />
                      <span>Cửa hàng Instagram</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={channelMarketplace}
                        onChange={(e) => setChannelMarketplace(e.target.checked)}
                        className="size-3.5 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                      />
                      <span>Sàn thương mại điện tử</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: Card 3 - Biến thể theo Màu & Size (Left 8 cols, below Media & Details) */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-slate-950 admin-section-title">
                    Biến thể theo Màu & Size ({detailData.variants.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tổ hợp tự động giữa Màu sắc ({detailData.colorways?.length || 1} màu) và Kích cỡ
                  </p>
                </div>

                {/* Bulk Actions Quick Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSyncPriceToAllVariants}
                    title="Đồng bộ giá bán từ Thông tin sản phẩm cho toàn bộ biến thể"
                    className="h-8 px-2.5 rounded-xs border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <RefreshCw className="size-3.5 text-[#243B53]" />
                    <span>Đồng bộ giá từ SP</span>
                  </Button>

                  <div className="flex items-center gap-1 rounded-xs border border-slate-200 bg-slate-50/70 p-0.5">
                    <input
                      type="number"
                      min={0}
                      defaultValue={50}
                      id="bulk-stock-input"
                      className="h-7 w-16 rounded-xs bg-white px-2 text-center text-xs font-semibold text-slate-900 border border-slate-200 focus:outline-hidden"
                      placeholder="Số lượng"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const input = document.getElementById("bulk-stock-input") as HTMLInputElement;
                        const qty = input ? parseInt(input.value, 10) : 50;
                        handleBulkStockApply(qty);
                      }}
                      className="h-7 px-2 rounded-xs text-xs font-semibold text-[#243B53] hover:bg-[#EAF0F6] cursor-pointer"
                    >
                      Áp dụng tồn kho
                    </Button>
                  </div>
                </div>
              </div>

              {/* Quick Size Selector Bar */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-xs border border-slate-200/80 bg-slate-50/60 p-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Kích cỡ áp dụng:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ALL_SIZE_OPTIONS.map((sz) => {
                    const isSelected = detailData.variants.some((v) => v.size === sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => handleToggleSizeDirectly(sz)}
                        className={cn(
                          "h-7.5 min-w-10 rounded-xs px-2.5 text-xs font-bold transition-all cursor-pointer border",
                          isSelected
                            ? "bg-[#243B53] text-white border-[#243B53] shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100",
                        )}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>

                <div className="ml-auto flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleSelectStandardSizes}
                    className="font-semibold text-[#243B53] hover:underline cursor-pointer"
                  >
                    Chọn S, M, L
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={handleClearAllVariants}
                    className="font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    Bỏ chọn tất cả
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="mt-3.5 overflow-hidden rounded-xs border border-slate-200/90">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[800px] table-fixed text-left font-sans text-sm text-foreground">
                    <thead className="border-b border-border bg-muted/45 [&_th]:font-medium">
                      <tr>
                        <th className="w-[20%] px-3 py-2.5">Màu sắc</th>
                        <th className="w-[9%] px-3 py-2.5 text-center">Kích cỡ</th>
                        <th className="w-[20%] px-3 py-2.5">SKU</th>
                        <th className="w-[15%] px-3 py-2.5">Tồn kho</th>
                        <th className="w-[17%] px-3 py-2.5 text-right">Giá bán</th>
                        <th className="w-[13%] px-3 py-2.5 text-center">Trạng thái</th>
                        <th className="w-[6%] px-2 py-2.5 text-center">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {detailData.variants.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                            <Package className="mx-auto size-9 text-slate-300 stroke-1 mb-2" />
                            <p className="font-semibold text-slate-900 text-sm">
                              Chưa chọn kích cỡ nào
                            </p>
                            <p className="text-xs font-medium text-slate-500 mt-1 max-w-sm mx-auto">
                              Bấm chọn các kích cỡ phía trên hoặc bấm "Chọn S, M, L" để tự động tạo biến thể theo từng màu.
                            </p>
                            <div className="mt-3 flex items-center justify-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleSelectStandardSizes}
                                className="h-8 rounded-xs bg-[#243B53] px-3.5 text-xs font-semibold text-white hover:bg-[#1B2E42] transition-colors shadow-xs cursor-pointer"
                              >
                                Chọn kích cỡ S, M, L
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        detailData.variants.map((v) => {
                          const isChecked = selectedVariantIds.has(v.id);
                          return (
                            <tr
                              key={v.id}
                              onClick={() => handleSelectVariantRow(v)}
                              className={cn(
                                "cursor-pointer transition-colors hover:bg-muted/35",
                                isChecked && "bg-muted/60",
                              )}
                            >
                              {/* Color Swatch + Name */}
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-2">
                                  <div className="size-9 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
                                    {v.swatch ? (
                                      <img
                                        src={v.swatch}
                                        alt={v.color}
                                        className="h-full w-full object-cover object-top"
                                      />
                                    ) : (
                                      <div
                                        className="h-full w-full flex items-center justify-center text-xs font-medium text-white"
                                        style={{ backgroundColor: v.colorHex || "#243B53" }}
                                      >
                                        {v.color.replace(/\D+/g, "") || "1"}
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (v.colorwayId) {
                                          handleSelectColorway(v.colorwayId);
                                          setActiveMediaIndex(0);
                                        }
                                      }}
                                      className="block max-w-full cursor-pointer truncate text-left text-sm font-medium text-foreground hover:underline hover:underline-offset-2"
                                      title={`Xem và tải ảnh cho ${v.color}`}
                                    >
                                      {v.color}
                                    </button>
                                    <span className="text-xs text-muted-foreground">Xem ảnh</span>
                                  </div>
                                </div>
                              </td>

                              {/* Size */}
                              <td className="px-3 py-2 text-center">
                                <span className="inline-flex min-w-8 justify-center rounded-md bg-muted px-2 py-1 text-sm font-medium text-foreground">
                                  {v.size}
                                </span>
                              </td>

                              {/* SKU Editable */}
                              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                                <Input
                                  type="text"
                                  value={v.sku}
                                  onChange={(e) => handleUpdateVariantField(v.id, "sku", e.target.value)}
                                  aria-label={`SKU · ${v.color} · ${v.size}`}
                                  className="rounded-md shadow-none"
                                  placeholder="Mã SKU"
                                />
                              </td>

                              {/* Stock Editable */}
                              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={v.stock}
                                    onChange={(e) => handleUpdateVariantField(v.id, "stock", e.target.value)}
                                    aria-label={`Tồn kho · ${v.color} · ${v.size}`}
                                    className="min-w-0 flex-1 rounded-md text-right tabular-nums shadow-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleOpenStockIn(v)}
                                    title="Nhập kho bổ sung"
                                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-slate-100 hover:text-[#243B53] transition-colors cursor-pointer"
                                  >
                                    <PackagePlus className="size-4" />
                                  </button>
                                </div>
                              </td>

                              {/* Price Editable */}
                              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                                <VariantPriceInput
                                  value={v.price}
                                  onChange={(price) => handleUpdateVariantField(v.id, "price", price)}
                                  label={`Giá bán (đồng) · ${v.color} · ${v.size}`}
                                />
                              </td>

                              {/* Status */}
                              <td className="px-3 py-2 text-center">
                                {Number(v.stock) >= 25 ? (
                                  <span className="inline-flex whitespace-nowrap items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                                    <span className="size-1 rounded-full bg-emerald-500" />
                                    Còn hàng
                                  </span>
                                ) : Number(v.stock) > 0 ? (
                                  <span className="inline-flex whitespace-nowrap items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                                    <span className="size-1 rounded-full bg-amber-500" />
                                    Sắp hết
                                  </span>
                                ) : (
                                  <span className="inline-flex whitespace-nowrap items-center gap-1 rounded-full border border-rose-200/80 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                                    <span className="size-1 rounded-full bg-rose-500" />
                                    Hết hàng
                                  </span>
                                )}
                              </td>

                              {/* Delete Variant */}
                              <td className="px-2 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleVariant(v.id)}
                                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                                  title="Xóa biến thể này"
                                >
                                  <Trash2 className="size-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Card: Bảng thông số & mô tả (cùng cột trái, dài ngang Biến thể theo Màu & Size) */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-950 admin-section-title">Bảng thông số & mô tả</h2>
                <span className="text-xs text-slate-500 font-medium">Tự do thêm hàng / cột</span>
              </div>

              <ProductTableEditor
                value={form.description}
                onChange={(val) => setForm((f) => ({ ...f, description: val }))}
              />
            </div>
          </div>

          {/* Right Column (4 cols, sticky lướt theo khi cuộn) */}
          <div className="space-y-4 lg:col-span-4 lg:sticky lg:top-20 self-start">
            {/* Card 1: Inventory summary */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <h2 className="text-slate-950 admin-section-title">Tổng quan tồn kho</h2>

              <div className="mt-3.5 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Tổng số biến thể</span>
                  <span className="font-semibold text-slate-950">{totalVariants}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Tổng tồn kho</span>
                  <span className="font-semibold text-slate-950">{totalStockUnits} sản phẩm</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Trạng thái tồn kho</span>
                  {totalVariants === 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-600 font-semibold">
                      <span className="size-1.5 rounded-full bg-slate-400" />
                      Chưa theo dõi
                    </span>
                  ) : inStockUnits > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      Còn hàng
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-rose-600 font-semibold">
                      <span className="size-1.5 rounded-full bg-rose-500" />
                      Hết hàng
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Trạng thái thiết lập</span>
                  <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                    <span className="size-1.5 rounded-full bg-slate-400" />
                    {form.status === "published"
                      ? "Đang bán"
                      : form.status === "archived"
                        ? "Đã lưu trữ"
                        : "Bản nháp"}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2: Sales channels */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-950 admin-section-title">Kênh bán hàng</h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setManageChannelsModalOpen(true)}
                  className="h-7.5 px-2.5 rounded-xs border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                >
                  Quản lý
                </Button>
              </div>

              <div className="mt-3.5 space-y-3">
                {/* Online Store */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-slate-700">
                      <Store className="size-4 text-emerald-600" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900">
                      Cửa hàng trực tuyến
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Đã bật
                  </span>
                </div>

                {/* Instagram Shop */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-slate-700">
                      <Instagram className="size-4 text-slate-500" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900">Cửa hàng Instagram</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Đã bật
                  </span>
                </div>

                {/* Marketplace */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xs border border-slate-200 bg-slate-50 text-slate-700">
                      <ShoppingBag className="size-4 text-slate-500" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900">
                      Sàn thương mại điện tử
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700">
                    <span className="size-1.5 rounded-full bg-slate-400" />
                    Chưa kết nối
                  </span>
                </div>
              </div>
            </div>

            {/* Card 3: Publishing checklist */}
            <div className="rounded-xs border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
              <h2 className="text-slate-950 admin-section-title">
                Danh sách kiểm tra trước khi đăng
              </h2>

              <div className="mt-3.5 space-y-3.5">
                {/* 1. Add media */}
                <div className="flex items-start gap-3">
                  {isMediaDone ? (
                    <div className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 border border-emerald-300 text-emerald-600">
                      <Check className="size-3 stroke-[2.5]" />
                    </div>
                  ) : (
                    <div className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-slate-300" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-900 leading-tight">
                      Thêm hình ảnh
                    </p>
                    <p className="text-sm font-medium text-slate-500 mt-0.5">
                      Tải lên ít nhất một hình ảnh sản phẩm
                    </p>
                  </div>
                </div>

                {/* 2. Fill product details */}
                <div className="flex items-start gap-3">
                  {isDetailsDone ? (
                    <div className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 border border-emerald-300 text-emerald-600">
                      <Check className="size-3 stroke-[2.5]" />
                    </div>
                  ) : (
                    <div className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-slate-300" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-900 leading-tight">
                      Điền thông tin sản phẩm
                    </p>
                    <p className="text-sm font-medium text-slate-500 mt-0.5">
                      Điền tên, danh mục, giá bán và các thông tin khác
                    </p>
                  </div>
                </div>

                {/* 3. Add variants */}
                <div className="flex items-start gap-3">
                  {isVariantsDone ? (
                    <div className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 border border-emerald-300 text-emerald-600">
                      <Check className="size-3 stroke-[2.5]" />
                    </div>
                  ) : (
                    <div className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-slate-300" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-900 leading-tight">
                      Thêm biến thể
                    </p>
                    <p className="text-sm font-medium text-slate-500 mt-0.5">
                      Tạo ít nhất một biến thể theo kích cỡ, màu sắc…
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* --- DIALOGS FOR EDITING --- */}

        {/* 1. Edit product information modal */}
        <Dialog open={editProductModalOpen} onOpenChange={setEditProductModalOpen}>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-slate-950 admin-section-title">
                Chỉnh sửa thông tin sản phẩm
              </DialogTitle>
            </DialogHeader>

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <label className="font-semibold text-slate-700">Tên sản phẩm *</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 text-sm font-semibold text-slate-900"
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setForm((f) => ({ ...f, name, slug: editing ? f.slug : slugify(name) }));
                    setDetailData((d) => ({ ...d, pageTitle: `${name} | ÉLANE` }));
                  }}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Mô tả ngắn</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 text-sm font-semibold text-slate-900"
                  value={detailData.subtitle}
                  onChange={(e) => setDetailData((d) => ({ ...d, subtitle: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700">Trạng thái</label>
                  <div className="mt-1">
                    <Select
                      value={form.status}
                      onValueChange={(val) =>
                        setForm((f) => ({
                          ...f,
                          status: val as FormState["status"],
                        }))
                      }
                    >
                      <SelectTrigger className="h-9 w-full rounded-xs border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "size-2 rounded-full shrink-0",
                              form.status === "published"
                                ? "bg-emerald-500"
                                : form.status === "draft"
                                  ? "bg-amber-500"
                                  : "bg-slate-400",
                            )}
                          />
                          <span>
                            {form.status === "published"
                              ? "Đang bán"
                              : form.status === "draft"
                                ? "Bản nháp"
                                : "Đã lưu trữ"}
                          </span>
                        </div>
                      </SelectTrigger>
                      <SelectContent className="rounded-xs bg-white border-slate-200 shadow-lg z-50">
                        <SelectItem value="draft" className="text-sm font-semibold cursor-pointer">
                          <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-amber-500 shrink-0" />
                            <span>Bản nháp</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="published" className="text-sm font-semibold cursor-pointer">
                          <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                            <span>Đang bán</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="archived" className="text-sm font-semibold cursor-pointer">
                          <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-slate-400 shrink-0" />
                            <span>Đã lưu trữ</span>
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Danh mục</label>
                  <div className="mt-1">
                    <CategoryTreeSelect
                      value={form.primary_category_id}
                      categories={filterCategories}
                      onChange={(catId, path) => {
                        setForm((f) => ({ ...f, primary_category_id: catId }));
                        setDetailData((d) => ({ ...d, categoryPath: path }));
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="font-semibold text-slate-700">Giá bán (₫)</label>
                  <Input
                    className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                    type="number"
                    value={form.price_vnd}
                    onChange={(e) => setForm((f) => ({ ...f, price_vnd: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Giá gốc (₫)</label>
                  <Input
                    className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                    type="number"
                    value={form.compare_at_price_vnd}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, compare_at_price_vnd: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Giá vốn (₫)</label>
                  <Input
                    className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                    type="number"
                    value={form.cost_vnd}
                    onChange={(e) => setForm((f) => ({ ...f, cost_vnd: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1.5">Bảng thông số & mô tả sản phẩm</label>
                <ProductTableEditor
                  value={form.description}
                  onChange={(val) => setForm((f) => ({ ...f, description: val }))}
                />
              </div>
            </div>

            <DialogFooter className="mt-6 sm:justify-end gap-2">
              <Button
                variant="outline"
                className="h-9 rounded-xs text-sm font-semibold"
                onClick={() => setEditProductModalOpen(false)}
              >
                Hủy
              </Button>
              <Button
                onClick={() => {
                  setEditProductModalOpen(false);
                  save(form.status, false);
                }}
                className="h-9 rounded-xs bg-[#243B53] text-sm font-semibold text-white hover:bg-[#1B2E42]"
              >
                Lưu thay đổi
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 2. Edit Overview Modal */}
        <Dialog open={editOverviewModalOpen} onOpenChange={setEditOverviewModalOpen}>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-slate-950 admin-section-title">
                Chỉnh sửa tổng quan sản phẩm
              </DialogTitle>
            </DialogHeader>

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5">Bảng thông số & mô tả sản phẩm</label>
                <ProductTableEditor
                  value={form.description}
                  onChange={(val) => setForm((f) => ({ ...f, description: val }))}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">
                  Đặc điểm nổi bật (mỗi dòng một đặc điểm)
                </label>
                <textarea
                  rows={4}
                  className="mt-1 w-full rounded-xs border border-slate-200 bg-white p-2.5 text-sm font-medium text-slate-900 outline-none focus:border-[#243B53]"
                  value={detailData.keyFeatures.join("\n")}
                  onChange={(e) =>
                    setDetailData((d) => ({
                      ...d,
                      keyFeatures: e.target.value.split("\n").filter((l) => l.trim()),
                    }))
                  }
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Mùa / BST</label>
                <div className="relative mt-1">
                  <select
                    className="h-9 w-full appearance-none rounded-xs border border-slate-200 bg-white px-2.5 pr-7 text-sm font-semibold text-slate-900 outline-none focus:border-[#243B53]"
                    value={form.collection_id}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({ ...f, collection_id: val }));
                      const found = collectionsList.find((c) => c.id === val);
                      setDetailData((d) => ({
                        ...d,
                        season: found
                          ? `${found.name}${found.category ? ` — ${found.category}` : ""}`
                          : "Không theo bộ sưu tập",
                      }));
                    }}
                  >
                    <option value="">Không theo bộ sưu tập / Không theo mùa</option>
                    {collectionsList.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name} {col.category ? `— ${col.category}` : ""}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Chất liệu</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 text-sm font-semibold text-slate-900"
                  value={form.material}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => ({ ...f, material: val }));
                    setDetailData((d) => ({ ...d, material: val }));
                  }}
                />
              </div>
            </div>

            <DialogFooter className="mt-6 sm:justify-end gap-2">
              <Button
                variant="outline"
                className="h-9 rounded-xs text-sm font-semibold"
                onClick={() => setEditOverviewModalOpen(false)}
              >
                Đóng
              </Button>
              <Button
                onClick={() => {
                  setEditOverviewModalOpen(false);
                  toast.success("Đã cập nhật tổng quan sản phẩm!");
                }}
                className="h-9 rounded-xs bg-[#243B53] text-sm font-semibold text-white hover:bg-[#1B2E42]"
              >
                Cập nhật
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 3. Edit Summary & Pricing Modal */}
        <Dialog open={editSummaryModalOpen} onOpenChange={setEditSummaryModalOpen}>
          <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-slate-950 admin-section-title">
                Chỉnh sửa tóm tắt & giá bán
              </DialogTitle>
            </DialogHeader>

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <label className="font-semibold text-slate-700">Mã SKU chính</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                  value={detailData.sku}
                  onChange={(e) => setDetailData((d) => ({ ...d, sku: e.target.value }))}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Giá bán (₫)</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                  type="number"
                  value={form.price_vnd}
                  onChange={(e) => setForm((f) => ({ ...f, price_vnd: e.target.value }))}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Giá so sánh / Giá gốc (₫)</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                  type="number"
                  value={form.compare_at_price_vnd}
                  onChange={(e) => setForm((f) => ({ ...f, compare_at_price_vnd: e.target.value }))}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Giá vốn (₫)</label>
                <Input
                  className="mt-1 h-9 rounded-xs border-slate-200 tabular-nums text-sm font-semibold text-slate-900"
                  type="number"
                  value={form.cost_vnd}
                  onChange={(e) => setForm((f) => ({ ...f, cost_vnd: e.target.value }))}
                />
              </div>
            </div>

            <DialogFooter className="mt-6 sm:justify-end gap-2">
              <Button
                variant="outline"
                className="h-9 rounded-xs text-sm font-semibold"
                onClick={() => setEditSummaryModalOpen(false)}
              >
                Hủy
              </Button>
              <Button
                onClick={() => {
                  setEditSummaryModalOpen(false);
                  save(form.status, false);
                }}
                className="h-9 rounded-xs bg-[#243B53] text-sm font-semibold text-white hover:bg-[#1B2E42]"
              >
                Lưu
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 4. Add Colorway & Variants Modal */}
        {renderAddColorwayModal()}

        {/* 4.1 Stock-In Modal */}
        {renderStockInModal()}

        {/* 5. Manage Channels Modal */}
        <Dialog open={manageChannelsModalOpen} onOpenChange={setManageChannelsModalOpen}>
          <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-slate-950 admin-section-title">
                Quản lý kênh phân phối
              </DialogTitle>
            </DialogHeader>

            <div className="mt-4 space-y-4 text-sm">
              <div className="flex items-center justify-between rounded-xs border border-slate-200 p-3.5">
                <div className="flex items-center gap-3">
                  <Store className="size-4.5 text-slate-700" />
                  <div>
                    <span className="font-semibold text-slate-900">Cửa hàng trực tuyến</span>
                    <p className="text-sm font-medium text-slate-500">
                      trang web chính thức elane.com
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                  Đang bán
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xs border border-slate-200 p-3.5">
                <div className="flex items-center gap-3">
                  <Instagram className="size-4.5 text-[#243B53]" />
                  <div>
                    <span className="font-semibold text-slate-900">Cửa hàng Instagram</span>
                    <p className="text-sm font-medium text-slate-500">Đồng bộ danh mục Instagram</p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700">
                  Bản nháp
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xs border border-slate-200 p-3.5">
                <div className="flex items-center gap-3">
                  <ShoppingBag className="size-4.5 text-amber-600" />
                  <div>
                    <span className="font-semibold text-slate-900">Sàn thương mại điện tử</span>
                    <p className="text-sm font-semibold text-slate-500">Lên lịch: 15/01/2025</p>
                  </div>
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-700">
                  Đã lên lịch
                </span>
              </div>
            </div>

            <DialogFooter className="mt-6 sm:justify-end">
              <Button
                onClick={() => setManageChannelsModalOpen(false)}
                className="h-9 rounded-xs bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Đóng
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 6. View All Activity Modal */}
        <Dialog open={viewAllActivityOpen} onOpenChange={setViewAllActivityOpen}>
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-xs bg-white p-6 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-slate-950 admin-section-title">
                Lịch sử hoạt động sản phẩm
              </DialogTitle>
            </DialogHeader>

            <div className="mt-4 divide-y divide-slate-100 space-y-3">
              {DEFAULT_ACTIVITIES.map((act) => (
                <div key={act.id} className="pt-3 flex items-start justify-between gap-3 text-sm">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-1 size-2 rounded-full bg-slate-400 shrink-0" />
                    <div>
                      <p className="font-semibold text-slate-950">{act.title}</p>
                      <p className="text-sm font-medium text-slate-500">
                        Thực hiện bởi: {act.actor}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-slate-500 shrink-0">{act.time}</span>
                </div>
              ))}
            </div>

            <DialogFooter className="mt-6 sm:justify-end">
              <Button
                onClick={() => setViewAllActivityOpen(false)}
                className="h-9 rounded-xs bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Đóng
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  const statusBreakdownTotal = statusCounts.published + statusCounts.draft + statusCounts.archived;
  const statusDistributionTotal = statusBreakdownTotal || statusCounts.all;
  const performanceProducts = (salesMetric === "favorites"
    ? (salesOverview?.top_wishlisted_products ?? []).map((product) => ({
      ...product,
      sku: "",
      value: product.favorites,
      sold: 0,
      revenue_vnd: 0,
      previous_sold: null,
      previous_revenue_vnd: null,
    }))
    : (salesOverview?.top_products ?? []).map((product) => ({
      ...product,
      value: product[salesMetric],
    }))).sort((a, b) => b.value - a.value);
  const performanceLeader = performanceProducts[0];
  const performanceMax = Math.max(...performanceProducts.map((product) => product.value), 1);
  const categoryPerformance = salesOverview?.category_performance ?? [];
  const categorySalesMax = Math.max(...categoryPerformance.map((category) => category.sold), 1);
  const getPeriodChange = (current: number, previous?: number | null): number | null => {
    if (previous == null) return null;
    if (previous === 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100);
  };

  return (
    <div className="products-manager-view products-manager-list space-y-5 font-sans pb-12">
      {confirmDialog}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-slate-900 admin-page-title">Sản phẩm</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tìm mẫu, rà tồn kho và cập nhật trạng thái bán hàng.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={exportCSV}
            className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <Download className="size-3.5 text-slate-500" />
            <span>Xuất dữ liệu</span>
          </Button>
          {canWrite && (
            <Button
              onClick={openCreate}
              className="h-9 gap-1.5 rounded-xs bg-[#243B53] px-4 text-sm font-medium text-white shadow-none hover:bg-[#1B2E42] transition-colors cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>Thêm sản phẩm</span>
            </Button>
          )}
        </div>
      </div>

      {/* Catalog summary and status distribution also filter the list. */}
      <div
        role="tablist"
        aria-label="Lọc sản phẩm theo trạng thái"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            id: "all",
            label: "Tất cả sản phẩm",
            count: statusCounts.all,
            color: "bg-[#243B53]",
            activeStyle: "border-[#243B53] bg-[#EAF0F6]",
          },
          {
            id: "published",
            label: "Đang bán",
            count: statusCounts.published,
            color: "bg-emerald-500",
            activeStyle: "border-emerald-500 bg-emerald-50/50",
          },
          {
            id: "draft",
            label: "Bản nháp",
            count: statusCounts.draft,
            color: "bg-amber-500",
            activeStyle: "border-amber-500 bg-amber-50/50",
          },
          {
            id: "archived",
            label: "Đã lưu trữ",
            count: statusCounts.archived,
            color: "bg-slate-400",
            activeStyle: "border-slate-400 bg-slate-50",
          },
        ].map((tab) => {
          const active = statusFilter === tab.id;
          const percentage =
            tab.id === "all"
              ? 100
              : statusDistributionTotal > 0
                ? Math.round((tab.count / statusDistributionTotal) * 100)
                : 0;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={cn(
                "product-summary-card group relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-xs border bg-white p-4 text-left hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243B53] focus-visible:ring-offset-2",
                active
                  ? tab.activeStyle
                  : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/60",
              )}
            >
              <span
                className={cn(
                  "absolute inset-x-0 top-0 h-[3px]",
                  tab.color,
                  active ? "opacity-100" : "opacity-45 group-hover:opacity-75",
                )}
                aria-hidden="true"
              />
              <span className="flex w-full items-center justify-between gap-3 pt-0.5">
                <span
                  className={cn(
                    "text-[13px]",
                    active ? "font-semibold text-slate-900" : "font-medium text-slate-600",
                  )}
                >
                  {tab.label}
                </span>
                {tab.id !== "all" && (
                  <span className="text-xs font-medium tabular-nums text-slate-500">
                    <AnimatedValue value={`${percentage}%`} />
                  </span>
                )}
              </span>

              <span className="flex w-full items-baseline gap-2">
                <span
                  className={cn(
                    "text-[26px] font-semibold leading-none tabular-nums tracking-tight",
                    active ? "text-slate-950" : "text-slate-800",
                  )}
                >
                  <AnimatedValue value={tab.count.toLocaleString("vi-VN")} />
                </span>
                <span className="text-xs font-medium text-slate-500">sản phẩm</span>
              </span>

              {tab.id === "all" ? (
                <span className="text-xs text-slate-500">Toàn bộ danh mục</span>
              ) : (
                <span
                  className="block h-1 w-full overflow-hidden rounded-full bg-slate-100"
                  aria-hidden="true"
                >
                  <span
                    className={cn(
                      "block h-full rounded-full transition-[width] duration-300",
                      tab.color,
                    )}
                    style={{ width: `${percentage}%` }}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {salesOverview && (
        <section aria-label="Phân tích sản phẩm" className="space-y-3">


          <div className="grid gap-3 xl:grid-cols-2">
            <article className="overflow-hidden rounded-xs border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Top sản phẩm</h3>
                </div>
                <div className="flex items-center gap-3">
                  {[{ id: "sold", label: "Lượt bán" }, { id: "favorites", label: "Yêu thích" }, { id: "revenue_vnd", label: "Doanh thu" }].map((metric) => (
                    <button key={metric.id} type="button" aria-pressed={salesMetric === metric.id} onClick={() => setSalesMetric(metric.id as typeof salesMetric)} className={cn("relative py-1.5 text-xs font-medium after:absolute after:inset-x-0 after:-bottom-[1px] after:h-0.5", salesMetric === metric.id ? "text-slate-900 after:bg-[#243B53]" : "text-slate-500 after:bg-transparent hover:text-slate-800")}>{metric.label}</button>
                  ))}
                  <select
                    aria-label="Khoảng thời gian thống kê sản phẩm"
                    disabled={salesMetric === "favorites"}
                    value={salesPeriod}
                    onChange={(event) => setSalesPeriod(event.target.value as typeof salesPeriod)}
                    className="h-7 rounded-xs border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 outline-none focus:border-[#243B53] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="7">7 ngày</option>
                    <option value="30">30 ngày</option>
                    <option value="90">90 ngày</option>
                    <option value="all">Toàn thời gian</option>
                  </select>
                </div>
              </div>
              {performanceLeader ? (
                <div className="p-4">
                  <div className="mb-2 grid grid-cols-[minmax(0,1fr)_58px_62px] gap-2 text-[10px] font-medium text-slate-400 sm:grid-cols-[minmax(0,1fr)_72px_68px]">
                    <span>Sản phẩm</span>
                    <span className="text-right">{salesMetric === "sold" ? "Đã bán" : salesMetric === "favorites" ? "Yêu thích" : "Doanh thu"}</span>
                    <span className="text-right">Xu hướng</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {performanceProducts.map((product, index) => (
                      <button key={product.id} type="button" onClick={() => navigate({ to: `/sanpham/chitiet/${product.id}` as unknown as "/" })} className="group grid w-full grid-cols-[minmax(0,1fr)_58px_62px] items-center gap-2 py-2.5 text-left sm:grid-cols-[minmax(0,1fr)_72px_68px]" title={`Mở chi tiết: ${product.name}`}>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="w-4 shrink-0 text-right text-[11px] tabular-nums text-slate-400">{index + 1}</span>
                          <span className="size-10 shrink-0 overflow-hidden bg-slate-100">
                            {productImageUrl(product.image_url) ? <img src={productImageUrl(product.image_url)!} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="flex h-full items-center justify-center text-slate-400"><Package className="size-4" /></span>}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium text-slate-800 group-hover:text-[#243B53]">{product.name}</span>
                            <span className="mt-0.5 block truncate text-[11px] text-slate-500">{product.category}{product.sku ? ` · ${product.sku}` : ""}</span>
                            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <span className={cn("block h-full rounded-full transition-[width] duration-500", salesMetric === "favorites" ? "bg-rose-500" : salesMetric === "sold" ? "bg-emerald-500" : "bg-[#243B53]")} style={{ width: `${Math.max(product.value > 0 ? 2 : 0, (product.value / performanceMax) * 100)}%` }} />
                            </span>
                          </span>
                        </span>
                        <span className="text-right text-xs font-semibold tabular-nums text-slate-800">{salesMetric === "revenue_vnd" ? `${product.value.toLocaleString("vi-VN")}₫` : product.value.toLocaleString("vi-VN")}</span>
                        {(() => {
                          const change = salesMetric === "sold"
                            ? getPeriodChange(product.sold, product.previous_sold)
                            : salesMetric === "revenue_vnd"
                              ? getPeriodChange(product.revenue_vnd, product.previous_revenue_vnd)
                              : null;
                          if (change == null) return <span className="text-right text-[10px] text-slate-300">—</span>;
                          const positive = change >= 0;
                          return <span className={cn("inline-flex justify-end items-center gap-0.5 text-[10px] font-semibold tabular-nums", positive ? "text-emerald-600" : "text-orange-500")} title="So với kỳ liền trước">
                            {positive ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}{change > 0 ? "+" : ""}{change}%
                          </span>;
                        })()}
                      </button>
                    ))}
                  </div>
                </div>
              ) : <div className="flex min-h-[210px] items-center justify-center px-4 text-sm text-slate-500">{salesMetric === "favorites" ? "Chưa có sản phẩm được yêu thích." : "Chưa có đơn giao thành công trong khoảng thời gian này."}</div>}
            </article>

            <article className="overflow-hidden rounded-xs border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">Hiệu suất danh mục</h3>
                <span className="text-[11px] text-slate-500">Top 5 · {salesPeriod === "all" ? "Toàn thời gian" : `${salesPeriod} ngày gần nhất`}</span>
              </div>
              <div className="grid gap-2.5 border-b border-slate-100 bg-gradient-to-br from-violet-50/70 via-white to-slate-50/70 p-3 sm:grid-cols-3 sm:p-4">
                {([
                  { label: "Sản phẩm đã bán", value: salesOverview.period_items_sold ?? 0, change: getPeriodChange(salesOverview.period_items_sold ?? 0, salesOverview.previous_period_items_sold), Icon: ShoppingBag, tone: "emerald" as const },
                  { label: "Doanh thu giao thành công", value: salesOverview.period_revenue_vnd ?? 0, money: true, change: getPeriodChange(salesOverview.period_revenue_vnd ?? 0, salesOverview.previous_period_revenue_vnd), Icon: DollarSign, tone: "violet" as const },
                  { label: "Lượt yêu thích hiện tại", value: salesOverview.wishlist_total ?? 0, Icon: Heart, tone: "rose" as const },
                ]).map(({ label, value, money, change, Icon, tone }) => {
                  const palette = tone === "emerald" ? "bg-emerald-50 text-emerald-700 ring-emerald-100" : tone === "violet" ? "bg-violet-50 text-violet-700 ring-violet-100" : "bg-rose-50 text-rose-700 ring-rose-100";
                  return <div key={label} className="group relative min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white p-3 shadow-[0_2px_8px_rgba(15,23,42,0.035)] transition-all hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-[0_8px_20px_rgba(124,58,237,0.08)] sm:p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-slate-500">{label}</span>
                      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset", palette)}><Icon className="size-3.5" /></span>
                    </div>
                    <div className="mt-2 flex min-w-0 items-end justify-between gap-2">
                      <strong className="truncate text-xl font-semibold leading-none tracking-tight text-slate-900 tabular-nums">{value.toLocaleString("vi-VN")}{money ? <span className="ml-0.5 text-sm">₫</span> : null}</strong>
                    </div>
                    <p className="mt-1.5 text-[10px] text-slate-400">{change != null ? "so với kỳ trước" : "tổng lượt đang lưu"}</p>
                  </div>;
                })}
              </div>
              <div className="grid divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                <div className="min-w-0 px-3 py-3 sm:px-4">
                  <div className="mb-1">
                    <h4 className="text-xs font-semibold text-slate-800">Lượt bán theo danh mục</h4>
                  </div>
                  {categoryPerformance.length ? (
                    <div className="h-[190px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={categoryPerformance} layout="vertical" margin={{ top: 4, right: 22, left: 2, bottom: 0 }}>
                          <CartesianGrid horizontal={false} stroke="#f0eaff" />
                          <XAxis type="number" hide domain={[0, categorySalesMax * 1.16]} />
                          <YAxis type="category" dataKey="name" width={78} axisLine={false} tickLine={false} tick={{ fill: "#475467", fontSize: 10 }} />
                          <Tooltip content={({ active, payload }) => {
                            const item = payload?.[0]?.payload;
                            if (!active || !item) return null;
                            return <div className="rounded-xs border border-slate-200 bg-white px-3 py-2 text-xs shadow-md"><p className="font-medium text-slate-900">{item.name}</p><p className="mt-1 text-slate-600">{Number(item.sold).toLocaleString("vi-VN")} sản phẩm đã bán</p><p className="text-slate-600">{Number(item.favorites).toLocaleString("vi-VN")} lượt yêu thích</p></div>;
                          }} />
                          <Bar dataKey="sold" fill="#8B5CF6" radius={[0, 4, 4, 0]} maxBarSize={17}>
                            <LabelList dataKey="sold" position="right" formatter={(value: number) => value.toLocaleString("vi-VN")} style={{ fill: "#475467", fontSize: 10 }} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : <div className="flex h-[190px] items-center justify-center text-xs text-slate-500">Chưa có đơn giao thành công.</div>}
                </div>
                <div className="min-w-0 px-3 py-3 sm:px-4">
                  <div className="mb-1">
                    <h4 className="text-xs font-semibold text-slate-800">Xu hướng lượt bán</h4>
                    <p className="text-[10px] text-slate-500">{salesPeriod === "all" ? "Tổng hợp theo tháng" : "Theo ngày"}</p>
                  </div>
                  {itemsSoldTrend.length ? (
                    <div className="h-[190px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={itemsSoldTrend} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
                          <CartesianGrid vertical={false} stroke="#f0eaff" />
                          <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={20} tick={{ fill: "#667085", fontSize: 9 }} />
                          <YAxis axisLine={false} tickLine={false} width={32} allowDecimals={false} tick={{ fill: "#667085", fontSize: 9 }} />
                          <Tooltip formatter={(value: number) => [`${value.toLocaleString("vi-VN")} sản phẩm`, "Đã bán"]} />
                          <Line type="monotone" dataKey="sold" stroke="#7C3AED" strokeWidth={2} dot={itemsSoldTrend.length <= 31 ? { r: 2.5, fill: "white", stroke: "#7C3AED", strokeWidth: 1.5 } : false} activeDot={{ r: 4, fill: "#7C3AED", stroke: "white", strokeWidth: 2 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : <div className="flex h-[190px] items-center justify-center text-xs text-slate-500">Chưa có dữ liệu lượt bán.</div>}
                </div>
              </div>
            </article>
          </div>
        </section>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {/* Search box */}
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Tìm tên sản phẩm hoặc SKU"
              className="h-9 rounded-xs border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-800 shadow-none placeholder:text-slate-400 focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53]"
            />
            {queryInput ? (
              <button
                type="button"
                onClick={() => setQueryInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          {/* Hierarchical category filter */}
          <Popover open={categoryPickerOpen} onOpenChange={setCategoryPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={cn(
                  "h-9 gap-1.5 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50",
                  categoryId && "border-[#243B53] text-[#243B53] bg-[#EAF0F6]",
                )}
              >
                <span>{activeCategoryLabel}</span>
                <ChevronDown className="size-3.5 text-slate-400" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-80 max-w-[calc(100vw-1.5rem)] p-2">
              <div className="mb-2 border-b border-slate-100 pb-2">
                <p className="px-2 pb-1 text-xs font-medium text-slate-500">Danh mục sản phẩm</p>
                <button
                  type="button"
                  aria-pressed={!categoryId}
                  onClick={() => {
                    setCategoryId("");
                    setPage(1);
                    setCategoryPickerOpen(false);
                  }}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-xs px-2 text-left text-sm transition-colors hover:bg-slate-100",
                    !categoryId ? "bg-slate-100 font-medium text-slate-900" : "text-slate-700",
                  )}
                >
                  <Check className={cn("size-3.5", !categoryId ? "opacity-100" : "opacity-0")} />
                  Tất cả danh mục
                </button>
              </div>
              <div className="max-h-[min(24rem,60vh)] overflow-y-auto pr-1">
                {categoryTree.length > 0 ? (
                  renderCategoryTree(categoryTree)
                ) : (
                  <p className="px-2 py-3 text-sm text-slate-500">Chưa có danh mục.</p>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* More Filters Popover */}
          <Popover
            open={filtersOpen}
            onOpenChange={(open) => {
              if (open) {
                setPriceMinDraft(priceMin);
                setPriceMaxDraft(priceMax);
                setStockDraft(stock);
              }
              setFiltersOpen(open);
            }}
          >
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={cn(
                  "h-9 gap-1.5 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50",
                  moreFilterCount > 0 && "border-[#243B53] text-[#243B53] bg-[#EAF0F6]",
                )}
              >
                <SlidersHorizontal className="size-3.5 text-slate-500" />
                <span>Bộ lọc khác</span>
                {moreFilterCount > 0 && (
                  <span className="ml-0.5 flex size-4 items-center justify-center rounded-full bg-[#243B53] text-xs font-semibold text-white">
                    {moreFilterCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[360px] max-w-[calc(100vw-1.5rem)] p-4 shadow-lg rounded-xs"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">Lọc sản phẩm</h4>
                    <p className="mt-0.5 text-xs text-slate-500">Khoảng giá và lượng tồn kho</p>
                  </div>
                  <button
                    type="button"
                    onClick={resetAdvancedFilters}
                    className="shrink-0 rounded-xs px-2 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Đặt lại
                  </button>
                </div>

                <section aria-labelledby="product-price-filter" className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <h5 id="product-price-filter" className="text-sm font-medium text-slate-800">
                      Giá bán
                    </h5>
                    <span className="text-xs text-slate-500">VND</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-xs text-slate-500">Từ</span>
                      <Input
                        inputMode="numeric"
                        aria-label="Giá bán tối thiểu"
                        placeholder="Không giới hạn"
                        value={priceMinDraft}
                        onChange={(event) =>
                          setPriceMinDraft(event.target.value.replace(/[^\d]/g, ""))
                        }
                        className="h-9 text-sm tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-slate-500">Đến</span>
                      <Input
                        inputMode="numeric"
                        aria-label="Giá bán tối đa"
                        placeholder="Không giới hạn"
                        value={priceMaxDraft}
                        onChange={(event) =>
                          setPriceMaxDraft(event.target.value.replace(/[^\d]/g, ""))
                        }
                        className="h-9 text-sm tabular-nums"
                      />
                    </label>
                  </div>
                  {priceRangeInvalid && (
                    <p role="alert" className="text-xs text-rose-700">
                      Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.
                    </p>
                  )}
                </section>

                <section aria-labelledby="product-stock-filter" className="space-y-2">
                  <h5 id="product-stock-filter" className="text-sm font-medium text-slate-800">
                    Tình trạng tồn kho
                  </h5>
                  <div role="group" aria-label="Lọc theo tồn kho" className="space-y-1">
                    {[
                      {
                        id: "",
                        title: "Tất cả mức tồn kho",
                        detail: "Không giới hạn tồn kho",
                        marker: "bg-slate-400",
                      },
                      {
                        id: "in",
                        title: "Còn hàng",
                        detail: "Trên 20 sản phẩm",
                        marker: "bg-emerald-500",
                      },
                      {
                        id: "low",
                        title: "Sắp hết hàng",
                        detail: "Từ 1 đến 20 sản phẩm",
                        marker: "bg-amber-500",
                      },
                      { id: "out", title: "Hết hàng", detail: "0 sản phẩm", marker: "bg-rose-500" },
                    ].map((option) => (
                      <button
                        key={option.id || "all-stock"}
                        type="button"
                        aria-pressed={stockDraft === option.id}
                        onClick={() => setStockDraft(option.id as StockFilter)}
                        className={cn(
                          "flex min-h-10 w-full items-center gap-3 rounded-xs border px-3 py-2 text-left transition-colors",
                          stockDraft === option.id
                            ? "border-slate-300 bg-slate-50"
                            : "border-transparent hover:bg-slate-50",
                        )}
                      >
                        <span
                          className={cn("size-2 shrink-0 rounded-full", option.marker)}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-800">
                            {option.title}
                          </span>
                          <span className="block text-xs text-slate-500">{option.detail}</span>
                        </span>
                        <Check
                          className={cn(
                            "size-4 shrink-0 text-slate-800",
                            stockDraft === option.id ? "opacity-100" : "opacity-0",
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </section>

                <div className="flex items-center justify-end border-t border-slate-200 pt-3">
                  <Button
                    type="button"
                    disabled={priceRangeInvalid}
                    onClick={applyAdvancedFilters}
                    className="h-9 rounded-xs bg-[#243B53] px-4 text-sm font-medium text-white hover:bg-[#1B2E42] disabled:opacity-50"
                  >
                    Áp dụng bộ lọc
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* View Switcher & Sort */}
        <div className="flex items-center gap-2.5 shrink-0 self-end lg:self-auto">
          {/* Table / Grid view switcher */}
          <div className="flex items-center rounded-xs border border-slate-200 bg-slate-50/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={cn(
                "flex size-8 items-center justify-center rounded-xs text-slate-500 transition-colors",
                viewMode === "table"
                  ? "bg-white text-slate-900 shadow-xs border border-slate-200/80 font-medium"
                  : "hover:text-slate-900",
              )}
              title="Xem dạng bảng"
            >
              <List className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "flex size-8 items-center justify-center rounded-xs text-slate-500 transition-colors",
                viewMode === "grid"
                  ? "bg-white text-slate-900 shadow-xs border border-slate-200/80 font-medium"
                  : "hover:text-slate-900",
              )}
              title="Xem dạng lưới"
            >
              <LayoutGrid className="size-4" />
            </button>
          </div>

          {/* Sort dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>
                  Sắp xếp:{" "}
                  {sortBy === "newest"
                    ? "Mới nhất"
                    : sortBy === "price_asc"
                      ? "Giá: thấp đến cao"
                      : sortBy === "price_desc"
                        ? "Giá: cao đến thấp"
                        : sortBy === "name_asc"
                          ? "Tên: A–Z"
                          : "Tồn kho"}
                </span>
                <ChevronDown className="size-3.5 text-slate-400" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 p-1">
              {[
                { id: "newest", label: "Mới nhất" },
                { id: "price_asc", label: "Giá: thấp đến cao" },
                { id: "price_desc", label: "Giá: cao đến thấp" },
                { id: "name_asc", label: "Tên: A–Z" },
                { id: "stock_desc", label: "Tồn kho: nhiều đến ít" },
              ].map((s) => (
                <DropdownMenuItem
                  key={s.id}
                  onClick={() => setSortBy(s.id)}
                  className="cursor-pointer text-sm"
                >
                  <Check
                    className={cn("mr-2 size-3.5", sortBy === s.id ? "opacity-100" : "opacity-0")}
                  />
                  {s.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Bulk actions banner */}
      {selectedCount > 0 && (canWrite || canPublish || canDelete) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-700">
          <span className="font-medium">Đã chọn {selectedCount} sản phẩm</span>
          <div className="flex items-center gap-2">
            {canPublish && (
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={bulkPublish}
                className="h-8 rounded-xs bg-white border-slate-200 text-sm text-[#243B53] hover:bg-[#EAF0F6]"
              >
                Đăng bán
              </Button>
            )}
            {canWrite && (
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={bulkDraft}
                className="h-8 rounded-xs border-amber-200 bg-white text-sm text-amber-700 hover:bg-amber-50"
              >
                Chuyển bản nháp
              </Button>
            )}
            {canWrite && (
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={bulkArchive}
                className="h-8 rounded-xs border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-50"
              >
                Lưu trữ
              </Button>
            )}
            {canDelete && (
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={bulkDestroy}
                className="h-8 rounded-xs bg-white border-red-200 text-sm text-red-600 hover:bg-red-50"
              >
                Xóa
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={bulkBusy}
              onClick={() => setSelected(new Set())}
              className="h-8 text-sm text-slate-500 hover:text-slate-800"
            >
              Bỏ chọn
            </Button>
          </div>
        </div>
      )}

      {/* Main Content: Table or Grid */}
      <AnimatedPanel transitionKey={`${statusFilter}:${viewMode}`} className="min-w-0">
        {viewMode === "table" ? (
          <div className="admin-table-frame overflow-hidden rounded-xs border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[860px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[44px]" />
                  <col />
                  <col className="w-[145px]" />
                  <col className="w-[125px]" />
                  <col className="w-[120px]" />
                  <col className="w-[130px]" />
                  <col className="w-[64px]" />
                  <col className="w-[64px]" />
                  <col className="w-[76px]" />
                  <col className="w-[44px]" />
                </colgroup>
                <thead className="border-b border-slate-200 bg-white text-xs font-medium text-slate-500">
                  <tr>
                    <th className="w-11 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Chọn tất cả"
                        checked={allFilteredSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someFilteredSelected && !allFilteredSelected;
                        }}
                        onChange={toggleAllFiltered}
                        className="size-4 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                      />
                    </th>
                    <th className="px-3 py-2.5 font-medium">Sản phẩm</th>
                    <th className="px-3 py-2.5 font-medium">Danh mục</th>
                    <th className="px-3 py-2.5 text-right font-medium">Giá bán</th>
                    <th className="px-3 py-2.5 text-right font-medium">Tồn kho</th>
                    <th className="px-3 py-2.5 font-medium">Trạng thái</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium">Đã bán</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium">Lượt xem</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium">Lượt tim</th>
                    <th className="px-2 py-2.5" aria-label="Thao tác" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && items.length === 0
                    ? Array.from({ length: 5 }, (_, index) => (
                      <tr key={`product-loading-${index}`} className="h-[62px]">
                        <td className="px-3 py-3">
                          <div className="size-4  rounded bg-slate-100" />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-3">
                            <div className="size-10  rounded-xs bg-slate-100" />
                            <div className="space-y-2">
                              <div className="h-3 w-40  rounded bg-slate-100" />
                              <div className="h-2.5 w-28  rounded bg-slate-100" />
                            </div>
                          </div>
                        </td>
                        <td colSpan={8}>
                          <div className="mx-3 h-3  rounded bg-slate-100" />
                        </td>
                      </tr>
                    ))
                    : items.map((p) => {
                      const thumb = productImageUrl(p.images?.[0] ?? p.media?.[0]?.url);
                      const isChecked = selected.has(p.id);
                      const sku = p.variants?.[0]?.sku ?? `EL-${p.id.slice(0, 6).toUpperCase()}`;
                      const categoryName = p.category?.name ?? "Chung";
                      const stockTotal = p.stock_total ?? 0;
                      const isLow = stockTotal > 0 && stockTotal <= 20;
                      const isOut = stockTotal === 0;

                      return (
                        <tr
                          key={p.id}
                          onClick={(event) => {
                            if ((event.target as HTMLElement).closest("button, input, a, [role='menuitem']")) return;
                            openDetail(p);
                          }}
                          className={cn(
                            "h-[62px] cursor-pointer transition-colors hover:bg-slate-50",
                            isChecked && "bg-[#EAF0F6]",
                          )}
                        >
                          {/* Checkbox */}
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Chọn ${p.name}`}
                              checked={isChecked}
                              onChange={() => toggleOne(p.id)}
                              className="size-4 rounded-xs border-slate-300 text-[#243B53] focus:ring-[#243B53]"
                            />
                          </td>

                          {/* Product: thumbnail, name and SKU */}
                          <td className="min-w-0 px-3 py-2.5">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="size-10 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-100">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={p.name}
                                    className="h-full w-full object-cover object-center"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm font-medium text-slate-400">
                                    {p.name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => openDetail(p)}
                                  className="block w-full truncate text-left text-sm font-semibold text-slate-900 transition-colors hover:text-[#243B53]"
                                  title={p.name}
                                >
                                  {p.name}
                                </button>
                                <p
                                  className="mt-0.5 truncate text-xs font-medium text-slate-500"
                                  title={sku}
                                >
                                  {sku} · {p.variants?.length ?? 0} biến thể
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Category */}
                          <td
                            className="truncate px-3 py-3 text-sm text-slate-600"
                            title={categoryName}
                          >
                            {categoryName}
                          </td>

                          {/* Price */}
                          <td className="px-3 py-3 text-right text-sm font-medium text-slate-900 tabular-nums">
                            {formatPrice(Number(p.price_vnd))}
                          </td>

                          {/* Inventory status and count */}
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex flex-col items-end gap-0.5">
                              <span className="text-sm font-semibold text-slate-900 tabular-nums">
                                {stockTotal}
                              </span>
                              {isOut ? (
                                <span className="text-xs font-medium text-rose-700">
                                  Hết hàng
                                </span>
                              ) : isLow ? (
                                <span className="text-xs font-medium text-amber-700">
                                  Sắp hết
                                </span>
                              ) : (
                                <span className="text-xs text-slate-500">còn hàng</span>
                              )}
                            </div>
                          </td>

                          {/* Publication status */}
                          <td className="px-3 py-3">
                            {p.status === "published" ? (
                              <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                Đang bán
                              </span>
                            ) : p.status === "draft" ? (
                              <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                                <span className="size-1.5 rounded-full bg-slate-400" />
                                Bản nháp
                              </span>
                            ) : (
                              <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                                <span className="size-1.5 rounded-full bg-slate-400" />
                                Đã lưu trữ
                              </span>
                            )}
                          </td>

                          {/* Product views */}
                          <td className="px-2 py-3 text-left text-sm font-medium tabular-nums text-slate-700">
                            {Number(p.sold_count ?? 0).toLocaleString("vi-VN")}
                          </td>

                          {/* Product views */}
                          <td className="px-2 py-3 text-left text-sm tabular-nums text-slate-600">
                            {Number(p.view_count ?? 0).toLocaleString("vi-VN")}
                          </td>

                          {/* Product favorites */}
                          <td className="px-2 py-3 text-left text-sm tabular-nums text-slate-600">
                            {Number(p.wishlist_count ?? 0).toLocaleString("vi-VN")}
                          </td>

                          {/* Actions */}
                          <td className="px-2 py-3 text-right">
                            <DropdownMenu modal={false}>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8 rounded-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="w-48 p-1 shadow-lg rounded-xs"
                              >
                                <DropdownMenuItem
                                  onClick={() => openDetail(p)}
                                  className="cursor-pointer text-sm font-medium"
                                >
                                  <Eye className="size-3.5 mr-2 text-slate-500" />
                                  Xem chi tiết
                                </DropdownMenuItem>
                                {canWrite && (
                                  <DropdownMenuItem
                                    onClick={() => openEdit(p)}
                                    className="cursor-pointer text-sm font-medium text-[#243B53]"
                                  >
                                    <Pencil className="size-3.5 mr-2 text-[#243B53]" />
                                    Chỉnh sửa
                                  </DropdownMenuItem>
                                )}
                                {canReadInventory && (
                                  <DropdownMenuItem
                                    onClick={() => setStockDetail(p)}
                                    className="cursor-pointer text-sm"
                                  >
                                    <Boxes className="size-3.5 mr-2 text-slate-500" />
                                    Xem chi tiết tồn kho
                                  </DropdownMenuItem>
                                )}
                                {canReadInventory && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      onNavigate?.("inventory", {
                                        productId: p.id,
                                        productName: p.name,
                                      })
                                    }
                                    className="cursor-pointer text-sm"
                                  >
                                    Quản lý tồn kho
                                  </DropdownMenuItem>
                                )}
                                {(canWrite || canPublish || canDelete) && (
                                  <DropdownMenuSeparator />
                                )}
                                {p.status === "published"
                                  ? canWrite && (
                                    <DropdownMenuItem
                                      onClick={() => updateStatus(p, "draft")}
                                      className="cursor-pointer text-sm text-amber-600"
                                    >
                                      Chuyển về bản nháp
                                    </DropdownMenuItem>
                                  )
                                  : canPublish && (
                                    <DropdownMenuItem
                                      onClick={() => updateStatus(p, "published")}
                                      className="cursor-pointer text-sm text-emerald-600"
                                    >
                                      Đăng bán sản phẩm
                                    </DropdownMenuItem>
                                  )}
                                {canDelete && (
                                  <DropdownMenuItem
                                    onClick={() => remove(p)}
                                    className="cursor-pointer text-sm text-red-600 focus:text-red-700"
                                  >
                                    Xóa sản phẩm
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Empty state */}
            {!loading && !loadError && items.length === 0 && (
              <div className="flex flex-col items-center justify-center p-12 text-center">
                <Package className="size-10 text-slate-300" />
                <h3 className="mt-3 text-slate-800 admin-subsection-title">
                  Không tìm thấy sản phẩm
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Thử thay đổi từ khóa tìm kiếm hoặc xóa các bộ lọc đang áp dụng.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearAllFilters}
                  className="mt-4 rounded-xs text-sm"
                >
                  Xóa tất cả bộ lọc
                </Button>
              </div>
            )}
            {!loading && loadError && (
              <div className="flex flex-col items-center justify-center p-12 text-center">
                <Package className="size-8 text-slate-400" />
                <h3 className="mt-3 text-slate-800 admin-subsection-title">
                  Chưa tải được danh sách sản phẩm
                </h3>
                <p className="mt-1 text-sm text-slate-500">Kiểm tra kết nối rồi thử lại.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void load()}
                  className="mt-4 rounded-xs text-sm"
                >
                  Thử tải lại
                </Button>
              </div>
            )}
          </div>
        ) : (
          /* Grid View */
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {items.map((p) => {
              const thumb = productImageUrl(p.images?.[0] ?? p.media?.[0]?.url);
              const sku = p.variants?.[0]?.sku ?? `EL-${p.id.slice(0, 6).toUpperCase()}`;
              const stockTotal = p.stock_total ?? 0;
              const isLow = stockTotal > 0 && stockTotal <= 20;
              const isOut = stockTotal === 0;

              return (
                <div
                  key={p.id}
                  className="group flex flex-col overflow-hidden rounded-xs border border-slate-200/90 bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  <div
                    className="relative aspect-4/3 w-full overflow-hidden bg-slate-100 cursor-pointer"
                    onClick={() => openDetail(p)}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={p.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm font-medium text-slate-400">
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    {/* Floating Status Badge */}
                    <div className="absolute top-2.5 right-2.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border bg-white/95 px-2.5 py-0.5 text-sm font-semibold shadow-xs",
                          p.status === "published"
                            ? "border-emerald-200 text-emerald-700"
                            : p.status === "archived"
                              ? "border-slate-200 text-slate-600"
                              : "border-slate-200 text-slate-700",
                        )}
                      >
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            p.status === "published"
                              ? "bg-emerald-500"
                              : p.status === "archived"
                                ? "bg-slate-400"
                                : "bg-slate-500",
                          )}
                        />
                        {p.status === "published"
                          ? "Đang bán"
                          : p.status === "archived"
                            ? "Đã lưu trữ"
                            : "Bản nháp"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center justify-between text-sm font-medium text-slate-500">
                      <span className="tabular-nums font-semibold text-slate-700">{sku}</span>
                      <span className="font-semibold text-slate-800">
                        {p.category?.name ?? "Chung"}
                      </span>
                    </div>
                    <h3
                      onClick={() => openDetail(p)}
                      className="mt-1.5 cursor-pointer text-slate-950 hover:text-[#243B53] line-clamp-1 admin-subsection-title"
                    >
                      {p.name}
                    </h3>
                    <p className="mt-1 text-sm font-medium text-slate-600 line-clamp-2">
                      {p.material || (p.description ? p.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "")}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            isOut ? "bg-rose-500" : isLow ? "bg-amber-500" : "bg-emerald-500",
                          )}
                        />
                        <span className="font-semibold text-slate-900">{stockTotal} còn hàng</span>
                      </div>
                      <span className="text-sm font-semibold text-slate-950">
                        {formatPrice(Number(p.price_vnd))}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AnimatedPanel>

      <AdminPagination
        count={total}
        page={page}
        pageSize={limit}
        noun="sản phẩm"
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setLimit(size);
          setPage(1);
        }}
      />

      {/* Stock Details Modal */}
      <Dialog open={!!stockDetail} onOpenChange={(open) => !open && setStockDetail(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-hidden rounded-xs bg-white p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 admin-section-title">
              Chi tiết tồn kho
            </DialogTitle>
            <p className="text-sm text-slate-500">{stockDetail?.name}</p>
          </DialogHeader>

          <div className="mt-4 overflow-hidden rounded-xs border border-slate-200">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 text-left">Màu</th>
                  <th className="px-3 py-2.5 text-left">Kích cỡ</th>
                  <th className="px-3 py-2.5 text-left">SKU</th>
                  <th className="px-3 py-2.5 text-right">Khả dụng</th>
                  <th className="px-3 py-2.5 text-right">Đã giữ</th>
                  <th className="px-3 py-2.5 text-right">Thực có</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(stockDetail?.variants ?? []).map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/50">
                    <td className="px-3 py-2.5 font-medium text-slate-800">
                      {v.color?.name ?? "Tiêu chuẩn"}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{v.size?.label ?? "M"}</td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-500">{v.sku}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-600">
                      {v.available ?? v.on_hand ?? 0}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-400">{v.reserved ?? 0}</td>
                    <td className="px-3 py-2.5 text-right text-slate-700">{v.on_hand ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DialogFooter className="mt-5 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!stockDetail) return;
                const id = stockDetail.id;
                const name = stockDetail.name;
                setStockDetail(null);
                onNavigate?.("inventory", { productId: id, productName: name });
              }}
              className="rounded-xs text-sm"
            >
              <PackagePlus className="mr-1.5 size-3.5 text-slate-500" />
              Tạo phiếu nhập kho
            </Button>
            <Button
              type="button"
              onClick={() => setStockDetail(null)}
              className="rounded-xs bg-slate-900 text-sm text-white"
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
