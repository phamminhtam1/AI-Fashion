import { Facebook, Instagram, Mail, Youtube } from "lucide-react";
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
    <div className="-ml-3 mt-4 flex items-center gap-1">
      {socialNetworks.map(([Icon, label]) => (
        <a
          key={label}
          href="#"
          aria-label={label}
          className="grid size-11 place-items-center text-[#221f20] transition-colors hover:text-[#000000]"
        >
          <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.5} />
        </a>
      ))}
    </div>
  );
}

function FooterColumnHeading({ children }: { children: string }) {
  return (
    <h2 className="text-xs font-semibold uppercase leading-5 tracking-[0.12em] text-[#221f20]">
      {children}
    </h2>
  );
}

function OrderSupport({ phone, email }: { phone: string; email: string }) {
  return (
    <address className="mt-5 flex flex-col items-start gap-2 not-italic">
      <a
        href={`tel:${phone.replace(/[^+\d]/g, "")}`}
        className="inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-tl-[24px] rounded-br-[24px] bg-[#221f20] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#403c3d]"
      >
        <span className="uppercase">Hotline:</span>
        <span className="wrap-anywhere">{phone}</span>
      </a>
      <a
        href={`mailto:${email}`}
        className="inline-flex min-h-11 max-w-full items-center gap-2 text-sm transition-colors hover:text-[#000000]"
      >
        <Mail aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
        <span className="wrap-anywhere">{email}</span>
      </a>
    </address>
  );
}

function Newsletter() {
  const id = "footer-newsletter";
  return (
    <section className="rounded-tl-[40px] rounded-br-[40px] border-[3px] border-[#e7e7e7] bg-white p-4 xl:p-5">
      <h2 className="max-w-[24ch] text-base xl:text-lg font-medium leading-[1.5] text-[#221f20]">
        Nhận thông tin các chương trình của ÉLANE
      </h2>
      <form
        className="mt-4 flex min-w-0 flex-wrap items-end gap-x-3 gap-y-3"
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
          placeholder="Nhập địa chỉ email"
          className="min-h-11 min-w-[7rem] flex-1 border-b border-[#bcbcbc] bg-transparent py-2 text-sm text-[#221f20] outline-none placeholder:text-[#777777] focus:border-[#221f20]"
        />
        <button
          type="submit"
          aria-label="Đăng ký nhận tin"
          className="min-h-11 shrink-0 rounded-tl-[20px] rounded-br-[20px] border border-[#221f20] px-4 text-sm text-[#221f20] transition-colors hover:bg-[#221f20] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Đăng ký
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
      <ul className="text-sm xl:mt-3 [&_a]:inline-flex [&_a]:min-h-10 [&_a]:items-center [&_a]:transition-colors [&_a:hover]:text-[#000000] xl:[&_a]:min-h-8">
        {links.map((link) => <li key={link.key}>{link}</li>)}
      </ul>
    ),
  }));

  return (
    <footer className="border-t border-[#e7e7e7] bg-white text-[#606060] [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 xl:px-[4.6vw]">
        <div className="grid gap-y-8 pt-6 pb-24 xl:grid-cols-[1.1fr_0.6fr_0.95fr_0.8fr_1.4fr] xl:gap-x-[3vw] xl:py-14">
          <div className="order-last min-w-0 xl:order-none">
            <img src="/images/elane-logo.png" alt={brand.name} className="h-auto w-28 xl:w-32" />
            <p className="mt-4 max-w-[23rem] text-sm leading-6 text-pretty">
              Thời trang nữ thiết kế tại Việt Nam, từ những chất liệu được chọn lọc.
            </p>
            <div className="hidden xl:block">
              <SocialLinks />
              <OrderSupport phone={brand.supportPhone} email={brand.supportEmail} />
            </div>
          </div>

          {groups.map(({ title, content }) => (
            <nav key={title} aria-label={title} className="hidden xl:block">
              <FooterColumnHeading>{title}</FooterColumnHeading>
              {content}
            </nav>
          ))}

          <div className="min-w-0">
            <div className="xl:hidden">
              <Accordion type="single" collapsible defaultValue={groups[0]?.title}>
                {groups.map(({ title, content }) => (
                  <AccordionItem key={title} value={title} className="border-0">
                    <AccordionTrigger className="py-4 text-base font-medium text-[#221f20] hover:no-underline [&>svg]:size-4 [&>svg]:text-[#221f20]">{title}</AccordionTrigger>
                    <AccordionContent>{content}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
            <div className="mt-4 xl:mt-0"><Newsletter /></div>
            <div className="mt-6 xl:hidden">
              <SocialLinks />
              <OrderSupport phone={brand.supportPhone} email={brand.supportEmail} />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
