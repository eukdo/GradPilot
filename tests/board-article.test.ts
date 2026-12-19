import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  boardArticleUrl,
  parseBoardArticle,
  sanitizeBody,
} from "@/lib/board-article";

const BASE =
  "https://ee.yonsei.ac.kr/ee/community/academic_notice.do?mode=view&articleNo=486432";
const page = (f: string) => readFileSync("tests/fixtures/" + f, "utf8");

describe("boardArticleUrl", () => {
  test("accepts department board posts only", () => {
    expect(boardArticleUrl(BASE + "&x=1")).toBe(BASE);
    expect(
      boardArticleUrl("https://ee.yonsei.ac.kr/ee/community/career_notice.do?mode=view&articleNo=12"),
    ).toContain("career_notice.do?mode=view&articleNo=12");
    expect(boardArticleUrl("https://evil.example/ee/community/academic_notice.do?mode=view&articleNo=1")).toBeNull();
    expect(boardArticleUrl("https://ee.yonsei.ac.kr/ee/other.do?mode=view&articleNo=1")).toBeNull();
    expect(boardArticleUrl(BASE.replace("view", "list"))).toBeNull();
    expect(boardArticleUrl("https://www.yonsei.ac.kr/sc/254/subview.do")).toBeNull();
  });
});

describe("parseBoardArticle", () => {
  // Real 2026-12 pages; the HD현대 one is the post that was cut off on iPhone.
  test("drops the fixed 960px widths and keeps text, image and attachment", () => {
    const a = parseBoardArticle(page("ee-article-image.html"), BASE);
    expect(a.title).toBe("2027년 HD현대 Future Builders(장학생) 채용 안내(~12/27)");
    expect(a.date).toBe("2026-12-07");
    expect(a.author).toBe("전기전자공학부");
    expect(a.html).toContain("2026. 12. 2(수) ~ 12. 27(일)");
    expect(a.html).toContain('<img src="data:image/png;base64,');
    expect(a.html).not.toMatch(/style=|960|게시글 내용|<dl|<dd/);
    expect(a.files).toEqual([
      {
        name: "[HD현대] 27년 Future Builders 모집분야_2612.pdf",
        url: "https://ee.yonsei.ac.kr/ee/community/academic_notice.do?mode=download&articleNo=486432&attachNo=223517",
      },
    ]);
  });

  test("reads a plain text post without the page's own style blocks", () => {
    const a = parseBoardArticle(page("ee-article.html"), BASE);
    expect(a.title).toContain("양영재단 신규장학생");
    expect(a.html).toContain("2027. 1. 4.(월)까지");
    expect(a.html).not.toMatch(/HStyle0|<style|<span/);
    expect(a.files[0].name).toBe("장학생 추천서-양영재단.hwp");
  });
});

describe("sanitizeBody", () => {
  test("removes scripts, handlers and unsafe links", () => {
    const out = sanitizeBody(
      '<p onclick="x()">a<script>alert(1)</script><img src=x onerror=alert(1)>' +
        '<a href="javascript:alert(1)">j</a><a href="/f?a=1">r</a>' +
        '<svg onload=alert(1)><circle/></svg><iframe src="https://x"></iframe> 1 < 2</p>',
      BASE,
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript|svg|iframe/);
    expect(out).toContain('<a href="https://ee.yonsei.ac.kr/f?a=1" target="_blank" rel="noreferrer">r</a>');
    expect(out).toContain('<img src="https://ee.yonsei.ac.kr/ee/community/x"');
    expect(out).toContain("1 &lt; 2");
  });
});
