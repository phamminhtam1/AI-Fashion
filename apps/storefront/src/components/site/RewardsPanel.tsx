import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  BadgePercent,
  Banknote,
  Cake,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  HandCoins,
  Instagram,
  Mail,
  RotateCcw,
  ShoppingBag,
  Ticket,
  UserPlus,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { toast } from "sonner";
import { storeApi, type StoreRewards, type StoreOrderSummary } from "@/lib/api";
import { useStore } from "@/lib/store";
import { consumePendingAuthAction, getCurrentReturnUrl, savePendingAuthAction } from "@/lib/pending-auth";

const number = new Intl.NumberFormat("vi-VN");
const date = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

const viewTitles = {
  home: "Điểm thưởng",
  tier: "Hạng thành viên VIP",
  earn: "Cách tích điểm",
  redeem: "Cách dùng điểm",
  redeem_detail: "Đổi điểm thưởng",
  history: "Lịch sử điểm",
  birthday: "Phần thưởng sinh nhật",
  order: "Mua sắm đơn hàng",
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const EASE_OPEN = "cubic-bezier(0.16, 1, 0.3, 1)";
const EASE_CLOSE = "cubic-bezier(0.45, 0, 0.25, 1)";
const EASE_FADE = "cubic-bezier(0.4, 0, 0.2, 1)";
const OPEN_MS = 440;
const CLOSE_MS = 285;
const PANEL_RADIUS = 16;
const FINAL_SHADOW = "0 20px 50px rgba(0,0,0,0.25), 0 0 0 1px rgba(0,0,0,0.06)";

function getPanelRadius() {
  if (typeof window === "undefined") return PANEL_RADIUS;
  return window.innerWidth < 640 ? 0 : PANEL_RADIUS;
}

function getFullClip() {
  const r = getPanelRadius();
  return `inset(0px 0px 0px 0px round ${r}px)`;
}

const REST_PROPS = ["transition", "transform", "scale", "translate", "rotate"] as const;
function restRect(el: HTMLElement): DOMRect {
  const saved = REST_PROPS.map(
    (p) => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)] as const,
  );
  REST_PROPS.forEach((p) => el.style.setProperty(p, "none"));
  const rect = el.getBoundingClientRect();
  saved.forEach(([p, value, priority]) => {
    if (value) el.style.setProperty(p, value, priority);
    else el.style.removeProperty(p);
  });
  return rect;
}

function insetClip(pill: DOMRect, panel: DOMRect, radius: number) {
  const top = pill.top - panel.top;
  const right = panel.right - pill.right;
  const bottom = panel.bottom - pill.bottom;
  const left = pill.left - panel.left;
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius}px)`;
}

function pillShadowFrame(pill: DOMRect, panel: DOMRect): Keyframe {
  const sx = pill.width / panel.width;
  const sy = pill.height / panel.height;
  const radius = pill.height / 2;
  return {
    transform: `translate(${pill.left - panel.left}px, ${pill.top - panel.top}px) scale(${sx}, ${sy})`,
    borderRadius: `${radius / sx}px / ${radius / sy}px`,
    opacity: 0.7,
  };
}

const panelShadowFrame: Keyframe = {
  transform: "none",
  borderRadius: `${PANEL_RADIUS}px`,
  opacity: 1,
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type View = keyof typeof viewTitles;

const VIP_TIERS_LIST = [
  {
    name: "WHITE",
    goal: "Tích 0 điểm để mở khóa",
    min_points: 0,
    icon: "/images/tier-white.png",
    benefits: [
      "Tích 5 điểm cho mỗi 10.000đ chi tiêu",
      "Quà tặng 200 điểm mừng sinh nhật",
      "Nhận bản tin & ưu đãi độc quyền sớm nhất",
    ],
  },
  {
    name: "SILVER",
    goal: "Tích 1.000 điểm để mở khóa",
    min_points: 1000,
    icon: "/images/tier-silver.png",
    benefits: [
      "Tích 10 điểm cho mỗi 10.000đ (nhân đôi tích điểm)",
      "Tặng Voucher 50.000đ khi thăng hạng",
      "Quà tặng 200 điểm mừng sinh nhật",
    ],
  },
  {
    name: "GOLDEN",
    goal: "Tích 13.750 điểm để mở khóa",
    min_points: 13750,
    icon: "/images/tier-golden.png",
    benefits: [
      "Tích 15 điểm cho mỗi 10.000đ chi tiêu",
      "Tặng Voucher 100.000đ khi thăng hạng",
      "Ưu tiên xử lý & đóng gói đơn hàng riêng biệt",
    ],
  },
  {
    name: "PLATINUM",
    goal: "Tích 39.950 điểm để mở khóa",
    min_points: 39950,
    icon: "/images/tier-platinum.png",
    benefits: [
      "Tích 20 điểm cho mỗi 10.000đ chi tiêu",
      "Tặng Voucher 200.000đ khi thăng hạng",
      "Miễn phí vận chuyển toàn quốc cho mọi đơn hàng",
    ],
  },
  {
    name: "BLACK",
    goal: "Tích 105.950 điểm để mở khóa",
    min_points: 105950,
    icon: "/images/tier-black.png",
    isBlack: true,
    benefits: [
      "Tích 25 điểm cho mỗi 10.000đ chi tiêu",
      "Tặng Voucher 500.000đ khi thăng hạng",
      "Chuyên viên Stylist tư vấn trang phục riêng biệt",
      "Hộp quà tri ân thượng hạng cuối năm",
    ],
  },
];

function FacebookOutlineIcon({ className = "size-5.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="4" />
      <path d="M16 11.5h-2.5V22h-3.5V11.5H8v-3h2V6.8C10 4.8 11.2 3.5 13.8 3.5c1.2 0 2.2.1 2.2.1v2.5h-1.3c-1 0-1.2.5-1.2 1.2V8.5h2.5l-.5 3z" />
    </svg>
  );
}

function FacebookFilledIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}

function XSocialIcon({ className = "size-4.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function GiftStarOutlineIcon({ className = "size-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="8" width="18" height="13" rx="2" />
      <path d="M12 8v13" />
      <path d="M3 13h18" />
      <path d="M8.5 8C7 8 6 6.8 6 5.5A2.5 2.5 0 0 1 8.5 3c2 0 3.5 5 3.5 5s1.5-5 3.5-5A2.5 2.5 0 0 1 18 5.5c0 1.3-1 2.5-2.5 2.5" />
      <polygon
        points="12 15 12.8 16.6 14.6 16.9 13.3 18.2 13.6 20 12 19.1 10.4 20 10.7 18.2 9.4 16.9 11.2 16.6"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

function OrderBagIllustration({ className = "size-11" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.5 12V7.5a5.5 5.5 0 0 1 11 0V12" />
      <path d="M6.5 12.5h23a1 1 0 0 1 1 1.1l-1.2 19.5a3.5 3.5 0 0 1-3.5 3.4H10.2a3.5 3.5 0 0 1-3.5-3.4L5.5 13.6a1 1 0 0 1 1-1.1z" />
      <path d="M23 33c2.2-0.5 3.8-2 4-4.2l0.6-10.8" stroke="none" fill="#e5e5e5" />
      <path d="M15 21a3 3 0 0 0 6 0" strokeWidth="2" />
    </svg>
  );
}

function RedeemCouponIllustration({ className = "size-11" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 38 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M19 4h12a3 3 0 0 1 3 3v3.5a3.5 3.5 0 0 0 0 7V25a3 3 0 0 1-3 3H19V4z"
        fill="#e8e8e8"
        stroke="none"
      />
      <path d="M7 4h24a3 3 0 0 1 3 3v3.5a3.5 3.5 0 0 0 0 7V25a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7.5a3.5 3.5 0 0 0 0-7V7a3 3 0 0 1 3-3z" />
      <path d="M19 5.5v21" strokeWidth="2" strokeDasharray="2.5 2.5" />
    </svg>
  );
}

const EARN_ITEMS = [
  {
    id: "order",
    icon: <ShoppingBag className="size-7 stroke-[1.5] text-black shrink-0" />,
    dimmedIcon: <ShoppingBag className="size-7 stroke-[1.5] text-[#b5b5b5] shrink-0" />,
    title: "Mua sắm đơn hàng",
    points: "Tích 5 điểm cho mỗi 10.000đ",
    pointsValue: 0,
    extra: null,
    actionButton: null,
    hasChevron: true,
    href: null,
  },
  {
    id: "birthday",
    icon: <Cake className="size-7 stroke-[1.5] text-black shrink-0" />,
    dimmedIcon: <Cake className="size-7 stroke-[1.5] text-[#b5b5b5] shrink-0" />,
    title: "Mừng sinh nhật",
    points: "200 Điểm",
    pointsValue: 200,
    extra: null,
    actionButton: null,
    hasChevron: true,
    href: null,
  },
  {
    id: "instagram",
    icon: <Instagram className="size-7 stroke-[1.5] text-black shrink-0" />,
    dimmedIcon: <Instagram className="size-7 stroke-[1.5] text-[#b5b5b5] shrink-0" />,
    title: "Theo dõi Instagram",
    points: "50 Điểm",
    pointsValue: 50,
    extra: null,
    actionButton: "Theo dõi",
    hasChevron: false,
    href: "https://instagram.com/elane.fashion",
  },
  {
    id: "facebook",
    icon: <FacebookOutlineIcon className="size-7 text-black shrink-0" />,
    dimmedIcon: <FacebookOutlineIcon className="size-7 text-[#b5b5b5] shrink-0" />,
    title: "Chia sẻ lên Facebook",
    points: "50 Điểm mỗi lần",
    pointsValue: 50,
    extra: "Số lần chia sẻ 0/1",
    actionButton: "Chia sẻ",
    hasChevron: false,
    href: "https://facebook.com",
  },
  {
    id: "sign_up",
    icon: <UserPlus className="size-7 stroke-[1.5] text-black shrink-0" />,
    dimmedIcon: <UserPlus className="size-7 stroke-[1.5] text-[#b5b5b5] shrink-0" />,
    title: "Đăng ký tài khoản",
    points: "200 Điểm",
    pointsValue: 200,
    extra: null,
    actionButton: null,
    hasChevron: true,
    href: "/dang-ky",
  },
  {
    id: "review",
    icon: <FileText className="size-7 stroke-[1.5] text-black shrink-0" />,
    dimmedIcon: <FileText className="size-7 stroke-[1.5] text-[#b5b5b5] shrink-0" />,
    title: "Đánh giá sản phẩm",
    points: "50 Điểm",
    pointsValue: 50,
    extra: null,
    actionButton: null,
    hasChevron: true,
    href: "/tai-khoan",
  },
];

const REDEEM_ITEMS = [
  {
    id: "order_discount",
    icon: <RedeemCouponIllustration className="size-8 text-black shrink-0" />,
    title: "Mỗi 100 điểm giảm 10.000đ",
    desc: "Giảm trực tiếp vào đơn hàng",
  },
];

export function RewardsPanel() {
  const { user, sessionReady, cartOpen } = useStore();
  const pathname = useLocation({ select: (location) => location.pathname });
  const userId = user?.id;

  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("home");
  const [isScrolled, setIsScrolled] = useState(false);
  const [selectedTier, setSelectedTier] = useState<(typeof VIP_TIERS_LIST)[0] | null>(null);
  const [accountState, setAccount] = useState<{
    userId: string;
    data: StoreRewards;
  } | null>(null);
  const [redeemPoints, setRedeemPoints] = useState<number>(100);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [copiedVoucher, setCopiedVoucher] = useState<string | null>(null);

  const [introDone, setIntroDone] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lastNodeRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const coverLabelRef = useRef<HTMLDivElement>(null);
  const animsRef = useRef<Animation[]>([]);
  const closingRef = useRef(false);

  const cancelAnims = useCallback(() => {
    animsRef.current.forEach((a) => a.cancel());
    animsRef.current = [];
  }, []);

  const clearOpenInlineStyles = useCallback(() => {
    const node = contentRef.current;
    if (node) {
      node.style.clipPath = "";
      node.style.willChange = "";
    }
    if (coverRef.current) coverRef.current.style.opacity = "";
    if (innerRef.current) innerRef.current.style.opacity = "";
    if (overlayRef.current) overlayRef.current.style.opacity = "";
    if (shadowRef.current) shadowRef.current.style.opacity = "";
  }, []);

  const placeCoverLabel = useCallback((pill: DOMRect, panel: DOMRect) => {
    const label = coverLabelRef.current;
    if (!label) return;
    label.style.width = `${pill.width}px`;
    label.style.height = `${pill.height}px`;
    label.style.right = `${panel.right - pill.right}px`;
    label.style.bottom = `${panel.bottom - pill.bottom}px`;
  }, []);

  const playOpen = useCallback(
    (node: HTMLDivElement) => {
      const trigger = triggerRef.current;
      if (!trigger || prefersReducedMotion()) return;

      cancelAnims();
      const pill = restRect(trigger);
      const panel = node.getBoundingClientRect();
      const pillRadius = pill.height / 2;
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      const targetClip = getFullClip();
      const startClip = insetClip(pill, panel, pillRadius);

      placeCoverLabel(pill, panel);
      node.style.clipPath = startClip;
      node.style.willChange = "clip-path";
      if (coverRef.current) coverRef.current.style.opacity = "1";
      if (innerRef.current) innerRef.current.style.opacity = "0";
      if (overlayRef.current) overlayRef.current.style.opacity = "0";
      if (!isMobile && shadowRef.current) shadowRef.current.style.opacity = "0";
      void node.offsetWidth;

      const T = OPEN_MS;
      const anims: Animation[] = [];
      const run = (el: Element | null, frames: Keyframe[], options: KeyframeAnimationOptions) => {
        if (!el) return null;
        const a = el.animate(frames, { fill: "both", ...options });
        anims.push(a);
        return a;
      };

      const clip = run(
        node,
        [{ clipPath: startClip }, { clipPath: targetClip }],
        { duration: T, easing: EASE_OPEN },
      );
      if (clip) {
        clip.onfinish = () => {
          clearOpenInlineStyles();
          cancelAnims();
        };
      }

      if (!isMobile) {
        run(
          shadowRef.current,
          [
            pillShadowFrame(pill, panel),
            panelShadowFrame,
          ],
          { duration: T, easing: EASE_OPEN },
        );
      }

      run(coverRef.current, [{ opacity: 1 }, { opacity: 0 }], {
        delay: T * 0.08,
        duration: T * 0.42,
        easing: EASE_FADE,
      });

      run(
        coverLabelRef.current,
        [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0, transform: "scale(0.9)" },
        ],
        { duration: T * 0.24, easing: EASE_FADE },
      );

      run(
        innerRef.current,
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "translateY(0px)" },
        ],
        { delay: T * 0.2, duration: T * 0.55, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );

      run(overlayRef.current, [{ opacity: 0 }, { opacity: 1 }], {
        duration: T * 0.55,
        easing: "ease-out",
      });

      animsRef.current = anims;
    },
    [cancelAnims, clearOpenInlineStyles, placeCoverLabel],
  );

  const setContentNode = useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node;
      if (!node) {
        cancelAnims();
        clearOpenInlineStyles();
        closingRef.current = false;
        lastNodeRef.current = null;
        if (triggerRef.current) triggerRef.current.style.visibility = "";
        return;
      }
      if (lastNodeRef.current === node) return;
      lastNodeRef.current = node;
      if (triggerRef.current) triggerRef.current.style.visibility = "hidden";
      playOpen(node);
    },
    [cancelAnims, clearOpenInlineStyles, playOpen],
  );

  function closePanel() {
    if (!open || closingRef.current) return;
    const node = contentRef.current;
    const trigger = triggerRef.current;
    if (!node || !trigger || prefersReducedMotion()) {
      setOpen(false);
      return;
    }

    closingRef.current = true;

    const panel = node.getBoundingClientRect();
    const pill = restRect(trigger);
    const pillRadius = pill.height / 2;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const targetClip = getFullClip();

    const mid = animsRef.current.some((a) => a.playState === "running");
    const cs = (el: Element | null) => (el ? getComputedStyle(el) : null);

    const nodeCS = cs(node);
    const clipStart =
      mid && nodeCS && nodeCS.clipPath && nodeCS.clipPath !== "none" ? nodeCS.clipPath : targetClip;

    const shadowEl = shadowRef.current;
    const shadowCS = mid ? cs(shadowEl) : null;
    const shadowFrom = shadowCS
      ? { transform: shadowCS.transform, borderRadius: shadowCS.borderRadius, opacity: shadowCS.opacity }
      : panelShadowFrame;

    const innerCS = mid ? cs(innerRef.current) : null;
    const innerOpacity = innerCS ? innerCS.opacity : "1";
    const innerTransform = innerCS && innerCS.transform !== "none" ? innerCS.transform : "none";
    const coverOpacity = mid ? (cs(coverRef.current)?.opacity ?? "0") : "0";
    const labelCS = mid ? cs(coverLabelRef.current) : null;
    const labelOpacity = labelCS ? labelCS.opacity : "0";
    const labelTransform = labelCS && labelCS.transform !== "none" ? labelCS.transform : "none";
    const overlayOpacity = mid ? (cs(overlayRef.current)?.opacity ?? "1") : "1";

    const opening = animsRef.current[0];
    const progress = opening ? Number(opening.currentTime ?? 0) / OPEN_MS : 1;
    cancelAnims();
    clearOpenInlineStyles();
    placeCoverLabel(pill, panel);
    node.style.willChange = "clip-path";

    const T = CLOSE_MS * Math.min(1, Math.max(0.35, progress));
    const anims: Animation[] = [];
    const run = (el: Element | null, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      if (!el) return null;
      const a = el.animate(frames, { fill: "both", ...options });
      anims.push(a);
      return a;
    };

    const clip = run(
      node,
      [{ clipPath: clipStart }, { clipPath: insetClip(pill, panel, pillRadius) }],
      { duration: T, easing: EASE_CLOSE },
    );
    if (clip) {
      clip.onfinish = () => {
        node.style.willChange = "";
        closingRef.current = false;
        setOpen(false);
      };
    }

    if (!isMobile) {
      run(
        shadowEl,
        [shadowFrom, pillShadowFrame(pill, panel)],
        { duration: T, easing: EASE_CLOSE },
      );
    }

    run(
      innerRef.current,
      [
        { opacity: innerOpacity, transform: innerTransform },
        { opacity: 0, transform: "translateY(5px)" },
      ],
      { duration: T * 0.4, easing: "ease-in" },
    );

    run(coverRef.current, [{ opacity: coverOpacity }, { opacity: 1 }], {
      delay: T * 0.15,
      duration: T * 0.5,
      easing: "ease-in-out",
    });

    run(
      coverLabelRef.current,
      [
        { opacity: labelOpacity, transform: labelTransform },
        { opacity: 1, transform: "scale(1)" },
      ],
      { delay: T * 0.38, duration: T * 0.4, easing: "ease-out" },
    );

    run(overlayRef.current, [{ opacity: overlayOpacity }, { opacity: 0 }], {
      duration: T * 0.9,
      easing: "ease-in-out",
    });

    animsRef.current = anims;
  }

  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const account = accountState?.userId === userId ? accountState?.data : undefined;
  const reviewStatus = account?.review_status;
  const balance = Math.max(0, account?.balance ?? 0);
  const tierPoints = account?.tier_points ?? balance;
  const currentTier =
    VIP_TIERS_LIST.filter((tier) => tier.min_points <= tierPoints).at(-1) || VIP_TIERS_LIST[0]!;

  const currentTierIndex = Math.max(
    0,
    VIP_TIERS_LIST.findIndex((tier) => tier.name === currentTier.name),
  );
  const nextTier = VIP_TIERS_LIST[currentTierIndex + 1];
  const pointsNeeded = nextTier ? Math.max(0, nextTier.min_points - tierPoints) : 0;
  const tierRange = nextTier ? nextTier.min_points - currentTier.min_points : 1;
  const progressInTier = nextTier ? Math.max(0, tierPoints - currentTier.min_points) : 1;
  const progressPercent = nextTier
    ? Math.min(Math.max(Math.round((progressInTier / Math.max(tierRange, 1)) * 100), 5), 100)
    : 100;

  const [copiedRef, setCopiedRef] = useState(false);
  const referralCode = user?.id ? user.id.slice(0, 8) : "elane";
  const referralUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}?ref=${referralCode}`
      : `https://elane.fashion?ref=${referralCode}`;

  function handleCopyLink() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(referralUrl).then(() => {
        setCopiedRef(true);
        toast.success("Đã sao chép liên kết giới thiệu!");
        setTimeout(() => setCopiedRef(false), 2500);
      });
    }
  }

  function shareReferral(platform: "x" | "facebook" | "mail") {
    const message = "Tặng bạn voucher giảm 50.000đ khi mua sắm thời trang tại Élane: ";
    if (platform === "x") {
      window.open(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(message + referralUrl)}`,
        "_blank",
      );
    } else if (platform === "facebook") {
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralUrl)}`,
        "_blank",
      );
    } else if (platform === "mail") {
      window.open(
        `mailto:?subject=${encodeURIComponent("Tặng bạn voucher 50.000đ tại Élane")}&body=${encodeURIComponent(
          `Chào bạn,\n\nMình gửi tặng bạn voucher 50.000đ khi mua sắm tại Élane nè:\n${referralUrl}\n\nChúc bạn mua sắm vui vẻ!`,
        )}`,
        "_blank",
      );
    }
  }

  const storageClaimedKey = user
    ? `elane_rewards_claimed_${user.id}`
    : "elane_rewards_claimed_guest";
  const [claimedActions, setClaimedActions] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageClaimedKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const storageReadyKey = user ? `elane_rewards_ready_${user.id}` : "elane_rewards_ready_guest";
  const [readyActions, setReadyActions] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageReadyKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const rawClaimed = localStorage.getItem(storageClaimedKey);
      setClaimedActions(rawClaimed ? JSON.parse(rawClaimed) : []);
      const rawReady = localStorage.getItem(storageReadyKey);
      setReadyActions(rawReady ? JSON.parse(rawReady) : []);
    } catch { }
  }, [storageClaimedKey, storageReadyKey]);

  useEffect(() => {
    if (user && account?.claimed_actions && Array.isArray(account.claimed_actions)) {
      setClaimedActions(account.claimed_actions);
      try {
        localStorage.setItem(storageClaimedKey, JSON.stringify(account.claimed_actions));
      } catch { }
    }
  }, [user, account?.claimed_actions, storageClaimedKey]);

  const storageBirthdayKey = user
    ? `elane_rewards_birthday_${user.id}`
    : "elane_rewards_birthday_guest";
  const [savedBirthday, setSavedBirthday] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(storageBirthdayKey) || "";
    } catch {
      return "";
    }
  });

  const [birthdayMonth, setBirthdayMonth] = useState<string>(() => {
    if (typeof window === "undefined") return "01";
    try {
      const stored = localStorage.getItem(storageBirthdayKey) || "";
      if (stored.includes("/")) return stored.split("/")[0] || "01";
    } catch { }
    return "01";
  });

  const [birthdayDay, setBirthdayDay] = useState<string>(() => {
    if (typeof window === "undefined") return "01";
    try {
      const stored = localStorage.getItem(storageBirthdayKey) || "";
      if (stored.includes("/")) return stored.split("/")[1] || "01";
    } catch { }
    return "01";
  });

  const [isSavingBirthday, setIsSavingBirthday] = useState(false);

  useEffect(() => {
    if (!user) return;
    storeApi
      .getBirthday()
      .then((res) => {
        if (res?.birthday) {
          setSavedBirthday(res.birthday);
          try {
            localStorage.setItem(storageBirthdayKey, res.birthday);
          } catch { }
          if (res.birthday.includes("/")) {
            const [m, d] = res.birthday.split("/");
            if (m) setBirthdayMonth(m);
            if (d) setBirthdayDay(d);
          }
        }
      })
      .catch(() => { });
  }, [user, storageBirthdayKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageBirthdayKey);
      if (raw) {
        setSavedBirthday(raw);
        if (raw.includes("/")) {
          const [m, d] = raw.split("/");
          if (m) setBirthdayMonth(m);
          if (d) setBirthdayDay(d);
        }
      }
    } catch { }
  }, [storageBirthdayKey]);

  const now = new Date();
  const currentMonthStr = String(now.getMonth() + 1).padStart(2, "0");
  const currentDayStr = String(now.getDate()).padStart(2, "0");
  const todayMMDD = `${currentMonthStr}/${currentDayStr}`;
  const isTodayBirthday = Boolean(savedBirthday && savedBirthday === todayMMDD);

  const currentSelectedBirthday = `${birthdayMonth}/${birthdayDay}`;
  const canSaveBirthday = Boolean(
    user && currentSelectedBirthday && currentSelectedBirthday !== savedBirthday,
  );

  async function handleSaveBirthday() {
    if (!user) {
      toast.error("Vui lòng đăng nhập để lưu ngày sinh nhật.");
      return;
    }
    setIsSavingBirthday(true);
    try {
      await storeApi.setBirthday(currentSelectedBirthday);
      setSavedBirthday(currentSelectedBirthday);
      try {
        localStorage.setItem(storageBirthdayKey, currentSelectedBirthday);
      } catch { }
      toast.success("Đã lưu ngày sinh nhật thành công!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể lưu ngày sinh nhật, vui lòng thử lại.",
      );
    } finally {
      setIsSavingBirthday(false);
    }
  }

  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<number>(() => {
    const m = parseInt(birthdayMonth, 10);
    return isNaN(m) || m < 1 || m > 12 ? 0 : m - 1;
  });
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const m = parseInt(birthdayMonth, 10);
    if (!isNaN(m) && m >= 1 && m <= 12) {
      setCalendarMonth(m - 1);
    }
  }, [birthdayMonth]);

  useEffect(() => {
    if (!isCalendarOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setIsCalendarOpen(false);
        setShowMonthPicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isCalendarOpen]);

  const firstDayOfWeek = new Date(1900, calendarMonth, 1).getDay();
  const daysInMonth = new Date(1900, calendarMonth + 1, 0).getDate();

  const [customerOrders, setCustomerOrders] = useState<StoreOrderSummary[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    if (!open || !user || view !== "order") return;
    let active = true;
    setLoadingOrders(true);
    storeApi
      .orders()
      .then((res) => {
        if (!active) return;
        setCustomerOrders(res?.items || []);
      })
      .catch(() => {
        if (!active) return;
        setCustomerOrders([]);
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, [open, user, view]);

  function getOrderPoints(order: StoreOrderSummary) {
    const cleanOrderNumber = order.order_number?.replace(/^#/, "").trim();
    const earnedTx = account?.items?.find((it) => {
      if (it.kind !== "earned") return false;
      const cleanTxNumber = it.order_number?.replace(/^#/, "").trim();
      return Boolean(cleanTxNumber && cleanTxNumber === cleanOrderNumber);
    });
    const calculated = Math.floor(order.grand_total_vnd / 10000) * 5;
    if (earnedTx) {
      return {
        points: earnedTx.points,
        isEarned: true,
        statusLabel: "Đã cộng vào ví",
      };
    }
    const isDelivered =
      order.fulfillment_status === "delivered" ||
      (order.status === "completed" && order.fulfillment_status === "delivered");
    const isEarned = Boolean(isDelivered && order.payment_status === "paid");
    return {
      points: isEarned ? calculated : 0,
      isEarned,
      statusLabel: isEarned ? "Đã cộng vào ví" : "Chờ giao hàng",
    };
  }

  const [claimingId, setClaimingId] = useState<string | null>(null);

  async function handleClaimAction(item: (typeof EARN_ITEMS)[0]) {
    if (claimedActions.includes(item.id) || claimingId) return;
    setClaimingId(item.id);

    try {
      if (user) {
        const updated = await storeApi.claimReward(item.id, item.pointsValue);
        setAccount({ userId: user.id, data: updated });
        if (updated.claimed_actions) {
          setClaimedActions(updated.claimed_actions);
          try {
            localStorage.setItem(storageClaimedKey, JSON.stringify(updated.claimed_actions));
          } catch { }
        }
      } else {
        setAccount((prev) =>
          prev
            ? {
              ...prev,
              data: {
                ...prev.data,
                balance: prev.data.balance + item.pointsValue,
                tier_points: prev.data.tier_points + item.pointsValue,
              },
            }
            : null,
        );
        const nextClaimed = [...claimedActions, item.id];
        setClaimedActions(nextClaimed);
        try {
          localStorage.setItem(storageClaimedKey, JSON.stringify(nextClaimed));
        } catch { }
      }

      toast.success(`Chúc mừng! Bạn đã nhận thành công +${item.pointsValue} Điểm thưởng!`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể nhận điểm, vui lòng thử lại sau.",
      );
    } finally {
      setClaimingId(null);
    }
  }

  function handleActionClick(item: (typeof EARN_ITEMS)[0]) {
    if (claimedActions.includes(item.id)) return;

    if (item.id === "instagram") {
      window.open("https://instagram.com/elane.fashion", "_blank");
      if (!readyActions.includes("instagram")) {
        const next = [...readyActions, "instagram"];
        setReadyActions(next);
        try {
          localStorage.setItem(storageReadyKey, JSON.stringify(next));
        } catch { }
      }
    } else if (item.id === "facebook") {
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralUrl)}`,
        "_blank",
      );
      if (!readyActions.includes("facebook")) {
        const next = [...readyActions, "facebook"];
        setReadyActions(next);
        try {
          localStorage.setItem(storageReadyKey, JSON.stringify(next));
        } catch { }
      }
    } else if (item.id === "review") {
      if (!user) {
        const returnTo = getCurrentReturnUrl();
        savePendingAuthAction({ type: "open_rewards_review", returnTo });
        toast.error("Vui lòng đăng nhập để đánh giá sản phẩm và nhận thưởng.");
        closePanel();
        navigate({ to: "/dang-nhap", search: { next: returnTo } });
        return;
      }
      if (!reviewStatus?.has_delivered_orders) {
        toast.error(
          "Bạn chưa có đơn hàng nào đã nhận để đánh giá. Vui lòng mua sắm và nhận hàng thành công trước khi đánh giá sản phẩm nhé!",
        );
        return;
      }
      toast.info("Đang chuyển đến danh sách đơn hàng đã nhận để bạn viết đánh giá...");
      closePanel();
      navigate({ to: "/tai-khoan", search: { tab: "orders" } });
    }
  }

  function handleQuickRedeem() {
    navigatePanel("redeem_detail");
  }

  function handleCopyVoucher(code: string) {
    void navigator.clipboard.writeText(code);
    setCopiedVoucher(code);
    toast.success("Đã sao chép mã giảm giá!");
    setTimeout(() => {
      setCopiedVoucher((prev) => (prev === code ? null : prev));
    }, 2000);
  }

  async function handleExecuteRedeem() {
    if (!user) {
      const returnTo = getCurrentReturnUrl();
      savePendingAuthAction({ type: "open_rewards_redeem", returnTo });
      toast.info("Vui lòng đăng nhập để thực hiện đổi điểm!");
      closePanel();
      navigate({ to: "/dang-nhap", search: { next: returnTo } });
      return;
    }
    if (balance < redeemPoints) {
      toast.error(`Bạn không đủ điểm! Cần tối thiểu ${number.format(redeemPoints)} điểm.`);
      return;
    }
    setIsRedeeming(true);
    try {
      const res = await storeApi.redeemRewards(redeemPoints);
      if (res.ok) {
        setAccount({ userId: user.id, data: res.rewards });
        setCopiedVoucher(res.code);
        toast.success(`Đã đổi thành công mã: ${res.code}`, {
          description: res.notice || "Mã chỉ sử dụng 1 lần, vui lòng không chia sẻ cho người khác.",
          action: {
            label: "Sao chép",
            onClick: () => {
              void navigator.clipboard.writeText(res.code);
              toast.success("Đã sao chép mã giảm giá!");
            },
          },
        });
        navigatePanel("redeem");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Đổi điểm thất bại, vui lòng thử lại!";
      toast.error(msg);
    } finally {
      setIsRedeeming(false);
    }
  }

  useEffect(() => {
    if (!sessionReady || !user) return;
    const action = consumePendingAuthAction(["open_rewards_review", "open_rewards_redeem"]);
    if (!action) return;
    setOpen(true);
    setView(action.type === "open_rewards_review" ? "earn" : "redeem");
  }, [sessionReady, user]);

  useEffect(() => {
    if (!open || !sessionReady || !userId) return;
    let active = true;
    void storeApi
      .rewards()
      .then((data) => {
        if (!active) return;
        setAccount({ userId, data });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, sessionReady, userId]);

  useEffect(() => {
    if (cartOpen || pathname.startsWith("/thanh-toan")) setOpen(false);
    else closePanel();
  }, [pathname, cartOpen]);

  useEffect(() => cancelAnims, [cancelAnims]);

  const [scrollProgress, setScrollProgress] = useState(0);

  const handleScroll = () => {
    if (!bodyRef.current) return;
    const top = bodyRef.current.scrollTop;
    const COLLAPSE_DISTANCE = 66;
    const p = Math.min(Math.max(top / COLLAPSE_DISTANCE, 0), 1);
    setScrollProgress(p);
    setIsScrolled(top > 50);
  };

  const isBannerCollapsed = scrollProgress >= 1;

  function navigatePanel(next: View, tier?: (typeof VIP_TIERS_LIST)[0]) {
    setView(next);
    if (tier) setSelectedTier(tier);
    bodyRef.current?.scrollTo({ top: 0 });
    setScrollProgress(0);
    setIsScrolled(false);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  if (cartOpen || pathname.startsWith("/thanh-toan")) return null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (value) {
          closingRef.current = false;
          setIntroDone(true);
          setOpen(true);
          setView("home");
          setSelectedTier(null);
          setIsScrolled(false);
          setScrollProgress(0);
        } else {
          closePanel();
        }
      }}
    >
      <Dialog.Trigger
        ref={triggerRef}
        aria-label="Điểm thưởng"
        className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex h-[50px] w-[50px] sm:h-[52px] sm:w-auto cursor-pointer items-center justify-center sm:justify-start gap-0 sm:gap-3 rounded-full bg-black p-0 sm:px-6 text-[15px] sm:text-[16px] font-bold tracking-tight text-white shadow-[0_12px_28px_-6px_rgba(0,0,0,0.35),0_4px_12px_rgba(0,0,0,0.15)] transition-transform duration-150 ease-out hover:scale-[1.04] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black select-none ${introDone ? "" : "rewards-btn-bounce"
          }`}
      >
        <img
          src="/images/rewards-crown.png"
          alt=""
          className={`size-[24px] sm:size-[26px] object-contain shrink-0 ${introDone ? "" : "rewards-crown-bounce"
            }`}
          aria-hidden="true"
        />
        <span className="hidden sm:flex items-center">
          {"Điểm thưởng".split("").map((char, i) => (
            <span
              key={i}
              className={`inline-block ${introDone ? "" : "rewards-letter"}`}
              style={{ animationDelay: `${100 + i * 55}ms` }}
            >
              {char === " " ? "\u00A0" : char}
            </span>
          ))}
        </span>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay ref={overlayRef} className="fixed inset-0 z-[80] bg-black/35" />

        <div
          ref={shadowRef}
          aria-hidden="true"
          style={{ boxShadow: FINAL_SHADOW }}
          className="pointer-events-none hidden sm:block fixed sm:bottom-6 sm:right-6 sm:w-[370px] sm:h-[min(650px,calc(100dvh-28px))] origin-top-left rounded-[16px] z-[80]"
        />

        <Dialog.Content
          ref={setContentNode}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            contentRef.current?.focus({ preventScroll: true });
          }}
          className="fixed inset-0 sm:inset-x-auto sm:top-auto sm:bottom-6 sm:right-6 z-[81] flex h-full sm:h-[min(650px,calc(100dvh-28px))] w-full sm:w-[370px] flex-col overflow-hidden rounded-none sm:rounded-[16px] bg-[#f7f7f7] text-[#1c1c1c] outline-none"
        >
          {}
          <div ref={innerRef} className="relative flex h-full w-full origin-bottom-right flex-col">
            <Dialog.Description className="sr-only">
              Chương trình điểm thưởng Élane, tích điểm, đổi voucher và hạng thành viên VIP.
            </Dialog.Description>

            {view === "home" ? (
              <div className="flex flex-col h-full overflow-hidden relative">
                <Dialog.Title className="sr-only">Điểm thưởng</Dialog.Title>

                <div
                  style={{
                    height: `${Math.round(160 - 106 * scrollProgress)}px`,
                    zIndex: isBannerCollapsed ? 30 : 0,
                  }}
                  className={`absolute top-0 inset-x-0 w-full overflow-hidden bg-stone-900 pointer-events-none ${isBannerCollapsed ? "shadow-xs" : ""
                    }`}
                >
                  <img
                    src="/images/rewards-banner.png"
                    alt="Banner Điểm thưởng"
                    className="absolute inset-0 size-full object-cover object-[center_35%]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/25 to-black/10" />

                  <div
                    style={{
                      opacity: isBannerCollapsed ? 0 : Math.max(0, 1 - scrollProgress * 1.5),
                      transform: `translateY(-${scrollProgress * 16}px)`,
                    }}
                    className="absolute top-4 left-4 z-10 text-white pointer-events-none transition-transform"
                  >
                    <p className="text-[13px] font-normal leading-tight text-white/95 pb-3">
                      {user ? "elane.fashion" : "Chào mừng bạn đến với"}
                    </p>
                    <h2 className="text-[18px] font-bold tracking-tight text-white leading-tight mt-0.5 truncate max-w-[290px]">
                      {user ? user.email || user.name : "elane.fashion"}
                    </h2>
                  </div>

                  <div
                    style={{
                      opacity: isBannerCollapsed ? 1 : 0,
                      transform: isBannerCollapsed ? "translateY(0)" : "translateY(8px)",
                    }}
                    className="relative z-10 flex items-center h-[54px] pl-4 pr-12 text-white pointer-events-none transition-all duration-150 ease-out"
                  >
                    <h2 className="text-[17px] font-bold tracking-tight text-white truncate">
                      {user ? `${number.format(balance)} Điểm` : "elane.fashion"}
                    </h2>
                  </div>
                </div>

                <Dialog.Close
                  aria-label="Đóng cửa sổ Điểm thưởng"
                  className="absolute top-3 right-3.5 z-40 size-7 flex items-center justify-center text-white/90 hover:text-white transition-colors cursor-pointer drop-shadow-sm"
                >
                  <X className="size-5 stroke-[1.8]" aria-hidden="true" />
                </Dialog.Close>

                <div
                  ref={bodyRef}
                  onScroll={handleScroll}
                  style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                  className={`h-full w-full overflow-y-auto overscroll-contain no-scrollbar scrollbar-none ${user ? "pb-3.5" : "pb-20"
                    } relative z-10`}
                >
                  <div
                    className="h-[120px] w-full shrink-0 pointer-events-none"
                    aria-hidden="true"
                  />

                  {!user ? (
                    <div className="relative z-10 mx-3.5 bg-white rounded-[12px] p-5 shadow-xs border border-stone-200/60 text-center">
                      <h3 className="text-[17px] font-bold text-black tracking-tight">
                        Trở thành hội viên
                      </h3>
                      <p className="mt-1.5 text-[13px] text-[#717171] leading-relaxed max-w-[285px] mx-auto">
                        Tích lũy điểm thưởng, nâng hạng thành viên và mở khóa vô vàn đặc quyền độc
                        quyền dành riêng cho bạn.
                      </p>

                      <Dialog.Close asChild>
                        <Link
                          to="/dang-ky"
                          className="mt-4 flex h-11 w-full items-center justify-center rounded-[8px] bg-black text-[14.5px] font-semibold text-white shadow-xs hover:bg-[#1f1f1f] transition-colors"
                        >
                          Tham gia ngay
                        </Link>
                      </Dialog.Close>

                      <p className="mt-3 text-[13px] text-[#717171]">
                        Đã có tài khoản?{" "}
                        <Dialog.Close asChild>
                          <Link
                            to="/dang-nhap"
                            className="font-semibold text-black hover:underline ml-0.5"
                          >
                            Đăng nhập
                          </Link>
                        </Dialog.Close>
                      </p>
                    </div>
                  ) : (
                    <div className="relative z-10 mx-3.5 bg-white rounded-[12px] p-4 shadow-xs border border-stone-200/60">
                      <div className="grid grid-cols-3 divide-x divide-stone-100 text-center">
                        <div className="px-1">
                          <p className="text-[12px] text-[#717171] whitespace-nowrap">
                            Điểm thưởng
                          </p>
                          <p className="text-[17px] font-bold text-black mt-1">
                            {number.format(balance)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigatePanel("redeem")}
                          className="px-1 text-center hover:opacity-75 transition-opacity cursor-pointer"
                        >
                          <p className="text-[12px] text-[#717171] whitespace-nowrap">
                            Mã giảm giá
                          </p>
                          <p className="text-[17px] font-bold text-black mt-1">
                            {account?.vouchers?.filter((v) => !v.is_used)?.length ?? 0}
                          </p>
                        </button>
                        <div className="px-1">
                          <p className="text-[12px] text-[#717171] whitespace-nowrap">Hạng VIP</p>
                          <p className="text-[17px] font-bold text-black mt-1 truncate">
                            {currentTier.name}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {!user ? (
                    <div className="mx-3.5 mt-3 bg-white rounded-[12px] p-4 shadow-xs border border-stone-200/60">
                      <h4 className="text-[16px] font-bold text-black text-center">
                        Hạng thành viên VIP
                      </h4>
                      <p className="text-[13px] text-[#717171] text-center mt-1 mb-3">
                        Mở khóa các đặc quyền độc quyền.
                      </p>

                      <div className="space-y-1">
                        {VIP_TIERS_LIST.map((tier) => (
                          <button
                            key={tier.name}
                            type="button"
                            onClick={() => navigatePanel("tier", tier)}
                            className={`w-full flex items-center justify-between py-2.5 px-2 rounded-[8px] transition-colors text-left cursor-pointer group ${tier.isBlack
                              ? "bg-[#f9f9f9] hover:bg-[#f2f2f2] mt-1 px-3"
                              : "hover:bg-stone-50"
                              }`}
                          >
                            <div className="flex items-center gap-3.5">
                              <img
                                src={tier.icon}
                                alt=""
                                className="size-8 object-contain shrink-0"
                              />
                              <div>
                                <p className="font-bold text-[14px] text-black">{tier.name}</p>
                                <p className="text-[12px] text-[#717171] mt-0.5">{tier.goal}</p>
                              </div>
                            </div>
                            <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => navigatePanel("tier", currentTier)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          navigatePanel("tier", currentTier);
                        }
                      }}
                      className="mx-3.5 mt-3 bg-white rounded-[12px] p-4 shadow-xs border border-stone-200/60 hover:border-stone-300 transition-colors cursor-pointer group text-left"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img
                            src={currentTier.icon}
                            alt=""
                            className="size-8 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="font-bold text-[15px] text-black tracking-tight leading-tight">
                              {currentTier.name}
                            </h4>
                            <p className="text-[12px] text-[#717171] mt-0.5 truncate leading-tight">
                              {nextTier
                                ? `Hạng tiếp theo: Tích ${number.format(pointsNeeded)} điểm để mở khóa`
                                : "Đã đạt hạng thành viên cao nhất"}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                      </div>

                      <div className="mt-3.5 h-1.5 w-full rounded-full bg-[#e5e5e5] overflow-hidden">
                        <div
                          className="h-full bg-black rounded-full transition-all duration-500 ease-out"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {!user ? (
                    <div className="mx-3.5 mt-3 bg-white rounded-[12px] p-4 shadow-xs border border-stone-200/60">
                      <h4 className="text-[16px] font-bold text-black text-center">Điểm thưởng</h4>
                      <p className="text-[13px] text-[#717171] text-center mt-1 mb-4 leading-snug">
                        Tích điểm qua các hoạt động và đổi lấy những phần thưởng tuyệt vời!
                      </p>

                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => navigatePanel("earn")}
                          className="w-full flex items-center justify-between py-3 px-2.5 rounded-[8px] hover:bg-[#f2f2f2] transition-colors text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-3.5">
                            <HandCoins className="size-6 text-black shrink-0" strokeWidth={1.5} />
                            <span className="font-semibold text-[14px] text-black">
                              Cách tích điểm
                            </span>
                          </div>
                          <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={() => navigatePanel("redeem")}
                          className="w-full flex items-center justify-between py-3 px-2.5 rounded-[8px] hover:bg-[#f2f2f2] transition-colors text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-3.5">
                            <BadgePercent
                              className="size-6 text-black shrink-0"
                              strokeWidth={1.5}
                            />
                            <span className="font-semibold text-[14px] text-black">
                              Cách dùng điểm
                            </span>
                          </div>
                          <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-3.5 mt-3 bg-white rounded-[12px] p-4 shadow-xs border border-stone-200/60">
                      <div className="flex items-center justify-between gap-3 pb-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Ticket className="size-6 text-black stroke-[1.5] shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[14px] text-black leading-tight">
                              Mỗi 100 điểm giảm 10.000đ
                            </p>
                            <p className="text-[12px] text-[#717171] mt-0.5 leading-tight">
                              100 Điểm
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleQuickRedeem}
                          className="px-3.5 py-1.5 rounded-[8px] bg-black text-white text-[13px] font-semibold hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
                        >
                          Đổi
                        </button>
                      </div>

                      <div className="border-t border-stone-100" />

                      <button
                        type="button"
                        onClick={() => navigatePanel("earn")}
                        className="w-full flex items-center justify-between py-3 px-1 rounded-[8px] hover:bg-[#f2f2f2] -mx-1 transition-colors text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-3.5">
                          <HandCoins className="size-6 text-black shrink-0 stroke-[1.5]" />
                          <span className="font-semibold text-[14px] text-black">
                            Cách tích điểm
                          </span>
                        </div>
                        <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                      </button>

                      <div className="border-t border-stone-100" />

                      <button
                        type="button"
                        onClick={() => navigatePanel("redeem")}
                        className="w-full flex items-center justify-between py-3 px-1 rounded-[8px] hover:bg-[#f2f2f2] -mx-1 transition-colors text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-3.5">
                          <GiftStarOutlineIcon className="size-6 text-black shrink-0" />
                          <span className="font-semibold text-[14px] text-black">
                            Cách dùng điểm
                          </span>
                        </div>
                        <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                      </button>
                    </div>
                  )}

                  <div className="mx-3.5 mt-3 mb-0 bg-white rounded-[12px] p-4 shadow-xs border border-stone-200/60">
                    <h4 className="text-[16px] font-bold text-black text-center">
                      Giới thiệu bạn bè
                    </h4>
                    <p className="text-[13px] text-[#717171] text-center mt-1 mb-3.5 leading-snug">
                      Tặng bạn bè ưu đãi và nhận phần thưởng khi họ mua hàng.
                    </p>

                    <div className="space-y-1">
                      <div className="flex items-center gap-3.5 py-2 px-2">
                        <Ticket className="size-6 text-black shrink-0 stroke-[1.5]" />
                        <div>
                          <p className="text-[12px] text-[#717171]">Bạn nhận được</p>
                          <p className="font-semibold text-[14px] text-black">
                            Voucher giảm 50.000đ
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 py-2 px-2">
                        <Banknote className="size-6 text-black shrink-0 stroke-[1.5]" />
                        <div>
                          <p className="text-[12px] text-[#717171]">Bạn bè nhận được</p>
                          <p className="font-semibold text-[14px] text-black">
                            Voucher giảm 50.000đ
                          </p>
                        </div>
                      </div>
                    </div>

                    {user && (
                      <div className="bg-[#f9f9f9] rounded-[12px] p-3.5 mt-3 border border-stone-200/50">
                        <div className="flex items-center justify-center gap-4 py-1">
                          <button
                            type="button"
                            onClick={() => shareReferral("x")}
                            className="size-11 rounded-full bg-white shadow-xs border border-stone-200/60 flex items-center justify-center text-black hover:bg-stone-50 hover:scale-105 active:scale-95 transition-all cursor-pointer"
                            aria-label="Chia sẻ qua X"
                            title="Chia sẻ qua X"
                          >
                            <XSocialIcon className="size-4.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => shareReferral("facebook")}
                            className="size-11 rounded-full bg-white shadow-xs border border-stone-200/60 flex items-center justify-center text-black hover:bg-stone-50 hover:scale-105 active:scale-95 transition-all cursor-pointer"
                            aria-label="Chia sẻ qua Facebook"
                            title="Chia sẻ qua Facebook"
                          >
                            <FacebookFilledIcon className="size-5 text-black" />
                          </button>

                          <button
                            type="button"
                            onClick={() => shareReferral("mail")}
                            className="size-11 rounded-full bg-white shadow-xs border border-stone-200/60 flex items-center justify-center text-black hover:bg-stone-50 hover:scale-105 active:scale-95 transition-all cursor-pointer"
                            aria-label="Chia sẻ qua Email"
                            title="Chia sẻ qua Email"
                          >
                            <Mail className="size-5 stroke-[1.6]" />
                          </button>
                        </div>

                        <div className="border-t border-stone-200/60 my-3" />

                        <div className="flex items-center justify-between gap-2 px-1">
                          <span className="text-[12px] text-[#717171] truncate select-all font-mono">
                            {referralUrl}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="size-7 rounded-md flex items-center justify-center text-stone-500 hover:text-black hover:bg-stone-200/60 transition-colors cursor-pointer shrink-0"
                            aria-label="Sao chép link"
                            title="Sao chép link"
                          >
                            {copiedRef ? (
                              <Check className="size-4 text-emerald-600" />
                            ) : (
                              <Copy className="size-4 stroke-[1.8]" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {!user && (
                  <div
                    className={`absolute inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-stone-200/80 px-4 pt-3 pb-3 shadow-lg transition-all duration-200 ease-out ${isScrolled
                      ? "translate-y-0 opacity-100 pointer-events-auto"
                      : "translate-y-full opacity-0 pointer-events-none"
                      }`}
                  >
                    <Dialog.Close asChild>
                      <Link
                        to="/dang-ky"
                        className="flex h-11 w-full items-center justify-center rounded-[8px] bg-black text-[15px] font-semibold text-white shadow-xs hover:bg-[#1f1f1f] transition-colors"
                      >
                        Tham gia ngay
                      </Link>
                    </Dialog.Close>
                    <p className="mt-2 text-center text-[13px] text-[#717171]">
                      Đã có tài khoản?{" "}
                      <Dialog.Close asChild>
                        <Link
                          to="/dang-nhap"
                          className="font-semibold text-black hover:underline ml-0.5"
                        >
                          Đăng nhập
                        </Link>
                      </Dialog.Close>
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col h-full bg-white relative animate-in fade-in-0 slide-in-from-right-3 duration-200">
                <header className="flex shrink-0 items-center justify-between border-b border-stone-200 bg-white px-3.5 py-3">
                  <button
                    type="button"
                    aria-label="Quay lại"
                    onClick={() => {
                      if (view === "birthday" || view === "order") {
                        navigatePanel("earn");
                      } else if (view === "redeem_detail") {
                        navigatePanel("redeem");
                      } else {
                        navigatePanel("home");
                      }
                    }}
                    className="size-8 rounded-full flex items-center justify-center text-stone-600 hover:text-black hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="size-5 stroke-[2]" aria-hidden="true" />
                  </button>
                  <Dialog.Title
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-center text-[16px] font-bold text-black outline-none tracking-tight"
                  >
                    {view === "birthday" || view === "order" || view === "redeem_detail"
                      ? user
                        ? `${number.format(balance)} Điểm`
                        : "elane.fashion"
                      : "elane.fashion"}
                  </Dialog.Title>
                  <Dialog.Close
                    aria-label="Đóng cửa sổ"
                    className="size-8 rounded-full flex items-center justify-center text-stone-600 hover:text-black hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <X className="size-5 stroke-[1.8]" aria-hidden="true" />
                  </Dialog.Close>
                </header>

                {(view === "earn" || view === "redeem") && (
                  <div className="mx-4 mt-3.5 mb-1.5 flex rounded-[10px] bg-[#f4f4f4] p-1 text-[14px] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setView("earn");
                        bodyRef.current?.scrollTo({ top: 0 });
                      }}
                      className={`flex-1 py-2 text-center rounded-[8px] transition-all cursor-pointer ${view === "earn"
                        ? "bg-white font-semibold text-black shadow-xs"
                        : "text-[#717171] hover:text-black font-medium"
                        }`}
                    >
                      Cách tích điểm
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setView("redeem");
                        bodyRef.current?.scrollTo({ top: 0 });
                      }}
                      className={`flex-1 py-2 text-center rounded-[8px] transition-all cursor-pointer ${view === "redeem"
                        ? "bg-white font-semibold text-black shadow-xs"
                        : "text-[#717171] hover:text-black font-medium"
                        }`}
                    >
                      Cách dùng điểm
                    </button>
                  </div>
                )}

                <div
                  ref={bodyRef}
                  style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                  className={`flex-1 ${view === "birthday"
                    ? "overflow-visible relative z-30 p-4 space-y-3 bg-[#f7f7f7]"
                    : view === "order" || view === "tier" || view === "redeem_detail"
                      ? "overflow-y-auto no-scrollbar scrollbar-none p-4 space-y-3 bg-[#f7f7f7]"
                      : "overflow-y-auto no-scrollbar scrollbar-none px-4 py-2 bg-white"
                    }`}
                >
                  {view === "tier" && (
                    <div className="space-y-3">
                      {VIP_TIERS_LIST.map((tier) => {
                        const isCurrent = user ? currentTier.name === tier.name : false;
                        const isUnlocked = user ? tierPoints >= tier.min_points : false;
                        const isNext = user ? nextTier?.name === tier.name : false;
                        const pointsToUnlock = Math.max(0, tier.min_points - tierPoints);

                        return (
                          <div
                            key={tier.name}
                            className={`bg-white rounded-[12px] p-4.5 shadow-xs border transition-colors ${selectedTier?.name === tier.name || isCurrent
                              ? "border-zinc-800/60 ring-[0.5px] ring-zinc-800/40"
                              : "border-stone-200/60"
                              }`}
                          >
                            <div className="flex items-start justify-between gap-3 mb-2.5">
                              <div className="flex items-center gap-3.5 min-w-0">
                                <img src={tier.icon} alt="" className="size-9 object-contain shrink-0" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-bold text-[15px] text-black leading-tight">{tier.name}</h4>
                                    {user && (
                                      isCurrent ? (
                                        <span className="rounded-full bg-black text-white text-[10.5px] font-semibold px-2 py-0.5 tracking-tight">
                                          Hạng hiện tại
                                        </span>
                                      ) : isNext ? (
                                        <span className="rounded-full bg-[#f4efe6] text-[#8a6828] border border-[#e2d5bd] text-[10.5px] font-semibold px-2 py-0.5 tracking-tight">
                                          Hạng kế tiếp
                                        </span>
                                      ) : isUnlocked ? (
                                        <span className="rounded-full bg-[#f0eee9] text-[#3a3733] border border-[#dedad2] text-[10.5px] font-medium px-2 py-0.5 tracking-tight flex items-center gap-1">
                                          <Check className="size-3 text-[#3a3733]" /> Đã đạt
                                        </span>
                                      ) : (
                                        <span className="rounded-full bg-[#f7f6f4] text-[#8c8881] border border-[#ebe8e2] text-[10.5px] font-medium px-2 py-0.5 tracking-tight">
                                          Chưa mở khóa
                                        </span>
                                      )
                                    )}
                                  </div>
                                  <p className="text-[12px] text-[#717171] mt-0.5">
                                    {!user
                                      ? tier.goal
                                      : isCurrent
                                        ? `Bạn đang sở hữu hạng này • Tích lũy ${number.format(tierPoints)} điểm`
                                        : isNext
                                          ? `Yêu cầu ${number.format(tier.min_points)} điểm • Còn thiếu ${number.format(pointsNeeded)} điểm`
                                          : isUnlocked
                                            ? `Yêu cầu từ ${number.format(tier.min_points)} điểm`
                                            : `Yêu cầu ${number.format(tier.min_points)} điểm • Còn thiếu ${number.format(pointsToUnlock)} điểm`}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {user && isNext && (
                              <div className="mt-2.5 mb-3 bg-[#fafafa] rounded-[8px] p-2.5 border border-stone-100">
                                <div className="flex items-center justify-between text-[11.5px] mb-1.5">
                                  <span className="text-[#666]">Tiến độ mở khóa hạng</span>
                                  <span className="font-semibold text-black tabular-nums">
                                    {number.format(tierPoints)} / {number.format(tier.min_points)} điểm
                                  </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-stone-200/70 overflow-hidden">
                                  <div
                                    className="h-full bg-black rounded-full transition-all duration-500 ease-out"
                                    style={{ width: `${progressPercent}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between mt-1.5 text-[12px]">
                                  <span>{progressPercent}%</span>
                                  <span className="font-semibold text-black">
                                    Còn {number.format(pointsNeeded)} điểm để thăng hạng
                                  </span>
                                </div>
                              </div>
                            )}

                            <div className="border-t border-stone-100 pt-2.5 mt-2">
                              <p className="text-[11.5px] font-semibold text-stone-900 mb-1.5 uppercase tracking-wide">
                                Đặc quyền của hạng:
                              </p>
                              <ul className="space-y-1 text-[12.5px] text-[#555] leading-relaxed">
                                {tier.benefits.map((b, i) => (
                                  <li key={i} className="flex items-start gap-1.5">
                                    <span className="font-bold text-black">•</span>
                                    <span>{b}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {view === "earn" && (
                    <div className="divide-y divide-stone-100">
                      {EARN_ITEMS.map((item) => {
                        const isClaimed =
                          claimedActions.includes(item.id) ||
                          (item.id === "review" && reviewStatus?.is_claimed === true);

                        const isReady =
                          !isClaimed &&
                          (item.id === "sign_up"
                            ? Boolean(user)
                            : item.id === "birthday"
                              ? isTodayBirthday
                              : item.id === "review"
                                ? Boolean(reviewStatus?.can_claim)
                                : readyActions.includes(item.id));

                        if (isClaimed) {
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between py-4.5 px-3.5 -mx-1.5 cursor-default select-none transition-colors"
                            >
                              <div className="flex items-center gap-4 min-w-0 opacity-45">
                                <div className="text-[#a8a8a8] shrink-0">{item.dimmedIcon}</div>
                                <div className="min-w-0">
                                  <p className="text-[15px] font-semibold text-[#8e8e8e] leading-snug">
                                    {item.title}
                                  </p>
                                  <p className="text-[13.5px] text-[#a8a8a8] mt-0.5 leading-snug">
                                    {item.points}
                                  </p>
                                  {item.id === "facebook" ? (
                                    <p className="text-[12px] text-[#a8a8a8] mt-0.5 leading-snug">
                                      Số lần chia sẻ 1/1
                                    </p>
                                  ) : item.id === "birthday" && savedBirthday ? (
                                    <p className="text-[12px] text-[#a8a8a8] mt-0.5 leading-snug">
                                      Sinh nhật: {savedBirthday}
                                    </p>
                                  ) : item.id === "review" ? (
                                    <p className="text-[12px] text-[#a8a8a8] mt-0.5 leading-snug">
                                      Đã nhận thưởng đánh giá
                                    </p>
                                  ) : item.extra ? (
                                    <p className="text-[12px] text-[#a8a8a8] mt-0.5 leading-snug">
                                      {item.extra}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          );
                        }

                        const content = (
                          <div
                            className="flex items-center justify-between py-4.5 px-3.5 -mx-1.5 rounded-[10px] hover:bg-[#f2f2f2] transition-colors cursor-pointer group"
                            onClick={() => {
                              if (item.id === "birthday") {
                                navigatePanel("birthday");
                                return;
                              }
                              if (item.id === "order") {
                                navigatePanel("order");
                                return;
                              }
                              if (!isReady) {
                                handleActionClick(item);
                              }
                            }}
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              {item.icon}
                              <div className="min-w-0">
                                <p className="text-[15px] font-semibold text-black leading-snug">
                                  {item.title}
                                </p>
                                <p className="text-[13.5px] text-[#717171] mt-0.5 leading-snug">
                                  {item.points}
                                </p>
                                {item.id === "birthday" && savedBirthday ? (
                                  <p className="text-[12px] text-stone-500 mt-0.5 leading-snug">
                                    Sinh nhật: {savedBirthday}
                                  </p>
                                ) : item.extra ? (
                                  <p className="text-[12px] text-[#999] mt-0.5 leading-snug">
                                    {item.extra}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            <div className="shrink-0 ml-3">
                              {isReady ? (
                                <button
                                  type="button"
                                  disabled={claimingId === item.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleClaimAction(item);
                                  }}
                                  className="px-4 py-1.5 rounded-[8px] bg-black text-white text-[13.5px] font-semibold hover:bg-stone-800 active:scale-95 transition-all shadow-xs cursor-pointer"
                                >
                                  {claimingId === item.id ? "Đang nhận..." : "Nhận"}
                                </button>
                              ) : item.actionButton ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleActionClick(item);
                                  }}
                                  className="px-3.5 py-1.5 rounded-[8px] bg-stone-100 text-black text-[13px] font-medium hover:bg-stone-200 transition-colors cursor-pointer"
                                >
                                  {item.actionButton}
                                </button>
                              ) : item.hasChevron ? (
                                <ChevronRight className="size-4.5 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                              ) : null}
                            </div>
                          </div>
                        );

                        if (item.id === "sign_up" && !user) {
                          return (
                            <Dialog.Close asChild key={item.id}>
                              <Link to="/dang-ky" className="block cursor-pointer">
                                {content}
                              </Link>
                            </Dialog.Close>
                          );
                        }

                        return <div key={item.id}>{content}</div>;
                      })}
                    </div>
                  )}

                  {view === "redeem" && (
                    <div className="space-y-4">
                      <div className="divide-y divide-stone-100">
                        {REDEEM_ITEMS.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => navigatePanel("redeem_detail")}
                            className="flex items-center justify-between py-4 px-3 -mx-1 rounded-[10px] hover:bg-[#f2f2f2] transition-colors cursor-pointer group"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              {item.icon}
                              <div className="min-w-0">
                                <p className="text-[15px] font-semibold text-black leading-snug">
                                  {item.title}
                                </p>
                                <p className="text-[13.5px] text-[#717171] mt-0.5 leading-snug">
                                  {item.desc}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigatePanel("redeem_detail");
                              }}
                              className="px-4 py-1.5 rounded-[8px] bg-black text-white text-[13px] font-semibold hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
                            >
                              Đổi
                            </button>
                          </div>
                        ))}
                      </div>

                      {account?.vouchers && account.vouchers.length > 0 && (
                        <div className="pt-2 border-t border-stone-100">
                          <p className="text-[13px] font-bold text-black uppercase tracking-wider mb-2.5 px-1">
                            Mã giảm giá đã đổi ({account.vouchers.length})
                          </p>
                          <div className="space-y-2.5">
                            {account.vouchers.map((voucher) => {
                              const isUsed = Boolean(voucher.is_used);

                              if (isUsed) {
                                return (
                                  <div
                                    key={voucher.code}
                                    className="bg-[#fafafa] rounded-[12px] p-3.5 border border-stone-200/60 shadow-none flex flex-col gap-2 relative opacity-60 select-none"
                                  >
                                    <div className="flex items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <span className="font-mono font-medium text-[15px] tracking-wide text-stone-400 line-through bg-stone-100 px-2.5 py-0.5 rounded-[6px] border border-stone-200/50">
                                            {voucher.code}
                                          </span>
                                          <span className="text-[11px] font-medium text-stone-500 bg-stone-200/70 px-2 py-0.5 rounded-[5px]">
                                            Đã sử dụng
                                          </span>
                                        </div>
                                        <p className="text-[13px] font-medium text-stone-400 line-through mt-1">
                                          Giảm {number.format(voucher.discount_vnd)}đ
                                        </p>
                                        <p className="text-[11.5px] text-stone-400 mt-0.5">
                                          HSD: {date.format(new Date(voucher.expires_at))}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        disabled
                                        className="px-3 py-1.5 rounded-[8px] bg-stone-200/80 text-stone-400 text-[12px] font-semibold cursor-not-allowed shrink-0 select-none"
                                      >
                                        Đã dùng
                                      </button>
                                    </div>
                                    <div className="pt-2 border-t border-dashed border-stone-200/60 text-[11.5px] text-stone-400">
                                      <span>* Mã giảm giá này đã được sử dụng.</span>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={voucher.code}
                                  className="bg-white rounded-[12px] p-3.5 border border-stone-200/70 shadow-xs flex flex-col gap-2 relative"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono font-bold text-[15px] tracking-wide text-black bg-[#f4f4f4] px-2.5 py-0.5 rounded-[6px]">
                                          {voucher.code}
                                        </span>
                                      </div>
                                      <p className="text-[13px] font-semibold text-black mt-1">
                                        Giảm {number.format(voucher.discount_vnd)}đ
                                      </p>
                                      <p className="text-[11.5px] text-[#8e8e8e] mt-0.5">
                                        HSD: {date.format(new Date(voucher.expires_at))}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyVoucher(voucher.code)}
                                      className="px-3 py-1.5 rounded-[8px] bg-black text-white text-[12px] font-semibold hover:bg-stone-800 transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
                                    >
                                      {copiedVoucher === voucher.code ? (
                                        <>
                                          <Check className="size-3.5 text-emerald-400" />
                                          <span>Đã chép</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="size-3.5" />
                                          <span>Sao chép</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <div className="pt-2 border-t border-dashed border-stone-200/80 text-[11.5px] text-[#8e8e8e]">
                                    <span>
                                      * Mã chỉ sử dụng 1 lần, vui lòng không chia sẻ cho người khác.
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {view === "redeem_detail" && (
                    <div className="space-y-3 animate-in fade-in-0 duration-200">
                      <div className="w-full bg-white rounded-[16px] p-6 shadow-xs border border-stone-200/60 flex flex-col items-center text-center">
                        <div className="mb-3">
                          <RedeemCouponIllustration className="size-11 text-black" />
                        </div>

                        <h3 className="text-[24px] font-bold text-black tracking-tight mt-1 mb-1">
                          Giảm {number.format((redeemPoints / 100) * 10000)}đ
                        </h3>

                        <p className="text-[13px] text-[#8e8e8e] font-normal mb-6">
                          {date.format(new Date())} -{" "}
                          {date.format(new Date(Date.now() + 364 * 86400000))}
                        </p>

                        <p className="text-[15px] font-bold text-black mb-2.5">
                          {number.format(redeemPoints)} Điểm
                        </p>

                        <div className="w-full px-1">
                          <input
                            type="range"
                            min={100}
                            max={Math.max(
                              100,
                              Math.floor((balance > 0 ? balance : 1000) / 100) * 100,
                            )}
                            step={100}
                            value={redeemPoints}
                            onChange={(e) => setRedeemPoints(Number(e.target.value))}
                            style={{
                              background: `linear-gradient(to right, #000 0%, #000 ${Math.max(100, Math.floor((balance > 0 ? balance : 1000) / 100) * 100) > 100
                                ? Math.round(
                                  ((redeemPoints - 100) /
                                    (Math.max(
                                      100,
                                      Math.floor((balance > 0 ? balance : 1000) / 100) * 100,
                                    ) -
                                      100)) *
                                  100,
                                )
                                : 0
                                }%, #dcdcdc ${Math.max(100, Math.floor((balance > 0 ? balance : 1000) / 100) * 100) > 100
                                  ? Math.round(
                                    ((redeemPoints - 100) /
                                      (Math.max(
                                        100,
                                        Math.floor((balance > 0 ? balance : 1000) / 100) * 100,
                                      ) -
                                        100)) *
                                    100,
                                  )
                                  : 0
                                }%, #dcdcdc 100%)`,
                            }}
                            className="w-full h-1 rounded-full appearance-none cursor-pointer outline-none accent-black"
                          />
                        </div>

                        <p className="text-[13px] text-[#8e8e8e] mt-2 mb-4 font-normal select-none">
                          Mỗi 100 điểm giảm 10.000đ
                        </p>

                        <div className="w-full border-t border-dashed border-stone-200/90 my-3" />

                        <div className="w-full text-left space-y-1.5 text-[12.5px] text-[#8e8e8e] font-normal">
                          <p>Áp dụng cho đơn hàng từ 100.000đ</p>
                          <p>Áp dụng cho tất cả sản phẩm</p>
                          <p className="text-[12px] text-[#717171] pt-1 leading-snug">
                            * Lưu ý: Mã voucher sau khi đổi chỉ dùng 1 lần, vui lòng không chia sẻ
                            cho người khác.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {view === "order" && (
                    <div className="space-y-3 animate-in fade-in-0 duration-200">
                      <div className="w-full bg-white rounded-[16px] p-6 shadow-xs border border-stone-200/60 flex flex-col items-center text-center">
                        <div className="mb-3">
                          <OrderBagIllustration className="size-11 text-black" />
                        </div>

                        <p className="text-[13.5px] font-medium text-stone-800">Mua sắm đơn hàng</p>

                        <h3 className="text-[22px] font-bold text-black tracking-tight mt-1 mb-4">
                          Tích 5 điểm cho mỗi 10.000đ
                        </h3>

                        <div className="w-full border-t border-dashed border-stone-200/90 my-3" />

                        <p className="w-full text-left text-[13px] text-stone-400 font-normal">
                          Áp dụng cho tất cả sản phẩm.
                        </p>
                      </div>

                      {!user ? (
                        <div className="w-full bg-white rounded-[16px] p-5 shadow-xs border border-stone-200/60 text-center">
                          <p className="text-[13px] text-[#717171] leading-relaxed">
                            Đăng nhập để xem danh sách đơn hàng và điểm quy đổi.
                          </p>
                          <Dialog.Close asChild>
                            <Link
                              to="/dang-nhap"
                              className="mt-3.5 flex h-10 w-full items-center justify-center rounded-[8px] bg-black text-[14px] font-semibold text-white shadow-xs hover:bg-[#1f1f1f] transition-colors"
                            >
                              Đăng nhập
                            </Link>
                          </Dialog.Close>
                        </div>
                      ) : loadingOrders ? (
                        <div className="w-full bg-white rounded-[16px] p-6 shadow-xs border border-stone-200/60 text-center">
                          <p className="text-[13px] text-[#717171]">Đang tải đơn hàng...</p>
                        </div>
                      ) : customerOrders.filter(
                        (o) => o.status !== "cancelled" && o.status !== "canceled",
                      ).length === 0 ? (
                        <div className="w-full bg-white rounded-[16px] p-5 shadow-xs border border-stone-200/60 text-center">
                          <p className="font-semibold text-[14px] text-black">Chưa có đơn hàng</p>
                          <p className="text-[12.5px] text-[#717171] mt-1">
                            Điểm thưởng sẽ tự động quy đổi khi bạn mua sắm đơn hàng.
                          </p>
                        </div>
                      ) : (
                        <div className="w-full bg-white rounded-[16px] p-4 shadow-xs border border-stone-200/60">
                          <div className="flex items-center justify-between pb-3 px-1">
                            <h4 className="text-[15px] font-bold text-black">Đơn hàng của bạn</h4>
                            <span className="text-[12.5px] text-[#717171]">
                              {
                                customerOrders.filter(
                                  (o) => o.status !== "cancelled" && o.status !== "canceled",
                                ).length
                              }{" "}
                              đơn
                            </span>
                          </div>

                          <div className="border-t border-stone-100" />

                          <div className="divide-y divide-stone-100">
                            {customerOrders
                              .filter((o) => o.status !== "cancelled" && o.status !== "canceled")
                              .map((order) => {
                                const pointsInfo = getOrderPoints(order);

                                return (
                                  <Dialog.Close asChild key={order.id}>
                                    <Link
                                      to="/tai-khoan"
                                      search={{ tab: "orders" }}
                                      className="flex items-center justify-between py-3.5 px-2 -mx-1 rounded-[8px] hover:bg-[#f2f2f2] transition-colors cursor-pointer group"
                                    >
                                      <div className="min-w-0 pr-3">
                                        <p className="font-semibold text-[14px] text-black leading-snug">
                                          Đơn #{order.order_number}
                                        </p>
                                        <p className="text-[12px] text-[#717171] mt-0.5 leading-snug">
                                          {date.format(new Date(order.placed_at))} •{" "}
                                          {number.format(order.grand_total_vnd)}đ
                                        </p>
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0">
                                        {pointsInfo.isEarned ? (
                                          <span className="font-bold text-[14.5px] text-black">
                                            +{number.format(pointsInfo.points)} Điểm
                                          </span>
                                        ) : (
                                          <span className="text-[12px] font-medium text-stone-500 bg-stone-100 px-2 py-0.5 rounded-[5px]">
                                            Chờ giao hàng
                                          </span>
                                        )}
                                        <ChevronRight className="size-4 text-[#b0b0b0] group-hover:text-black transition-colors shrink-0" />
                                      </div>
                                    </Link>
                                  </Dialog.Close>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {view === "birthday" && (
                    <div className="flex flex-col items-center">
                      <div className="w-full bg-white rounded-[16px] p-6 shadow-xs border border-stone-200/60 flex flex-col items-center text-center">
                        <div className="mb-2">
                          <Cake className="size-12 stroke-[1.4] text-black" />
                        </div>

                        <p className="text-[14px] font-semibold text-stone-800">
                          Phần thưởng sinh nhật
                        </p>

                        <h3 className="text-[28px] font-black text-black tracking-tight mt-1 mb-5">
                          200 Điểm
                        </h3>

                        <div className="w-full border-t border-dashed border-stone-200 my-3" />

                        <div className="w-full mt-2 relative">
                          <div
                            onClick={() => setIsCalendarOpen((prev) => !prev)}
                            className={`w-full h-[52px] rounded-[10px] border bg-white flex items-center justify-between px-3.5 shadow-2xs cursor-pointer transition-colors ${isCalendarOpen
                              ? "border-black ring-1 ring-black"
                              : "border-stone-200 hover:border-stone-400"
                              }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setBirthdayMonth("01");
                                setBirthdayDay("01");
                                setCalendarMonth(0);
                                setShowMonthPicker(false);
                              }}
                              className="text-stone-700 hover:text-black transition-colors cursor-pointer p-1"
                              title="Đặt lại về 01/01"
                            >
                              <RotateCcw className="size-4.5 stroke-[1.8]" />
                            </button>

                            <span className="text-[19px] font-bold text-black font-mono tracking-wider select-none">
                              {birthdayMonth}/{birthdayDay}
                            </span>

                            <div
                              className="text-stone-700 hover:text-black transition-colors p-1"
                              title="Mở lịch chọn ngày"
                            >
                              <Calendar className="size-5 stroke-[1.6]" />
                            </div>
                          </div>

                          {isCalendarOpen && (
                            <div
                              ref={calendarRef}
                              className="absolute top-[calc(100%+6px)] inset-x-0 z-[60] bg-white rounded-[12px] shadow-2xl border border-stone-200/90 p-4 select-none text-left animate-in fade-in-0 zoom-in-95 duration-150"
                            >
                              <div className="flex items-center justify-between px-1 mb-3">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowMonthPicker((prev) => !prev);
                                  }}
                                  className="flex items-center gap-1.5 text-[14px] font-semibold text-black hover:text-stone-600 transition-colors cursor-pointer select-none py-1 px-1.5 rounded-md hover:bg-stone-50"
                                >
                                  <span>{MONTH_NAMES[calendarMonth]} 1900</span>
                                  <ChevronDown className="size-3.5 text-stone-500" />
                                </button>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCalendarMonth((prev) => (prev === 0 ? 11 : prev - 1));
                                      setShowMonthPicker(false);
                                    }}
                                    className="size-7 rounded-md flex items-center justify-center text-stone-600 hover:text-black hover:bg-stone-100 transition-colors cursor-pointer"
                                    title="Tháng trước"
                                  >
                                    <ChevronLeft className="size-4 stroke-[1.8]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCalendarMonth((prev) => (prev === 11 ? 0 : prev + 1));
                                      setShowMonthPicker(false);
                                    }}
                                    className="size-7 rounded-md flex items-center justify-center text-stone-600 hover:text-black hover:bg-stone-100 transition-colors cursor-pointer"
                                    title="Tháng sau"
                                  >
                                    <ChevronRight className="size-4 stroke-[1.8]" />
                                  </button>
                                </div>
                              </div>

                              {showMonthPicker ? (
                                <div className="grid grid-cols-3 gap-2 py-1">
                                  {MONTH_NAMES.map((name, idx) => (
                                    <button
                                      key={name}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCalendarMonth(idx);
                                        setShowMonthPicker(false);
                                      }}
                                      className={`py-2 px-1 text-[13px] rounded-[8px] font-medium transition-colors cursor-pointer ${calendarMonth === idx
                                        ? "bg-[#1677ff] text-white font-semibold shadow-xs"
                                        : "hover:bg-stone-100 text-stone-800"
                                        }`}
                                    >
                                      {name.slice(0, 3)}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <div>
                                  <div className="grid grid-cols-7 gap-1 text-center mb-2">
                                    {["S", "M", "T", "W", "T", "F", "S"].map((dayLabel, i) => (
                                      <span
                                        key={i}
                                        className="text-[12.5px] font-medium text-stone-500 text-center"
                                      >
                                        {dayLabel}
                                      </span>
                                    ))}
                                  </div>

                                  <div className="grid grid-cols-7 gap-1 text-center">
                                    {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                                      <div key={`empty-${i}`} className="size-8" />
                                    ))}

                                    {Array.from({ length: daysInMonth }).map((_, i) => {
                                      const d = i + 1;
                                      const isSelected =
                                        calendarMonth + 1 === Number(birthdayMonth) &&
                                        d === Number(birthdayDay);

                                      return (
                                        <button
                                          key={d}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const mStr = String(calendarMonth + 1).padStart(2, "0");
                                            const dStr = String(d).padStart(2, "0");
                                            setBirthdayMonth(mStr);
                                            setBirthdayDay(dStr);
                                            setIsCalendarOpen(false);
                                          }}
                                          className={`size-8 rounded-[8px] text-[13.5px] font-medium transition-colors flex items-center justify-center cursor-pointer mx-auto ${isSelected
                                            ? "bg-[#1677ff] text-white font-bold shadow-xs hover:bg-[#1677ff]"
                                            : "text-stone-800 hover:bg-stone-100"
                                            }`}
                                        >
                                          {d}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          <p className="text-[12px] text-stone-400 mt-2.5 text-center select-none font-medium">
                            Tháng/Ngày
                          </p>
                        </div>

                        {savedBirthday && (
                          <div className="mt-5 w-full p-3 rounded-[10px] bg-[#f9f9f9] border border-stone-200/60 text-[12.5px] text-stone-600">
                            {claimedActions.includes("birthday") ? (
                              <p className="text-stone-500 font-medium">
                                ✓ Bạn đã nhận 200 điểm sinh nhật năm nay rồi.
                              </p>
                            ) : isTodayBirthday ? (
                              <p className="text-black font-semibold">
                                🎉 Hôm nay là sinh nhật của bạn ({savedBirthday})! Hãy bấm nút bên
                                dưới để nhận 200 Điểm!
                              </p>
                            ) : (
                              <p>
                                Ngày sinh nhật đã lưu:{" "}
                                <strong className="text-black">{savedBirthday}</strong>.
                                <br />
                                Phần thưởng sẽ tự động mở nhận vào đúng ngày sinh nhật của bạn.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {
                  view === "birthday" && (
                    <div className="shrink-0 bg-white border-t border-stone-200/70 p-3.5 shadow-sm relative z-10">
                      {isTodayBirthday && !claimedActions.includes("birthday") ? (
                        <button
                          type="button"
                          disabled={claimingId === "birthday"}
                          onClick={() => {
                            const item = EARN_ITEMS.find((x) => x.id === "birthday");
                            if (item) void handleClaimAction(item);
                          }}
                          className="w-full h-11 rounded-[8px] bg-black text-white font-semibold text-[14.5px] hover:bg-stone-800 transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-2"
                        >
                          {claimingId === "birthday" ? "Đang nhận..." : "Nhận 200 Điểm"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canSaveBirthday || isSavingBirthday}
                          onClick={handleSaveBirthday}
                          className={`w-full h-11 rounded-[8px] font-semibold text-[14.5px] transition-colors flex items-center justify-center ${canSaveBirthday && !isSavingBirthday
                            ? "bg-black text-white hover:bg-stone-800 cursor-pointer shadow-xs"
                            : "bg-[#c8c8c8] text-white cursor-not-allowed"
                            }`}
                        >
                          {isSavingBirthday ? "Đang lưu..." : "Lưu ngày"}
                        </button>
                      )}
                    </div>
                  )
                }

                {
                  view === "redeem_detail" && (
                    <div className="shrink-0 bg-white border-t border-stone-200/70 p-3.5 shadow-sm relative z-10">
                      <button
                        type="button"
                        disabled={isRedeeming}
                        onClick={handleExecuteRedeem}
                        className="w-full h-11 rounded-[8px] bg-black text-white font-semibold text-[14.5px] hover:bg-stone-800 transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-2"
                      >
                        {isRedeeming
                          ? "Đang đổi điểm..."
                          : `Đổi (${number.format(redeemPoints)} Điểm)`}
                      </button>
                    </div>
                  )
                }

                {
                  !user && view !== "birthday" && view !== "redeem_detail" && (
                    <div className="shrink-0 bg-white border-t border-stone-100 px-4 pt-3 pb-3 shadow-lg">
                      <Dialog.Close asChild>
                        <Link
                          to="/dang-ky"
                          className="flex h-11 w-full items-center justify-center rounded-[8px] bg-black text-[15px] font-semibold text-white shadow-xs hover:bg-[#1f1f1f] transition-colors"
                        >
                          Tham gia ngay
                        </Link>
                      </Dialog.Close>
                      <p className="mt-2 text-center text-[13px] text-[#717171]">
                        Đã có tài khoản?{" "}
                        <Dialog.Close asChild>
                          <Link
                            to="/dang-nhap"
                            className="font-semibold text-black hover:underline ml-0.5"
                          >
                            Đăng nhập
                          </Link>
                        </Dialog.Close>
                      </p>
                    </div>
                  )
                }
              </div>
            )}
          </div>

          <div
            ref={coverRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[70] bg-black opacity-0"
          >
            <div
              ref={coverLabelRef}
              className="absolute flex items-center justify-center sm:justify-start gap-0 sm:gap-3 p-0 sm:px-6 text-[15px] sm:text-[16px] font-bold tracking-tight text-white"
            >
              <img
                src="/images/rewards-crown.png"
                alt=""
                className="size-[24px] sm:size-[26px] object-contain shrink-0"
                aria-hidden="true"
              />
              <span className="hidden sm:flex items-center">
                {"Điểm thưởng".split("").map((char, i) => (
                  <span key={i} className="inline-block">
                    {char === " " ? "\u00A0" : char}
                  </span>
                ))}
              </span>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}