import nodemailer from "nodemailer";
import { env } from "../env.js";

export type AuthOtpPurpose = "register" | "login" | "reset_password";

export function isMailerConfigured(): boolean {
  return Boolean(env.smtpHost.trim() && env.smtpUser.trim() && env.smtpPass.trim());
}

const PURPOSE_COPY: Record<
  AuthOtpPurpose,
  { subjectPrefix: string; heading: string; intro: string; ignoreNote: string }
> = {
  register: {
    subjectPrefix: "Mã xác thực đăng ký tài khoản",
    heading: "Xác thực đăng ký tài khoản",
    intro:
      "Cảm ơn bạn đã đăng ký tài khoản tại ÉLANE. Vui lòng nhập mã xác thực 6 số bên dưới để hoàn tất đăng ký:",
    ignoreNote: "Nếu bạn không thực hiện đăng ký tài khoản này, vui lòng bỏ qua email này.",
  },
  login: {
    subjectPrefix: "Mã xác thực đăng nhập",
    heading: "Xác thực đăng nhập",
    intro:
      "Chúng tôi nhận được yêu cầu đăng nhập vào tài khoản ÉLANE của bạn. Vui lòng nhập mã xác thực 6 số bên dưới để tiếp tục:",
    ignoreNote:
      "Nếu không phải bạn đang đăng nhập, vui lòng đổi mật khẩu ngay để bảo vệ tài khoản.",
  },
  reset_password: {
    subjectPrefix: "Mã xác thực đặt lại mật khẩu",
    heading: "Đặt lại mật khẩu",
    intro:
      "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản ÉLANE của bạn. Vui lòng nhập mã xác thực 6 số bên dưới để tiếp tục:",
    ignoreNote:
      "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — tài khoản của bạn vẫn an toàn.",
  },
};

export async function sendAuthOtpEmail(params: {
  purpose: AuthOtpPurpose;
  to: string;
  fullName?: string | null;
  code: string;
  expiresMinutes: number;
}): Promise<{ delivered: boolean; mode: "smtp" | "dev" }> {
  const { purpose, to, fullName, code, expiresMinutes } = params;
  const copy = PURPOSE_COPY[purpose];

  if (!isMailerConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP chưa được cấu hình cho môi trường production");
    }
    console.log(
      `[mailer][dev] Chưa cấu hình SMTP trong .env — Mã OTP (${purpose}) cho ${to}: ${code} (hết hạn sau ${expiresMinutes} phút)`,
    );
    return { delivered: false, mode: "dev" };
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost.trim(),
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser.trim(),
      pass: env.smtpPass.trim(),
    },
  });

  const greetingName = fullName?.trim() || "Quý khách";
  const safeName = greetingName.replace(/[<>&"]/g, "");
  const subject = `[ÉLANE] ${copy.subjectPrefix}: ${code}`;
  const text = [
    `Xin chào ${greetingName},`,
    "",
    `${copy.subjectPrefix} của bạn là: ${code}`,
    `Mã này có hiệu lực trong vòng ${expiresMinutes} phút và chỉ sử dụng được một lần.`,
    "",
    copy.ignoreNote,
    "",
    "Trân trọng,",
    "ÉLANE — Modern Femininity",
  ].join("\n");

  const html = `
    <div style="margin:0;padding:32px 16px;background-color:#f7f6f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#171717;">
      <div style="max-width:520px;margin:0 auto;background-color:#ffffff;border:1px solid #e5e1da;padding:36px 32px;">
        <div style="letter-spacing:0.22em;font-size:20px;font-weight:600;color:#111111;margin-bottom:6px;">ÉLANE</div>
        <div style="letter-spacing:0.18em;font-size:10px;color:#8b6d43;text-transform:uppercase;margin-bottom:28px;">Modern Femininity</div>
        <h1 style="margin:0 0 12px;font-size:22px;font-weight:500;color:#111111;">${copy.heading}</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#4a4640;">
          Xin chào <strong>${safeName}</strong>,<br/>
          ${copy.intro}
        </p>
        <div style="margin:24px 0;padding:18px 20px;background-color:#f7f6f3;border:1px solid #e5e1da;text-align:center;">
          <span style="font-size:32px;font-weight:600;letter-spacing:0.32em;color:#111111;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${code}</span>
        </div>
        <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#6e6a64;">
          Mã xác thực có hiệu lực trong <strong>${expiresMinutes} phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
        </p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#6e6a64;">
          ${copy.ignoreNote}
        </p>
        <hr style="border:none;border-top:1px solid #e5e1da;margin:28px 0 18px;"/>
        <p style="margin:0;font-size:12px;color:#8c877f;">© ÉLANE — Thiết kế dành cho những khoảnh khắc của riêng bạn.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: env.smtpFrom,
    to,
    subject,
    text,
    html,
  });

  return { delivered: true, mode: "smtp" };
}

export async function sendPasswordResetOtpEmail(params: {
  to: string;
  fullName?: string | null;
  code: string;
  expiresMinutes: number;
}): Promise<{ delivered: boolean; mode: "smtp" | "dev" }> {
  return sendAuthOtpEmail({ ...params, purpose: "reset_password" });
}
