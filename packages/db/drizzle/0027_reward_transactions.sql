CREATE TABLE "reward_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "customer_id" uuid NOT NULL REFERENCES "customers" ("id"),
  "order_id" uuid REFERENCES "orders" ("id") ON DELETE SET NULL,
  "kind" text NOT NULL,
  "points" integer NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "reward_transactions_kind_points_check" CHECK (
    ("kind" IN ('earned', 'released') AND "points" > 0) OR
    ("kind" IN ('redeemed', 'reversed') AND "points" < 0)
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX "reward_transactions_order_kind_uidx" ON "reward_transactions" ("order_id", "kind");
--> statement-breakpoint
CREATE INDEX "reward_transactions_customer_created_idx" ON "reward_transactions" ("customer_id", "created_at");
