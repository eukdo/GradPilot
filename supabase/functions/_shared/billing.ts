// Pure subscription rules shared by the billing Edge Function (Deno) and the
// web client. No runtime-specific imports.

export type Tier = "free" | "pro";
export type SubscriptionStatus = "active" | "past_due" | "canceled";
export type Subscription = {
  status: SubscriptionStatus;
  current_period_end: string;
  cancel_at_period_end: boolean;
};

export const graceDays = 3;
const day = 86_400_000;

/** Mirrors public.has_pro() in the subscriptions migration. */
export function tierOf(
  sub: Subscription | null | undefined,
  now = new Date(),
): Tier {
  if (!sub || sub.status === "canceled") return "free";
  const end = Date.parse(sub.current_period_end);
  if (!Number.isFinite(end)) return "free";
  const limit = end + (sub.status === "past_due" ? graceDays * day : 0);
  return now.getTime() < limit ? "pro" : "free";
}

/** Same day next month, clamped to the month's last day (Jan 31 → Feb 28). */
export function addMonth(from: Date): Date {
  const next = new Date(from);
  const date = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const last = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(date, last));
  return next;
}

export type Renewal = "charge" | "expire" | "skip";

/** What the daily renewal job does with one subscription. */
export function renewal(sub: Subscription, now = new Date()): Renewal {
  if (sub.status === "canceled") return "skip";
  const end = Date.parse(sub.current_period_end);
  if (sub.cancel_at_period_end) return now.getTime() >= end ? "expire" : "skip";
  if (now.getTime() >= end + graceDays * day) return "expire";
  // Charge from one day before the period ends so a card failure still
  // leaves the grace period for retries.
  return now.getTime() >= end - day ? "charge" : "skip";
}

/** Toss orderId: 6–64 chars of [A-Za-z0-9_=.-], unique per attempt. */
export function orderId(userId: string, periodEnd: Date, attempt: number) {
  const stamp = periodEnd.toISOString().slice(0, 10).replaceAll("-", "");
  return `pro-${userId}-${stamp}-${attempt}`;
}

export function price(raw: string | undefined) {
  const amount = Number(raw);
  return Number.isInteger(amount) && amount >= 100 ? amount : null;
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
