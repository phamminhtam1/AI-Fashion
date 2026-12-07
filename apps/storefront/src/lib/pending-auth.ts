export type PendingAuthAction =
  | {
      type: "add_to_cart";
      returnTo: string;
      productId: string;
      variantId: string;
      qty: number;
      createdAt: number;
    }
  | {
      type: "buy_now";
      returnTo: string;
      productId: string;
      variantId: string;
      qty: number;
      createdAt: number;
    }
  | {
      type: "toggle_wishlist";
      returnTo: string;
      productId: string;
      createdAt: number;
    }
  | {
      type: "open_tryon";
      returnTo: string;
      productId: string;
      size?: string | null;
      colorwayId?: string;
      createdAt: number;
    }
  | {
      type: "open_rewards_review";
      returnTo: string;
      createdAt: number;
    }
  | {
      type: "open_rewards_redeem";
      returnTo: string;
      createdAt: number;
    };

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
export type PendingAuthActionInput = DistributiveOmit<PendingAuthAction, "createdAt">;

const STORAGE_KEY = "elane_pending_auth_action";
const MAX_AGE_MS = 15 * 60 * 1000;
const AUTH_PATHS = ["/dang-nhap", "/dang-ky", "/quen-mat-khau"] as const;

export function isAuthRoute(pathname: string): boolean {
  return AUTH_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function sanitizeReturnUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
  const pathOnly = trimmed.split(/[?#]/)[0] ?? "";
  if (isAuthRoute(pathOnly)) return undefined;
  return trimmed;
}

export function getCurrentReturnUrl(): string {
  if (typeof window === "undefined") return "/";
  const candidate = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  return sanitizeReturnUrl(candidate) ?? "/";
}

export function savePendingAuthAction(action: PendingAuthActionInput): void {
  if (typeof window === "undefined") return;
  try {
    const record: PendingAuthAction = {
      ...action,
      createdAt: Date.now(),
    } as PendingAuthAction;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {}
}

export function clearPendingAuthAction(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function consumePendingAuthAction<T extends PendingAuthAction["type"]>(
  allowedTypes?: readonly T[],
): Extract<PendingAuthAction, { type: T }> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingAuthAction>;
    if (
      !parsed ||
      typeof parsed.type !== "string" ||
      typeof parsed.createdAt !== "number" ||
      Date.now() - parsed.createdAt > MAX_AGE_MS
    ) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (allowedTypes && !allowedTypes.includes(parsed.type as T)) {
      return null;
    }
    sessionStorage.removeItem(STORAGE_KEY);
    return parsed as Extract<PendingAuthAction, { type: T }>;
  } catch {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
    return null;
  }
}
