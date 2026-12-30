import { ArrowRight, Facebook, Instagram, Mail, Phone, Youtube } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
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
    <div className="md:-ml-3 mt-4 flex items-center gap-1">
      {socialNetworks.map(([Icon, label]) => (
        <a
          key={label}
          href="#"
          aria-label={label}
          className="grid size-11 place-items-center text-[#21354a] transition-colors hover:text-[#975a2c]"
        >
          <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.5} />
        </a>
      ))}
    </div>
  );
}

function FooterColumnHeading({ children }: { children: string }) {
  return (
    <h2 className="text-xs font-semibold uppercase leading-5 tracking-[0.12em] text-[#10283e]">
      {children}
    </h2>
  );
}

function OrderSupport({ phone, email }: { phone: string; email: string }) {
  return (
    <section className="min-w-0 max-md:text-center">
      <FooterColumnHeading>Tư vấn & đặt hàng</FooterColumnHeading>
      <address className="mx-auto mt-2 flex w-fit max-w-full flex-col items-start not-italic md:mx-0">
        <a
          href={`tel:${phone.replace(/[^+\d]/g, "")}`}
          className="inline-flex min-h-11 max-w-full items-center gap-3 text-[1.5rem] font-medium tracking-tight text-[#10283e] transition-colors hover:text-[#975a2c]"
        >
          <Phone aria-hidden="true" className="size-[18px] shrink-0 text-[#985d30]" strokeWidth={1.5} />
          <span className="wrap-anywhere">{phone}</span>
        </a>
        <a
          href={`mailto:${email}`}
          className="inline-flex min-h-11 max-w-full items-center gap-3 text-sm transition-colors hover:text-[#975a2c]"
        >
          <Mail aria-hidden="true" className="size-[18px] shrink-0 text-[#985d30]" strokeWidth={1.5} />
          <span className="wrap-anywhere">{email}</span>
        </a>
      </address>
    </section>
  );
}

function Newsletter() {
  const id = "footer-newsletter";
  return (
    <section className="mt-6 max-md:text-center">
      <FooterColumnHeading>Nhận tin từ ÉLANE</FooterColumnHeading>
      <form
        className="mt-2 flex min-w-0 items-center gap-3 border-b border-[#abb4bb] focus-within:border-[#10283e]"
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
          className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-sm text-[#10283e] outline-none placeholder:text-[#606a74]"
        />
        <button
          type="submit"
          aria-label="Đăng ký nhận tin"
          className="grid size-11 shrink-0 place-items-center text-[#10283e] transition-colors hover:text-[#975a2c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ArrowRight aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        </button>
      </form>
    </section>
  );
}

export function Footer() {
  const { storeSettings } = useStore();

  const { brand } = storeSettings;
  const groups = [
    {
      title: "Mua sắm",
      links: shop.map(([slug, label]) => (
        <Link key={slug} to="/danh-muc/$slug" params={{ slug }}>{label}</Link>
      )),
    },
    {
      title: "Dịch vụ khách hàng",
      links: [
        <Link key="contact" to="/lien-he">Liên hệ</Link>,
        <Link key="size" to="/huong-dan-chon-size">Hướng dẫn chọn size</Link>,
        ...([["van-chuyen", "Vận chuyển"], ["doi-tra", "Đổi trả"], ["thanh-toan", "Thanh toán"], ["bao-mat", "Bảo mật"], ["dieu-khoan", "Điều khoản"]] as const).map(([slug, label]) => (
          <Link key={slug} to="/chinh-sach/$slug" params={{ slug }}>{label}</Link>
        )),
      ],
    },
    {
      title: "Khám phá ÉLANE",
      links: [
        <Link key="about" to="/gioi-thieu">Về chúng tôi</Link>,
        <Link key="collections" to="/bo-suu-tap">Bộ sưu tập</Link>,
        <Link key="blog" to="/blog">Tạp chí</Link>,
        <Link key="stores" to="/cua-hang">Hệ thống cửa hàng</Link>,
        <Link key="account" to="/tai-khoan">Tài khoản</Link>,
      ],
    },
  ].map(({ title, links }) => ({
    title,
    content: (
      <ul className="text-sm md:mt-3 [&_a]:inline-flex [&_a]:min-h-10 [&_a]:items-center [&_a]:transition-colors [&_a:hover]:text-[#975a2c] md:[&_a]:min-h-8">
        {links.map((link) => <li key={link.key}>{link}</li>)}
      </ul>
    ),
  }));

  return (
    <footer className="border-t border-[#e1e4e6] bg-[#f8f9fa] text-[#465361] [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2">
      <div className="mx-auto max-w-[1680px] px-4 min-[375px]:px-5 sm:px-8 md:px-14 lg:px-[max(3.5rem,4.6vw)]">
        <div className="grid gap-y-6 pt-8 pb-5 md:grid-cols-6 md:gap-x-8 md:gap-y-10 md:py-12 xl:grid-cols-[1.35fr_0.65fr_1fr_0.9fr_1.15fr] xl:gap-x-[3vw] xl:py-14">
          <div className="md:col-span-3 xl:col-span-1">
            <img src="/images/elane-logo.png" alt={brand.name} className="mx-auto h-auto w-28 md:mx-0 md:w-32" />
            <p className="mx-auto mt-4 max-w-[19rem] max-md:text-center max-md:text-balance md:mx-0 text-sm leading-6 md:text-pretty">
              Thời trang nữ thiết kế tại Việt Nam, từ những chất liệu được chọn lọc.
            </p>
            <div className="hidden md:block"><SocialLinks /></div>
          </div>

          {groups.map(({ title, content }) => (
            <nav key={title} aria-label={title} className="hidden md:col-span-2 md:block xl:col-span-1">
              <FooterColumnHeading>{title}</FooterColumnHeading>
              {content}
            </nav>
          ))}

          <div className="min-w-0 border-t border-[#dbe0e4] pt-6 md:col-span-3 md:col-start-4 md:row-start-1 md:border-0 md:pt-0 xl:col-span-1 xl:col-start-auto xl:row-start-auto">
            <OrderSupport phone={brand.supportPhone} email={brand.supportEmail} />
            <div className="md:hidden">
              <Accordion type="single" collapsible className="mt-4 border-t border-[#dbe0e4]">
                {groups.map(({ title, content }) => (
                  <AccordionItem key={title} value={title} className="border-[#dbe0e4]">
                    <AccordionTrigger className="justify-center gap-2 text-[#10283e] hover:no-underline">{title}</AccordionTrigger>
                    <AccordionContent className="text-center">{content}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
            <Newsletter />
            <div className="flex justify-center md:hidden"><SocialLinks /></div>
          </div>
        </div>
      </div>
    </footer>
  );
}
