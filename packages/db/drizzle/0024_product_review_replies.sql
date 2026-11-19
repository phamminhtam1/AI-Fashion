ALTER TABLE "product_reviews" ADD COLUMN IF NOT EXISTS "reply" text;
ALTER TABLE "product_reviews" ADD COLUMN IF NOT EXISTS "replied_by" uuid;
ALTER TABLE "product_reviews" ADD COLUMN IF NOT EXISTS "replied_at" timestamp with time zone;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_reviews_replied_by_accounts_id_fk'
  ) THEN
    ALTER TABLE "product_reviews"
      ADD CONSTRAINT "product_reviews_replied_by_accounts_id_fk"
      FOREIGN KEY ("replied_by") REFERENCES "public"."accounts"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;
