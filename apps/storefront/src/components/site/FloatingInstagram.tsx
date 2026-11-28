import { useLocation } from "@tanstack/react-router";

export function FloatingInstagram() {
  const { pathname } = useLocation();

  if (pathname.startsWith("/thanh-toan")) return null;

  return (
    <aside
      aria-label="Liên kết mạng xã hội"
      className="fixed right-0 top-1/2 -translate-y-1/2 z-40 pointer-events-auto"
    >
      <a
        href="https://instagram.com/elane.fashion"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Theo dõi Élane trên Instagram"
        className="instagram-tab-enter group flex items-center bg-white/95 backdrop-blur-xs pl-2 pr-1.5 py-1.5 sm:pl-2.5 sm:pr-2 sm:py-2 rounded-l-[14px] border-y border-l border-stone-100/90 shadow-[-4px_4px_16px_rgba(0,0,0,0.09),0_0_0_1px_rgba(255,255,255,0.9)_inset] transition-all duration-300 ease-out hover:-translate-x-1 hover:bg-white hover:shadow-[-6px_6px_20px_rgba(0,0,0,0.14),0_0_12px_rgba(255,255,255,0.8)] cursor-pointer select-none"
      >
        <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-[120px] group-hover:opacity-100 group-hover:mr-2 transition-all duration-300 ease-out text-[12px] font-semibold text-stone-700 tracking-tight">
          @elane.fashion
        </span>

        <div
          className="relative size-7.5 sm:size-8 rounded-full flex items-center justify-center shadow-[0_2px_8px_rgba(225,48,108,0.45)] overflow-hidden shrink-0 transition-transform duration-300 group-hover:scale-105"
          style={{
            background:
              "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)",
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4 sm:size-4.5 text-white drop-shadow-xs"
            aria-hidden="true"
          >
            <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" strokeWidth="2.5" />
          </svg>
        </div>
      </a>
    </aside>
  );
}
