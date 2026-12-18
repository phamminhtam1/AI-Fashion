ALTER TABLE "product_colorways" ADD COLUMN IF NOT EXISTS "name" text;
--> statement-breakpoint
ALTER TABLE "product_colorways" ADD COLUMN IF NOT EXISTS "color_hex" text;
--> statement-breakpoint
ALTER TABLE "product_colorways" ADD COLUMN IF NOT EXISTS "color_id" uuid REFERENCES "colors"("id");
--> statement-breakpoint
ALTER TABLE "product_reviews" ADD COLUMN IF NOT EXISTS "photos" jsonb DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "product_reviews" ADD COLUMN IF NOT EXISTS "variant_info" text;
--> statement-breakpoint
ALTER TABLE "product_reviews" ADD COLUMN IF NOT EXISTS "likes_count" integer DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "social_content_items" ADD COLUMN IF NOT EXISTS "metadata" jsonb DEFAULT '{}'::jsonb;
