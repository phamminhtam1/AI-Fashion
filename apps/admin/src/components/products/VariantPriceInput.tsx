import { useState } from "react";

import { Input } from "@/components/ui/input";

export function VariantPriceInput({
  value,
  label,
  onChange,
}: {
  value: number;
  label: string;
  onChange: (price: number) => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="relative">
      <Input
        type="text"
        inputMode="numeric"
        value={focused ? (value === 0 ? "" : String(value)) : value.toLocaleString("vi-VN")}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          const amount = event.currentTarget.value.trim().replace(/\s*(?:₫|đ|vn[đd])$/iu, "");
          if (!/^(?:\d*|\d{1,3}(?:[. \u00a0\u202f]\d{3})+)$/.test(amount)) return;

          const price = Number(amount.replace(/[. \u00a0\u202f]/g, ""));
          if (Number.isSafeInteger(price)) onChange(price);
        }}
        aria-label={label}
        className="rounded-md pr-7 text-right tabular-nums shadow-none"
        placeholder="0"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground"
      >
        ₫
      </span>
    </div>
  );
}
