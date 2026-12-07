import { Hono } from "hono";
import { env } from "../../env.js";
import { ApiError } from "../../lib/errors.js";
import type { AppVars } from "../../middleware/auth.js";
import { requireCustomer } from "../../middleware/auth.js";
import { TryOnRepository } from "../../modules/ai/try-on/try-on.repository.js";
import { createTryOnSchema } from "../../modules/ai/try-on/try-on.schema.js";
import { TryOnService } from "../../modules/ai/try-on/try-on.service.js";

function isTrustedUserImageUrl(url: string): boolean {
  if (!env.r2PublicBaseUrl) return false;
  try {
    const base = new URL(env.r2PublicBaseUrl);
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.origin !== base.origin) return false;
    const basePath = base.pathname.endsWith("/") ? base.pathname : `${base.pathname}/`;
    if (!parsed.pathname.startsWith(basePath) || parsed.pathname.includes("..")) return false;
    return true;
  } catch {
    return false;
  }
}

function inferImageMime(rawContentType: string, imageUrl: string): string {
  if (rawContentType.startsWith("image/")) {
    return rawContentType === "image/jpg" ? "image/jpeg" : rawContentType;
  }
  const cleanPath = imageUrl.split("?")[0]?.toLowerCase() ?? "";
  if (cleanPath.endsWith(".png")) return "image/png";
  if (cleanPath.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export const storeTryOnRoutes = new Hono<AppVars>();

storeTryOnRoutes.use("*", requireCustomer);

storeTryOnRoutes.post("/", async (c) => {
  const customer = c.get("customer")!;
  const db = c.get("db");

  const body = await c.req.parseBody();

  const variantIdRaw = typeof body["variant_id"] === "string" ? body["variant_id"] : null;
  const parsed = createTryOnSchema.safeParse({ variant_id: variantIdRaw });
  if (!parsed.success) {
    throw new ApiError(
      400,
      "validation_error",
      parsed.error.errors[0]?.message || "Thiếu hoặc sai variant_id",
    );
  }

  const repo = new TryOnRepository(db);
  const service = new TryOnService(repo);

  let mime: string;
  let buffer: Buffer;

  const file = body["image"] || body["file"];
  if (file && typeof file !== "string") {
    mime = file.type || "application/octet-stream";
    buffer = Buffer.from(await file.arrayBuffer());
  } else {
    const sourceJobId =
      typeof body["source_job_id"] === "string" ? body["source_job_id"].trim() : "";
    const userImageUrl =
      typeof body["user_image_url"] === "string" ? body["user_image_url"].trim() : "";

    let resolvedUrl: string | null = null;
    if (sourceJobId) {
      if (userImageUrl) {
        try {
          const prevJob = await service.getJob(sourceJobId, customer.customerId);
          resolvedUrl = prevJob.user_image?.url ?? null;
        } catch {
          resolvedUrl = null;
        }
      } else {
        const prevJob = await service.getJob(sourceJobId, customer.customerId);
        resolvedUrl = prevJob.user_image?.url ?? null;
      }
    }

    if (!resolvedUrl && userImageUrl && isTrustedUserImageUrl(userImageUrl)) {
      resolvedUrl = userImageUrl;
    }

    if (!resolvedUrl) {
      throw new ApiError(400, "invalid_tryon_image", "Vui lòng chọn ảnh để thử đồ (field: image)");
    }

    const res = await fetch(resolvedUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new ApiError(
        400,
        "invalid_tryon_image",
        "Không thể tải lại ảnh gần đây, vui lòng chọn ảnh mới từ thiết bị",
      );
    }

    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > 10 * 1024 * 1024) {
      throw new ApiError(400, "file_too_large", "Ảnh thử đồ tối đa 10MB");
    }

    const rawContentType =
      (res.headers.get("content-type") || "").split(";")[0]?.trim().toLowerCase() || "";
    mime = inferImageMime(rawContentType, resolvedUrl);
    buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength > 10 * 1024 * 1024) {
      throw new ApiError(400, "file_too_large", "Ảnh thử đồ tối đa 10MB");
    }
  }

  const idempotencyKey =
    c.req.header("idempotency-key") ||
    (typeof body["idempotency_key"] === "string" ? body["idempotency_key"] : null);

  const result = await service.createJob({
    customerId: customer.customerId,
    variantId: parsed.data.variant_id,
    imageBuffer: buffer,
    imageMime: mime,
    idempotencyKey,
  });

  return c.json(result, 202);
});

storeTryOnRoutes.get("/", async (c) => {
  const customer = c.get("customer")!;
  const db = c.get("db");

  const repo = new TryOnRepository(db);
  const service = new TryOnService(repo);

  const items = await service.listCustomerJobs(customer.customerId);
  return c.json({ items });
});

storeTryOnRoutes.get("/:id", async (c) => {
  const customer = c.get("customer")!;
  const db = c.get("db");
  const jobId = c.req.param("id");

  const repo = new TryOnRepository(db);
  const service = new TryOnService(repo);

  const result = await service.getJob(jobId, customer.customerId);
  return c.json(result);
});

storeTryOnRoutes.delete("/:id", async (c) => {
  const customer = c.get("customer")!;
  const db = c.get("db");
  const jobId = c.req.param("id");

  const repo = new TryOnRepository(db);
  const service = new TryOnService(repo);

  const deleted = await service.deleteJob(jobId, customer.customerId);
  if (!deleted) {
    throw new ApiError(404, "not_found", "Không tìm thấy ảnh thử đồ hoặc bạn không có quyền xóa");
  }

  return c.json({ ok: true });
});


