// Pure pass (이용권) rules shared by the billing Edge Function (Deno) and the
// web client. No runtime-specific imports.

export type Tier = "free" | "pro";
/**
 * semester and lifetime are one-time passes; pro is a legacy monthly plan;
 * trial is the 7-day pass for reviewing recent courses.
 */
export type Plan = "pro" | "semester" | "lifetime" | "trial";
export type SubscriptionStatus = "active" | "past_due" | "canceled";
export type Subscription = {
  plan: Plan;
  status: SubscriptionStatus;
  /** null for the lifetime pass. */
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};

/** One-time passes. Prices include VAT; change them here and in lib/legal.ts. */
export const passes = {
  semester: { name: "학기 이용권", price: 3900, months: 6 },
  lifetime: { name: "평생 이용권", price: 14900, months: null },
} as const;
export type Pass = keyof typeof passes;
export const isPass = (v: unknown): v is Pass =>
  v === "semester" || v === "lifetime";

export const graceDays = 3;
const day = 86_400_000;

/** Mirrors public.has_pro() in the migrations. */
export function tierOf(
  sub: Subscription | null | undefined,
  now = new Date(),
): Tier {
  if (!sub || sub.status === "canceled") return "free";
  if (sub.plan === "lifetime") return "pro";
  const end = Date.parse(sub.current_period_end ?? "");
  if (!Number.isFinite(end)) return "free";
  const limit = end + (sub.status === "past_due" ? graceDays * day : 0);
  return now.getTime() < limit ? "pro" : "free";
}

/** Same day n months later, clamped to the month's last day (Aug 31 → Feb 28). */
export function addMonths(from: Date, months: number): Date {
  const next = new Date(from);
  const date = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(date, last));
  return next;
}

/**
 * Where a newly bought pass ends: null for lifetime. A semester pass bought
 * while Pro is still running starts when the current period ends.
 */
export function passEnd(
  pass: Pass,
  current: Subscription | null | undefined,
  now = new Date(),
): Date | null {
  const months = passes[pass].months;
  if (months === null) return null;
  const end = Date.parse(current?.current_period_end ?? "");
  const running =
    current?.status === "active" && Number.isFinite(end) && end > now.getTime();
  return addMonths(running ? new Date(end) : now, months);
}

/** Toss orderId: letters, digits and -_= , unique per checkout. */
export function orderId(pass: Pass, random: string) {
  return `${pass}-${random.replace(/[^A-Za-z0-9]/g, "")}`;
}

// Toss card issuer codes (card.issuerCode) to display names.
const issuers: Record<string, string> = {
  "3K": "기업BC",
  "46": "광주",
  "71": "롯데",
  "30": "KDB산업",
  "31": "BC",
  "51": "삼성",
  "38": "새마을금고",
  "41": "신한",
  "62": "신협",
  "36": "씨티",
  "33": "우리",
  W1: "우리",
  "37": "우체국",
  "39": "저축은행",
  "35": "전북",
  "42": "제주",
  "15": "카카오뱅크",
  "3A": "케이뱅크",
  "24": "토스뱅크",
  "21": "하나",
  "61": "현대",
  "11": "KB국민",
  "91": "NH농협",
  "34": "수협",
};

/** "신한카드 ••••123*" from a Toss card object; the full number is never stored. */
export function cardLabel(
  card: { issuerCode?: string; number?: string } | undefined,
) {
  const name = card?.issuerCode ? issuers[card.issuerCode] : undefined;
  const tail = card?.number?.replace(/[^0-9*]/g, "").slice(-4);
  const masked = tail ? "••••" + tail : "";
  return [name ? name + "카드" : "카드", masked].join(" ").trim();
}
