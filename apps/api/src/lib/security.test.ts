import test from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { ApiError } from "./errors.js";
import { resolveCorsOrigin } from "./cors.js";
import { rateLimit, resetRateLimitStore } from "../middleware/rate-limit.js";
import { CLAIMABLE_REWARD_ACTIONS } from "../routes/me/index.js";

test("resolveCorsOrigin blocks spoofing, unknown origins, and localhost in production", () => {
  const allowed = ["https://elane.vn", "https://admin.elane.vn"];

  assert.equal(resolveCorsOrigin(undefined, true, allowed), undefined);
  assert.equal(resolveCorsOrigin("https://elane.vn", true, allowed), "https://elane.vn");
  assert.equal(resolveCorsOrigin("http://localhost:80@evil.com", false, allowed), undefined);
  assert.equal(resolveCorsOrigin("http://localhost:5173", true, allowed), undefined);
  assert.equal(resolveCorsOrigin("http://localhost:5173", false, allowed), "http://localhost:5173");
  assert.equal(resolveCorsOrigin("https://evil.com", false, allowed), undefined);
});

test("rateLimit middleware enforces max requests and sets Retry-After on 429", async () => {
  resetRateLimitStore();
  const app = new Hono();
  app.onError((err, c) =>
    err instanceof ApiError ? c.json({ code: err.code }, err.status as 429) : c.json({}, 500),
  );
  app.use("/test", rateLimit({ windowMs: 60_000, max: 2, keyPrefix: "unit_test" }));
  app.get("/test", (c) => c.json({ ok: true }));

  const headers = { "x-real-ip": "203.0.113.10" };
  const r1 = await app.request("/test", { headers });
  const r2 = await app.request("/test", { headers });
  const r3 = await app.request("/test", { headers });

  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(r3.status, 429);
  assert.ok(Number(r3.headers.get("Retry-After")) >= 1);
});

test("CLAIMABLE_REWARD_ACTIONS enforces server-side point values", () => {
  assert.equal(CLAIMABLE_REWARD_ACTIONS.birthday, 200);
  assert.equal(CLAIMABLE_REWARD_ACTIONS.instagram, 50);
  assert.equal(CLAIMABLE_REWARD_ACTIONS.facebook, 50);
  assert.equal(CLAIMABLE_REWARD_ACTIONS.sign_up, 200);
  assert.equal(CLAIMABLE_REWARD_ACTIONS.review, 50);
  assert.equal(CLAIMABLE_REWARD_ACTIONS.arbitrary_action, undefined);
});
