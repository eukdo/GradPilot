import { yonseiNotices } from "@/server/notices";
import { briefing, briefingMessage } from "@/lib/briefing";
import { normalize } from "@/lib/cloudData";
import type { Data } from "@/lib/types";
import {
  ownerIds,
  sendPush,
  serverDb,
  type PushTarget,
} from "@/lib/server/push";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };

/**
 * Vercel Cron, Monday 08:00 Korea time (vercel.json, Sunday 23:00 UTC): one
 * 주간 브리핑 per account with this week's classes, deadlines and new notices.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret)
    return Response.json({ error: "unauthorized" }, { status: 401, headers });
  const db = serverDb();
  if (!db) return Response.json({ error: "no database" }, { status: 503, headers });
  let query = db.from("push_subscriptions").select("endpoint,p256dh,auth,user_id");
  const owners = ownerIds();
  if (owners.length) query = query.in("user_id", owners);
  const { data, error } = await query;
  if (error) return Response.json({ error: "read failed" }, { status: 503, headers });
  const targets = (data ?? []) as PushTarget[];
  if (!targets.length) return Response.json({ sent: 0, reason: "no devices" }, { headers });
  const notices = await yonseiNotices()
    .then((x) => x.notices)
    .catch(() => []);
  const users = [...new Set(targets.map((t) => t.user_id!))];
  const { data: rows } = await db
    .from("workspaces")
    .select("user_id,payload")
    .in("user_id", users);
  const saved = new Map<string, Data>();
  for (const row of rows ?? [])
    try {
      saved.set(row.user_id, normalize(row.payload));
    } catch {}
  let sent = 0;
  const gone: string[] = [];
  for (const user of users) {
    const message = briefingMessage(briefing(saved.get(user) ?? null, notices));
    const result = await sendPush(
      targets.filter((t) => t.user_id === user),
      message,
    );
    sent += result.sent;
    gone.push(...result.gone);
  }
  if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);
  return Response.json({ sent, gone }, { headers });
}
