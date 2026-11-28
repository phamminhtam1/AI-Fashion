import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#1d1d1f] text-white shadow-2xs hover:bg-[#323236]",
        secondary:
          "border-black/[0.06] bg-black/[0.05] text-[#1d1d1f] hover:bg-black/[0.08]",
        destructive:
          "border-destructive/20 bg-destructive/12 text-destructive hover:bg-destructive/18",
        outline: "border-black/[0.1] bg-white/60 text-[#1d1d1f] backdrop-blur-sm",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
