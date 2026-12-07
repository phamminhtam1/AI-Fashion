export function resolveCorsOrigin(
  origin: string | undefined,
  isProd: boolean,
  allowedOrigins: string[],
): string | undefined {
  if (!origin) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return undefined;
  }

  if (allowedOrigins.includes(parsed.origin)) {
    return parsed.origin;
  }

  if (!isProd && parsed.protocol === "http:") {
    const host = parsed.hostname;
    if (host === "localhost" || host === "127.0.0.1" || /^192\.168\.56\.\d{1,3}$/.test(host)) {
      return parsed.origin;
    }
  }

  return undefined;
}
