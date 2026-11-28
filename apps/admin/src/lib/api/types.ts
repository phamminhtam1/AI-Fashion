export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  status: string;
  parent_id: string | null;
  linked_child_ids?: string[];
  image_url?: string | null;
  seo_title: string | null;
  seo_description: string | null;
  product_count: number;
  product_ids: string[];
  depth?: number;
  child_count?: number;
  is_leaf?: boolean;
};

export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  primary_category_id?: string;
  collection_id?: string | null;
  collection_name?: string | null;
  collection?: { id: string; name: string; slug: string; category?: string } | null;
  occasion_id?: string | null;
  occasion_name?: string | null;
  description: string;
  material: string | null;
  status: string;
  view_count: number;
  sold_count?: number;
  wishlist_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
  category: { slug: string; name: string } | null;
  occasion: string | null;
  size_chart: { id: string; name: string; unit: string } | null;
  is_new: boolean;
  best_seller: boolean;
  price_vnd: number;
  sale_compare_vnd: number | null;
  cost_vnd?: number | null;
  images: string[];
  media?: Array<{
    asset_id: string;
    url: string;
    alt: string | null;
    is_cover: boolean;
    colorway_id?: string | null;
  }>;
  colorways?: Array<{
    id: string;
    sort_order: number;
    thumbnail?: string | null;
    images?: string[];
  }>;
  variants: Array<{
    id: string;
    sku: string;
    price_vnd: number;
    cost_vnd?: number | null;
    status?: string;
    colorway_id?: string;
    size_id?: string;
    image_url?: string | null;
    color?: { code: string; name: string; hex?: string | null };
    size?: { code: string; label: string };
    color_name?: string;
    size_label?: string;
    on_hand?: number;
    reserved?: number;
    available?: number;
    reorder_point?: number;
  }>;
  sizes?: Array<{ code: string; label: string }>;
  colors?: Array<{ code: string; name: string; hex?: string | null }>;
  size_stocks?: Array<{ size_id: string; size_code: string; size_label: string; qty: number }>;
  stock_total?: number;
};

export type InventoryItem = {
  warehouse_id: string;
  warehouse_code?: string | null;
  variant_id: string;
  sku: string;
  barcode?: string | null;
  price_vnd?: number;
  cost_vnd?: number | null;
  image_url?: string | null;
  product_id: string;
  product_name: string;
  category_name?: string | null;
  color_name: string;
  color_hex?: string | null;
  size_code: string;
  size_label: string;
  size_sort_order?: number;
  on_hand: number;
  reserved: number;
  available: number;
  reorder_point: number;
};

export type InventoryMovement = {
  id: string;
  created_at: string;
  delta_qty: number;
  unit_cost_vnd: number | null;
  variant_id: string;
  sku: string;
  product_id: string;
  product_name: string;
  color_name: string;
  color_hex: string | null;
  size_label: string;
  document_id: string | null;
  document_code: string | null;
  document_type: string | null;
  document_reason: string | null;
  actor_name: string | null;
};

export type InventoryDocumentListItem = {
  id: string;
  code: string;
  type: string;
  status: string;
  reason: string;
  line_count: number;
  total_qty?: number;
  total_amount_vnd?: number;
  requested_by: string;
  requested_by_name?: string | null;
  requested_by_role?: string | null;
  approved_by: string | null;
  approved_by_name?: string | null;
  approved_by_role?: string | null;
  created_at: string;
  posted_at: string | null;
};

export type InventoryDocumentDetail = {
  id: string;
  code: string;
  type: string;
  status: string;
  reason: string;
  created_at: string;
  posted_at: string | null;
  requested_by: string;
  approved_by: string | null;
  requested_by_name: string | null;
  requested_by_role: string | null;
  approved_by_name: string | null;
  approved_by_role: string | null;
  lines: Array<{
    id: string;
    variant_id: string;
    product_id?: string;
    barcode?: string | null;
    image_url?: string | null;
    qty: number;
    direction: string;
    unit_cost_vnd: number | null;
    sku: string;
    product_name: string;
    color_name: string;
    size_label: string;
  }>;
};

export type ProductMeta = {
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    parent_id?: string | null;
    linked_child_ids?: string[];
    depth?: number;
    child_count?: number;
    is_leaf?: boolean;
  }>;
  colors: Array<{ id: string; code: string; name: string; hex: string | null }>;
  sizes: Array<{ id: string; code: string; label: string }>;
  size_charts: Array<{ id: string; name: string; unit: string }>;
  occasions: Array<{ id: string; code: string; name: string; slug: string }>;
  collections?: Array<{
    id: string;
    name: string;
    slug: string;
    category?: string;
    status?: string;
    is_featured?: boolean;
  }>;
};

export type SizeRow = {
  id: string;
  code: string;
  label: string;
  sort_order: number;
  variant_count: number;
};

export type ColorRow = {
  id: string;
  code: string;
  name: string;
  hex: string | null;
  variant_count: number;
};

export type CustomerSegment = "white" | "silver" | "golden" | "platinum" | "black";

export type CustomerAddress = {
  id: string;
  recipient_name: string;
  phone: string;
  address_line: string;
  administrative_units: Record<string, string>;
  is_default: boolean;
  created_at: string;
};

export type CustomerOrderItem = {
  id: string;
  product_id?: string;
  variant_id?: string;
  sku: string;
  product_name: string;
  size_label: string | null;
  color_label?: string | null;
  image_url?: string | null;
  unit_price_vnd: number;
  qty: number;
  line_total_vnd: number;
};

export type CustomerOrderSummary = {
  id: string;
  order_number: string;
  status: string;
  grand_total_vnd: number;
  subtotal_vnd?: number;
  shipping_vnd?: number;
  discount_vnd?: number;
  discount_code?: string | null;
  payment_method: string;
  payment_status: string;
  paid_at?: string | null;
  payment_ref?: string | null;
  placed_at: string;
  fulfillment_status?: string;
  fulfilled_at?: string | null;
  inventory_doc_code?: string | null;
  items?: CustomerOrderItem[];
};

export type CustomerAnalytics = {
  total_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  pending_orders?: number;
  total_spent_vnd: number;
  pending_spent_vnd?: number;
  cancelled_spent_vnd?: number;
  aov_vnd: number;
  first_order_at: string | null;
  last_order_at: string | null;
  days_since_last_order: number | null;
  top_sizes: Array<{ size: string; count: number }>;
  top_products: Array<{
    name: string;
    count: number;
    total_vnd: number;
    image_url?: string | null;
  }>;
};

export type CustomerOverviewMetrics = {
  total_customers: number;
  active_customers: number;
  avg_orders_per_customer: number;
  avg_order_value_vnd: number;
  repeat_customer_rate: number;
};

export type AdminReview = {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  status: "published" | "hidden" | string;
  created_at: string;
  reply: string | null;
  replied_at: string | null;
  replied_by_name: string | null;
  customer: { id: string; name: string; email: string | null };
  product: { id: string; name: string; slug: string; image_url: string | null; sku: string };
  order_number: string;
};

export type AdminReviewsResponse = {
  items: AdminReview[];
  products: Array<{ id: string; name: string }>;
  total: number;
  page: number;
  limit: number;
  summary: {
    total: number;
    average: number;
    replied: number;
    unanswered: number;
    published: number;
    hidden: number;
    rating_counts: Record<number, number>;
  };
};

export type Customer = {
  rewards?: {
    balance: number;
    items: Array<{ id: string; kind: "earned" | "redeemed" | "released" | "reversed"; points: number; created_at: string; order_number: string | null }>;
  };
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  segment: CustomerSegment;
  status: "active" | "blocked";
  total_spent_vnd: number;
  internal_note?: string;
  address_count?: number;
  default_address?: string | null;
  city?: string | null;
  order_count?: number;
  last_order_at?: string | null;
  addresses?: CustomerAddress[];
  orders?: CustomerOrderSummary[];
  analytics?: CustomerAnalytics;
  created_at: string;
  updated_at: string;
};

export type Overview = {
  published_products: number;
  draft_products: number;
  low_stock_skus: number;
  pending_inventory_docs: number;
  customer_total: number;
  total_revenue_vnd?: number;
  total_orders?: number;
  pending_orders?: number;
  confirmed_orders?: number;
  cancelled_orders?: number;
  today_revenue_vnd?: number;
  today_orders?: number;
  orders_by_status?: Array<{ status: string; count: number }>;
  order_stage_distribution?: Array<{ status: string; count: number }>;
  revenue_by_day?: Array<{ date: string; revenue: number; orders: number }>;
  revenue_by_hour?: Array<{ hour: string; label: string; revenue: number; orders: number; items: number }>;
  recent_orders?: Array<{
    fulfillment_status?: string;
    id: string;
    order_number: string;
    status: string;
    grand_total_vnd: number;
    payment_method: string;
    payment_status: string;
    placed_at: string;
    customer_name: string;
  }>;
  top_selling_products?: Array<{
    product_name: string;
    total_qty: number;
    total_amount: number;
  }>;
  total_items_sold?: number;
  new_customers?: number;
  trends?: Partial<Record<"revenue" | "orders" | "customers" | "items", number>>;
  revenue_by_category?: Array<{ name: string; percent: number }>;
  top_products?: Array<{
    id: string;
    name: string;
    sku: string;
    category: string;
    sold: number;
    revenue_vnd: number;
    previous_sold?: number | null;
    previous_revenue_vnd?: number | null;
    image_url?: string | null;
  }>;
  top_wishlisted_products?: Array<{
    id: string;
    name: string;
    category: string;
    favorites: number;
    image_url?: string | null;
  }>;
  wishlist_total?: number;
  product_views_total?: number;
  collection_views_total?: number;
  top_viewed_collections?: Array<{ id: string; name: string; view_count: number; image_url?: string | null }>;
  category_performance?: Array<{
    name: string;
    sold: number;
    revenue_vnd: number;
    favorites: number;
  }>;
  period_items_sold?: number;
  period_revenue_vnd?: number;
  previous_period_items_sold?: number | null;
  previous_period_revenue_vnd?: number | null;
  items_sold_by_day?: Array<{ date: string; sold: number }>;
  sales_channels?: Array<{ key: string; name: string; percent: number; orders: number }>;
  active_promotions?: Array<{
    id: string;
    name: string;
    description?: string | null;
    discount_label: string;
    start_at: string;
    end_at: string;
    status: string;
    image_url?: string | null;
  }>;
  customers_by_segment: Array<{ segment: string; count: number }>;
  products_by_status: Array<{ status: string; count: number }>;
  low_stock_by_category: Array<{ category_name: string; sku_count: number }>;
  inventory_docs_by_type: Array<{ type: string; count: number }>;
  recent_inventory_docs: Array<{
    id: string;
    code: string;
    type: string;
    status: string;
    created_at: string;
  }>;
};

export type SizeChart = {
  id: string;
  name: string;
  unit: string;
  instructions: string | null;
  product_count?: number;
  measurements: Array<{
    id?: string;
    size_id: string;
    size_code: string;
    size_label: string;
    measurement_code: string;
    min_value: number;
    max_value: number;
  }>;
};

export type SocialConnection = {
  id: string;
  instagramUserId: string;
  username: string;
  pageId?: string;
  status: string;
  autoReplyEnabled: boolean;
  tokenExpiresAt: string | null;
  createdAt: string;
  accountName?: string;
  followers?: number;
  following?: number;
  mediaCount?: number;
  avatarUrl?: string | null;
};

export type SocialContentItem = {
  id: string;
  connectionId: string | null;
  title: string;
  caption: string;
  mediaType: "IMAGE" | "CAROUSEL" | "REELS";
  mediaUrls: string[];
  source: string;
  status: string;
  scheduledAt: string | null;
  externalPostId: string | null;
  permalink: string | null;
  publishedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt?: string | null;
  approvedAt?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  createdById?: string | null;
  creatorName?: string | null;
  views?: number;
  likes?: number;
  comments?: number;
  saves?: number;
  shares?: number;
  reach?: number;
  impressions?: number;
  lastSyncedAt?: string | null;
  metadata?: {
    cta?: { label: string; url: string };
    products?: Array<{ id: string; name: string; code: string; img: string }>;
    hashtags?: string[];
  } | null;
};

export type SocialInteraction = {
  id: string;
  authorUsername: string | null;
  message: string;
  kind: string;
  status: string;
  aiReply: string | null;
  escalationReason: string | null;
  createdAt: string;
  repliedAt?: string | null;
};

export type SocialInboxComment = SocialInteraction & {
  channel: "instagram";
  post: SocialContentItem | null;
  connection: SocialConnection | null;
};

export type SocialConversation = {
  id: string;
  connectionId: string;
  name: string;
  handle: string;
  channel: "instagram";
  unread: number;
  updatedAt: string;
  messages: Array<{
    id: string;
    text: string;
    direction: "inbound" | "outbound";
    createdAt: string;
  }>;
};

export type SocialReplyKeyword = {
  id: string;
  connectionId: string | null;
  keyword: string;
  createdAt: string;
};

export type SocialOverview = {
  connections: SocialConnection[];
  content: SocialContentItem[];
  interactions: SocialInteraction[];
  metrics: Array<{
    id: string;
    contentId: string;
    impressions: number;
    reach: number;
    likes: number;
    comments: number;
    saves: number;
    shares: number;
    linkClicks: number;
    attributedOrders: number;
    attributedRevenueVnd: number;
    capturedAt: string;
  }>;
};

export type SocialPlatformSettings = {
  appId: string;
  graphVersion: string;
  redirectUri: string;
  webhookUrl: string;
  hasAppSecret: boolean;
  hasWebhookVerifyToken: boolean;
  source: "database" | "environment";
};

export type AdminStoreSettings = {
  brand: { name: string; tagline: string; supportEmail: string; supportPhone: string };
  payments: { codEnabled: boolean; bankEnabled: boolean };
  shipping: {
    freeShippingFromVnd: number;
    feeVnd: number;
    cityDeliveryDays: string;
    otherDeliveryDays: string;
  };
  returns: { returnWindowDays: number; refundWindow: string; conditions: string };
  notifications: { newOrder: boolean; paymentSuccess: boolean; lowStock: boolean };
  bankTransferConfigured: boolean;
  updatedAt: string | null;
};

export type AdminNotification = {
  id: string;
  kind: "new_order" | "payment_success" | "low_stock";
  title: string;
  message: string;
  created_at: string;
  order_number?: string;
};

export type DiscountCodeAppliedProduct = {
  id: string;
  name: string;
  sku?: string;
  category?: string;
  image_url?: string | null;
};

export type DiscountCode = {
  id: string;
  code: string;
  name: string;
  type: "percent" | "fixed" | "free_shipping" | "bxgy" | string;
  value: number;
  min_order_vnd: number;
  max_discount_vnd: number | null;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  usage_count: number;
  status: "active" | "disabled" | "draft" | "paused" | string;
  description?: string | null;
  image_url?: string | null;
  banner_url?: string | null;
  apply_scope?: "all" | "category" | "products";
  products?: DiscountCodeAppliedProduct[];
  applied_category_ids?: string[];
  customer_group?: "all" | "member" | "new" | "selected";
  per_customer_limit?: number | null;
  apply_on_sale?: boolean;
  show_on_homepage?: boolean;
  stackable?: boolean;
  created_by_id?: string | null;
  updated_by_id?: string | null;
  created_by_name?: string | null;
  updated_by_name?: string | null;
  created_at: string;
  updated_at: string;
};

export type DiscountCodeInput = {
  code: string;
  name: string;
  type: "percent" | "fixed" | "free_shipping" | "bxgy";
  value: number;
  min_order_vnd?: number;
  max_discount_vnd?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  usage_limit?: number | null;
  status?: "active" | "disabled" | "draft" | "paused";
  description?: string | null;
  image_url?: string | null;
  banner_url?: string | null;
  apply_scope?: "all" | "category" | "products";
  products?: DiscountCodeAppliedProduct[];
  applied_category_ids?: string[];
  customer_group?: "all" | "member" | "new" | "selected";
  per_customer_limit?: number | null;
  apply_on_sale?: boolean;
  show_on_homepage?: boolean;
  stackable?: boolean;
};

export type AiApiKey = {
  id: string;
  provider: string;
  label: string;
  maskedKey: string;
  status: "ACTIVE" | "RATE_LIMITED" | "EXHAUSTED" | "REVOKED" | "DISABLED" | string;
  creditsRemaining: number | null;
  cooldownUntil: string | null;
  priority: number;
  successCount: number;
  errorCount: number;
  lastErrorMessage: string | null;
  lastUsedAt: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type CreateAiKeyInput = {
  provider?: string;
  label: string;
  rawKey: string;
  priority?: number;
};

export type AdminCollection = {
  id: string;
  name: string;
  slug: string;
  category: string;
  description?: string | null;
  cover_image_url: string | null;
  hero_image_url: string | null;
  gallery_images?: Array<{ url: string; layout: "half" | "wide" }>;
  sort_order: number;
  is_featured: boolean;
  status: "published" | "draft" | "archived" | string;
  view_count: number;
  product_count: number;
  product_ids?: string[];
  created_at: string;
  updated_at: string;
};

export type BannerPlacement = "home_hero" | "home_mid_campaign" | "home_editorial";

export type AdminBanner = {
  id: string;
  placement: BannerPlacement | string;
  title: string | null;
  cta_label: string | null;
  target_url: string | null;
  desktop_asset_id: string | null;
  mobile_asset_id: string | null;
  desktop_image_url: string | null;
  mobile_image_url: string | null;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
  status: "published" | "draft" | "archived" | string;
  created_at: string;
  updated_at: string;
};
