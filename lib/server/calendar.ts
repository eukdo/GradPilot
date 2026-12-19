import { createHmac, timingSafeEqual } from "node:crypto";

// The calendar link carries the account id and a signature, so Google or the
// iPhone can fetch the feed without logging in, and nobody can forge another
// account's link. Changing CALENDAR_SECRET turns every old link off.

const secret = () =>
  process.env.CALENDAR_SECRET || process.env.SUPABASE_SECRET_KEY || "";

const sign = (userId: string, key: string) =>
  createHmac("sha256", "makhakgi-calendar:" + key)
    .update(userId)
    .digest("base64url")
    .slice(0, 32);

/** The secret part of the feed URL, or null when the server has no key. */
export function calendarToken(userId: string, key = secret()) {
  if (!key) return null;
  return Buffer.from(userId).toString("base64url") + "." + sign(userId, key);
}

/** The account id a token was made for, or null if it is not genuine. */
export function readCalendarToken(token: string, key = secret()) {
  const m = token.replace(/\.ics$/, "").match(/^([\w-]{1,80})\.([\w-]{32})$/);
  if (!m || !key) return null;
  const userId = Buffer.from(m[1], "base64url").toString();
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const want = Buffer.from(sign(userId, key)),
    got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got) ? userId : null;
}
