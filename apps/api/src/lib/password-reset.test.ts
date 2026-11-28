import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  OTP_MAX_ATTEMPTS,
  evaluateResetToken,
  generateOtpCode,
  hashOtpCode,
  verifyOtpHash,
} from "./password-reset.js";

describe("password-reset OTP helpers", () => {
  it("generates 6-digit numeric OTP codes", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateOtpCode();
      assert.match(code, /^\d{6}$/);
    }
  });

  it("hashes and verifies OTP case-insensitively on email", () => {
    const hash = hashOtpCode("User@Example.COM ", "123456");
    assert.equal(verifyOtpHash(hash, "user@example.com", "123456"), true);
    assert.equal(verifyOtpHash(hash, "user@example.com", "654321"), false);
    assert.equal(verifyOtpHash(hash, "other@example.com", "123456"), false);

    const loginHash = hashOtpCode("user@example.com", "123456", "login");
    assert.equal(verifyOtpHash(loginHash, "user@example.com", "123456", "login"), true);
    assert.equal(verifyOtpHash(loginHash, "user@example.com", "123456", "register"), false);
  });

  it("evaluates valid, expired, mismatched, and locked tokens", () => {
    const now = new Date("2026-11-23T12:00:00Z");
    const email = "client@elane.vn";
    const code = "849201";
    const validToken = {
      codeHash: hashOtpCode(email, code),
      expiresAt: new Date(now.getTime() + 5 * 60_000),
      attempts: 0,
      usedAt: null,
    };

    assert.deepEqual(evaluateResetToken({ token: validToken, email, code, now }), { ok: true });
    assert.deepEqual(evaluateResetToken({ token: null, email, code, now }), {
      ok: false,
      reason: "not_found",
    });
    assert.deepEqual(
      evaluateResetToken({
        token: { ...validToken, usedAt: new Date(now.getTime() - 1000) },
        email,
        code,
        now,
      }),
      { ok: false, reason: "not_found" },
    );
    assert.deepEqual(
      evaluateResetToken({
        token: { ...validToken, expiresAt: new Date(now.getTime() - 1000) },
        email,
        code,
        now,
      }),
      { ok: false, reason: "expired" },
    );
    assert.deepEqual(
      evaluateResetToken({ token: validToken, email, code: "000000", now }),
      {
        ok: false,
        reason: "mismatch",
        nextAttempts: 1,
        remainingAttempts: OTP_MAX_ATTEMPTS - 1,
      },
    );
    assert.deepEqual(
      evaluateResetToken({
        token: { ...validToken, attempts: OTP_MAX_ATTEMPTS },
        email,
        code,
        now,
      }),
      { ok: false, reason: "locked" },
    );
  });
});
