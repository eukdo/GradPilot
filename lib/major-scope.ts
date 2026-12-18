import { catalogFor } from "./program-courses";
import { sectionFor } from "./schools/yonsei/program-designations";
import { programFor, programs, type Program } from "./schools/yonsei/programs";
import data from "./schools/yonsei/data/cross-listing.json";
import { termKey, type Course, type Profile } from "./types";

/** 대학요람 학과 졸업요건의 전공 간 교차인정 규정 (scripts/schools/yonsei/cross-listing.py). */
export type CrossRule = {
  id: string;
  department: string | string[];
  text: string;
  page: number;
  codes?: string[];
  prefixes?: string[];
  colleges?: string[];
  levels?: number[];
  exclude?: string[];
  maxCourses?: number;
  maxCredits?: number;
  /** 단과대학별 학점 한도 (maxCredits 안에서) */
  limits?: Record<string, number>;
  tracks?: string[];
  since?: number;
};
type Edition = {
  /** 학과 교과과정표에 실린 다른 학과 학정번호 과목과 그 이수 구분 */
  tables: Record<string, Record<string, string>>;
  rules: CrossRule[];
};
const editions = data as unknown as Record<string, Edition>;

const otherPrefixes = new Set(programs.flatMap((p) => p.prefixes));
const collegeOf = new Map<string, string>();
for (const p of programs)
  for (const prefix of p.prefixes)
    if (!collegeOf.has(prefix)) collegeOf.set(prefix, p.college);

const codeOf = (code: string) =>
  code
    .replace(/\s/g, "")
    .toUpperCase()
    .replace(/^([A-Z]{2,5})-?(\d{4})(?:[-.]\d{1,3}){0,2}$/, "$1$2");
const isMajor = (category: string) => category.startsWith("전공");
const levelOf = (c: Course) =>
  Math.floor((c.level || Number(codeOf(c.code)[3] || 0) * 1000) / 1000) * 1000;

type Scope = {
  p: Program;
  /** 현재 학과 교과과정의 전공 과목 */
  own: Set<string>;
  ownPrefixes: Set<string>;
  table: Map<string, string>;
  rules: CrossRule[];
};
const scopes = new Map<string, Scope | null>();
function scopeFor(profile: Profile): Scope | undefined {
  const key = JSON.stringify([
    profile.school,
    profile.department,
    profile.year,
    profile.track,
  ]);
  if (scopes.has(key)) return scopes.get(key) ?? undefined;
  const p = programFor(profile);
  let scope: Scope | null = null;
  if (p) {
    const own = catalogFor(profile).filter(
      (c) => isMajor(c.category) && c.department === p.department,
    );
    const edition = editions[p.year];
    const s = sectionFor(p);
    const tableKey =
      s && [s.header ?? "", s.prefixes.join(" "), s.pages[0]].join("|");
    const single = profile.track.startsWith("단일전공");
    scope = {
      p,
      own: new Set(own.map((c) => c.code)),
      ownPrefixes: new Set(own.map((c) => c.code.slice(0, 3))),
      table: new Map(
        Object.entries((tableKey && edition?.tables[tableKey]) || {}),
      ),
      rules: (edition?.rules ?? []).filter(
        (r) =>
          [r.department].flat().includes(p.department) &&
          (!r.tracks || r.tracks.includes(single ? "단일전공" : profile.track)),
      ),
    };
  }
  scopes.set(key, scope);
  return scope ?? undefined;
}

function matches(rule: CrossRule, c: Course, code: string, scope: Scope) {
  const prefix = code.slice(0, 3);
  if (rule.codes) return rule.codes.includes(code);
  if (rule.prefixes && !rule.prefixes.includes(prefix)) return false;
  if (rule.colleges) {
    // 다른 학과에서 전공으로 이수한 과목만. P/NP 과목과 제외 목록은 인정하지 않는다.
    const college = collegeOf.get(prefix);
    if (
      !college ||
      !rule.colleges.includes(college) ||
      scope.p.prefixes.includes(prefix) ||
      !isMajor(c.category) ||
      ["P", "NP"].includes(c.grade)
    )
      return false;
  }
  if (rule.levels && !rule.levels.includes(levelOf(c))) return false;
  return !rule.exclude?.includes(code);
}

/** 이수 구분을 바꿀 수 있는 과목: 교양으로 분류한 과목은 건드리지 않는다. */
const movable = (c: Course) =>
  isMajor(c.category) || ["일반선택", "미분류", ""].includes(c.category);
const earns = (c: Course) =>
  c.accepted !== false && !["F", "NP", "W"].includes(c.grade);

export type MajorNote = {
  kind: "manual" | "table" | "cross" | "over" | "outside";
  text: string;
};

/**
 * 현재 학과 기준으로 전공 인정 여부를 정한다.
 * - 직접 지정(countsAsMajor)이 가장 우선한다.
 * - 학과 교과과정표에 실린 다른 학과 과목은 표의 이수 구분을 따른다.
 * - 교차인정 규정의 과목은 한도 안에서 전공선택으로 센다(이수 순서대로).
 * - 그 밖에 다른 학과 소속이 분명한 전공 과목은 일반선택으로 본다.
 *   같은 학과 학정번호이거나 출처를 알 수 없는 직접 입력 과목은 그대로 둔다.
 */
export function classify(profile: Profile, courses: Course[]) {
  const notes = new Map<Course, MajorNote>();
  const scope = scopeFor(profile);
  if (!scope) return { courses, notes };
  const used = new Map<
    CrossRule,
    { codes: Set<string>; credits: number; colleges: Map<string, number> }
  >();
  const out = courses.slice();
  const order = courses
    .map((c, i) => i)
    .sort((a, b) => termKey(courses[a]) - termKey(courses[b]));
  const set = (i: number, category: string, note: MajorNote) => {
    const c = courses[i];
    const next = category === c.category ? c : { ...c, category };
    out[i] = next;
    notes.set(next, note);
  };
  for (const i of order) {
    const c = courses[i];
    const code = codeOf(c.code);
    if (c.countsAsMajor === false) {
      set(i, isMajor(c.category) ? "일반선택" : c.category, {
        kind: "manual",
        text: "직접 지정: 현재 학과 전공으로 세지 않음",
      });
      continue;
    }
    if (c.countsAsMajor) {
      set(
        i,
        isMajor(c.category)
          ? c.category
          : (scope.table.get(code) ?? "전공선택"),
        { kind: "manual", text: "직접 지정: 현재 학과 전공으로 인정" },
      );
      continue;
    }
    if (scope.own.has(code)) continue;
    const listed = scope.table.get(code);
    if (listed) {
      if (movable(c))
        set(i, isMajor(c.category) ? c.category : listed, {
          kind: "table",
          text: scope.p.department + " 교과과정표에 실린 " + listed + " 과목",
        });
      continue;
    }
    const rule = movable(c)
      ? scope.rules.find((r) => matches(r, c, code, scope))
      : undefined;
    if (rule) {
      const u = used.get(rule) ?? {
        codes: new Set<string>(),
        credits: 0,
        colleges: new Map<string, number>(),
      };
      used.set(rule, u);
      const college = collegeOf.get(code.slice(0, 3)) ?? "";
      const limit = rule.limits?.[college];
      const fits =
        !earns(c) ||
        u.codes.has(code) ||
        ((rule.maxCourses === undefined || u.codes.size < rule.maxCourses) &&
          (rule.maxCredits === undefined ||
            u.credits + c.credits <= rule.maxCredits + 1e-9) &&
          (limit === undefined ||
            (u.colleges.get(college) ?? 0) + c.credits <= limit + 1e-9));
      const source = " (" + scope.p.year + " 대학요람 PDF " + rule.page + "쪽)";
      if (fits) {
        if (earns(c) && !u.codes.has(code)) {
          u.codes.add(code);
          u.credits += c.credits;
          u.colleges.set(college, (u.colleges.get(college) ?? 0) + c.credits);
        }
        set(i, "전공선택", {
          kind: "cross",
          text: "교차인정: " + rule.text + source,
        });
        continue;
      }
      set(i, isMajor(c.category) ? "일반선택" : c.category, {
        kind: "over",
        text: "교차인정 한도를 넘어 일반선택으로 셉니다: " + rule.text + source,
      });
      continue;
    }
    if (outside(scope, c, code))
      set(i, "일반선택", {
        kind: "outside",
        text:
          scope.p.department +
          " 교과과정에 없는 다른 학과 전공 과목이라 일반선택으로 셉니다. 전공으로 인정받았다면 직접 지정하세요.",
      });
  }
  return { courses: out, notes };
}

function outside(scope: Scope, c: Course, code: string) {
  if (!isMajor(c.category)) return false;
  if (c.department) return c.department !== scope.p.department;
  const prefix = code.slice(0, 3);
  return (
    !scope.ownPrefixes.has(prefix) &&
    !scope.p.prefixes.includes(prefix) &&
    otherPrefixes.has(prefix)
  );
}

/** 현재 학과 기준으로 이수 구분을 고친 사본. 바뀌지 않은 과목은 같은 객체를 돌려준다. */
export function forProgram(profile: Profile, courses: Course[]) {
  return classify(profile, courses).courses;
}

/** 한 과목의 전공 인정 판단 근거. 판단할 학과 기준이 없거나 그대로 두면 undefined. */
export function majorNote(profile: Profile, courses: Course[], id: string) {
  const { courses: rows, notes } = classify(profile, courses);
  const row = rows.find((c) => c.id === id);
  return row && notes.get(row);
}

/** 학과의 교차인정 규정 목록 (진단 화면 설명용). */
export function crossRules(profile: Profile) {
  return scopeFor(profile)?.rules ?? [];
}
