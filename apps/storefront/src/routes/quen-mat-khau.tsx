import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthLayout, authInputClass } from "@/components/site/AuthLayout";
import { seo } from "@/components/site/PageHeader";
import { storeApi } from "@/lib/api";
import { sanitizeReturnUrl } from "@/lib/pending-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/quen-mat-khau")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const safe = sanitizeReturnUrl(s["next"]);
    return safe ? { next: safe } : {};
  },
  head: () =>
    seo(
      "Quên mật khẩu — ÉLANE",
      "Khôi phục mật khẩu tài khoản ÉLANE bằng mã xác thực 6 số gửi qua email.",
      [{ name: "robots", content: "noindex" }],
    ),
  component: ForgotPassword,
});

type Step = "email" | "otp" | "reset" | "done";

const OTP_LENGTH = 6;

function ForgotPassword() {
  const nav = useNavigate();
  const { next } = Route.useSearch();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === "otp") {
      window.setTimeout(() => inputRefs.current[0]?.focus(), 60);
    }
  }, [step]);

  const code = digits.join("");

  async function requestOtp(targetEmail: string, isResend = false) {
    setBusy(true);
    try {
      const res = await storeApi.forgotPassword({ email: targetEmail.trim() });
      setCooldown(res.cooldown_seconds || 60);
      setDevOtp(res.dev_otp ?? null);
      setDigits(Array(OTP_LENGTH).fill(""));
      setStep("otp");
      toast.success(
        isResend
          ? "Đã gửi lại mã xác thực 6 số tới email của bạn"
          : "Nếu email đã đăng ký, mã xác thực 6 số đã được gửi tới hộp thư của bạn",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể gửi mã xác thực");
    } finally {
      setBusy(false);
    }
  }

  function handleDigitChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const next = Array(OTP_LENGTH).fill("");
      for (let i = 0; i < OTP_LENGTH; i++) {
        next[i] = clean[i] ?? "";
      }
      setDigits(next);
      const focusIdx = Math.min(clean.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill("");
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i] ?? "";
    }
    setDigits(next);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  }

  const headerMeta: Record<Step, { title: string; description: string }> = {
    email: {
      title: "Quên mật khẩu",
      description: "Nhập địa chỉ email đã đăng ký, ÉLANE sẽ gửi mã xác thực 6 số tới hộp thư của bạn.",
    },
    otp: {
      title: "Nhập mã xác thực",
      description: `Mã 6 chữ số đã được gửi tới ${email}. Mã có hiệu lực trong 10 phút.`,
    },
    reset: {
      title: "Tạo mật khẩu mới",
      description: "Đặt mật khẩu mới cho tài khoản ÉLANE của bạn.",
    },
    done: {
      title: "Đặt lại mật khẩu thành công",
      description: "Mật khẩu của bạn đã được cập nhật. Bạn có thể đăng nhập lại ngay bây giờ.",
    },
  };

  const stepIndex = step === "email" ? 1 : step === "otp" ? 2 : 3;

  return (
    <AuthLayout
      mode="forgot"
      title={headerMeta[step].title}
      description={headerMeta[step].description}
    >
      {step !== "done" && (
        <div className="mt-6 flex items-center gap-2 text-xs tracking-[0.06em] text-[#8c877f]">
          <span className={stepIndex >= 1 ? "font-medium text-[#111111]" : ""}>1. Email</span>
          <span>/</span>
          <span className={stepIndex >= 2 ? "font-medium text-[#111111]" : ""}>2. Mã OTP</span>
          <span>/</span>
          <span className={stepIndex >= 3 ? "font-medium text-[#111111]" : ""}>3. Mật khẩu mới</span>
        </div>
      )}

      {step === "email" && (
        <form
          className="mt-7 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!email.trim()) return;
            void requestOtp(email);
          }}
        >
          <div>
            <label htmlFor="forgot-email" className="text-[15px] font-medium text-[#26231f]">
              Email
            </label>
            <input
              id="forgot-email"
              name="email"
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@vidu.com"
              className={authInputClass}
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="group flex min-h-14 w-full items-center justify-center gap-3 bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Đang gửi mã...
              </>
            ) : (
              <>
                Gửi mã xác thực
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      )}

      {step === "otp" && (
        <form
          className="mt-7 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length !== OTP_LENGTH) {
              toast.error("Vui lòng nhập đủ 6 chữ số xác thực");
              return;
            }
            setBusy(true);
            void (async () => {
              try {
                await storeApi.verifyResetOtp({ email: email.trim(), code });
                setStep("reset");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Mã xác thực không hợp lệ");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          {devOtp && (
            <div className="border border-[#d8ccb8] bg-[#fbf9f5] px-4 py-3 text-xs leading-relaxed text-[#5c5346]">
              <span className="font-medium text-[#111111]">Chế độ Dev (chưa cấu hình SMTP):</span>{" "}
              Mã OTP test của bạn là{" "}
              <button
                type="button"
                onClick={() => setDigits(devOtp.split(""))}
                className="font-mono text-sm font-semibold tracking-[0.2em] text-[#111111] underline decoration-[#b69b72] underline-offset-4"
                title="Bấm để điền nhanh mã OTP"
              >
                {devOtp}
              </button>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label className="text-[15px] font-medium text-[#26231f]">Mã xác thực 6 số</label>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setDevOtp(null);
                }}
                className="text-xs text-[#6e6a64] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#171717]"
              >
                Đổi email
              </button>
            </div>
            <div className="mt-3 grid grid-cols-6 gap-2 sm:gap-3">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  aria-label={`Chữ số thứ ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  onPaste={handleDigitPaste}
                  className="h-13 w-full rounded-none border border-[#d8d4cd] bg-white text-center font-mono text-xl font-medium text-[#111111] outline-none transition-colors focus-visible:border-[#171717] focus-visible:ring-2 focus-visible:ring-[#171717]/10"
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-sm text-[#6e6a64]">
            <span>Không nhận được mã?</span>
            {cooldown > 0 ? (
              <span className="tabular-nums text-[#8c877f]">Gửi lại sau {cooldown}s</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestOtp(email, true)}
                className="font-medium text-[#171717] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#8b6d43] disabled:opacity-50"
              >
                Gửi lại mã
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || code.length !== OTP_LENGTH}
            className="group flex min-h-14 w-full items-center justify-center gap-3 bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Đang xác thực...
              </>
            ) : (
              <>
                Xác nhận mã
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      )}

      {step === "reset" && (
        <form
          className="mt-7 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (newPassword.length < 6) {
              toast.error("Mật khẩu mới cần tối thiểu 6 ký tự");
              return;
            }
            if (newPassword !== confirmPassword) {
              toast.error("Mật khẩu xác nhận không khớp");
              return;
            }
            setBusy(true);
            void (async () => {
              try {
                await storeApi.resetPassword({
                  email: email.trim(),
                  code,
                  new_password: newPassword,
                });
                toast.success("Đặt lại mật khẩu thành công");
                setStep("done");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Không thể đặt lại mật khẩu");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <div>
            <label htmlFor="reset-password" className="text-[15px] font-medium text-[#26231f]">
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-password"
                name="new_password"
                required
                minLength={6}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className={`${authInputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-3 top-1/2 mt-1 -translate-y-1/2 text-[#6e6a64] transition-colors hover:text-[#111111]"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reset-password-confirm" className="text-[15px] font-medium text-[#26231f]">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-password-confirm"
                name="confirm_password"
                required
                minLength={6}
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className={`${authInputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-3 top-1/2 mt-1 -translate-y-1/2 text-[#6e6a64] transition-colors hover:text-[#111111]"
              >
                {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="group flex min-h-14 w-full items-center justify-center gap-3 bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Đang cập nhật...
              </>
            ) : (
              <>
                Đặt lại mật khẩu
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      )}

      {step === "done" && (
        <div className="mt-8 space-y-6">
          <div className="flex items-start gap-3 border border-[#d8ccb8] bg-white p-4 text-sm text-[#26231f]">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#8b6d43]" aria-hidden="true" />
            <p className="leading-relaxed">
              Tài khoản <span className="font-medium text-[#111111]">{email}</span> đã được đặt lại mật khẩu. Các phiên đăng nhập cũ đã được đăng xuất để đảm bảo an toàn.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void nav({ to: "/dang-nhap", search: next ? { next } : {} })}
            className="group flex min-h-14 w-full items-center justify-center gap-3 bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d]"
          >
            Đăng nhập ngay
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
          </button>
        </div>
      )}

      {step !== "done" && (
        <p className="mt-7 border-t border-[#e5e1da] pt-6 text-[15px] text-[#6e6a64]">
          <Link
            to="/dang-nhap"
            search={next ? { next } : {}}
            className="inline-flex items-center gap-2 font-medium text-[#171717] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#8b6d43]"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại đăng nhập
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
