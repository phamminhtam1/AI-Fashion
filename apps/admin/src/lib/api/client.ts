import { adminErrorMessage } from "@/lib/admin-language";

export const API_URL = import.meta.env["VITE_API_URL"] ?? "http://localhost:3001";
export const STOREFRONT_URL = (
  import.meta.env["VITE_STOREFRONT_URL"] ?? "http://localhost:8090"
).replace(/\/$/, "");

const ADMIN_GET_CACHE_TTL_MS = 2 * 60 * 1000;
const adminGetCache = new Map<string, { expiresAt: number; promise: Promise<unknown> }>();

/** Clear cached admin reads after a write or an authentication change. */
export function clearAdminApiCache() {
  adminGetCache.clear();
}

export async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const isCacheableRead =
    method === "GET" && path.startsWith("/admin/") && path !== "/admin/notifications";

  if (isCacheableRead) {
    const cached = adminGetCache.get(path);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promise as Promise<T>;
    }
    if (cached) adminGetCache.delete(path);
  }

  const request = (async () => {
    const res = await fetch(`${API_URL}/api/v1${path}`, {
      credentials: "include",
      ...(path === "/admin/notifications" ? { cache: "no-store" as const } : {}),
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(adminErrorMessage((data as { message?: string }).message, res.status));
    if (method !== "GET") clearAdminApiCache();
    return data as T;
  })();

  if (isCacheableRead) {
    adminGetCache.set(path, {
      expiresAt: Date.now() + ADMIN_GET_CACHE_TTL_MS,
      promise: request,
    });
    request.catch(() => {
      if (adminGetCache.get(path)?.promise === request) adminGetCache.delete(path);
    });
  }

  return request;
}
