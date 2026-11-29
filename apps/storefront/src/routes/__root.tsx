import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useLocation,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";

import { StoreProvider } from "@/lib/store";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { BackToTop } from "@/components/site/BackToTop";
import { Toaster } from "@/components/ui/sonner";
import { hydrateCatalog } from "@/lib/products";
import ElaneLoader from "@/components/common/ElaneLoader";

const ElaneDiscountPopup = lazy(() =>
  import("@/components/site/ElaneDiscountPopup").then((m) => ({ default: m.ElaneDiscountPopup })),
);
const RewardsPanel = lazy(() =>
  import("@/components/site/RewardsPanel").then((m) => ({ default: m.RewardsPanel })),
);
const FloatingInstagram = lazy(() =>
  import("@/components/site/FloatingInstagram").then((m) => ({ default: m.FloatingInstagram })),
);
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl text-foreground">404</h1>
        <h2 className="mt-4 text-xl text-foreground">Trang không tồn tại</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Trang bạn tìm kiếm không tồn tại hoặc đã được di chuyển.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center bg-primary px-6 py-3 text-xs uppercase tracking-widest text-primary-foreground"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    try {
      const { ensureCategories, getNavItems, allCategoriesList } = await import("@/lib/products");
      await ensureCategories(true);
      return {
        navItems: getNavItems(),
        products: [],
        categories: allCategoriesList().map((c) => ({ ...c })),
      };
    } catch (e) {
      console.error("Failed to load catalog in root loader:", e);
      return { navItems: [], products: [], categories: [] };
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "ÉLANE — Thời trang nữ cao cấp" },
      { name: "description", content: "ÉLANE — thời trang nữ tinh tế, hiện đại và nữ tính." },
      { name: "author", content: "ÉLANE" },
      { property: "og:title", content: "ÉLANE — Thời trang nữ cao cấp" },
      { property: "og:description", content: "ÉLANE — thời trang nữ tinh tế, hiện đại và nữ tính." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const [discountOpen, setDiscountOpen] = useState(false);
  const location = useLocation();
  const isCheckout = location.pathname.startsWith("/thanh-toan");
  const { queryClient } = Route.useRouteContext();
  const loaderData = Route.useLoaderData();
  const navItems = loaderData?.navItems ?? [];
  const rootProducts = loaderData?.products ?? [];
  const rootCategories = loaderData?.categories ?? [];

  // Synchronously hydrate catalog into in-memory cache as soon as RootComponent mounts
  if (rootProducts.length || rootCategories.length) {
    hydrateCatalog(rootProducts, rootCategories);
  }

  useEffect(() => {
    if (rootProducts.length || rootCategories.length) {
      hydrateCatalog(rootProducts, rootCategories);
    }
  }, [rootProducts, rootCategories]);

  return (
    <QueryClientProvider client={queryClient}>
      <ElaneLoader />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <StoreProvider>
        <Header navItems={navItems} onOpenDiscount={() => setDiscountOpen(true)} />
        <main className="min-h-[60vh]"><Outlet /></main>
        <Footer />
        <BackToTop />
        {!isCheckout && (
          <Suspense fallback={null}>
            <FloatingInstagram />
            <ElaneDiscountPopup isOpen={discountOpen} setIsOpen={setDiscountOpen} />
            <RewardsPanel />
          </Suspense>
        )}
        <Toaster position="bottom-center" />
      </StoreProvider>
    </QueryClientProvider>
  );
}
