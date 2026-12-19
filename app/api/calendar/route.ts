import { serverGate } from "@/lib/server/gate";
import { userDb } from "@/lib/server/push";
import { calendarToken } from "@/lib/server/calendar";

const headers = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) =>
  Response.json({ error }, { status, headers });

/** Gives the signed-in owner their private calendar feed URL. */
export async function POST(request: Request) {
  const denied = await serverGate(request);
  if (denied) return fail(denied, "로그인한 뒤 시도해 주세요.");
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S{20,4096})$/i)?.[1];
  const db = token ? userDb(token) : null;
  if (!db || !token) return fail(503, "계정 서버에 연결되어 있지 않아요.");
  const { data } = await db.auth.getUser(token);
  if (!data.user) return fail(401, "로그인한 뒤 시도해 주세요.");
  const key = calendarToken(data.user.id);
  if (!key) return fail(503, "서버에 캘린더 키가 아직 설정되지 않았어요.");
  const url = new URL("/api/calendar/" + key + ".ics", request.url);
  url.protocol = "https:";
  return Response.json({ url: url.toString() }, { headers });
}
