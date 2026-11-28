import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[60px] w-full rounded-xl border border-black/[0.1] bg-white/75 px-3 py-2 text-sm text-[#1d1d1f] backdrop-blur-md shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] transition-all placeholder:text-muted-foreground focus-visible:bg-white/95 focus-visible:border-black/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/[0.08] disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
