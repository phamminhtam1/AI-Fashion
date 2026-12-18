import test from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import type { Db } from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { ApiError } from "../../lib/errors.js";
import { adminAiKeyRoutes } from "./ai-keys.js";

function appWithPermissions(permissions: string[] | null) {
  const app = new Hono<AppVars>();
  app.onError((error, c) => c.json({ message: error.message }, error instanceof ApiError ? error.status as 401 | 403 : 500));
  app.use("*", async (c, next) => {
    c.set("user", permissions ? {
      accountId: "test", employeeId: "test", email: null,
      fullName: "Test", status: "active", permissions,
    } : null);
    c.set("db", {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ apiKey: "dummy-complete-test-key" }] }) }) }),
    } as unknown as Db);
    await next();
  });
  app.route("/keys", adminAiKeyRoutes);
  return app;
}

test("copying an API key requires authentication", async () => {
  const response = await appWithPermissions(null).request("/keys/test/copy", { method: "POST" });
  assert.equal(response.status, 401);
});

test("list-only permission cannot copy the complete API key", async () => {
  const response = await appWithPermissions(["settings.read"]).request("/keys/test/copy", { method: "POST" });
  assert.equal(response.status, 403);
  assert.equal((await response.text()).includes("dummy-complete-test-key"), false);
});

test("key managers can copy the complete API key with caching disabled", async () => {
  const response = await appWithPermissions(["settings.write"]).request("/keys/test/copy", { method: "POST" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { rawKey: "dummy-complete-test-key" });
});
