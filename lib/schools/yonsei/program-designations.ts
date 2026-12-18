import { programs, type Program } from "./programs";
import { history, source } from "../../history";
import extracted from "./data/program-requirements.json";
import overrideTable from "./data/program-overrides.json";
import uicTable from "./data/uic-requirements.json";

// 대학요람 학부대학의 전공-교양 교차인정표. 각 학과 소속 학생만 적용한다.
const shared: Record<string, string> = {
  RUS3127: "문학과 예술",
  ANT1001: "인간과 역사",
  CFS3123: "인간과 역사",
  CFS2104: "인간과 역사",
  CFS2106: "인간과 역사",
  PHI1001: "인간과 역사",
  PSY2103: "인간과 역사",
  PHI1002: "가치와 윤리",
  EDU2002: "국가와 사회공동체",
  SOC1002: "국가와 사회공동체",
  SOC1004: "국가와 사회공동체",
  ANT2105: "지역사회와 세계",
  ANT2106: "지역사회와 세계",
  BIZ1101: "논리와 수리",
  LIS1102: "논리와 수리",
  STA2105: "논리와 수리",
  CHE4112: "정보와 기술",
  BTE2703: "정보와 기술",
  POL4835: "정보와 기술",
  HID1105: "정보와 기술",
  HID3131: "정보와 기술",
};
export function crossCredits(p: Program) {
  if (p.department.startsWith("UIC ")) return {};
  return Object.fromEntries(
    Object.entries(shared).filter(([code]) =>
      p.prefixes.includes(code.slice(0, 3)),
    ),
  );
}

/** One department curriculum table, as scripts/schools/yonsei/program-requirements.py extracted it. */
export type Section = {
  header: string | null;
  prefix: string;
  prefixes: string[];
  pages: number[];
  core: string[];
  required: string[];
  credits: Record<string, number>;
  choice: string[][];
  alternatives: Record<string, string[]>;
  lab: {
    codes: string[];
    courses?: number;
    credits?: number;
    page: number;
  } | null;
  design: { credits: number; abeek: boolean; page: number } | null;
  extras: { kind: Note["kind"]; text: string; page: number }[];
};
export type Note = {
  kind: "design" | "lab" | "language" | "thesis";
  text: string;
  page: number;
};
/** program-overrides.json에 사람이 확인해 넣는 추가 규칙. RuleSet 요건과 같은 모양이다. */
export type ExtraRule = {
  id: string;
  title: string;
  required: number;
  unit: string;
  description: string;
  verified: boolean;
  codes?: string[];
  areas?: string[];
  categories?: string[];
  prefixes?: string[];
  slots?: string[][];
  all?: string[];
  minCourses?: number;
};
type Override = {
  core?: string[][] | "computing";
  required?: string[][];
  /** 전공선택이지만 학과가 필수로 정한 과목(전선필수). 지정 과목 칸에는 넣고 이수 구분은 바꾸지 않는다. */
  elective?: string[][];
  note?: string;
  /** 지정하면 rules·equivalents는 이 학적 과정에만 적용한다. */
  tracks?: string[];
  /** 같은 id의 공통 규칙을 바꾸고, 없는 id는 추가한다. */
  rules?: ExtraRule[];
  equivalents?: Record<string, string>;
};
/** UIC 공통교육과정 과목 묶음과 전공별 Major Requirements (scripts/schools/yonsei/uic-requirements.py). */
export type UicYear = {
  cc: {
    lhp: string[];
    seminar: string[];
    literacy: string[];
    language: string[];
    page: number;
  };
  majors: Record<
    string,
    {
      core: string[][];
      required: string[][];
      credits: number;
      page: number;
      note?: string;
      /** 필수지만 전공 학점에 넣지 않는 UIC 선택 과목 */
      outside?: string[];
      lhp?: string[];
    }
  >;
};
export const uic = uicTable as unknown as Record<string, UicYear>;
export type Designations = {
  /** 전공기초 지정 슬롯. 한 슬롯 안의 과목은 서로 대체한다. */
  core: string[][];
  /** 전공필수 지정 슬롯. */
  required: string[][];
  /** 전선필수 슬롯: 지정 과목 판정에만 쓰고 이수 구분은 전공선택으로 둔다. */
  elective: string[][];
  lab?: { codes: string[]; courses?: number; credits?: number };
  notes: Note[];
  remarks: string[];
  pages: number[];
  /** 학정번호가 없는 표를 사람이 보정했는지 여부 */
  corrected: boolean;
};

const sections = extracted as unknown as Record<string, Section[]>;
const overrides = overrideTable as unknown as Record<string, Override> & {
  $computing: { core: string[][]; note: string };
  $courses: Record<string, [string, number, number]>;
};
/**
 * 요람 본문에만 이름이 나오고 그 판 과목 목록에 학정번호가 없는 지정 과목
 * (scripts/schools/yonsei/special-overrides.py). [이름, 학점, 이수 학년]
 */
export const supplementCourses = overrides.$courses;
const key = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/\d년제|년제|\(\d\)|[\s().·․ㆍ,\d]/g, "")
    .replace(/(전공|학과|학부|과)+$/, "");

/** The department table for a program, or nothing when the match is ambiguous. */
export function sectionFor(p: Program): Section | undefined {
  if (p.department.startsWith("UIC ")) return;
  const mine = (sections[p.year] ?? []).filter((s) =>
    p.prefixes.includes(s.prefix),
  );
  const named = mine.filter(
    (s) => s.header && key(s.header) === key(p.department),
  );
  if (named.length === 1) return named[0];
  // Drop tables that another program of the same year claims by name, then prefer the main prefix.
  const others = new Set(
    programs
      .filter((q) => q.year === p.year && q.department !== p.department)
      .map((q) => key(q.department)),
  );
  if (mine.length > 1) {
    let left = mine.filter((s) => !s.header || !others.has(key(s.header)));
    if (left.length > 1) left = left.filter((s) => s.prefix === p.prefixes[0]);
    return left.length === 1 ? left[0] : undefined;
  }
  if (!mine.length) return;
  // Several programs share one table (음악 세부전공, 의예·의학, 사학 세부 분야): never guess.
  const rivals = programs.filter(
    (q) =>
      q.year === p.year &&
      q.department !== p.department &&
      q.parts &&
      q.prefixes.includes(mine[0].prefix),
  );
  return rivals.length ? undefined : mine[0];
}

/**
 * Resolve a list of designated codes against the published subtotal. The list is
 * accepted only when its credits add up to the department's 전공기초/전공필수
 * credits, possibly after collapsing a footnoted 택1 group into one slot.
 */
function resolve(
  codes: string[],
  s: Section,
  part: number | undefined,
): string[][] | undefined {
  if (!part || !codes.length || codes.some((c) => !s.credits[c])) return;
  const slot = (c: string) => [c, ...(s.alternatives[c] ?? [])];
  const total = codes.reduce((n, c) => n + s.credits[c], 0);
  if (total === part) return codes.map(slot);
  if (total < part) return;
  for (const group of s.choice) {
    const members = group.filter((c) => codes.includes(c));
    if (members.length < 2) continue;
    const kept = codes.filter((c) => !members.includes(c));
    const collapsed =
      kept.reduce((n, c) => n + s.credits[c], 0) +
      Math.max(...members.map((c) => s.credits[c]));
    if (collapsed === part) return [...kept.map(slot), members.flatMap(slot)];
  }
}

function overrideFor(p: Program): Override | undefined {
  return (
    overrides[p.year + "/" + p.department] ?? overrides["*/" + p.department]
  );
}

/** 학적 과정(track)에 맞는 사람이 확인한 추가 규칙과 대체 학정번호. */
export function extraRulesFor(p: Program, track: string) {
  const fix = overrideFor(p);
  if (!fix || (fix.tracks && !fix.tracks.includes(track)))
    return { rules: [], equivalents: {} };
  return { rules: fix.rules ?? [], equivalents: fix.equivalents ?? {} };
}

const cache = new Map<string, Designations>();
export function designationsFor(p: Program): Designations {
  const id = p.year + "/" + p.department;
  const hit = cache.get(id);
  if (hit) return hit;
  if (p.department.startsWith("UIC ")) {
    const major = uic[p.year]?.majors[p.prefixes[0]];
    const result: Designations = {
      core: major?.core ?? [],
      required: major?.required ?? [],
      elective: [],
      notes: [],
      remarks: major?.note ? [major.note] : [],
      pages: major ? [major.page] : [],
      corrected: false,
    };
    cache.set(id, result);
    return result;
  }
  const s = sectionFor(p);
  const fix = overrideFor(p);
  const computing =
    fix?.core === "computing" ? overrides.$computing : undefined;
  const core =
    computing?.core ??
    (Array.isArray(fix?.core) ? fix.core : undefined) ??
    (s && resolve(s.core, s, p.parts?.[0])) ??
    [];
  const required =
    fix?.required ?? (s && resolve(s.required, s, p.parts?.[1])) ?? [];
  const lab = s?.lab
    ? { codes: s.lab.codes, courses: s.lab.courses, credits: s.lab.credits }
    : undefined;
  const result: Designations = {
    core,
    required,
    elective: fix?.elective ?? [],
    lab,
    notes: s?.extras ?? [],
    remarks: [computing?.note, fix?.note].filter(Boolean) as string[],
    pages: s?.pages ?? [],
    corrected: !!(fix?.core || fix?.required),
  };
  cache.set(id, result);
  return result;
}

/** 지정 과목의 이수 구분. 과목 분류와 판정이 같은 표를 쓰도록 한다. */
export function designatedCategory(p: Program, code: string) {
  if (uic[p.year]?.majors[p.prefixes[0]]?.outside?.includes(code)) return;
  const d = designationsFor(p);
  if (d.core.some((slot) => slot.includes(code))) return "전공기초";
  if (d.required.some((slot) => slot.includes(code))) return "전공필수";
}

/** 학정번호가 수록된 대학요람 쪽. 같은 학번 요람을 먼저 찾고 없으면 최신판을 쓴다. */
export function bulletinPage(code: string, year: number) {
  for (const y of [year, 2026, 2025, 2024, 2023, 2022]) {
    const record = history[y]?.records[code];
    if (record) return { year: y, page: record[2], url: source(y, record[2]) };
  }
}
