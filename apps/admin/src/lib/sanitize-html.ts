const BLOCKED_TAGS_WITH_BODY = /<(script|style|iframe|object|embed|svg|math|form|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi;
const BLOCKED_SELF_OR_OPEN_TAGS = /<\/?(script|style|iframe|object|embed|svg|math|form|input|textarea|button|base|meta|link)\b[^>]*\/?>/gi;
const EVENT_HANDLER_ATTRS = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_PROTOCOLS = /(\b(?:href|src|action|formaction)\s*=\s*["']?\s*)(?:javascript|vbscript|data):/gi;

export function sanitizeHtml(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(BLOCKED_TAGS_WITH_BODY, "")
    .replace(BLOCKED_SELF_OR_OPEN_TAGS, "")
    .replace(EVENT_HANDLER_ATTRS, "")
    .replace(DANGEROUS_PROTOCOLS, "$1#");
}
