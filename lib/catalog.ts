import type { Subject } from "./types";
import subjects from "./yonsei-catalog.json";

import entries from "./yonsei-sources.json";
import { source } from "./history";
import { bulletinPage } from "./program-designations";

// Keep source metadata outside student records so backups cannot override it.
type Reference = {
  page: number | null;
  former?: string[];
  cross?: string;
  first?: number;
  review?: boolean;
  passOnly?: boolean;
  aiName?: boolean;
};
const references = new Map<string, Reference>(Object.entries(entries));
export const reference = (code: string) => references.get(code);
export const aiSource = "https://computing.yonsei.ac.kr/sub3_1.php";
// 과목 출처는 학정번호가 실린 대학요람 쪽으로 연결한다. 특정 학과 자료로 대신하지 않는다.
export function sourceLink(code: string, year = 2026) {
  const ref = reference(code);
  if (ref?.first) return [aiSource, "최초 개설 안내"];
  if (ref?.page)
    return [
      "https://www.yonsei.ac.kr/bbs/sc/61/1013218/download.do#page=" + ref.page,
      "2026 대학요람 " + (ref.page - 2) + "쪽",
    ];
  const hit = bulletinPage(code, year);
  if (hit) return [hit.url, hit.year + " 대학요람 PDF " + hit.page + "쪽"];
  return [source(2026, 1), "2026 대학요람"];
}
export function courseNames(c: Subject) {
  return [c.name, ...(reference(c.code)?.former ?? [])];
}
const compact = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();
export function matchesCourse(c: Subject, q: string) {
  const term = compact(q);
  return [c.code, ...courseNames(c)].some((v) => compact(v).includes(term));
}
export function sameName(c: Subject, name: string) {
  return courseNames(c).some((n) => compact(n) === compact(name));
}
export function reviewNote(code: string) {
  const ref = reference(code);
  if (!ref?.review) return "";
  if (ref.cross) return ref.cross + " 교차인정 후보 · 소속 및 인정 한도 확인";
  if (code === "NUR5153") return "간호대학 5000단위 · 학부 수강 자격 확인";
  return "수강 자격 및 이수 구분 확인";
}
export function beforeFirst(code: string, year: number) {
  const first = reference(code)?.first;
  return first !== undefined && year < first;
}

export const catalog: Subject[] = subjects;
export const areas: string[] = [
  "기독교의 이해",
  "문학과 예술",
  "인간과 역사",
  "언어와 표현",
  "가치와 윤리",
  "국가와 사회공동체",
  "지역사회와 세계",
  "논리와 수리",
  "정보와 기술",
  "자연과 우주",
  "생명과 환경",
  "체육과 건강",
];

export const generalCatalog: Subject[] = catalog.map((c) => ({
  ...c,
  category: c.category === "채플" ? "채플" : "미분류",
  area: undefined,
}));
