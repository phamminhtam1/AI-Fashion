import { useState, useEffect } from "react";
import { X, Check, Copy } from "lucide-react";
import { toast } from "sonner";

export function ElaneDiscountPopup({
  isOpen: controlledOpen,
  setIsOpen: setControlledOpen,
}: {
  isOpen?: boolean;
  setIsOpen?: (open: boolean) => void;
} = {}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = (next: boolean) => {
    setInternalOpen(next);
    setControlledOpen?.(next);
  };
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [email, setEmail] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const DISCOUNT_CODE = "ELANE10";

  useEffect(() => {
    // Check if user already claimed discount
    const claimed = localStorage.getItem("elane_discount_claimed");
    if (claimed) {
      setIsSubmitted(true);
    }

    // Auto-open modal after 5 seconds on initial visit if not seen in session
    const modalSeen = sessionStorage.getItem("elane_discount_modal_seen");
    if (!modalSeen && !claimed) {
      const timer = setTimeout(() => {
        setIsOpen(true);
        sessionStorage.setItem("elane_discount_modal_seen", "true");
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleOpenModal = () => {
    setIsOpen(true);
    sessionStorage.setItem("elane_discount_modal_seen", "true");
  };

  const handleCloseModal = () => {
    setIsOpen(false);
  };

  const handleDismissTab = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsTabVisible(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }

    // Save newsletter subscription locally
    localStorage.setItem("elane_discount_claimed", "true");
    localStorage.setItem("elane_newsletter_email", trimmed);
    setIsSubmitted(true);
    toast.success("Đăng ký thành công! Bạn nhận được mã giảm giá 10%.");
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(DISCOUNT_CODE);
      setCopied(true);
      toast.success(`Đã sao chép mã ${DISCOUNT_CODE}!`);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.info(`Mã giảm giá của bạn: ${DISCOUNT_CODE}`);
    }
  };

  return (
    <>
      {/* ===== Floating Side Tab (Image 1) ===== */}
      {isTabVisible && !isOpen && (
        <div
          role="button"
          tabIndex={0}
          onClick={handleOpenModal}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") handleOpenModal();
          }}
          aria-label="Nhận mã giảm giá 10%"
          className="fixed left-0 top-1/2 -translate-y-1/2 z-40 flex items-center justify-center w-11 h-[132px] bg-[#2b2b2b] hover:bg-black rounded-r-[6px] shadow-xl cursor-pointer transition-transform duration-200 hover:translate-x-0.5 group select-none"
        >
          {/* Inner overflow-hidden container for shimmer light beam effect */}
          <div className="absolute inset-0 rounded-r-[6px] overflow-hidden pointer-events-none">
            <span className="tab-discount-shimmer" aria-hidden="true" />
          </div>

          {/* Small circular close X button (outside overflow-hidden so it floats freely) */}
          <button
            type="button"
            onClick={handleDismissTab}
            aria-label="Đóng thanh ưu đãi"
            className="absolute -top-2.5 -right-2.5 size-5.5 rounded-full bg-white text-stone-600 hover:text-black shadow-md flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-110 border border-stone-200/70 z-10"
          >
            <X className="size-3.5 stroke-[2.5]" />
          </button>

          {/* Vertical text: "Get 5% OFF" */}
          <span className="relative z-1 [writing-mode:vertical-lr] rotate-180 text-white font-bold text-[12.5px] tracking-wider uppercase">
            Get 5% OFF
          </span>
        </div>
      )}

      {/* ===== Modal Popup (Image 2 - Mishow Replica) ===== */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-300"
          onClick={handleCloseModal}
        >
          <div
            className={`relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[600px] flex-col overflow-hidden rounded-[6px] bg-white shadow-2xl animate-in zoom-in-95 duration-300 md:flex-row ${isSubmitted ? "md:h-[394px]" : "md:h-[488px]"}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Right Close Button - Minimalist Mishow Style */}
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Đóng cửa sổ"
              className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-20 p-1 text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <X className="size-5 stroke-[1.5]" />
            </button>

            {/* Left Column: Form & Content (Exactly 360px / 60%) */}
            <div className="flex min-h-0 w-full flex-col items-center overflow-y-auto px-6 py-6 text-center [justify-content:safe_center] sm:px-5 md:w-[360px] md:shrink-0 [&>*]:shrink-0">
              {!isSubmitted ? (
                <>
                  {/* Header Title */}
                  <h2 className="text-[28px] font-bold leading-[1.4] tracking-tight text-[#141414] sm:text-[32px]">
                    Subscribe to Get
                    <br />
                    10% Off 🎀
                  </h2>

                  {/* Subtitle */}
                  <p className="mt-3 text-base leading-6 text-[#333333] sm:text-[18px]">
                    Your First Order
                  </p>

                  {/* Subscription Form */}
                  <form onSubmit={handleSubmit} className="mt-5 w-full max-w-[280px]">
                    <div>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError("");
                        }}
                        placeholder="Email address"
                        className="h-[46px] w-full rounded-[8px] border border-[#d1d0d6] px-3 text-base text-[#141414] placeholder:text-[#767680] transition-colors focus:border-[#141414] focus:outline-none sm:h-[50px]"
                      />
                      {error && (
                        <p className="mt-1 text-xs text-red-500 text-left">
                          {error}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="mt-4 flex h-[46px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#141414] text-base font-medium text-white shadow-xs transition-colors hover:bg-[#2B2B2B] sm:mt-5 sm:h-[50px] sm:text-[18px]"
                    >
                      Claim discount
                    </button>
                  </form>

                  {/* Decline Link */}
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="mt-5 cursor-pointer text-base leading-6 text-[#737373] transition-colors hover:text-[#141414] sm:text-[18px]"
                  >
                    No, I don't want discount.
                  </button>

                  {/* Disclaimer / Legal */}
                  <p className="mt-4 max-w-[280px] text-[13px] leading-[1.5] text-[#555555] sm:text-[14px]">
                    By submitting, I agree to subscribe to promotional and personalized emails. For more details, please view our{" "}
                    <a
                      href="/chinh-sach/dieu-khoan-dich-vu"
                      className="text-[#141414] underline-offset-2 hover:underline focus-visible:underline"
                    >
                      Terms of Service
                    </a>{" "}
                    and{" "}
                    <a
                      href="/chinh-sach/chinh-sach-bao-mat"
                      className="text-[#141414] underline-offset-2 hover:underline focus-visible:underline"
                    >
                      Privacy Policy
                    </a>
                    .
                  </p>
                </>
              ) : (
                <div className="flex w-full max-w-[320px] flex-col items-center pt-2 md:pt-0">
                  <h2 className="whitespace-nowrap text-[28px] font-bold leading-tight tracking-tight text-[#141414] sm:text-[31px]">
                    Discount unlocked
                  </h2>
                  <span aria-hidden="true" className="mt-3 text-[30px] leading-none">🎉</span>
                  <p className="mt-4 max-w-[296px] text-[17px] leading-[26px] text-[#333333] sm:text-[18px] sm:leading-[27px]">
                    Thanks for subscribing. Copy your discount code and apply to your next order.
                  </p>

                  <div className="mt-5 flex h-[50px] w-full max-w-[280px] items-center justify-between rounded-[8px] border border-[#d1d0d6] pl-3 pr-1.5 text-[#141414]">
                    <span className="text-[15px] font-normal tracking-normal">
                      {DISCOUNT_CODE}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      aria-label={copied ? "Đã sao chép mã ưu đãi" : "Sao chép mã ưu đãi"}
                      className="grid size-10 cursor-pointer place-items-center rounded-md bg-transparent text-stone-600 transition-colors hover:text-stone-900"
                    >
                      {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="mt-5 h-[50px] w-full max-w-[280px] cursor-pointer rounded-[8px] bg-[#141414] text-base font-medium text-white transition-shadow hover:shadow-md sm:text-[18px]"
                  >
                    Shop now
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Editorial Photo with Overlay (Exactly 240px / 40%) */}
            <div className="relative hidden overflow-hidden bg-stone-100 md:block md:w-[240px] md:shrink-0">
              <img
                src="/images/discount-popup-banner.png"
                alt="ÉLANE Fashion Promotion"
                className="w-full h-full object-cover object-center"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
