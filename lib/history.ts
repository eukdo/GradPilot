import db from "./schools/yonsei/data/history.json";
import type { Subject } from "./types";

type Edition = {
  id: number;
  programs?: string[];
  liberalCodes: string[];
  liberal: [string, string, number][];
  records: Record<string, [string, number | null, number, number?]>;
};
export const history = db as unknown as Record<number, Edition>;
export const years = Object.keys(history).map(Number).reverse();
export const source = (year: number, page: number, volume?: number) =>
  "https://www.yonsei.ac.kr/bbs/sc/61/" +
  (volume ?? history[year].id) +
  "/download.do#page=" +
  page;
export const normalizeTitle = (s: string) =>
  s
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[\s()·,.:'’‐-]/g, "");
const labels: Record<string, string> = {
  문학과예술: "문학과 예술",
  인간과역사: "인간과 역사",
  언어와표현: "언어와 표현",
  가치와윤리: "가치와 윤리",
  국가와사회: "국가와 사회공동체",
  지역과세계: "지역사회와 세계",
  논리와수리: "논리와 수리",
  자연과우주: "자연과 우주",
  생명과환경: "생명과 환경",
  정보와기술: "정보와 기술",
  체육과건강: "체육과 건강",
};
// 대학교양 학정번호의 앞 세 글자는 영역마다 하나로 정해져 있다(2022–2026 요람 교양 표와 대조).
// 같은 이름이 여러 영역에 실린 과목(명예특임교수강의시리즈, GREAT BOOKS & DEBATE)도 이것으로 가른다.
const prefixGroups: Record<string, string> = {
  YCD: "문학과예술",
  YCE: "인간과역사",
  YCF: "언어와표현",
  YCG: "가치와윤리",
  YCH: "국가와사회",
  YCI: "지역과세계",
  YCJ: "논리와수리",
  YCK: "자연과우주",
  YCL: "생명과환경",
  YCS: "정보와기술",
};
/** 요람이 있는 가장 가까운 학년도. 2022년 이전 수강 과목은 2022 요람 교양 표로 분류한다. */
export function editionYear(year: number) {
  if (history[year]) return year;
  if (!Number.isFinite(year) || year < 1990 || year > 2100) return;
  return year < years[years.length - 1] ? years[years.length - 1] : years[0];
}
const liberalIndexes = new Map<number, Map<string, Set<string>>>();
export function groupFor(title: string, year: number, code = "") {
  const prefixed = prefixGroups[code.slice(0, 3)];
  if (prefixed) return prefixed;
  const y = editionYear(year);
  if (y === undefined) return;
  year = y;
  let index = liberalIndexes.get(year);
  if (!index) {
    index = new Map();
    for (const [area, name] of history[year].liberal) {
      const key = normalizeTitle(name);
      if (!index.has(key)) index.set(key, new Set<string>());
      index.get(key)!.add(area);
    }
    liberalIndexes.set(year, index);
  }
  const groups = index.get(normalizeTitle(title));
  return groups?.size === 1 ? [...groups][0] : undefined;
}
const indexes = new Map<number, Map<string, string[]>>();
// 2026-2 학부대학 학점인정 안내, 3) 학부대학 개설 대학교양 교과목 일부
// https://yonseirc.yonsei.ac.kr/uc/notice/student-notice.do?articleNo=15066&mode=view
const confirmedThreeCredits = new Set([
  "YCE1251",
  "YCE1255",
  "YCH1304",
  "YCD1103",
  "YCD1654",
  "UCJ1124",
]);
export function bulletinCredits(
  code: string,
  year: number,
  credits: number | null,
) {
  return (
    credits ?? (year === 2026 && confirmedThreeCredits.has(code) ? 3 : null)
  );
}
function lookup(year: number) {
  let map = indexes.get(year);
  if (!map) {
    map = new Map();
    for (const [code, [name]] of Object.entries(history[year].records)) {
      const key = normalizeTitle(name);
      map.set(key, [...(map.get(key) ?? []), code]);
    }
    indexes.set(year, map);
  }
  return map;
}
export function byTitle(title: string, year: number) {
  const editions = history[year] ? [year] : years;
  return [
    ...new Set(
      editions.flatMap((y) => lookup(y).get(normalizeTitle(title)) ?? []),
    ),
  ];
}
export function liberalMatches(title: string, year: number) {
  year = editionYear(year) ?? year;
  return byTitle(title, year).filter((code) =>
    history[year]?.liberalCodes.includes(code),
  );
}
export function needsConfirmation(title: string, year: number, code: string) {
  const y = editionYear(year);
  if (y === undefined || prefixGroups[code.slice(0, 3)]) return false;
  return !!(groupFor(title, y) && !history[y].liberalCodes.includes(code));
}
export function historical(code: string, year: number) {
  if (!history[year] || !Object.hasOwn(history[year].records, code)) return;
  const [name, credits, page] = history[year].records[code];
  return { name, credits: bulletinCredits(code, year, credits), page };
}
const knownCode = (code: string, year: number) => {
  const y = editionYear(year);
  return y !== undefined && Object.hasOwn(history[y].records, code);
};
export function areaFor(title: string, year: number, code: string) {
  if (/^YCA110[1-3]$/.test(code)) return "기독교의 이해";
  if (code && knownCode(code, year) && needsConfirmation(title, year, code))
    return;
  const group = groupFor(title, year, code);
  if (group === "교양기초" && /^(기독교|성서)/.test(title))
    return "기독교의 이해";
  return group ? labels[group] : undefined;
}
export function suggestedCategory(name: string, year: number, code: string) {
  if (/^YCA100[1-8]$/.test(code) && /^(채플|CHAPEL)/i.test(name)) return "채플";
  if (code && knownCode(code, year) && needsConfirmation(name, year, code))
    return "미분류";
  const group = groupFor(name, year, code);
  if (group === "교양기초" || areaFor(name, year, code) === "기독교의 이해")
    return "공통기초";
  if (group === "자율선택") return "선택교양";
  return group ? "필수교양" : "미분류";
}
export function historicSubject(
  code: string,
  year: number,
): Subject | undefined {
  const row = historical(code, year);
  if (!row) return;
  const area = areaFor(row.name, year, code);
  return {
    code,
    name: row.name,
    credits: row.credits ?? -1,
    level: Number(code[3]) * 1000,
    area,
    category: suggestedCategory(row.name, year, code),
  };
}
