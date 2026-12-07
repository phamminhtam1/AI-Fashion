import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
config({ path: path.join(root, ".env") });

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? "postgres://elane:elane@localhost:5432/elane",
  sessionSecret: process.env.SESSION_SECRET ?? "dev-change-me-elane-phase1-secret",
  apiPort: Number(process.env.API_PORT ?? 3001),
  uploadDir: path.resolve(root, process.env.UPLOAD_DIR ?? "uploads"),
  apiHost: process.env.API_HOST ?? "0.0.0.0",
  corsOrigins: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)
    : [],
  storefrontOrigin: process.env.STOREFRONT_ORIGIN ?? "http://localhost:8090",
  adminOrigin: process.env.ADMIN_ORIGIN ?? "http://localhost:8081",
  mediaStorageProvider: process.env.MEDIA_STORAGE_PROVIDER ?? "local",
  r2Endpoint: process.env.R2_ENDPOINT?.replace(/\/$/, ""),
  r2Region: process.env.R2_REGION ?? "auto",
  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || undefined,
  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || undefined,
  r2MediaBucket: process.env.R2_MEDIA_BUCKET ?? "ai-fashion-public",
  r2PublicBaseUrl: process.env.R2_PUBLIC_BASE_URL?.replace(/\/$/, ""),
  sepayWebhookSecret: process.env.SEPAY_WEBHOOK_SECRET ?? "",
  sepayBankAccount: process.env.SEPAY_BANK_ACCOUNT ?? "",
  sepayAccountName: process.env.SEPAY_ACCOUNT_NAME ?? "",
  sepayBankName: process.env.SEPAY_BANK_NAME ?? "",
  sepayBankBin: process.env.SEPAY_BANK_BIN ?? "",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  aiWorkerUrl: process.env.AI_WORKER_URL ?? "http://localhost:8000",
  aiTryonMaxDaily: Number(process.env.AI_TRYON_MAX_DAILY ?? 5),
  aiInputRetentionHours: Number(process.env.AI_INPUT_RETENTION_HOURS ?? 72),
  aiResultRetentionDays: Number(process.env.AI_RESULT_RETENTION_DAYS ?? 30),
  aiKeyEncryptionSecret:
    process.env.AI_KEY_ENCRYPTION_SECRET ??
    process.env.SESSION_SECRET ??
    "elane-ai-key-encryption-secret-default-32B!",
  metaAppId: process.env.META_APP_ID ?? "",
  metaAppSecret: process.env.META_APP_SECRET ?? "",
  metaRedirectUri: process.env.META_REDIRECT_URI ?? "http://localhost:3001/api/v1/admin/social/instagram/callback",
  metaWebhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN ?? "",
  metaGraphVersion: process.env.META_GRAPH_VERSION ?? "v23.0",
  socialAiModel: process.env.SOCIAL_AI_MODEL ?? process.env.OPENAI_VISION_MODEL ?? process.env.OPENAI_CONTENT_MODEL ?? "gpt-5.6-sol-none",
  openaiBaseUrl: process.env.OPENAI_BASE_URL ?? "",
  kieContentModel: process.env.KIE_CONTENT_MODEL ?? "deepseek-v4-1-flash",
  kieBaseUrl: process.env.KIE_BASE_URL ?? "https://api.kie.ai",
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM ?? process.env.SMTP_USER ?? "ÉLANE <no-reply@elane.vn>",
};

function validateProductionEnv() {
  if (process.env.NODE_ENV !== "production") return;
  const weakSecrets: string[] = [];
  if (
    !process.env.SESSION_SECRET ||
    env.sessionSecret === "dev-change-me-elane-phase1-secret" ||
    env.sessionSecret.length < 32
  ) {
    weakSecrets.push("SESSION_SECRET");
  }
  if (
    !process.env.AI_KEY_ENCRYPTION_SECRET ||
    env.aiKeyEncryptionSecret === "elane-ai-key-encryption-secret-default-32B!" ||
    env.aiKeyEncryptionSecret.length < 32
  ) {
    weakSecrets.push("AI_KEY_ENCRYPTION_SECRET");
  }
  if (weakSecrets.length > 0) {
    const msg = `[security] Production environment has weak or default secrets: ${weakSecrets.join(", ")}. Rotate these immediately.`;
    console.error(msg);
    if (process.env.STRICT_ENV_CHECK === "true") {
      throw new Error(msg);
    }
  }
}

validateProductionEnv();
