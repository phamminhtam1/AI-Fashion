import test from "node:test";
import assert from "node:assert/strict";
import { CUSTOMER_SESSION_COOKIE, SESSION_COOKIE } from "./session.js";

test("staff vs customer cookie names remain distinct", () => {
  assert.equal(SESSION_COOKIE, "elane_session");
  assert.equal(CUSTOMER_SESSION_COOKIE, "elane_customer_session");
  assert.notEqual(SESSION_COOKIE, CUSTOMER_SESSION_COOKIE);
});
