import { yonseiNotices } from "@/server/notices";
import {
  deadlineDigest,
  ownerIds,
  sendPush,
  serverDb,
  type PushTarget,
} from "@/lib/server/push";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };

/**
 * Vercel Cron, every morning (vercel.json): pushes today's notice deadlines
 * to the owner's devices. Vercel sends CRON_SECRET as a bearer token.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret)
    return Response.json({ error: "unauthorized" }, { status: 401, headers });
  const db = serverDb();
  if (!db) return Response.json({ error: "no database" }, { status: 503, headers });
  const digest = deadlineDigest((await yonseiNotices()).notices);
  if (!digest) return Response.json({ sent: 0, reason: "nothing due" }, { headers });
  let query = db.from("push_subscriptions").select("endpoint,p256dh,auth,user_id");
  const owners = ownerIds();
  if (owners.length) query = query.in("user_id", owners);
  const { data, error } = await query;
  if (error) return Response.json({ error: "read failed" }, { status: 503, headers });
  const result = await sendPush((data ?? []) as PushTarget[], digest);
  if (result.gone.length)
    await db.from("push_subscriptions").delete().in("endpoint", result.gone);
  return Response.json({ ...result, title: digest.title }, { headers });
}
