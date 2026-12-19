import { normalize } from "@/lib/cloudData";
import { serverDb, userDb } from "@/lib/server/push";
import { widgetToken, widgetUser } from "@/lib/server/widget";
import { widgetSummary } from "@/lib/widget";
import { yonseiNotices } from "@/server/notices";
import type { Data } from "@/lib/types";

export const maxDuration = 20;
const headers = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) =>
  Response.json({ error }, { status, headers });

/**
 * The phone widget's data: next class and nearest deadlines for the account
 * named by the token in ?t=. Read with the server key, since the widget has
 * no login of its own.
 */
export async function GET(request: Request) {
  const userId = widgetUser(new URL(request.url).searchParams.get("t"));
  if (!userId) return fail(401, "위젯 주소가 올바르지 않아요. 앱에서 다시 복사해 주세요.");
  const db = serverDb();
  if (!db) return fail(503, "서버에 계정 키가 설정되지 않았어요.");
  const [row, feed] = await Promise.all([
    db.from("workspaces").select("payload").eq("user_id", userId).maybeSingle(),
    yonseiNotices().catch(() => null),
  ]);
  if (row.error) return fail(503, "시간표를 읽지 못했어요.");
  let data: Data | null = null;
  try {
    data = row.data ? normalize(row.data.payload) : null;
  } catch {}
  return Response.json(
    { ...widgetSummary(data, feed?.notices ?? []), noticesOk: !!feed },
    { headers },
  );
}

/** Gives the signed-in caller their widget token. */
export async function POST(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S{20,4096})$/i)?.[1];
  const db = token ? userDb(token) : null;
  if (!db) return fail(401, "로그인한 뒤 시도해 주세요.");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return fail(401, "로그인한 뒤 시도해 주세요.");
  const widget = widgetToken(data.user.id);
  if (!widget) return fail(503, "서버에 위젯 키가 설정되지 않았어요.");
  if (!widgetUser(widget)) return fail(403, "이 계정은 위젯을 쓸 수 없어요.");
  return Response.json({ token: widget }, { headers });
}
