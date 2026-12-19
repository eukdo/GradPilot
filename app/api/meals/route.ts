import { weeklyMenu } from "@/server/meals";

export async function GET() {
  try {
    return Response.json(await weeklyMenu(), {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600",
      },
    });
  } catch {
    return Response.json(
      { error: "식단을 불러오지 못했어요. 잠시 후 다시 시도해 주세요." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
