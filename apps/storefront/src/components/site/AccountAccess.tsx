import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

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

export function AccountAccess({ mode, next, title, description, children }: AccountAccessProps) {
  const login = mode === "login";
  return (
    <section className="mx-auto grid max-w-[1380px] px-5 py-9 sm:px-8 md:grid-cols-2 md:px-0 md:py-12 xl:py-14">
      <div className="min-w-0 md:px-10 lg:px-16">
        <h1 className={heading}>{title}</h1>
        <p className={intro}>{description}</p>
        <div className="mx-auto max-w-[390px]">{children}</div>
      </div>

      <aside className="mt-8 border-t border-[#e3e5e8] pt-8 md:mt-0 md:min-h-[300px] md:self-start md:border-t-0 md:border-l md:px-10 md:pt-0 lg:px-16">
        <h2 className={heading}>
          {login ? "Khách hàng mới của ÉLANE" : "Bạn đã có tài khoản ÉLANE?"}
        </h2>
        <p className={intro}>
          {login
            ? "Tạo tài khoản để nhận ưu đãi 10% cho đơn hàng đầu tiên. Bạn có thể lưu sản phẩm yêu thích, theo dõi đơn hàng và tích điểm mỗi khi mua sắm."
            : "Đăng nhập để xem đơn hàng, sử dụng điểm thưởng và tiếp tục mua sắm với địa chỉ đã lưu."}
        </p>
        <div className="mx-auto mt-6 max-w-[450px] md:mt-8">
          <Link
            to={login ? "/dang-ky" : "/dang-nhap"}
            search={next ? { next } : {}}
            className={accountButton}
          >
            {login ? "Đăng ký" : "Đăng nhập"}
          </Link>
        </div>
      </aside>
    </section>
  );
}
