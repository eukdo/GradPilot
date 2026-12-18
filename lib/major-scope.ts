import { catalogFor } from "./program-courses";
import { programFor, programs } from "./programs";
import type { Course, Profile } from "./types";

const otherPrefixes = new Set(programs.flatMap((p) => p.prefixes));
const scopes = new Map<string, { codes: Set<string>; prefixes: Set<string> }>();
const codeOf = (code: string) =>
  code
    .replace(/\s/g, "")
    .toUpperCase()
    .replace(/^([A-Z]{2,5})-?(\d{4})(?:[-.]\d{1,3}){0,2}$/, "$1$2");

function scopeFor(profile: Profile, department: string) {
  const key = JSON.stringify([department, profile.year, profile.track]);
  let scope = scopes.get(key);
  if (!scope) {
    const own = catalogFor(profile).filter(
      (c) => c.category.startsWith("전공") && c.department === department,
    );
    scope = {
      codes: new Set(own.map((c) => c.code)),
      prefixes: new Set(own.map((c) => c.code.slice(0, 3))),
    };
    scopes.set(key, scope);
  }
  return scope;
}

/**
 * 학과를 바꾸면 이전 학과에서 전공으로 분류한 과목이 그대로 남는다.
 * 현재 학과 교과과정에 없고 다른 학과 소속이 분명한 전공 과목은 일반선택으로 본다.
 * 같은 학과 학정번호이거나 출처를 알 수 없는 직접 입력 과목은 그대로 둔다.
 */
export function outsideMajor(profile: Profile, c: Course) {
  if (!c.category.startsWith("전공")) return false;
  const p = programFor(profile);
  if (!p) return false;
  const code = codeOf(c.code);
  const scope = scopeFor(profile, p.department);
  if (scope.codes.has(code)) return false;
  if (c.department) return c.department !== p.department;
  const prefix = code.slice(0, 3);
  return (
    !scope.prefixes.has(prefix) &&
    !p.prefixes.includes(prefix) &&
    otherPrefixes.has(prefix)
  );
}

/** 현재 학과 기준으로 이수 구분을 고친 사본. 바뀌지 않은 과목은 같은 객체를 돌려준다. */
export function forProgram(profile: Profile, courses: Course[]) {
  return courses.map((c) =>
    outsideMajor(profile, c) ? { ...c, category: "일반선택" } : c,
  );
}
