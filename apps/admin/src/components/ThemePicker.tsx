import { useLayoutEffect, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { toast } from "sonner";

const themes = [
  ["champagne", "Champagne", "Trắng ngà · Đồng nhạt"],
  ["stone", "Warm Stone", "Đá be · Nâu xám"],
  ["graphite", "Graphite", "Trắng bạc · Than chì"],
  ["navy", "Midnight Navy", "Xám lạnh · Xanh đêm"],
  ["glacier", "Glacier", "Xanh băng · Lam biển"],
  ["sage", "Sage Grey", "Xám sương · Xanh lá xô thơm"],
  ["pine", "Pine", "Xanh ngọc · Thông đậm"],
  ["rose", "Dusty Rose", "Hồng phấn · Gỗ hồng"],
  ["wine", "Bordeaux", "Hồng ngà · Đỏ rượu"],
  ["iris", "Iris", "Tím sương · Tím mực"],
] as const;

type ThemeId = (typeof themes)[number][0];
const defaultTheme = themes[0][0];
const parseTheme = (raw: string | null) => themes.find(([id]) => id === raw)?.[0] ?? defaultTheme;

export function useAdminTheme(accountId: string) {
  const key = "elane.admin.theme." + accountId;
  const [current, setCurrent] = useState<ThemeId>(defaultTheme);

  useLayoutEffect(() => {
    try { setCurrent(parseTheme(localStorage.getItem(key))); }
    catch { setCurrent(defaultTheme); }
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) setCurrent(parseTheme(event.newValue));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  useLayoutEffect(() => {
    document.documentElement.dataset.adminTheme = current;
    return () => { delete document.documentElement.dataset.adminTheme; };
  }, [current]);

  function select(id: ThemeId) {
    setCurrent(id);
    try { localStorage.setItem(key, id); }
    catch { toast.warning("Trình duyệt không cho lưu giao diện. Lựa chọn chỉ áp dụng trong phiên này."); }
  }
  return { current, select };
}

export type ThemePreference = ReturnType<typeof useAdminTheme>;

export function ThemePicker({ current, select }: ThemePreference) {
  return (
    <section className="glass-surface p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="admin-section-title">Màu giao diện</h2>
          <p className="mt-1 text-sm text-muted-foreground">Áp dụng ngay và tự lưu cho tài khoản của bạn trên trình duyệt này.</p>
        </div>
        <button type="button" className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm disabled:opacity-50"
          disabled={current === defaultTheme} onClick={() => select(defaultTheme)}>
          <RotateCcw className="size-4" /> Về mặc định
        </button>
      </div>
      <fieldset className="theme-gallery">
        <legend className="sr-only">Chọn màu giao diện quản trị</legend>
        {themes.map(([id, name, description]) => (
          <label key={id} data-admin-theme={id} className="theme-option">
            <input className="sr-only" type="radio" name="admin-theme" value={id}
              checked={current === id} onChange={() => select(id)} />
            <span className="theme-sample" aria-hidden="true">
              <span className="sample-nav"><i /><i /><i /><i /></span>
              <span className="sample-content">
                <span /><span /><span />
                <svg viewBox="0 0 160 42" preserveAspectRatio="none">
                  <path d="M2 33 Q15 18 28 23 T53 19 T78 15 T103 23 T132 14 T158 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              </span>
            </span>
            <span className="flex items-center justify-between gap-1 px-1 pt-2 text-sm font-semibold">
              {name}
              {current === id && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </span>
            <span className="block px-1 pb-1 text-xs text-muted-foreground">{description}</span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}
