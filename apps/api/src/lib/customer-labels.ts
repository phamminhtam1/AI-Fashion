export type CustomerSegment = "white" | "silver" | "golden" | "platinum" | "black";

export const CUSTOMER_SEGMENTS: CustomerSegment[] = [
  "white",
  "silver",
  "golden",
  "platinum",
  "black",
];

export const SPEND_SILVER_MIN = 2_000_000;
export const SPEND_GOLDEN_MIN = 27_500_000;
export const SPEND_PLATINUM_MIN = 79_900_000;
export const SPEND_BLACK_MIN = 211_900_000;

export const POINTS_SILVER_MIN = 1_000;
export const POINTS_GOLDEN_MIN = 13_750;
export const POINTS_PLATINUM_MIN = 39_950;
export const POINTS_BLACK_MIN = 105_950;

const SEGMENT_VI: Record<CustomerSegment, string> = {
  white: "WHITE",
  silver: "SILVER",
  golden: "GOLDEN",
  platinum: "PLATINUM",
  black: "BLACK",
};

export function normalizeSegment(seg: string | null | undefined): CustomerSegment {
  const s = (seg || "").trim().toLowerCase();
  if (s === "black") return "black";
  if (s === "platinum") return "platinum";
  if (s === "golden" || s === "gold" || s === "vip") return "golden";
  if (s === "silver" || s === "loyal") return "silver";
  return "white";
}

export function segmentFromTierPoints(tierPoints: number): CustomerSegment {
  const p = Number(tierPoints) || 0;
  if (p >= POINTS_BLACK_MIN) return "black";
  if (p >= POINTS_PLATINUM_MIN) return "platinum";
  if (p >= POINTS_GOLDEN_MIN) return "golden";
  if (p >= POINTS_SILVER_MIN) return "silver";
  return "white";
}

export function segmentFromSpend(totalSpentVnd: number): CustomerSegment {
  const n = Number(totalSpentVnd) || 0;
  if (n >= SPEND_BLACK_MIN) return "black";
  if (n >= SPEND_PLATINUM_MIN) return "platinum";
  if (n >= SPEND_GOLDEN_MIN) return "golden";
  if (n >= SPEND_SILVER_MIN) return "silver";
  return "white";
}

export function segmentLabelVi(seg: string): string {
  const key = normalizeSegment(seg);
  return SEGMENT_VI[key] ?? key.toUpperCase();
}

export function statusLabelVi(status: string): string {
  if (status === "active") return "Đang hoạt động";
  if (status === "blocked") return "Đã khóa";
  return status;
}

export function normalizeCountSeries(
  rows: Array<{ key: string; count: number }>,
  keys: string[],
): Array<{ key: string; count: number }> {
  const map = new Map(rows.map((r) => [r.key, r.count]));
  return keys.map((key) => ({ key, count: map.get(key) ?? 0 }));
}
