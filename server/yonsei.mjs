import ExcelJS from "exceljs";
import { workbookRows } from "../lib/section-rows.mjs";
const board =
  "https://universitycollege.yonsei.ac.kr/uc/notice/student-notice.do";
async function get(query) {
  const response = await fetch(board + "?" + new URLSearchParams(query), {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Catalogue unavailable");
  return response;
}
export function linksFrom(index) {
  const found = new Map();
  for (const [, id, body] of index.matchAll(
    /<a\b[^>]*data-article-no="(\d+)"[^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const match = body
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, "")
      .match(
        /(20\d\d)-([12])학기(신촌|국제)캠퍼스개설교양교과목강의유형및강의시간/,
      );
    if (!match) continue;
    const [, year, sem, campus] = match,
      term = year + "-" + sem + "학기";
    if (!found.has(term + campus))
      found.set(term + campus, { id, term, campus });
  }
  return [...found.values()].slice(0, 4);
}
async function courseList({ id, term, campus }) {
  const html = await (await get({ articleNo: id, mode: "view" })).text();
  const link = html
    .replaceAll("&amp;", "&")
    .match(
      new RegExp(
        'href="\\?mode=download&articleNo=' +
          id +
          '&attachNo=(\\d+)"[^>]*>[\\s\\S]{0,550}?\\.xlsx',
        "i",
      ),
    );
  if (!link) throw Error("Missing timetable");
  const file = await get({
    mode: "download",
    articleNo: id,
    attachNo: link[1],
  });
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > 5000000) throw Error("File too large");
  const rows = await workbookRows(ExcelJS.Workbook, bytes, term);
  if (!rows.length || rows.some((r) => r[0] !== term || r[3] !== campus))
    throw Error("Unexpected term or campus");
  return { id, term, campus, rows };
}
let freshUntil = 0,
  cached,
  pending;
export async function notices() {
  if (cached && freshUntil > Date.now()) return cached;
  if (pending) return pending;
  pending = (async () => {
    const index = await (
      await get({
        mode: "list",
        srSearchKey: "article_title",
        srSearchVal: "개설 교양교과목",
      })
    ).text();
    const results = await Promise.allSettled(linksFrom(index).map(courseList));
    const groups = results.flatMap((r) =>
      r.status === "fulfilled" ? [r.value] : [],
    );
    if (!groups.length) throw Error("No listings");
    cached = { groups, checked: new Date().toISOString() };
    freshUntil = Date.now() + 3600000;
    return cached;
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
