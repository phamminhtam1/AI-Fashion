import type {
  ChannelItem,
  ColorwayItem,
  ProductVariantItem,
  RecentActivityItem,
} from "./types";

export const COLORWAY_PRESETS = [
  { name: "Nâu vàng", hex: "#c19a6b", sku: "CAM" },
  { name: "Đen", hex: "#111111", sku: "BLK" },
  { name: "Xanh đậm", hex: "#1b2a4a", sku: "NVY" },
  { name: "Be", hex: "#e8d8c8", sku: "BGE" },
  { name: "Xám than", hex: "#4b5563", sku: "GRY" },
  { name: "Đỏ rượu", hex: "#800020", sku: "BUR" },
  { name: "Xanh ô liu", hex: "#556b2f", sku: "OLV" },
  { name: "Trắng ngà", hex: "#f5f5f0", sku: "WHT" },
];

export const COLORWAY_PALETTE = [
  "#1d1d1f", // Graphite / Chàm
  "#D97706", // Hổ phách / Cam
  "#059669", // Xanh ngọc / Lục
  "#DC2626", // Đỏ đun
  "#7C3AED", // Tím violet
  "#0891B2", // Xanh cyan
  "#475569", // Xám than
  "#DB2777", // Hồng sen
];

export const DEFAULT_COLORWAYS: ColorwayItem[] = [
  {
    id: "cw-1",
    name: "Màu 1",
    colorHex: "#1d1d1f",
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

export const DEFAULT_KEY_FEATURES = [
  "Vải len pha cao cấp",
  "Phom dáng vừa vặn",
  "Lót toàn bộ, mang lại cảm giác thoải mái",
  "Dáng dài vừa",
];

export const DEFAULT_IMAGES = [
  "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1544441893-675973e31985?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&auto=format&fit=crop&q=80",
];

export const DEFAULT_VARIANTS: ProductVariantItem[] = [
  {
    id: "var-1",
    color: "Màu 1",
    colorHex: "#1d1d1f",
    size: "S",
    sku: "EL-COAT-M1-S",
    stock: 42,
    price: 349,
    status: "in_stock",
    swatch: DEFAULT_COLORWAYS[0]?.images[0],
    colorwayId: "cw-1",
  },
  {
    id: "var-2",
    color: "Màu 1",
    colorHex: "#1d1d1f",
    size: "M",
    sku: "EL-COAT-M1-M",
    stock: 38,
    price: 349,
    status: "in_stock",
    swatch: DEFAULT_COLORWAYS[0]?.images[0],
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
    swatch: DEFAULT_COLORWAYS[1]?.images[0],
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
    swatch: DEFAULT_COLORWAYS[1]?.images[0],
    colorwayId: "cw-2",
  },
];

export const DEFAULT_CHANNELS: ChannelItem[] = [
  { name: "Online Store", status: "published" },
  { name: "Instagram Shop", status: "draft" },
  { name: "Marketplace", status: "scheduled", scheduledDate: "15/01/2025" },
];

export const DEFAULT_ACTIVITIES: RecentActivityItem[] = [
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
