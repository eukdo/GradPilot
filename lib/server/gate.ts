import { createClient } from "@supabase/supabase-js";
import { billingEnabled } from "../access";

/**
 * Decides whether a request may use Pro computations. Returns null when it
 * may, otherwise the HTTP status to answer with.
 *
 * Billing off (preview, local, guest-only builds): everything stays open.
 * Billing on: the caller must send a Supabase access token, and
 * public.has_pro() must say true for that user. The function runs as the
 * user (RLS), so no server secret is needed and the client cannot pick
 * whose entitlement is checked.
 */
export async function proGate(
  request: Request,
  enforce = billingEnabled,
  check = hasPro,
): Promise<number | null> {
  if (!enforce) return null;
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S{20,4096})$/i)?.[1];
  if (!token) return 401;
  const allowed = await check(token);
  if (allowed === undefined) return 503;
  if (allowed === null) return 401;
  return allowed ? null : 402;
}

/** true or false from has_pro(); null for a bad token; undefined if unreachable. */
async function hasPro(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return undefined;
  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  try {
    const { data, error } = await db.rpc("has_pro");
    if (error)
      return /JWT|401|403|permission/i.test(error.message + error.code)
        ? null
        : undefined;
    return data === true;
  } catch {
    return undefined;
  }
}
