import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

type AccountAccessProps = {
  mode: "login" | "register";
  next: string | undefined;
  title: string;
  description: string;
  children: ReactNode;
};

export const accountField =
  "auth-input block h-12 w-full rounded border border-[#d9dcdf] bg-[#fafbfc] px-4 text-base text-[#221f20] outline-none transition-colors placeholder:text-[#73767d] hover:border-[#92969b] focus:border-[#221f20] focus:bg-white aria-invalid:border-red-700 md:text-sm";

export const accountButton =
  "flex min-h-[50px] w-full items-center justify-center gap-2 rounded-tl-[28px] rounded-br-[28px] bg-[#221f20] px-5 text-[15px] font-semibold uppercase text-white transition-colors hover:bg-[#403c3d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black disabled:cursor-not-allowed disabled:opacity-60";

const heading = "text-center text-xl font-semibold leading-7 text-[#221f20]";
const intro = "mx-auto mt-3 max-w-[450px] text-center text-sm leading-6 text-pretty wrap-anywhere text-[#60636a]";

function AccessPanel({
  title, primary = false, expanded, mobile, onToggle, id, children,
}: {
  title: string; primary?: boolean; expanded: boolean; mobile: boolean;
  onToggle: () => void; id: string; children: ReactNode;
}) {
  const Heading = primary ? "h1" : "h2";
  return (
    <>
      <Heading className={heading}>
        <button
          type="button"
          onClick={onToggle}
          disabled={!mobile}
          aria-expanded={mobile ? expanded : undefined}
          aria-controls={mobile ? id : undefined}
          className="w-full cursor-pointer text-inherit focus-visible:outline-2 focus-visible:outline-offset-4 disabled:cursor-default"
        >{title}</button>
      </Heading>
      <div
        id={id}
        inert={mobile && !expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-[400ms] ease-in-out motion-reduce:transition-none md:grid-rows-[1fr] md:opacity-100 ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </>
  );
}

export function AccountAccess({ mode, next, title, description, children }: AccountAccessProps) {
  const login = mode === "login";
  const [active, setActive] = useState<"main" | "other" | null>("main");
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const toggle = (panel: "main" | "other") => {
    if (mobile) setActive((current) => current === panel ? null : panel);
  };

  return (
    <section className="mx-auto grid max-w-[1380px] px-5 pt-7 pb-8 sm:px-8 md:grid-cols-2 md:px-0 md:pt-12 md:pb-10 xl:pt-14">
      <div className="min-w-0 md:px-10 lg:px-16">
        <AccessPanel primary title={title} id="account-main-content" mobile={mobile} expanded={active === "main"} onToggle={() => toggle("main")}>
          <p className={intro}>{description}</p>
          <div className="mx-auto max-w-[390px]">{children}</div>
        </AccessPanel>
      </div>

      <aside className="mt-7 md:mt-0 md:min-h-[300px] md:self-start md:border-l md:border-[#e3e5e8] md:px-10 lg:px-16">
        <AccessPanel
          title={login ? "Khách hàng mới của ÉLANE" : "Bạn đã có tài khoản ÉLANE?"}
          id="account-other-content" mobile={mobile} expanded={active === "other"} onToggle={() => toggle("other")}
        >
          {login ? (
            <div className={intro}>
              <p>Nếu bạn chưa có tài khoản trên elane.io.vn, hãy sử dụng tùy chọn này để truy cập biểu mẫu đăng ký.</p>
              <p className="mt-3">Bằng cách cung cấp cho ÉLANE thông tin chi tiết của bạn, quá trình mua hàng trên elane.io.vn sẽ là một trải nghiệm thú vị và nhanh chóng hơn!</p>
            </div>
          ) : (
            <p className={intro}>Đăng nhập để xem đơn hàng, sử dụng điểm thưởng và tiếp tục mua sắm với địa chỉ đã lưu.</p>
          )}
          <div className="mx-auto mt-6 max-w-[450px] md:mt-8">
            <Link to={login ? "/dang-ky" : "/dang-nhap"} search={next ? { next } : {}} className={accountButton}>
              {login ? "Đăng ký" : "Đăng nhập"}
            </Link>
          </div>
        </AccessPanel>
      </aside>
    </section>
  );
}
