import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "liquid-action inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium cursor-pointer transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/15 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "action-primary bg-[#1d1d1f] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_12px_-3px_rgba(29,29,31,0.34)] hover:bg-[#323236]",
        destructive:
          "bg-destructive text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-destructive/90",
        outline:
          "action-outline border border-white/75 bg-white/60 text-[#1d1d1f] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_2px_8px_-3px_rgba(15,23,42,0.08)] hover:bg-white/85 hover:border-white/95",
        secondary: "bg-black/[0.055] text-[#1d1d1f] hover:bg-black/[0.09]",
        ghost: "text-[#263955] hover:bg-black/[0.06]",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-sm",
        lg: "h-10 rounded-xl px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const FLAT_BUTTON_TOKENS = new Set([
  "rounded-xs",
  "rounded-sm",
  "shadow-2xs",
  "shadow-xs",
  "shadow-none",
  "font-semibold",
]);

const OUTLINE_FLAT_TOKENS = new Set([
  "bg-white",
  "bg-white/80",
  "border-slate-200",
  "border-slate-200/80",
  "border-slate-200/90",
  "border-border",
  "border-border/70",
  "border-black/[0.08]",
  "border-[#e1e6ef]",
  "border-[#e3e5ec]",
  "hover:bg-slate-50",
  "hover:bg-slate-50/80",
  "hover:bg-secondary/60",
  "hover:bg-white",
  "text-slate-700",
  "text-slate-800",
  "text-slate-600",
  "text-[#0b0c24]",
]);

const DEFAULT_FLAT_TOKENS = new Set([
  "bg-[#1d1d1f]",
  "hover:bg-[#323236]",
  "text-white",
]);

const SEMANTIC_TINT_RE = /^bg-(rose|emerald|amber|sky|orange|destructive|red|green)-|^bg-\[#f2f2f5\]/;

function normalizeLegacyButtonClass(
  className: string | undefined,
  variant: VariantProps<typeof buttonVariants>["variant"],
) {
  if (!className) return undefined;
  const tokens = className.trim().split(/\s+/).filter(Boolean);
  const hasSemanticTint = tokens.some((token) => SEMANTIC_TINT_RE.test(token));
  const isDefaultVariant = !variant || variant === "default";

  return tokens
    .filter((token) => {
      if (variant !== "link" && FLAT_BUTTON_TOKENS.has(token)) return false;
      if (variant === "outline" && !hasSemanticTint && OUTLINE_FLAT_TOKENS.has(token)) return false;
      if (isDefaultVariant && !hasSemanticTint && DEFAULT_FLAT_TOKENS.has(token)) return false;
      return true;
    })
    .join(" ");
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const normalizedClassName = normalizeLegacyButtonClass(className, variant);
    return (
      <Comp className={cn(buttonVariants({ variant, size }), normalizedClassName)} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
