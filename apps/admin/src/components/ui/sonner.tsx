import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      containerAriaLabel="Thông báo"
      style={{ fontFamily: "var(--font-sans)", fontSize: "var(--text-sm)" }}
      toastOptions={{
        closeButtonAriaLabel: "Đóng thông báo",
        style: { fontFamily: "var(--font-sans)", fontSize: "var(--text-sm)" },
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-2xl group-[.toaster]:bg-white/96 group-[.toaster]:backdrop-blur-2xl group-[.toaster]:text-[#1d1d1f] group-[.toaster]:border-black/[0.07] group-[.toaster]:shadow-[0_12px_36px_-10px_rgba(15,23,42,0.2)]",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
