CREATE TABLE IF NOT EXISTS "email_otp_challenges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "purpose" text NOT NULL,
  "email" text NOT NULL,
  "account_id" uuid REFERENCES "accounts" ("id") ON DELETE CASCADE,
  "payload" jsonb,
  "code_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_otp_challenges_purpose_email_created_idx" ON "email_otp_challenges" ("purpose", "email", "created_at");
