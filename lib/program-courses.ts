import type { Subject, Profile } from "./types";
import { catalog, generalCatalog } from "./catalog";
import { programFor, type Program } from "./schools/yonsei/programs";
import { majors } from "./schools/yonsei/program-rules";
import {
  designatedCategory,
  designationsFor,
  supplementCourses,
} from "./schools/yonsei/program-designations";
import { normalizeTitle, history, historicSubject } from "./history";
import index from "./schools/yonsei/data/program-index.json";

type Edition = {
  tags: Record<string, number>;
  extra: Record<string, [string, number, number, number, number]>;
};
const editions = index as unknown as Record<number, Edition>;
const cache = new Map<string, Subject[]>();
// 2026 치의예과 종별 수강원칙, 대학요람 279쪽. 본과 학정번호와 분리한다.
const preDent: Record<string, number> = {
  DEN1001: 1,
  DEN2101: 2,
  DEN2401: 3,
  DEN1030: 3,
  DEN1040: 3,
  DEN2040: 2,
  DEN1060: 2,
  DEN1401: 1,
  DEN1101: 5,
  DEN1114: 4,
  DEN1103: 4,
  DEN1110: 2,
  DEN1206: 2,
  DEN2061: 2,
  // 2022–2025 치의예과 전공필수·전공선택 (scripts/schools/yonsei/special-overrides.py)
  DEN2060: 2,
  DEN2070: 3,
  DEN2020: 2,
  DEN2021: 3,
  DEN2022: 3,
};
const extraCredits: Record<string, number> = {
  ...preDent,
  YCS1001: 3,
  YCS1002: 3,
  UCI2001: 1,
  YCF1415: 3,
  BIO1102: 3,
  CHE1102: 3,
  MED1110: 3,
  MED1109: 3,
  UCR1013: 0.5,
  UCR1014: 0.5,
};
const common = new Map(
  catalog
    .filter((c) => c.area || c.category === "채플")
    .map((c) => [c.code, c]),
);
const isMajor = (p: Program, code: string, name: string, year: number) => {
  const prefix = code.slice(0, 3);
  const renamed =
    year === 2026 &&
    ((p.prefixes.includes("SSE") && prefix === "SYS") ||
      (p.prefixes.includes("CSI") && prefix === "CAS") ||
      (p.prefixes.includes("AAI") && prefix === "CAS"));
  if (
    (!renamed && !p.prefixes.includes(prefix)) ||
    /부전공|채플|CHAPEL/i.test(name)
  )
    return false;
  if (prefix === "DEN")
    return p.department === "치의예과" ? !!preDent[code] : !preDent[code];
  if (prefix === "MED")
    return p.department === "의예과"
      ? /^MED[12]/.test(code)
      : !/^MED[12]/.test(code);
  if (prefix === "BSP")
    return p.department === "피아노과"
      ? /피아노|건반|^전공실기$/.test(name)
      : /관현악|관악|현악|오케스트라|관합주|현합주/.test(name);
  if (prefix === "CHM" && /하프시코드|합창지휘|오르간/.test(name))
    return p.department.includes(name.match(/하프시코드|합창지휘|오르간/)![0]);
  if (prefix === "ARC") {
    const five = p.department.includes("5년");
    const page = history[year].records[code]?.[2];
    if (year === 2026 && page >= 89 && page <= 92)
      return five ? page >= 91 : page === 89;
    return five ? !name.includes("건축공학") : !/^건축설계/.test(name);
  }
  return true;
};
function subjects(p: Program, year: number) {
  const k = [p.year, p.department, year].join("/");
  const cached = cache.get(k);
  if (cached) return cached;
  const { tags, extra } = editions[year],
    edition = history[year];
  const liberal = new Set(edition.liberalCodes);
  const courses: Subject[] = [];
  const uic = p.college === "언더우드국제대학",
    glc = p.college === "글로벌인재대학";
  const cas = p.prefixes.includes("CAS");
  const engineering = p.college === "공과대학";
  const d = designationsFor(p);
  const named = new Set(
    [...d.core, ...d.required, ...d.elective]
      .flat()
      .filter((code) => supplementCourses[code]),
  );
  for (const code of new Set([
    ...Object.keys(edition.records),
    ...Object.keys(extra),
    ...common.keys(),
    ...named,
  ])) {
    const old = common.get(code);
    const detail = extra[code];
    const supplement = named.has(code) ? supplementCourses[code] : undefined;
    const c =
      historicSubject(code, year) ??
      (supplement && {
        name: supplement[0],
        code,
        credits: supplement[1],
        level: Number(code[3]) * 1000,
        yearLevel: supplement[2],
        category: "미분류",
      }) ??
      (old && { ...old }) ??
      (detail
        ? ({
            name: detail[0],
            code,
            credits: detail[1],
            level: Number(code[3]) * 1000,
            category: "미분류",
          } as Subject)
        : undefined);
    if (!c) continue;
    if (detail) {
      c.name = detail[0];
      c.credits = detail[1];
      if (detail[2]) c.yearLevel = detail[2];
      if (detail[3]) c.offered = [detail[3] + "학기"];
    }
    if (c.credits < 0)
      c.credits =
        old?.credits ?? (year === 2026 ? extraCredits[code] : undefined) ?? -1;
    if (c.credits < 0 && code === "YCB1101") c.credits = 3;
    const major = isMajor(p, code, c.name, year);
    const math =
      engineering &&
      ["MAT2016", "MAT2017"].includes(code) &&
      ["EEE", "DAA", "ARC", "CEE", "SYS"].includes(p.prefixes[0]) &&
      !p.department.includes("5년");
    const designated = designatedCategory(p, code);
    if (designated) c.category = designated;
    else if (
      d.elective.some((slot) => slot.includes(code)) &&
      (major || supplement)
    )
      c.category = "전공선택";
    else if (major && supplement) c.category = "전공선택";
    else if (cas && major) c.category = "전공선택";
    else if (
      ["치의예과", "의예과"].includes(p.department) &&
      ["BIO1102", "CHE1102"].includes(code)
    )
      c.category = "전공기초";
    else if (major && preDent[code]) c.category = "전공필수";
    else if (major && ["MED1110", "MED1109"].includes(code))
      c.category = "전공필수";
    else if (math && p.year === 2026) c.category = "전공기초";
    else if (major && !liberal.has(code) && tags[code])
      c.category = majors[tags[code] - 1];
    else if (uic && code.startsWith("UIC")) c.category = "일반선택";
    else if (glc && /^GLC100[12]$/.test(code)) c.category = "공통기초";
    else if (
      (p.college === "문과대학" && ["HUM2038", "HUM2039"].includes(code)) ||
      (p.college === "사회과학대학" &&
        ["SOS2002", "SOS2003", "SOS2005"].includes(code))
    ) {
      c.category = "필수교양";
      c.area = "정보와 기술";
      c.credits = 3;
    } else if (p.department === "사회복지학과" && code === "UCI2001")
      c.category = "선택교양";
    else if (code === "UCA1101") c.category = "채플";
    else if (/^YCA110[123]$|^YCB1[12]01$/.test(code)) c.category = "공통기초";
    else if (/^UCR10(07|1[345])$/.test(code)) c.category = "필수교양";
    else if (
      !uic &&
      !glc &&
      (liberal.has(code) || math || (engineering && old?.area))
    ) {
      if (old?.area) {
        c.area = old.area;
        c.category = "필수교양";
      }
      if (code === "YCF1415" && p.department !== "치의예과") continue;
    } else continue;
    if (c.category.startsWith("전공")) {
      c.department = p.department;
      c.area = undefined;
    }
    if (old?.offered && !c.offered) c.offered = old.offered;
    // Without a published 이수학년, the code's level digit is only a guess.
    // 전공기초 courses are taught from the first year (e.g. EEE2113 ECE101 is
    // offered on the 국제 campus for freshmen), so they never wait a year.
    if (!c.yearLevel)
      c.yearLevel = c.category === "전공기초" ? 1 : Math.min(4, c.level / 1000);
    courses.push(c);
  }
  cache.set(k, courses);
  return courses;
}

export function catalogFor(profile: Profile): Subject[] {
  const p = programFor(profile);
  if (!p) return generalCatalog;
  const key = "lookup/" + p.year + p.department;
  let rows = cache.get(key);
  if (!rows) {
    const map = new Map(generalCatalog.map((c) => [c.code, c]));
    for (const year of new Set([2026, p.year]))
      for (const c of subjects(p, year)) map.set(c.code, c);
    rows = [...map.values()];
    cache.set(key, rows);
  }
  return rows;
}

export function candidates(p: Program) {
  // Use the latest published offering list, preserving the cohort's classifications.
  const rules = new Map(subjects(p, p.year).map((c) => [c.code, c]));
  return subjects(p, 2026).flatMap((c) => {
    const previous = rules.get(c.code);
    if (
      c.credits <= 0 ||
      c.category === "미분류" ||
      c.name.length > 100 ||
      (c.level > 4000 &&
        !["약학과", "의학과", "치의학과"].includes(p.department))
    )
      return [];
    if (
      !p.basic &&
      ["채플", "필수교양", "공통기초", "선택교양"].includes(c.category)
    )
      return [];
    if (c.category === "채플" && c.code !== "UCA1101") return [];
    if (
      (p.department === "경영학과" && c.code === "ECO1001") ||
      (c.code === "UCI2001" && p.department !== "사회복지학과")
    )
      return [];
    if (p.college === "글로벌인재대학" && c.code === "YCB1101") return [];
    if (p.basic === 5 && c.code === "YCB1101") return [];
    if (c.category.startsWith("전공")) {
      if (previous?.category.startsWith("전공"))
        return [{ ...c, category: previous.category }];
      if (!previous && /^(SYS|CAS)/.test(c.code) && p.year !== 2026) {
        const former = [...rules.values()].filter(
          (x) =>
            x.category.startsWith("전공") &&
            x.credits === c.credits &&
            normalizeTitle(x.name) === normalizeTitle(c.name),
        );
        if (former.length === 1)
          return [{ ...c, category: former[0].category }];
      }
      if (
        !previous &&
        p.year !== 2026 &&
        !["MED", "DEN", "CRP"].includes(c.code.slice(0, 3))
      )
        return [];
    }
    return [c];
  });
}

/**
 * 입력 예시용 과목. 선택한 학과의 지정 과목과 공통 교양을 써서 모든 학과가 같은 형식의 예시를 본다.
 */
export function examplesFor(profile: Profile) {
  const p = programFor(profile);
  const rows = p ? candidates(p) : [];
  const majors = rows.filter((c) => c.category.startsWith("전공") && c.code);
  const designated = p ? designationsFor(p) : undefined;
  const pick = (codes: string[]) =>
    codes.map((code) => majors.find((c) => c.code === code)).find(Boolean);
  const first =
    pick(designated?.required.flat() ?? []) ??
    pick(designated?.core.flat() ?? []) ??
    majors.find((c) => c.category === "전공필수") ??
    majors[0];
  const second = majors.find((c) => c !== first && c.level >= 2000);
  const writing = generalCatalog.find((c) => c.code === "UCA1203");
  return {
    code: first?.code ?? "UCA1203",
    paste: [
      "2024년 1학기",
      first
        ? first.code + " " + first.name + " " + first.credits + " A+"
        : "UCA1203 글쓰기 3 A+",
      (writing?.code ?? "UCA1203") + " A0",
      "",
      "2024년 2학기",
      ((second ?? first)?.name ?? "글쓰기") + " B+",
    ].join("\n"),
  };
}
