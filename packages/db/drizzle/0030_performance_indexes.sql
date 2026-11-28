CREATE INDEX IF NOT EXISTS "products_status_published_at_idx" ON "products" ("status", "published_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "products_primary_category_id_idx" ON "products" ("primary_category_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_variants_product_status_idx" ON "product_variants" ("product_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_media_product_sort_idx" ON "product_media" ("product_id", "sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_colorways_product_sort_idx" ON "product_colorways" ("product_id", "sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "inventory_balances_warehouse_variant_idx" ON "inventory_balances" ("warehouse_id", "variant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_customer_placed_idx" ON "orders" ("customer_id", "placed_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_placed_at_idx" ON "orders" ("placed_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_expiry_scan_idx" ON "orders" ("status", "payment_method", "payment_status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_items_order_id_idx" ON "order_items" ("order_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_items_product_id_idx" ON "order_items" ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_reviews_product_status_created_idx" ON "product_reviews" ("product_id", "status", "created_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_reviews_customer_id_idx" ON "product_reviews" ("customer_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wishlist_items_product_id_idx" ON "wishlist_items" ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wishlist_items_customer_id_idx" ON "wishlist_items" ("customer_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "collection_products_collection_sort_idx" ON "collection_products" ("collection_id", "sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_sessions_account_id_idx" ON "account_sessions" ("account_id");
