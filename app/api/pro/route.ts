import { ZodError } from "zod";
import { proGate } from "@/lib/server/gate";
import { runPro } from "@/lib/server/pro";

export const maxDuration = 30;

const limit = 4_000_000;
const messages: Record<number, string> = {
  401: "다시 로그인한 뒤 시도해 주세요.",
  402: "Pro 이용권이 필요한 기능이에요.",
  503: "이용권을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
};
const fail = (status: number, error = messages[status]) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );

export async function POST(request: Request) {
  const denied = await proGate(request);
  if (denied) return fail(denied);
  if (Number(request.headers.get("content-length") || 0) > limit)
    return fail(413, "기록이 너무 커서 처리할 수 없어요.");
  const text = await request.text();
  if (text.length > limit)
    return fail(413, "기록이 너무 커서 처리할 수 없어요.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "요청을 읽을 수 없어요.");
  }
  try {
    const out = await runPro(body);
    if ("pdf" in out)
      return new Response(new Uint8Array(out.pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "no-store",
        },
      });
    return Response.json(out.json, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ZodError)
      return fail(400, "기록 형식을 확인할 수 없어요.");
    // Planner errors are written for members (Korean); hide anything else.
    const message = error instanceof Error ? error.message : "";
    return fail(
      422,
      /[가-힣]/.test(message) ? message : "요청을 처리하지 못했어요.",
    );
  }
}
