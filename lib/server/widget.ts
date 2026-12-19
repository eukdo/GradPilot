import { createHmac, timingSafeEqual } from "node:crypto";
import { ownerIds } from "./push";

/**
 * Widget links carry a token instead of a login: the account id plus an
 * HMAC of it, so the phone widget can read that one account's summary.
 * Changing WIDGET_SECRET (or, without it, SUPABASE_SECRET_KEY) revokes
 * every link.
 */
function secret() {
  return process.env.WIDGET_SECRET || process.env.SUPABASE_SECRET_KEY || null;
}

const sign = (key: string, userId: string) =>
  createHmac("sha256", key).update("widget:" + userId).digest("base64url").slice(0, 32);

/** The widget token for an account, or null when the server has no secret. */
export function widgetToken(userId: string, key = secret()) {
  return key ? userId + "." + sign(key, userId) : null;
}

/** The account id a token belongs to, or null for a bad or foreign token. */
export function widgetUser(
  token: string | null | undefined,
  key = secret(),
  owners = ownerIds(),
) {
  const m = token?.match(/^([0-9a-f-]{36})\.([\w-]{32})$/i);
  if (!m || !key) return null;
  const userId = m[1].toLowerCase();
  const want = Buffer.from(sign(key, userId)),
    got = Buffer.from(m[2]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (owners.length && !owners.includes(userId)) return null;
  return userId;
}
