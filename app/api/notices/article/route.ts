import { boardArticleUrl } from "@/lib/board-article";
import { boardArticle } from "@/server/notices";

/** 전기전자공학부 게시글 본문 (휴대폰용 리더). Only ee.yonsei.ac.kr board posts. */
export async function GET(request: Request) {
  const url = boardArticleUrl(new URL(request.url).searchParams.get("url") ?? "");
  if (!url)
    return Response.json({ error: "지원하지 않는 주소예요." }, { status: 400 });
  try {
    return Response.json(await boardArticle(url), {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return Response.json(
      { error: "공지를 불러오지 못했어요." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
