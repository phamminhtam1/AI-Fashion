import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { storeApi } from "@/lib/api";
import { AuthLayout, authInputClass, authLabelClass } from "@/components/site/AuthLayout";
import { OtpCodeInput } from "@/components/site/OtpCodeInput";
import { seo } from "@/components/site/PageHeader";
import { sanitizeReturnUrl } from "@/lib/pending-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/dang-ky")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const safe = sanitizeReturnUrl(s["next"]);
    return safe ? { next: safe } : {};
  },
  head: () =>
    seo(
      "Đăng ký thành viên — ÉLANE",
      "Tạo tài khoản ÉLANE và nhận ngay ưu đãi 10% cho đơn hàng đầu tiên.",
      [{ name: "robots", content: "noindex" }],
    ),
  component: Register,
});

const VN_PHONE_REGEX = /^0(3|5|7|8|9)\d{8}$/;

function normalizeVietnamPhone(raw: string): string {
  const compact = raw.replace(/[\s.-]/g, "");
  if (compact.startsWith("+84")) return `0${compact.slice(3)}`;
  if (compact.startsWith("84") && compact.length === 11) return `0${compact.slice(2)}`;
  return compact;
}

function Register() {
  const { refreshSession } = useStore();
  const nav = useNavigate();
  const router = useRouter();
  const { next } = Route.useSearch();

  const [step, setStep] = useState<"form" | "otp">("form");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devOtp, setDevOtp] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const code = digits.join("");

  async function requestOtp(isResend = false) {
    const normalizedPhone = normalizeVietnamPhone(phone.trim());
    if (!VN_PHONE_REGEX.test(normalizedPhone)) {
      const msg = "Vui lòng nhập số điện thoại Việt Nam hợp lệ (VD: 090 123 4567)";
      setPhoneError(msg);
      toast.error(msg);
      return;
    }
    setPhoneError(null);
    setBusy(true);
    try {
      const res = await storeApi.requestRegisterOtp({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: normalizedPhone,
        password,
      });
      setCooldown(res.cooldown_seconds || 60);
      setDevOtp(res.dev_otp ?? null);
      setDigits(Array(6).fill(""));
      setStep("otp");
      toast.success(
        isResend
          ? "Đã gửi lại mã xác thực 6 số tới email của bạn"
          : "Mã xác thực 6 số đã được gửi tới email của bạn",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Đăng ký thất bại");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      mode="register"
      title={step === "form" ? "Tạo tài khoản" : "Xác thực email"}
      description={
        step === "form"
          ? "Gia nhập ÉLANE để nhận ưu đãi 10% cho đơn hàng đầu tiên và theo dõi đơn mua dễ dàng."
          : `Nhập mã 6 chữ số đã được gửi tới ${email} để hoàn tất tạo tài khoản.`
      }
    >
      {step === "form" ? (
        <form
          className="mt-7 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void requestOtp(false);
          }}
        >
          <div>
            <label htmlFor="register-name" className={authLabelClass}>
              Họ và tên
            </label>
            <input
              id="register-name"
              name="name"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Tên của bạn"
              className={authInputClass}
            />
          </div>
          <div>
            <label htmlFor="register-email" className={authLabelClass}>
              Email
            </label>
            <input
              id="register-email"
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
          <div>
            <label htmlFor="register-phone" className={authLabelClass}>
              Số điện thoại
            </label>
            <input
              id="register-phone"
              name="phone"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              aria-invalid={Boolean(phoneError)}
              onChange={(e) => {
                const nextVal = e.target.value;
                setPhone(nextVal);
                if (phoneError && VN_PHONE_REGEX.test(normalizeVietnamPhone(nextVal.trim()))) {
                  setPhoneError(null);
                }
              }}
              onBlur={() => {
                const trimmed = phone.trim();
                if (trimmed && !VN_PHONE_REGEX.test(normalizeVietnamPhone(trimmed))) {
                  setPhoneError("Vui lòng nhập số điện thoại Việt Nam hợp lệ (VD: 090 123 4567)");
                }
              }}
              placeholder="090 000 0000"
              className={authInputClass}
            />
            {phoneError && <p className="mt-1.5 text-xs text-[#b42318]">{phoneError}</p>}
          </div>
          <div>
            <label htmlFor="register-password" className={authLabelClass}>
              Mật khẩu
            </label>
            <div className="relative mt-2">
              <input
                id="register-password"
                name="password"
                required
                type={showPassword ? "text" : "password"}
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className={`${authInputClass.replace("mt-2 ", "")} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center text-[#8c877f] transition-colors hover:text-[#111111]"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <label className="flex items-start gap-3 py-1 text-sm leading-relaxed text-[#6e6a64]">
            <input
              required
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[#111111]"
            />
            <span>Tôi đồng ý với điều khoản sử dụng và chính sách bảo mật của ÉLANE.</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="group flex min-h-14 w-full items-center justify-center gap-3 rounded-tl-[36px] rounded-br-[36px] bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Đang đăng ký...
              </>
            ) : (
              <>
                Đăng ký
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      ) : (
        <form
          className="mt-7 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length !== 6) {
              toast.error("Vui lòng nhập đủ 6 chữ số xác thực");
              return;
            }
            setBusy(true);
            void (async () => {
              try {
                const res = await storeApi.verifyRegisterOtp({ email: email.trim(), code });
                await refreshSession();
                toast.success(`Chào mừng, ${res.full_name || fullName.trim()}`);
                if (next?.startsWith("/")) void router.navigate({ href: next, replace: true });
                else void nav({ to: "/tai-khoan", replace: true });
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
                  setStep("form");
                  setDevOtp(null);
                }}
                className="text-xs text-[#6e6a64] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#171717]"
              >
                Sửa thông tin
              </button>
            </div>
            <OtpCodeInput digits={digits} onChange={setDigits} />
          </div>

          <div className="flex items-center justify-between text-sm text-[#6e6a64]">
            <span>Không nhận được mã?</span>
            {cooldown > 0 ? (
              <span className="tabular-nums text-[#8c877f]">Gửi lại sau {cooldown}s</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestOtp(true)}
                className="font-medium text-[#171717] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#8b6d43] disabled:opacity-50"
              >
                Gửi lại mã
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="group flex min-h-14 w-full items-center justify-center gap-3 rounded-tl-[36px] rounded-br-[36px] bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Đang xác thực...
              </>
            ) : (
              <>
                Xác nhận & Tạo tài khoản
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      )}

      <p className="mt-6 border-t border-[#e5e1da] pt-5 text-[15px] text-[#6e6a64]">
        Đã có tài khoản?{" "}
        <Link
          to="/dang-nhap"
          search={next ? { next } : {}}
          className="font-medium text-[#171717] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#8b6d43]"
        >
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
}
