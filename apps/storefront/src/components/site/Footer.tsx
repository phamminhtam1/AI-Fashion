import { ArrowRight, Facebook, Instagram, Mail, PhoneCall, Youtube } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { formatVND } from "@/lib/products";
import { useStore } from "@/lib/store";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const shop: [string, string][] = [
  ["hang-moi", "Hàng mới"],
  ["cong-so", "Công sở"],
  ["du-tiec", "Dự tiệc"],
  ["sale", "Sale"],
];

const socialNetworks = [
  [Instagram, "Instagram"],
  [Facebook, "Facebook"],
  [Youtube, "YouTube"],
] as const;

function SocialLinks() {
  return (
    <div className="mt-5 flex items-center gap-2">
      {socialNetworks.map(([Icon, label]) => (
        <a
          key={label}
          href="#"
          aria-label={label}
          className="grid size-10 place-items-center rounded-full border border-[#cfc6ba] text-[#39342f] transition-colors hover:border-[#211f1c] hover:bg-[#211f1c] hover:text-white"
        >
          <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.5} />
        </a>
      ))}
    </div>
  );
}

function SupportCard({ phone, email }: { phone: string; email: string }) {
  return (
    <div className="mt-6 overflow-hidden rounded-tl-[3rem] rounded-br-[3rem] bg-[#211f1c] p-5 text-white sm:p-6">
      <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#d5b58f]">
        Tư vấn & đặt hàng
      </p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <a
          href={`tel:${phone.replace(/[^+\d]/g, "")}`}
          className="text-xl font-medium tracking-tight transition-colors hover:text-[#e3c8a8] sm:text-2xl"
        >
          {phone}
        </a>
        <a
          href={`tel:${phone.replace(/[^+\d]/g, "")}`}
          aria-label={`Gọi ${phone}`}
          className="grid size-10 shrink-0 place-items-center bg-[#d5b58f] text-[#211f1c] transition-colors hover:bg-white"
        >
          <PhoneCall aria-hidden="true" className="size-[17px]" strokeWidth={1.6} />
        </a>
      </div>
      <a
        href={`mailto:${email}`}
        className="mt-2 inline-flex max-w-full items-center gap-2 break-all text-sm text-white/70 transition-colors hover:text-white"
      >
        <Mail aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
        {email}
      </a>
    </div>
  );
}

function FooterColumnHeading({ children }: { children: string }) {
  return (
    <>
      <div aria-hidden="true" className="mb-4 h-px w-8 bg-[#b18b64]" />
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b5842]">
        {children}
      </h2>
    </>
  );
}

function Newsletter({ id }: { id: string }) {
  return (
    <section className="mt-7" aria-labelledby={id + "-heading"}>
      <h2 id={id + "-heading"} className="text-sm font-medium">Nhận tin từ ÉLANE</h2>
      <form
        className="mt-2 flex min-w-0 items-center gap-3 border-b border-[#bdb5a9] focus-within:border-[#211f1c]"
        onSubmit={(e) => {
          e.preventDefault();
          (e.target as HTMLFormElement).reset();
          toast.success("Cảm ơn bạn đã đăng ký!");
        }}
      >
        <label htmlFor={id} className="sr-only">Địa chỉ email của bạn</label>
        <input
          id={id}
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="Email của bạn"
          className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-xs text-[#211f1c] outline-none placeholder:text-[#766f65]"
        />
        <button
          type="submit"
          aria-label="Đăng ký nhận tin"
          className="grid size-11 shrink-0 place-items-center text-[#6b5842] transition-colors hover:text-[#211f1c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.5} />
        </button>
      </form>
    </section>
  );
}

export function Footer() {
  const { storeSettings } = useStore();

  return (
    <footer className="bg-[#f5f3ef] text-[#211f1c]">
      <div className="mx-auto max-w-[1600px] px-6 py-8 sm:px-8 sm:py-10 md:hidden">
        <img
          src="/images/elane-logo.png"
          alt={`${storeSettings.brand.name} - ${storeSettings.brand.tagline}`}
          className="h-16 w-auto object-contain object-left"
        />
        <p className="mt-3 max-w-sm text-sm leading-6 text-[#5f5a54]">
          Thời trang nữ tinh tế, thiết kế tại Việt Nam và hoàn thiện từ những chất liệu được chọn lọc.
        </p>
        <SupportCard phone={storeSettings.brand.supportPhone} email={storeSettings.brand.supportEmail} />
        <SocialLinks />

        <Accordion type="single" collapsible className="mt-7 border-t border-[#d8d4ce]">
          <AccordionItem value="shop" className="border-[#d8d4ce]">
            <AccordionTrigger className="py-4 text-sm font-semibold no-underline hover:no-underline">Mua sắm</AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-1 text-sm text-[#5f5a54]">
                {shop.map(([slug, label]) => (
                  <li key={slug}><Link to="/danh-muc/$slug" params={{ slug }} className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">{label}</Link></li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="service" className="border-[#d8d4ce]">
            <AccordionTrigger className="py-4 text-sm font-semibold no-underline hover:no-underline">Dịch vụ khách hàng</AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-1 text-sm text-[#5f5a54]">
                <li><Link to="/lien-he" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Liên hệ</Link></li>
                <li><Link to="/faq" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Câu hỏi thường gặp</Link></li>
                <li><Link to="/huong-dan-chon-size" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Hướng dẫn chọn size</Link></li>
                {[ ["van-chuyen", "Vận chuyển"], ["doi-tra", "Đổi trả"], ["thanh-toan", "Thanh toán"], ["bao-mat", "Bảo mật"], ["dieu-khoan", "Điều khoản"] ].map(([slug, label]) => (
                  <li key={slug}><Link to="/chinh-sach/$slug" params={{ slug }} className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">{label}</Link></li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="about" className="border-[#d8d4ce]">
            <AccordionTrigger className="py-4 text-sm font-semibold no-underline hover:no-underline">Khám phá ÉLANE</AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-1 text-sm text-[#5f5a54]">
                <li><Link to="/gioi-thieu" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Về chúng tôi</Link></li>
                <li><Link to="/bo-suu-tap" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Bộ sưu tập</Link></li>
                <li><Link to="/blog" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Tạp chí</Link></li>
                <li><Link to="/cua-hang" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Hệ thống cửa hàng</Link></li>
                <li><Link to="/tai-khoan" className="inline-flex min-h-10 items-center transition-colors hover:text-[#211f1c]">Tài khoản</Link></li>
              </ul>
            </AccordionContent>
          </AccordionItem>

        </Accordion>
        <Newsletter id="footer-newsletter-mobile" />
      </div>

      <div className="mx-auto hidden max-w-[1600px] grid-cols-1 gap-x-10 gap-y-10 px-6 py-10 sm:grid-cols-2 sm:px-8 sm:py-12 md:grid xl:grid-cols-[1.3fr_0.8fr_1.15fr_0.9fr] xl:gap-x-12 xl:gap-y-12 xl:py-16">
        <div>
          <img
            src="/images/elane-logo.png"
            alt={`${storeSettings.brand.name} - ${storeSettings.brand.tagline}`}
            className="h-20 w-auto object-contain object-left"
          />
          <p className="mt-4 max-w-sm text-sm leading-6 text-[#5f5a54]">
            Thời trang nữ tinh tế, thiết kế tại Việt Nam và hoàn thiện từ những chất liệu được chọn lọc.
          </p>

          <SupportCard phone={storeSettings.brand.supportPhone} email={storeSettings.brand.supportEmail} />
          <SocialLinks />
        </div>

        <nav aria-label="Mua sắm">
          <FooterColumnHeading>Mua sắm</FooterColumnHeading>
          <ul className="mt-5 space-y-3 text-sm text-[#5f5a54]">
            {shop.map(([slug, label]) => (
              <li key={slug}>
                <Link to="/danh-muc/$slug" params={{ slug }} className="transition-colors hover:text-[#211f1c]">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Dịch vụ khách hàng">
          <FooterColumnHeading>Dịch vụ khách hàng</FooterColumnHeading>
          <ul className="mt-5 space-y-3 text-sm text-[#5f5a54]">
            <li><Link to="/lien-he" className="transition-colors hover:text-[#211f1c]">Liên hệ</Link></li>
            <li><Link to="/faq" className="transition-colors hover:text-[#211f1c]">Câu hỏi thường gặp</Link></li>
            <li><Link to="/huong-dan-chon-size" className="transition-colors hover:text-[#211f1c]">Hướng dẫn chọn size</Link></li>
            {[["van-chuyen", "Vận chuyển"], ["doi-tra", "Đổi trả"], ["thanh-toan", "Thanh toán"], ["bao-mat", "Bảo mật"], ["dieu-khoan", "Điều khoản"]].map(([slug, label]) => (
              <li key={slug}>
                <Link to="/chinh-sach/$slug" params={{ slug: slug! }} className="transition-colors hover:text-[#211f1c]">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <nav aria-label="Khám phá ÉLANE">
            <FooterColumnHeading>Khám phá ÉLANE</FooterColumnHeading>
            <ul className="mt-5 space-y-3 text-sm text-[#5f5a54]">
              <li><Link to="/gioi-thieu" className="transition-colors hover:text-[#211f1c]">Về chúng tôi</Link></li>
              <li><Link to="/bo-suu-tap" className="transition-colors hover:text-[#211f1c]">Bộ sưu tập</Link></li>
              <li><Link to="/blog" className="transition-colors hover:text-[#211f1c]">Tạp chí</Link></li>
              <li><Link to="/cua-hang" className="transition-colors hover:text-[#211f1c]">Hệ thống cửa hàng</Link></li>
              <li><Link to="/tai-khoan" className="transition-colors hover:text-[#211f1c]">Tài khoản</Link></li>
            </ul>
  
          </nav>
          <Newsletter id="footer-newsletter-desktop" />
        </div>
      </div>

      <div className="bg-[#eae7e1]">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-2 px-6 py-5 text-xs text-[#5f5a54] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© 2026 {storeSettings.brand.name}. Bảo lưu mọi quyền.</p>
          <p>
            {storeSettings.shipping.freeShippingFromVnd > 0
              ? `Miễn phí vận chuyển từ ${formatVND(storeSettings.shipping.freeShippingFromVnd)}`
              : "Giao hàng toàn quốc"}
            {` · Đổi trả trong ${storeSettings.returns.returnWindowDays} ngày`}
          </p>
        </div>
      </div>
    </footer>
  );
}
