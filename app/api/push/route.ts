import { serverGate } from "@/lib/server/gate";
import { yonseiNotices } from "@/server/notices";
import {
  deadlineDigest,
  sendPush,
  userDb,
  vapidPublicKey,
  type PushTarget,
} from "@/lib/server/push";
import { briefing, briefingMessage } from "@/lib/briefing";
import { normalize } from "@/lib/cloudData";

const headers = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) =>
  Response.json({ error }, { status, headers });

/** The key the browser subscribes with. */
export function GET() {
  const publicKey = vapidPublicKey();
  if (!publicKey)
    return fail(503, "서버에 알림 키가 아직 설정되지 않았어요.");
  return Response.json({ publicKey }, { headers });
}

/**
 * Sends a test notification (with today's deadlines) to the caller's devices.
 * With `{ "kind": "weekly" }`, sends this week's 주간 브리핑 instead.
 */
export async function POST(request: Request) {
  const denied = await serverGate(request);
  if (denied) return fail(denied, "로그인한 뒤 시도해 주세요.");
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S{20,4096})$/i)?.[1];
  const db = token ? userDb(token) : null;
  if (!db) return fail(503, "계정 서버에 연결되어 있지 않아요.");
  const { data, error } = await db
    .from("push_subscriptions")
    .select("endpoint,p256dh,auth");
  if (error) return fail(503, "알림 기기 목록을 읽지 못했어요.");
  const targets = (data ?? []) as PushTarget[];
  if (!targets.length) return fail(404, "알림을 켠 기기가 없어요.");
  const kind = await request
    .json()
    .then((x) => x?.kind)
    .catch(() => null);
  if (kind === "weekly") {
    const notices = await yonseiNotices()
      .then((x) => x.notices)
      .catch(() => []);
    const { data: row } = await db.from("workspaces").select("payload").maybeSingle();
    let saved = null;
    try {
      saved = row ? normalize(row.payload) : null;
    } catch {}
    try {
      const result = await sendPush(targets, briefingMessage(briefing(saved, notices)));
      if (result.gone.length)
        await db.from("push_subscriptions").delete().in("endpoint", result.gone);
      return Response.json(result, { headers });
    } catch {
      return fail(503, "서버에 알림 키가 아직 설정되지 않았어요.");
    }
  }
  let digest = null;
  try {
    digest = deadlineDigest((await yonseiNotices()).notices);
  } catch {}
  try {
    const result = await sendPush(targets, {
      title: "막학기 알림이 켜졌어요",
      body: digest
        ? "오늘 받을 알림: " + digest.title
        : "공지 마감이 7일·3일·1일 남았을 때와 당일 아침 9시쯤 알려 드려요.",
      url: "/#notices",
      tag: "test",
    });
    if (result.gone.length)
      await db.from("push_subscriptions").delete().in("endpoint", result.gone);
    return Response.json(result, { headers });
  } catch {
    return fail(503, "서버에 알림 키가 아직 설정되지 않았어요.");
  }
}
