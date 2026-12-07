import { Hono } from "hono";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { accounts, accountSessions, customers, emailOtpChallenges, passwordResetTokens } from "@elane/db";
import type { AppVars } from "../../middleware/auth.js";
import { requireCustomer } from "../../middleware/auth.js";
import { ApiError } from "../../lib/errors.js";
import { sendAuthOtpEmail, sendPasswordResetOtpEmail } from "../../lib/mailer.js";
import {
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MINUTES,
  evaluateResetToken,
  generateOtpCode,
  hashOtpCode,
} from "../../lib/password-reset.js";
import {
  CUSTOMER_SESSION_COOKIE,
  cookieOptions,
  createSession,
  revokeSession,
} from "../../lib/session.js";

export const storeAuthRoutes = new Hono<AppVars>();

const VN_PHONE_REGEX = /^0(3|5|7|8|9)\d{8}$/;

function normalizeVietnamPhone(raw: string): string {
  const compact = raw.replace(/[\s.-]/g, "");
  if (compact.startsWith("+84")) return `0${compact.slice(3)}`;
  if (compact.startsWith("84") && compact.length === 11) return `0${compact.slice(2)}`;
  return compact;
}

const vietnamPhoneSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập số điện thoại")
  .transform(normalizeVietnamPhone)
  .refine((val) => VN_PHONE_REGEX.test(val), {
    message: "Số điện thoại phải là số Việt Nam hợp lệ (10 số, đầu 03/05/07/08/09)",
  });

storeAuthRoutes.post("/register", async (c) => {
  const body = z
    .object({
      full_name: z.string().trim().min(1).max(200),
      email: z.string().email(),
      phone: vietnamPhoneSchema,
      password: z.string().min(6).max(200),
    })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(
      400,
      "validation_error",
      body.error.issues[0]?.message ?? "Thông tin đăng ký không hợp lệ",
    );
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const existing = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.email, email)).limit(1);
  if (existing[0]) throw new ApiError(409, "conflict", "Email đã được sử dụng");

  const passwordHash = await bcrypt.hash(body.data.password, 10);
  const phone = body.data.phone;

  const account = await db.transaction(async (tx) => {
    const [acc] = await tx
      .insert(accounts)
      .values({
        authSubject: `email:${email}`,
        email,
        phone,
        passwordHash,
        status: "active",
      })
      .returning();
    if (!acc) throw new ApiError(500, "internal_error", "Không tạo được tài khoản");
    await tx.insert(customers).values({
      accountId: acc.id,
      fullName: body.data.full_name.trim(),
      email,
      phone,
      segment: "white",
      status: "active",
    });
    return acc;
  });

  const { token, expiresAt } = await createSession(db, account.id);
  await db.update(accounts).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(accounts.id, account.id));
  setCookie(c, CUSTOMER_SESSION_COOKIE, token, cookieOptions(expiresAt));
  return c.json({ ok: true });
});

storeAuthRoutes.post("/login", async (c) => {
  const body = z
    .object({ email: z.string().email(), password: z.string().min(1) })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(400, "validation_error", "Email/mật khẩu không hợp lệ");
  }
  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const account = (await db.select().from(accounts).where(eq(accounts.email, email)).limit(1))[0];
  if (!account?.passwordHash) throw new ApiError(401, "invalid_credentials", "Sai email hoặc mật khẩu");
  const ok = await bcrypt.compare(body.data.password, account.passwordHash);
  if (!ok) throw new ApiError(401, "invalid_credentials", "Sai email hoặc mật khẩu");
  if (account.status !== "active") throw new ApiError(403, "account_locked", "Tài khoản đã bị khóa");

  const cust = (
    await db.select().from(customers).where(eq(customers.accountId, account.id)).limit(1)
  )[0];
  if (!cust) throw new ApiError(403, "forbidden", "Tài khoản không phải khách hàng cửa hàng");
  if (cust.status !== "active") throw new ApiError(403, "account_locked", "Tài khoản đã bị khóa");

  const { token, expiresAt } = await createSession(db, account.id);
  await db.update(accounts).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(accounts.id, account.id));
  setCookie(c, CUSTOMER_SESSION_COOKIE, token, cookieOptions(expiresAt));
  return c.json({ ok: true });
});

storeAuthRoutes.post("/logout", async (c) => {
  const token = getCookie(c, CUSTOMER_SESSION_COOKIE);
  if (token) await revokeSession(c.get("db"), token);
  deleteCookie(c, CUSTOMER_SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

storeAuthRoutes.get("/me", async (c) => {
  const u = c.get("customer");
  if (!u) {
    return c.json(null);
  }
  return c.json({
    customer_id: u.customerId,
    full_name: u.fullName,
    email: u.email,
    phone: u.phone,
    segment: u.segment || "white",
    tier: (u.segment || "white").toUpperCase(),
  });
});

storeAuthRoutes.patch("/me", requireCustomer, async (c) => {
  const body = z
    .object({
      full_name: z.string().trim().min(1).max(200).optional(),
      phone: z.string().trim().max(40).nullable().optional(),
    })
    .safeParse(await c.req.json());
  if (!body.success) throw new ApiError(400, "validation_error", "Dữ liệu không hợp lệ");
  if (body.data.full_name === undefined && body.data.phone === undefined) {
    throw new ApiError(400, "validation_error", "Không có trường cập nhật");
  }

  const db = c.get("db");
  const u = c.get("customer")!;
  const [row] = await db
    .update(customers)
    .set({
      ...(body.data.full_name !== undefined ? { fullName: body.data.full_name } : {}),
      ...(body.data.phone !== undefined ? { phone: body.data.phone } : {}),
      updatedAt: new Date(),
    })
    .where(eq(customers.id, u.customerId))
    .returning();
  if (!row) throw new ApiError(404, "not_found", "Không tìm thấy khách hàng");
  return c.json({
    customer_id: row.id,
    full_name: row.fullName,
    email: row.email,
    phone: row.phone,
  });
});

storeAuthRoutes.post("/forgot-password", async (c) => {
  const body = z
    .object({ email: z.string().trim().email() })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(400, "validation_error", "Vui lòng nhập địa chỉ email hợp lệ");
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const now = new Date();

  const latestToken = (
    await db
      .select({ createdAt: passwordResetTokens.createdAt })
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.email, email))
      .orderBy(desc(passwordResetTokens.createdAt))
      .limit(1)
  )[0];

  if (latestToken) {
    const elapsedSec = Math.floor((now.getTime() - latestToken.createdAt.getTime()) / 1000);
    if (elapsedSec < OTP_COOLDOWN_SECONDS) {
      const waitSec = OTP_COOLDOWN_SECONDS - elapsedSec;
      throw new ApiError(
        429,
        "rate_limited",
        `Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã mới`,
      );
    }
  }

  const match = (
    await db
      .select({
        accountId: accounts.id,
        accountStatus: accounts.status,
        customerStatus: customers.status,
        fullName: customers.fullName,
      })
      .from(accounts)
      .innerJoin(customers, eq(customers.accountId, accounts.id))
      .where(eq(accounts.email, email))
      .limit(1)
  )[0];

  if (!match || match.accountStatus !== "active" || match.customerStatus !== "active") {
    return c.json({
      ok: true,
      cooldown_seconds: OTP_COOLDOWN_SECONDS,
      delivery: "smtp" as const,
    });
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(email, code);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60_000);

  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.accountId, match.accountId), isNull(passwordResetTokens.usedAt)));

    await tx.insert(passwordResetTokens).values({
      accountId: match.accountId,
      email,
      codeHash,
      expiresAt,
      attempts: 0,
    });
  });

  let delivery: "smtp" | "dev" = "smtp";
  try {
    const sent = await sendPasswordResetOtpEmail({
      to: email,
      fullName: match.fullName,
      code,
      expiresMinutes: OTP_TTL_MINUTES,
    });
    delivery = sent.mode;
  } catch (err) {
    console.error("[store/auth/forgot-password] Failed to send OTP email:", err);
    throw new ApiError(
      500,
      "email_delivery_failed",
      "Không thể gửi email xác thực lúc này. Vui lòng kiểm tra cấu hình SMTP hoặc thử lại sau.",
    );
  }

  return c.json({
    ok: true,
    cooldown_seconds: OTP_COOLDOWN_SECONDS,
    delivery,
    ...(delivery === "dev" && process.env.NODE_ENV !== "production" ? { dev_otp: code } : {}),
  });
});

storeAuthRoutes.post("/verify-reset-otp", async (c) => {
  const body = z
    .object({
      email: z.string().trim().email(),
      code: z.string().trim().regex(/^\d{6}$/, "Mã xác thực gồm 6 chữ số"),
    })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(400, "validation_error", "Vui lòng nhập đầy đủ mã xác thực 6 chữ số");
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const code = body.data.code.trim();
  const now = new Date();

  const tokenRow = (
    await db
      .select()
      .from(passwordResetTokens)
      .where(and(eq(passwordResetTokens.email, email), isNull(passwordResetTokens.usedAt)))
      .orderBy(desc(passwordResetTokens.createdAt))
      .limit(1)
  )[0];

  const evalRes = evaluateResetToken({ token: tokenRow, email, code, now });
  if (!evalRes.ok) {
    if (evalRes.reason === "mismatch" && tokenRow) {
      const [bumped] = await db
        .update(passwordResetTokens)
        .set({
          attempts: sql`${passwordResetTokens.attempts} + 1`,
          usedAt: sql`CASE WHEN ${passwordResetTokens.attempts} + 1 >= ${OTP_MAX_ATTEMPTS} THEN NOW() ELSE ${passwordResetTokens.usedAt} END`,
        })
        .where(eq(passwordResetTokens.id, tokenRow.id))
        .returning({ attempts: passwordResetTokens.attempts });
      const nextAttempts = bumped?.attempts ?? evalRes.nextAttempts;
      const locked = nextAttempts >= OTP_MAX_ATTEMPTS;
      if (locked) {
        throw new ApiError(
          429,
          "otp_locked",
          "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
        );
      }
      throw new ApiError(
        400,
        "otp_invalid",
        `Mã xác thực không chính xác (còn ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)} lần thử)`,
      );
    }
    if (evalRes.reason === "locked" && tokenRow) {
      await db
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, tokenRow.id));
      throw new ApiError(
        429,
        "otp_locked",
        "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
      );
    }
    throw new ApiError(400, "otp_invalid", "Mã xác thực không hợp lệ hoặc đã hết hạn");
  }

  return c.json({ ok: true });
});

storeAuthRoutes.post("/reset-password", async (c) => {
  const body = z
    .object({
      email: z.string().trim().email(),
      code: z.string().trim().regex(/^\d{6}$/, "Mã xác thực gồm 6 chữ số"),
      new_password: z.string().min(6, "Mật khẩu mới cần tối thiểu 6 ký tự").max(200),
    })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(
      400,
      "validation_error",
      body.error.issues[0]?.message ?? "Thông tin đặt lại mật khẩu không hợp lệ",
    );
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const code = body.data.code.trim();
  const now = new Date();

  const tokenRow = (
    await db
      .select()
      .from(passwordResetTokens)
      .where(and(eq(passwordResetTokens.email, email), isNull(passwordResetTokens.usedAt)))
      .orderBy(desc(passwordResetTokens.createdAt))
      .limit(1)
  )[0];

  const evalRes = evaluateResetToken({ token: tokenRow, email, code, now });
  if (!evalRes.ok) {
    if (evalRes.reason === "mismatch" && tokenRow) {
      const [bumped] = await db
        .update(passwordResetTokens)
        .set({
          attempts: sql`${passwordResetTokens.attempts} + 1`,
          usedAt: sql`CASE WHEN ${passwordResetTokens.attempts} + 1 >= ${OTP_MAX_ATTEMPTS} THEN NOW() ELSE ${passwordResetTokens.usedAt} END`,
        })
        .where(eq(passwordResetTokens.id, tokenRow.id))
        .returning({ attempts: passwordResetTokens.attempts });
      const nextAttempts = bumped?.attempts ?? evalRes.nextAttempts;
      const locked = nextAttempts >= OTP_MAX_ATTEMPTS;
      if (locked) {
        throw new ApiError(
          429,
          "otp_locked",
          "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
        );
      }
      throw new ApiError(
        400,
        "otp_invalid",
        `Mã xác thực không chính xác (còn ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)} lần thử)`,
      );
    }
    if (evalRes.reason === "locked" && tokenRow) {
      await db
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, tokenRow.id));
      throw new ApiError(
        429,
        "otp_locked",
        "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
      );
    }
    throw new ApiError(400, "otp_invalid", "Mã xác thực không hợp lệ hoặc đã hết hạn");
  }
  if (!tokenRow) {
    throw new ApiError(400, "otp_invalid", "Mã xác thực không hợp lệ hoặc đã hết hạn");
  }

  const passwordHash = await bcrypt.hash(body.data.new_password, 10);

  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, tokenRow.id));

    await tx
      .update(accounts)
      .set({ passwordHash, updatedAt: now })
      .where(eq(accounts.id, tokenRow.accountId));

    await tx
      .update(accountSessions)
      .set({ revokedAt: now })
      .where(and(eq(accountSessions.accountId, tokenRow.accountId), isNull(accountSessions.revokedAt)));
  });

  return c.json({ ok: true });
});

storeAuthRoutes.post("/register/request-otp", async (c) => {
  const body = z
    .object({
      full_name: z.string().trim().min(1).max(200),
      email: z.string().trim().email(),
      phone: vietnamPhoneSchema,
      password: z.string().min(6, "Mật khẩu cần tối thiểu 6 ký tự").max(200),
    })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(
      400,
      "validation_error",
      body.error.issues[0]?.message ?? "Thông tin đăng ký không hợp lệ",
    );
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const now = new Date();

  const existing = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.email, email))
    .limit(1);
  if (existing[0]) {
    throw new ApiError(409, "conflict", "Email đã được sử dụng");
  }

  const latest = (
    await db
      .select({ createdAt: emailOtpChallenges.createdAt })
      .from(emailOtpChallenges)
      .where(and(eq(emailOtpChallenges.purpose, "register"), eq(emailOtpChallenges.email, email)))
      .orderBy(desc(emailOtpChallenges.createdAt))
      .limit(1)
  )[0];

  if (latest) {
    const elapsedSec = Math.floor((now.getTime() - latest.createdAt.getTime()) / 1000);
    if (elapsedSec < OTP_COOLDOWN_SECONDS) {
      const waitSec = OTP_COOLDOWN_SECONDS - elapsedSec;
      throw new ApiError(
        429,
        "rate_limited",
        `Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã mới`,
      );
    }
  }

  const passwordHash = await bcrypt.hash(body.data.password, 10);
  const fullName = body.data.full_name.trim();
  const phone = body.data.phone?.trim() || null;
  const code = generateOtpCode();
  const codeHash = hashOtpCode(email, code, "register");
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60_000);

  await db.transaction(async (tx) => {
    await tx
      .update(emailOtpChallenges)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailOtpChallenges.purpose, "register"),
          eq(emailOtpChallenges.email, email),
          isNull(emailOtpChallenges.usedAt),
        ),
      );

    await tx.insert(emailOtpChallenges).values({
      purpose: "register",
      email,
      accountId: null,
      payload: { fullName, phone, passwordHash },
      codeHash,
      expiresAt,
      attempts: 0,
    });
  });

  let delivery: "smtp" | "dev" = "smtp";
  try {
    const sent = await sendAuthOtpEmail({
      purpose: "register",
      to: email,
      fullName,
      code,
      expiresMinutes: OTP_TTL_MINUTES,
    });
    delivery = sent.mode;
  } catch (err) {
    console.error("[store/auth/register/request-otp] Failed to send OTP email:", err);
    throw new ApiError(
      500,
      "email_delivery_failed",
      "Không thể gửi email xác thực lúc này. Vui lòng thử lại sau.",
    );
  }

  return c.json({
    ok: true,
    cooldown_seconds: OTP_COOLDOWN_SECONDS,
    delivery,
    ...(delivery === "dev" && process.env.NODE_ENV !== "production" ? { dev_otp: code } : {}),
  });
});

storeAuthRoutes.post("/register/verify-otp", async (c) => {
  const body = z
    .object({
      email: z.string().trim().email(),
      code: z.string().trim().regex(/^\d{6}$/, "Mã xác thực gồm 6 chữ số"),
    })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(400, "validation_error", "Vui lòng nhập đầy đủ mã xác thực 6 chữ số");
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const code = body.data.code.trim();
  const now = new Date();

  const challenge = (
    await db
      .select()
      .from(emailOtpChallenges)
      .where(
        and(
          eq(emailOtpChallenges.purpose, "register"),
          eq(emailOtpChallenges.email, email),
          isNull(emailOtpChallenges.usedAt),
        ),
      )
      .orderBy(desc(emailOtpChallenges.createdAt))
      .limit(1)
  )[0];

  const evalRes = evaluateResetToken({
    token: challenge,
    email,
    code,
    purpose: "register",
    now,
  });

  if (!evalRes.ok) {
    if (evalRes.reason === "mismatch" && challenge) {
      const [bumped] = await db
        .update(emailOtpChallenges)
        .set({
          attempts: sql`${emailOtpChallenges.attempts} + 1`,
          usedAt: sql`CASE WHEN ${emailOtpChallenges.attempts} + 1 >= ${OTP_MAX_ATTEMPTS} THEN NOW() ELSE ${emailOtpChallenges.usedAt} END`,
        })
        .where(eq(emailOtpChallenges.id, challenge.id))
        .returning({ attempts: emailOtpChallenges.attempts });
      const nextAttempts = bumped?.attempts ?? evalRes.nextAttempts;
      const locked = nextAttempts >= OTP_MAX_ATTEMPTS;
      if (locked) {
        throw new ApiError(
          429,
          "otp_locked",
          "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
        );
      }
      throw new ApiError(
        400,
        "otp_invalid",
        `Mã xác thực không chính xác (còn ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)} lần thử)`,
      );
    }
    if (evalRes.reason === "locked" && challenge) {
      await db
        .update(emailOtpChallenges)
        .set({ usedAt: now })
        .where(eq(emailOtpChallenges.id, challenge.id));
      throw new ApiError(
        429,
        "otp_locked",
        "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
      );
    }
    throw new ApiError(400, "otp_invalid", "Mã xác thực không hợp lệ hoặc đã hết hạn");
  }

  if (!challenge?.payload?.fullName || !challenge.payload.passwordHash) {
    throw new ApiError(400, "otp_invalid", "Phiên đăng ký không hợp lệ, vui lòng thử lại");
  }

  const existing = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.email, email))
    .limit(1);
  if (existing[0]) {
    throw new ApiError(409, "conflict", "Email đã được sử dụng");
  }

  const { fullName, phone = null, passwordHash } = challenge.payload;

  const account = await db.transaction(async (tx) => {
    await tx
      .update(emailOtpChallenges)
      .set({ usedAt: now })
      .where(eq(emailOtpChallenges.id, challenge.id));

    const [acc] = await tx
      .insert(accounts)
      .values({
        authSubject: `email:${email}`,
        email,
        phone,
        passwordHash,
        status: "active",
      })
      .returning();
    if (!acc) throw new ApiError(500, "internal_error", "Không tạo được tài khoản");

    await tx.insert(customers).values({
      accountId: acc.id,
      fullName,
      email,
      phone,
      segment: "white",
      status: "active",
    });

    return acc;
  });

  const { token, expiresAt } = await createSession(db, account.id);
  await db
    .update(accounts)
    .set({ lastLoginAt: now, updatedAt: now })
    .where(eq(accounts.id, account.id));
  setCookie(c, CUSTOMER_SESSION_COOKIE, token, cookieOptions(expiresAt));
  return c.json({ ok: true, full_name: fullName });
});

storeAuthRoutes.post("/login/request-otp", async (c) => {
  const body = z
    .object({ email: z.string().trim().email(), password: z.string().min(1) })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(400, "validation_error", "Email/mật khẩu không hợp lệ");
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const now = new Date();

  const account = (
    await db.select().from(accounts).where(eq(accounts.email, email)).limit(1)
  )[0];
  if (!account?.passwordHash) {
    throw new ApiError(401, "invalid_credentials", "Sai email hoặc mật khẩu");
  }
  const ok = await bcrypt.compare(body.data.password, account.passwordHash);
  if (!ok) {
    throw new ApiError(401, "invalid_credentials", "Sai email hoặc mật khẩu");
  }
  if (account.status !== "active") {
    throw new ApiError(403, "account_locked", "Tài khoản đã bị khóa");
  }

  const cust = (
    await db.select().from(customers).where(eq(customers.accountId, account.id)).limit(1)
  )[0];
  if (!cust) {
    throw new ApiError(403, "forbidden", "Tài khoản không phải khách hàng cửa hàng");
  }
  if (cust.status !== "active") {
    throw new ApiError(403, "account_locked", "Tài khoản đã bị khóa");
  }

  const latest = (
    await db
      .select({ createdAt: emailOtpChallenges.createdAt })
      .from(emailOtpChallenges)
      .where(and(eq(emailOtpChallenges.purpose, "login"), eq(emailOtpChallenges.email, email)))
      .orderBy(desc(emailOtpChallenges.createdAt))
      .limit(1)
  )[0];

  if (latest) {
    const elapsedSec = Math.floor((now.getTime() - latest.createdAt.getTime()) / 1000);
    if (elapsedSec < OTP_COOLDOWN_SECONDS) {
      const waitSec = OTP_COOLDOWN_SECONDS - elapsedSec;
      throw new ApiError(
        429,
        "rate_limited",
        `Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã mới`,
      );
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(email, code, "login");
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60_000);

  await db.transaction(async (tx) => {
    await tx
      .update(emailOtpChallenges)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailOtpChallenges.purpose, "login"),
          eq(emailOtpChallenges.email, email),
          isNull(emailOtpChallenges.usedAt),
        ),
      );

    await tx.insert(emailOtpChallenges).values({
      purpose: "login",
      email,
      accountId: account.id,
      payload: null,
      codeHash,
      expiresAt,
      attempts: 0,
    });
  });

  let delivery: "smtp" | "dev" = "smtp";
  try {
    const sent = await sendAuthOtpEmail({
      purpose: "login",
      to: email,
      fullName: cust.fullName,
      code,
      expiresMinutes: OTP_TTL_MINUTES,
    });
    delivery = sent.mode;
  } catch (err) {
    console.error("[store/auth/login/request-otp] Failed to send OTP email:", err);
    throw new ApiError(
      500,
      "email_delivery_failed",
      "Không thể gửi email xác thực lúc này. Vui lòng thử lại sau.",
    );
  }

  return c.json({
    ok: true,
    cooldown_seconds: OTP_COOLDOWN_SECONDS,
    delivery,
    ...(delivery === "dev" && process.env.NODE_ENV !== "production" ? { dev_otp: code } : {}),
  });
});

storeAuthRoutes.post("/login/verify-otp", async (c) => {
  const body = z
    .object({
      email: z.string().trim().email(),
      code: z.string().trim().regex(/^\d{6}$/, "Mã xác thực gồm 6 chữ số"),
    })
    .safeParse(await c.req.json());
  if (!body.success) {
    throw new ApiError(400, "validation_error", "Vui lòng nhập đầy đủ mã xác thực 6 chữ số");
  }

  const db = c.get("db");
  const email = body.data.email.trim().toLowerCase();
  const code = body.data.code.trim();
  const now = new Date();

  const challenge = (
    await db
      .select()
      .from(emailOtpChallenges)
      .where(
        and(
          eq(emailOtpChallenges.purpose, "login"),
          eq(emailOtpChallenges.email, email),
          isNull(emailOtpChallenges.usedAt),
        ),
      )
      .orderBy(desc(emailOtpChallenges.createdAt))
      .limit(1)
  )[0];

  const evalRes = evaluateResetToken({
    token: challenge,
    email,
    code,
    purpose: "login",
    now,
  });

  if (!evalRes.ok) {
    if (evalRes.reason === "mismatch" && challenge) {
      const [bumped] = await db
        .update(emailOtpChallenges)
        .set({
          attempts: sql`${emailOtpChallenges.attempts} + 1`,
          usedAt: sql`CASE WHEN ${emailOtpChallenges.attempts} + 1 >= ${OTP_MAX_ATTEMPTS} THEN NOW() ELSE ${emailOtpChallenges.usedAt} END`,
        })
        .where(eq(emailOtpChallenges.id, challenge.id))
        .returning({ attempts: emailOtpChallenges.attempts });
      const nextAttempts = bumped?.attempts ?? evalRes.nextAttempts;
      const locked = nextAttempts >= OTP_MAX_ATTEMPTS;
      if (locked) {
        throw new ApiError(
          429,
          "otp_locked",
          "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
        );
      }
      throw new ApiError(
        400,
        "otp_invalid",
        `Mã xác thực không chính xác (còn ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)} lần thử)`,
      );
    }
    if (evalRes.reason === "locked" && challenge) {
      await db
        .update(emailOtpChallenges)
        .set({ usedAt: now })
        .where(eq(emailOtpChallenges.id, challenge.id));
      throw new ApiError(
        429,
        "otp_locked",
        "Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.",
      );
    }
    throw new ApiError(400, "otp_invalid", "Mã xác thực không hợp lệ hoặc đã hết hạn");
  }

  if (!challenge?.accountId) {
    throw new ApiError(400, "otp_invalid", "Phiên đăng nhập không hợp lệ, vui lòng thử lại");
  }

  const account = (
    await db.select().from(accounts).where(eq(accounts.id, challenge.accountId)).limit(1)
  )[0];
  if (!account || account.status !== "active") {
    throw new ApiError(403, "account_locked", "Tài khoản đã bị khóa");
  }

  const cust = (
    await db.select().from(customers).where(eq(customers.accountId, account.id)).limit(1)
  )[0];
  if (!cust || cust.status !== "active") {
    throw new ApiError(403, "account_locked", "Tài khoản đã bị khóa");
  }

  await db
    .update(emailOtpChallenges)
    .set({ usedAt: now })
    .where(eq(emailOtpChallenges.id, challenge.id));

  const { token, expiresAt } = await createSession(db, account.id);
  await db
    .update(accounts)
    .set({ lastLoginAt: now, updatedAt: now })
    .where(eq(accounts.id, account.id));
  setCookie(c, CUSTOMER_SESSION_COOKIE, token, cookieOptions(expiresAt));
  return c.json({ ok: true });
});
