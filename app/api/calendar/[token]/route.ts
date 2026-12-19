import { buildCalendar, deadlineEvents, timetableEvents } from "@/lib/calendar";
import { readCalendarToken } from "@/lib/server/calendar";
import { ownerIds, serverDb } from "@/lib/server/push";
import { yonseiNotices } from "@/server/notices";
import type { Data } from "@/lib/types";

export const maxDuration = 20;

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * The private .ics feed: this semester's classes (weekly) and notice
 * deadlines (all-day). Google Calendar refetches it every several hours.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const userId = readCalendarToken(token);
  if (!userId) return notFound();
  const owners = ownerIds();
  if (owners.length && !owners.includes(userId.toLowerCase())) return notFound();
  const db = serverDb();
  if (!db) return new Response("Unavailable", { status: 503 });
  const { data, error } = await db
    .from("workspaces")
    .select("payload")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return new Response("Unavailable", { status: 503 });
  const now = new Date();
  let events = [] as ReturnType<typeof timetableEvents>;
  try {
    if (data?.payload) events = timetableEvents(data.payload as Data, now);
  } catch {}
  try {
    events = events.concat(deadlineEvents((await yonseiNotices()).notices));
  } catch {
    // An error keeps the calendar app's last copy, deadlines included.
    return new Response("Notices unavailable", { status: 503 });
  }
  return new Response(buildCalendar(events, now), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="makhakgi.ics"',
      "Cache-Control": "private, max-age=1800",
      "X-Robots-Tag": "noindex",
    },
  });
}
