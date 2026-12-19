// 전기전자공학부 홈페이지(ee.yonsei.ac.kr) 게시판. RSS가 없어서 목록 HTML에서
// 글 링크(mode=view&articleNo=)와 그 뒤의 첫 날짜만 읽는다. 표 구조가 바뀌어도
// 링크와 날짜만 남아 있으면 계속 읽힌다.
import { TOPICS, withDates, type Notice } from "./notices";

export const EE_ORIGIN = "https://ee.yonsei.ac.kr";
export const EE_BOARDS = [
  {
    id: "ee-academic",
    label: "학부 학사공지",
    path: "/ee/community/academic_notice.do",
  },
  {
    id: "ee-career",
    label: "학부 채용정보",
    path: "/ee/community/career_notice.do",
  },
] as const;
export type BoardId = "yonsei" | (typeof EE_BOARDS)[number]["id"];
export const boardUrl = (path: string) =>
  EE_ORIGIN + path + "?mode=list&articleLimit=30&article.offset=0";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n))
    .replace(/\s+/g, " ")
    .trim();
const DATE = /(20)?(\d\d)[.-](\d\d)[.-](\d\d)/;

/** Posts on one board list page, newest first, pinned duplicates dropped. */
export function parseBoardList(
  html: string,
  board: (typeof EE_BOARDS)[number],
): Notice[] {
  const anchors = [
    ...html.matchAll(
      /<a\b[^>]*href="([^"]*mode=view(?:&amp;|&)articleNo=(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    ),
  ];
  const seen = new Set<string>();
  const out: Notice[] = [];
  anchors.forEach((m, i) => {
    const id = m[2];
    if (seen.has(id)) return;
    const title = text(m[3])
      .replace(/\s*(신규게시글|새글|NEW|첨부파일)$/i, "")
      .trim();
    if (!title) return;
    const end = anchors[i + 1]?.index ?? html.length;
    const tail = text(html.slice(m.index! + m[0].length, end));
    const d = DATE.exec(tail);
    if (!d) return;
    seen.add(id);
    const published = "20" + d[2] + "-" + d[3] + "-" + d[4] + " 00:00";
    const topics = TOPICS.filter(([, re]) => re.test(title)).map(([t]) => t);
    if (board.id === "ee-career" && !topics.includes("취업·창업"))
      topics.push("취업·창업");
    out.push(
      withDates({
        id: board.id + "-" + id,
        title,
        url: EE_ORIGIN + board.path + "?mode=view&articleNo=" + id,
        published,
        publisher: "전기전자공학부",
        excerpt: "",
        topics,
        board: board.id,
      }),
    );
  });
  return out;
}
