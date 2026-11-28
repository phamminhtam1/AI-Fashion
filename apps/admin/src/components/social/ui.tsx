import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Facebook, Globe, Heart, Instagram, Music2, ShoppingBag, Youtube } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChannelId } from "./types";

export const BRAND = "#1d1d1f";
export const card = "glass-surface rounded-2xl";
export const inputCls = "h-9 w-full rounded-xl border border-black/[0.08] bg-white/80 px-3 text-sm backdrop-blur-sm outline-none transition focus:border-[#1d1d1f] focus:bg-white focus:ring-2 focus:ring-[#1d1d1f]/12";
export const areaCls = "w-full rounded-xl border border-black/[0.08] bg-white/80 p-3 text-sm backdrop-blur-sm outline-none transition focus:border-[#1d1d1f] focus:bg-white focus:ring-2 focus:ring-[#1d1d1f]/12";
export const fmt = (n: number) => n.toLocaleString("en-US");
export const vnd = (n: number) => `${n.toLocaleString("vi-VN")}đ`;
export const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const currentPaddingRight = Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);

    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [active]);
}

/* ---------- Logo kênh ---------- */
const LOGOS: Record<ChannelId, { bg: string; icon: (c: string) => ReactNode }> = {
  facebook: { bg: "#1877f2", icon: (c) => <Facebook className={cn(c, "fill-white")} /> },
  instagram: { bg: "linear-gradient(45deg,#f9ce34,#ee2a7b 55%,#6228d7)", icon: (c) => <Instagram className={c} /> },
  tiktok: { bg: "#0b0b0f", icon: (c) => <Music2 className={c} /> },
  shopee: { bg: "#ee4d2d", icon: (c) => <ShoppingBag className={c} /> },
  website: { bg: BRAND, icon: (c) => <Globe className={c} /> },
  zalo: { bg: "#0068ff", icon: () => <span className="text-[0.62em] font-extrabold tracking-tight">Zalo</span> },
  lazada: { bg: "linear-gradient(135deg,#ff6a00,#e6007a)", icon: (c) => <Heart className={cn(c, "fill-white")} /> },
  youtube: { bg: "#ff0000", icon: (c) => <Youtube className={c} /> },
};
const SIZES = { xs: ["size-5 rounded", "size-3 text-[10px]"], sm: ["size-8 rounded-md", "size-4 text-xs"], md: ["size-10 rounded-lg", "size-5 text-sm"], lg: ["size-12 rounded-xl", "size-6 text-base"] };
export function ChannelLogo({ id, size = "md" }: { id: ChannelId; size?: keyof typeof SIZES }) {
  const [box, ic] = (SIZES[size] ?? SIZES.md) as [string, string];
  return <span className={cn("grid shrink-0 place-items-center text-white", box)} style={{ background: LOGOS[id]?.bg ?? "#333" }}>{LOGOS[id]?.icon(ic)}</span>;
}

/* ---------- Nhỏ lẻ ---------- */
export function Delta({ value, className }: { value: number; className?: string }) {
  const up = value >= 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium", up ? "text-emerald-600" : "text-rose-600", className)}><Icon className="size-3" />{Math.abs(value).toFixed(1)}%</span>;
}
export function Pill({ tone, children }: { tone: "green" | "amber" | "slate" | "rose" | "violet"; children: ReactNode }) {
  const t = { green: "liquid-badge-green", amber: "liquid-badge-amber", slate: "liquid-badge-neutral", rose: "liquid-badge-red", violet: "liquid-badge-indigo" }[tone];
  return <span className={cn("liquid-badge", t)}>{children}</span>;
}
export const Dot = ({ className }: { className?: string }) => <span className={cn("liquid-badge-dot", className)} />;

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]", checked ? "bg-[#1d1d1f]" : "bg-black/[0.16]")}>
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

export function Avatar({ label = "É", src, className }: { label?: string; src?: string | null; className?: string }) {
  if (src) {
    return (
      <img
        src={src}
        alt={label}
        className={cn("size-10 shrink-0 rounded-full object-cover border border-slate-200", className)}
        onError={(e) => { (e.currentTarget as HTMLElement).style.display = "none"; }}
      />
    );
  }
  return <span className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-stone-100 font-serif text-sm font-semibold text-slate-700", className)}>{label}</span>;
}

export function PageHeader({ title, desc, actions, onBack }: { title: ReactNode; desc?: string; actions?: ReactNode; onBack?: () => void }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        {onBack && <SocialBackButton onClick={onBack} />}
        <div><h1 className="admin-page-title flex flex-wrap items-center gap-2">{title}</h1>{desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}</div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SocialBackButton({ onClick, label = "Quay lại", className }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "social-back-button group inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-white/80 bg-white/65 px-3 text-sm font-medium text-[#1d1d1f] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_-3px_rgba(15,23,42,0.08)] transition-all hover:border-white hover:bg-white/92 hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_6px_16px_-6px_rgba(15,23,42,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d1d1f]/20 focus-visible:ring-offset-2",
        className,
      )}
    >
      <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
      {label}
    </button>
  );
}

export function Stepper({ steps, current }: { steps: { title: string; desc?: string }[]; current: number }) {
  return (
    <ol className={cn(card, "social-connect-stepper flex items-center px-5 py-3")}>
      {steps.map((s, i) => {
        const n = i + 1; const done = n < current; const on = n === current;
        return (
          <li key={s.title} className={cn("flex min-w-0 items-center", i < steps.length - 1 && "flex-1")}>
            <div className="flex shrink-0 items-center gap-2">
              <span className={cn(
                "social-step-dot grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-all duration-300",
                on && "is-active bg-[#1d1d1f] text-white shadow-[0_0_0_4px_rgba(29, 29, 31, 0.12)]",
                done && "bg-[#1d1d1f] text-white",
                !on && !done && "bg-slate-100 text-slate-500",
              )}>{done ? <Check className="size-3.5" strokeWidth={3} /> : n}</span>
              <span className={cn("hidden whitespace-nowrap text-sm font-semibold sm:block", on || done ? "text-[#1d1d1f]" : "text-slate-500")}>{s.title}</span>
            </div>
            {i < steps.length - 1 && (
              <span className="relative mx-3 h-px min-w-5 flex-1 overflow-hidden bg-slate-200" aria-hidden="true">
                <span className={cn("social-step-line absolute inset-y-0 left-0 bg-[#1d1d1f]", done ? "is-complete w-full" : "w-0")} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <div><div className="flex items-center justify-between"><label className="text-sm font-semibold">{label}</label>{hint}</div><div className="mt-2">{children}</div></div>;
}

export function Modal({ open, onClose, children, maxW = "max-w-2xl" }: { open: boolean; onClose: () => void; children: ReactNode; maxW?: string }) {
  useBodyScrollLock(open);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 p-4 backdrop-blur-xs" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className={cn("glass-elevated max-h-[92vh] w-full overflow-y-auto rounded-2xl p-6", maxW)}>{children}</div>
    </div>, document.body);
}

export function Section({ title, desc, action, children, className }: { title: string; desc?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn(card, "p-5", className)}>
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{title}</h2>{desc && <p className="mt-0.5 text-sm text-slate-500">{desc}</p>}</div>{action}</div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="p-8 text-center text-sm text-slate-400">{children}</p>;
