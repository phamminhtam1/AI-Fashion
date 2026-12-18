import test from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import type { Db } from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { adminInventoryRoutes } from "./inventory.js";

test("inventory returns an empty list when the database has no warehouse", async () => {
  const db = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
  } as unknown as Db;
  const app = new Hono<AppVars>();
  app.use("*", async (c, next) => {
    c.set("db", db);
    c.set("user", {
      accountId: "test", employeeId: "test", email: null,
      fullName: "Test", status: "active", permissions: ["inventory.read"],
    });
    await next();
  });
  app.route("/inventory", adminInventoryRoutes);
  const response = await app.request("/inventory");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { warehouse: null, items: [] });
});
