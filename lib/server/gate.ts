import { createClient } from "@supabase/supabase-js";
import { loginRequired } from "../access";

/**
 * Decides whether a request may use the server features. Returns null when
 * it may, otherwise the HTTP status to answer with.
 *
 * Every feature is free. When accounts exist (Supabase configured) the
 * caller must send a valid Supabase access token, so the server is not an
 * open endpoint; without accounts everything stays open.
 */
export async function serverGate(
  request: Request,
  enforce = loginRequired,
  check = signedIn,
): Promise<number | null> {
  if (!enforce) return null;
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S{20,4096})$/i)?.[1];
  if (!token) return 401;
  const ok = await check(token);
  if (ok === undefined) return 503;
  return ok ? null : 401;
}

/** true for a valid user token, false for a bad one, undefined if unreachable. */
async function signedIn(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return undefined;
  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  try {
    const { data, error } = await db.auth.getUser(token);
    if (error)
      return error.status && error.status >= 500 ? undefined : false;
    return !!data.user;
  } catch {
    return undefined;
  }
}
