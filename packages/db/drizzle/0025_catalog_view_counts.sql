ALTER TABLE "products" ADD COLUMN "view_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "view_count" integer DEFAULT 0 NOT NULL;
