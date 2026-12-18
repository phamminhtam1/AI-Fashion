ALTER TABLE "ai_api_keys"
  ALTER COLUMN "credits_remaining" TYPE numeric USING "credits_remaining"::numeric;
