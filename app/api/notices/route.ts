import { yonseiNotices } from "@/server/notices";

export async function GET() {
  try {
    return Response.json(await yonseiNotices(), {
      headers: {
        "Cache-Control": "public, s-maxage=1200, stale-while-revalidate=3600",
      },
    });
  } catch {
    return Response.json(
      { error: "학교 공지를 불러오지 못했어요. 잠시 후 다시 시도해 주세요." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
