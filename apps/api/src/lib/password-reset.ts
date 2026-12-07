import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../env.js";

export const OTP_TTL_MINUTES = 10;
export const OTP_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashOtpCode(email: string, code: string, purpose?: string): string {
  const normalized = `${email.trim().toLowerCase()}:${code.trim()}`;
  const raw = purpose ? `${purpose}:${normalized}` : normalized;
  return createHmac("sha256", env.sessionSecret).update(raw).digest("hex");
}

export function verifyOtpHash(
  expectedHash: string,
  email: string,
  code: string,
  purpose?: string,
): boolean {
  const actualHash = hashOtpCode(email, code, purpose);
  const a = Buffer.from(expectedHash, "hex");
  const b = Buffer.from(actualHash, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

export type ResetTokenRecord = {
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  usedAt: Date | null;
};

export type ResetTokenEval =
  | { ok: true }
  | { ok: false; reason: "not_found" | "expired" | "locked" }
  | { ok: false; reason: "mismatch"; nextAttempts: number; remainingAttempts: number };

export function evaluateResetToken(params: {
  token: ResetTokenRecord | null | undefined;
  email: string;
  code: string;
  purpose?: string;
  now?: Date;
}): ResetTokenEval {
  const { token, email, code, purpose } = params;
  const now = params.now ?? new Date();

  if (!token || token.usedAt) {
    return { ok: false, reason: "not_found" };
  }
  if (token.expiresAt.getTime() < now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  if (token.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, reason: "locked" };
  }
  if (!verifyOtpHash(token.codeHash, email, code, purpose)) {
    const nextAttempts = token.attempts + 1;
    const remainingAttempts = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
    return { ok: false, reason: "mismatch", nextAttempts, remainingAttempts };
  }
  return { ok: true };
}
