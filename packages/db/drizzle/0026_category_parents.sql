CREATE TABLE "category_parents" (
  "parent_id" uuid NOT NULL REFERENCES "categories" ("id") ON DELETE CASCADE,
  "child_id" uuid NOT NULL REFERENCES "categories" ("id") ON DELETE CASCADE,
  PRIMARY KEY ("parent_id", "child_id"),
  CONSTRAINT "category_parents_distinct_check" CHECK ("parent_id" <> "child_id")
);
--> statement-breakpoint
CREATE INDEX "category_parents_child_idx" ON "category_parents" ("child_id");
