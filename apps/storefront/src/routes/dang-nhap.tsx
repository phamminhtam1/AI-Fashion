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

export const Route = createFileRoute("/dang-nhap")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const safe = sanitizeReturnUrl(s["next"]);
    return safe ? { next: safe } : {};
  },
  head: () =>
    seo(
      "Đăng nhập — ÉLANE",
      "Đăng nhập tài khoản ÉLANE để theo dõi đơn hàng và nhận ưu đãi thành viên.",
      [{ name: "robots", content: "noindex" }],
    ),
  component: Login,
});

function Login() {
  const { refreshSession } = useStore();
  const nav = useNavigate();
  const router = useRouter();
  const { next } = Route.useSearch();

  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    setBusy(true);
    try {
      const res = await storeApi.requestLoginOtp({ email: email.trim(), password });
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
      toast.error(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      mode="login"
      title={step === "credentials" ? "Chào mừng bạn trở lại" : "Xác thực đăng nhập"}
      description={
        step === "credentials"
          ? "Đăng nhập để tiếp tục hành trình cùng ÉLANE."
          : `Nhập mã 6 chữ số đã được gửi tới ${email}. Mã có hiệu lực trong 10 phút.`
      }
    >
      {step === "credentials" ? (
        <form
          className="mt-8 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void requestOtp(false);
          }}
        >
          <div>
            <label htmlFor="login-email" className={authLabelClass}>
              Email
            </label>
            <input
              id="login-email"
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
            <label htmlFor="login-password" className={authLabelClass}>
              Mật khẩu
            </label>
            <div className="relative mt-2">
              <input
                id="login-password"
                name="password"
                required
                type={showPassword ? "text" : "password"}
                minLength={6}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu của bạn"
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
          <div className="flex justify-end text-sm">
            <Link
              to="/quen-mat-khau"
              search={next ? { next } : {}}
              className="text-[#6e6a64] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#171717]"
            >
              Quên mật khẩu?
            </Link>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="group flex min-h-14 w-full items-center justify-center gap-3 rounded-tl-[36px] rounded-br-[36px] bg-[#111111] px-6 text-sm font-medium tracking-[0.08em] text-white transition-colors hover:bg-[#34312d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Đang đăng nhập...
              </>
            ) : (
              <>
                Đăng nhập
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
                await storeApi.verifyLoginOtp({ email: email.trim(), code });
                await refreshSession();
                toast.success("Đăng nhập thành công");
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
                  setStep("credentials");
                  setDevOtp(null);
                }}
                className="text-xs text-[#6e6a64] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#171717]"
              >
                Đổi tài khoản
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
                Xác nhận đăng nhập
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      )}

      <p className="mt-7 border-t border-[#e5e1da] pt-6 text-[15px] text-[#6e6a64]">
        Chưa có tài khoản?{" "}
        <Link
          to="/dang-ky"
          search={next ? { next } : {}}
          className="font-medium text-[#171717] underline decoration-[#b69b72] underline-offset-4 transition-colors hover:text-[#8b6d43]"
        >
          Đăng ký ngay
        </Link>
      </p>
    </AuthLayout>
  );
}
