import { createMiddleware } from "hono/factory";
import { ApiError } from "../lib/errors.js";
import type { AppVars } from "./auth.js";

type Bucket = {
  count: number;
  resetAt: number;
};

const store = new Map<string, Bucket>();

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) {
      store.delete(key);
    }
  }
}, 60_000);
cleanupTimer.unref();

export function resetRateLimitStore() {
  store.clear();
}

function getClientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  const realIp = c.req.header("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = c.req.header("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

export function rateLimit(opts: { windowMs: number; max: number; keyPrefix: string }) {
  return createMiddleware<AppVars>(async (c, next) => {
    const now = Date.now();
    const ip = getClientIp(c);
    const key = `${opts.keyPrefix}:${ip}`;
    const existing = store.get(key);

    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + opts.windowMs });
      await next();
      return;
    }

    if (existing.count >= opts.max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      c.header("Retry-After", String(retryAfterSec));
      throw new ApiError(429, "rate_limited", "Quá nhiều yêu cầu, vui lòng thử lại sau");
    }

    existing.count += 1;
    await next();
  });
}
