import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { createDb } from "@elane/db";
import fs from "node:fs";
import { env } from "./env.js";
import { resolveCorsOrigin } from "./lib/cors.js";
import { ApiError, ensureRequestId, errorBody } from "./lib/errors.js";
import { rateLimit } from "./middleware/rate-limit.js";
import {
  attachDb,
  attachUser,
  attachCustomer,
  type AppVars,
} from "./middleware/auth.js";
import { adminAuthRoutes } from "./routes/admin/auth.js";
import { adminProductRoutes } from "./routes/admin/products.js";
import { adminInventoryRoutes } from "./routes/admin/inventory.js";
import { adminOpsRoutes } from "./routes/admin/ops.js";
import { adminCategoryRoutes } from "./routes/admin/categories.js";
import { adminSizeRoutes } from "./routes/admin/sizes.js";
import { adminColorRoutes } from "./routes/admin/colors.js";
import { adminMediaRoutes } from "./routes/admin/media.js";
import { adminCustomerRoutes } from "./routes/admin/customers.js";
import { adminOrderRoutes } from "./routes/admin/orders.js";
import { adminDiscountCodeRoutes } from "./routes/admin/discount-codes.js";
import { adminCollectionRoutes } from "./routes/admin/collections.js";
import { adminBannerRoutes } from "./routes/admin/banners.js";
import { adminAiKeyRoutes } from "./routes/admin/ai-keys.js";
import { adminReviewRoutes } from "./routes/admin/reviews.js";
import {
  adminSocialRoutes,
  instagramWebhookRoutes,
  publishDueSocialContent,
} from "./routes/admin/social.js";
import { storeAuthRoutes } from "./routes/store/auth.js";
import { storeCouponRoutes } from "./routes/store/coupons.js";
import { storeTryOnRoutes } from "./routes/store/try-on.js";
import "./workers/try-on.worker.js";
import "./workers/order-expiry.worker.js";
import { meRoutes } from "./routes/me/index.js";
import { publicCatalogRoutes } from "./routes/public/catalog.js";
import { publicContentRoutes } from "./routes/public/content.js";
import { publicSizeRoutes } from "./routes/public/sizes.js";
import { publicPaymentRoutes } from "./routes/public/payments.js";
import { sepayWebhookRoutes } from "./routes/webhooks/sepay.js";

fs.mkdirSync(env.uploadDir, { recursive: true });

const db = createDb(env.databaseUrl);
const app = new Hono<AppVars>();

app.use("*", async (c, next) => {
  ensureRequestId(c);
  await next();
});

const staticAllowedOrigins = [
  env.storefrontOrigin,
  env.adminOrigin,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:8090",
  "http://127.0.0.1:8090",
  "http://localhost:8081",
  "http://127.0.0.1:8081",
  ...env.corsOrigins,
];

const isProd = process.env.NODE_ENV === "production";

app.use("*", secureHeaders());

app.use(
  "*",
  cors({
    origin: (origin) => resolveCorsOrigin(origin, isProd, staticAllowedOrigins),
    credentials: true,
  }),
);

app.use("*", compress());

app.use("*", attachDb(db));
app.use("/api/v1/admin/*", attachUser);
app.use("/api/v1/me/*", attachCustomer);
app.use("/api/v1/store/*", attachCustomer);

const storeAuthLimiter = rateLimit({ windowMs: 60_000, max: 20, keyPrefix: "store_auth" });
app.use("/api/v1/store/auth/*", async (c, next) => {
  if (c.req.method === "GET" && c.req.path === "/api/v1/store/auth/me") {
    return next();
  }
  return storeAuthLimiter(c, next);
});
app.use("/api/v1/admin/auth/login", rateLimit({ windowMs: 60_000, max: 10, keyPrefix: "admin_login" }));
app.use("/api/v1/store/coupons/*", rateLimit({ windowMs: 60_000, max: 30, keyPrefix: "store_coupons" }));
app.use("/api/v1/store/try-ons", rateLimit({ windowMs: 60_000, max: 15, keyPrefix: "store_tryons" }));
app.use("/api/v1/products/*/reviews", rateLimit({ windowMs: 60_000, max: 20, keyPrefix: "public_reviews" }));
app.use("/api/v1/reviews/*/like", rateLimit({ windowMs: 60_000, max: 20, keyPrefix: "public_review_likes" }));

app.get("/health", (c) => c.json({ ok: true }));

app.route("/api/v1", publicCatalogRoutes);
app.route("/api/v1", publicContentRoutes);
app.route("/api/v1", publicSizeRoutes);
app.route("/api/v1", publicPaymentRoutes);
app.route("/api/v1", sepayWebhookRoutes);
app.route("/api/v1/webhooks/instagram", instagramWebhookRoutes);
app.route("/api/v1/store/auth", storeAuthRoutes);
app.route("/api/v1/store/coupons", storeCouponRoutes);
app.route("/api/v1/store/try-ons", storeTryOnRoutes);
app.route("/api/v1/me", meRoutes);
app.route("/api/v1/admin/auth", adminAuthRoutes);
app.route("/api/v1/admin/social", adminSocialRoutes);
app.route("/api/v1/admin/products", adminProductRoutes);
app.route("/api/v1/admin/categories", adminCategoryRoutes);
app.route("/api/v1/admin", adminSizeRoutes);
app.route("/api/v1/admin/colors", adminColorRoutes);
app.route("/api/v1/admin", adminMediaRoutes);
app.route("/api/v1/admin/inventory", adminInventoryRoutes);
app.route("/api/v1/admin/customers", adminCustomerRoutes);
app.route("/api/v1/admin/orders", adminOrderRoutes);
app.route("/api/v1/admin/discount-codes", adminDiscountCodeRoutes);
app.route("/api/v1/admin/collections", adminCollectionRoutes);
app.route("/api/v1/admin/banners", adminBannerRoutes);
app.route("/api/v1/admin/ai-keys", adminAiKeyRoutes);
app.route("/api/v1/admin/reviews", adminReviewRoutes);
app.route("/api/v1/admin", adminOpsRoutes);

// Lightweight scheduler for approved Instagram posts. The database status update
// makes retries safe across process restarts; production can move this to a queue later.
setInterval(() => {
  void publishDueSocialContent(db);
}, 30_000).unref();

app.use("/media/*", async (c, next) => {
  await next();
  if (c.res.ok) {
    c.res.headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
    c.res.headers.set("X-Content-Type-Options", "nosniff");
    c.res.headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  }
});

app.use(
  "/media/*",
  serveStatic({
    root: env.uploadDir,
    rewriteRequestPath: (p) => p.replace(/^\/media\//, ""),
  }),
);

app.onError((err, c) => {
  const rid = c.get("requestId") ?? "unknown";
  if (err instanceof ApiError) {
    return c.json(errorBody(err, rid), err.status as 400);
  }
  console.error(err);
  return c.json(
    { code: "internal_error", message: "Lỗi máy chủ", request_id: rid },
    500,
  );
});

console.log(`ÉLANE API listening on ${env.apiHost}:${env.apiPort}`);
serve({ fetch: app.fetch, port: env.apiPort, hostname: env.apiHost });
