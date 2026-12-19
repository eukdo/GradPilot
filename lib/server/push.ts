import webpush from "web-push";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { seoulToday, upcoming, type Notice } from "../notices";

export type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
};
export type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_id?: string;
};

/** Days before a deadline when the phone gets a reminder. */
export const STAGES = [7, 3, 1, 0];

/** The public VAPID key the browser subscribes with, or null if unset. */
export function vapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || null;
}

function configured() {
  const pub = process.env.VAPID_PUBLIC_KEY,
    key = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !key) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "https://makhakgi.vercel.app",
    pub,
    key,
  );
  return true;
}

const when = (left: number) => (left === 0 ? "오늘 마감" : `D-${left}`);

/**
 * One notification for today's notice deadlines (D-7, D-3, D-1, D-day), or
 * null when nothing is due at one of those stages.
 */
export function deadlineDigest(
  notices: Notice[],
  today = seoulToday(),
): PushMessage | null {
  const due = upcoming(notices, today, 7).filter((x) => STAGES.includes(x.left));
  if (!due.length) return null;
  const tag = "deadlines-" + today;
  if (due.length === 1) {
    const [x] = due;
    return {
      title: `${when(x.left)} · ${x.notice.publisher || "학교 공지"}`,
      body: x.notice.title,
      url: "/#notices",
      tag,
    };
  }
  return {
    title: `마감 알림 ${due.length}건`,
    body: due
      .slice(0, 4)
      .map((x) => `${when(x.left)} · ${x.notice.title}`)
      .concat(due.length > 4 ? [`외 ${due.length - 4}건`] : [])
      .join("\n"),
    url: "/#notices",
    tag,
  };
}

/**
 * Sends one message to each device. Returns endpoints the push service says
 * are gone (the app was removed or notifications turned off), to delete.
 */
export async function sendPush(targets: PushTarget[], message: PushMessage) {
  if (!configured()) throw Error("Push not configured");
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    targets.map(async (t) => {
      try {
        await webpush.sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          JSON.stringify(message),
          { TTL: 12 * 3600, urgency: "normal" },
        );
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(t.endpoint);
      }
    }),
  );
  return { sent, gone };
}

const options = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

/** Supabase as the signed-in user (row-level security applies). */
export function userDb(token: string): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    ...options,
    global: { headers: { Authorization: "Bearer " + token } },
  });
}

/** Supabase with the server key, for the daily job. */
export function serverDb(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, options);
}

/** UUIDs listed in MAKHAKGI_OWNER; empty means every account. */
export function ownerIds(owners = process.env.MAKHAKGI_OWNER) {
  return (owners ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter((x) => /^[0-9a-f-]{36}$/.test(x));
}
