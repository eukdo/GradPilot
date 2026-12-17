import { beforeFirst, reviewNote, reference, catalog } from "./catalog";
import { evaluate, gpa, useDetailedEE } from "./engine";
import { collisionWarnings } from "./timetable";
import {
  termKey,
  seasons,
  uid,
  type Course,
  type Data,
  type Plan,
  type Subject,
  type Semester,
  type Result,
} from "./types";
export const period = (x: Pick<Course, "year" | "term">) =>
  x.year + "년 " + x.term;
export const sum = (rows: Subject[]) => rows.reduce((a, b) => a + b.credits, 0);
export const ordered = <T extends Pick<Course, "year" | "term">>(rows: T[]) =>
  [...rows].sort((a, b) => termKey(a) - termKey(b));
export const activePlan = (d: Data) => d.plans.find((x) => x.id === d.active)!;
export const upcoming = (p: Plan) =>
  ordered(p.semesters).filter((x) => !x.leave);
export const planned = (p: Plan) => upcoming(p).flatMap((s) => s.courses);
export const termGPAs = (d: Data) =>
  [
    ...new Set(
      ordered(
        d.courses.filter(
          (c) =>
            !["이수 중", "P", "NP", "W", "인정"].includes(c.grade) &&
            c.accepted !== false,
        ),
      ).map(period),
    ),
  ].map((label) => {
    const courses = d.courses.filter((c) => period(c) === label);
    return {
      label,
      all: gpa(courses, d.profile.scale),
      major: courses.some(
        (c) =>
          c.category.startsWith("전공") &&
          c.accepted !== false &&
          /^[A-DF]/.test(c.grade),
      )
        ? gpa(courses, d.profile.scale, true)
        : null,
    };
  });
export function nextSemester(d: Data, p = activePlan(d)): Semester {
  const last = ordered([...p.semesters, ...d.courses]).at(-1);
  const today = new Date();
  const month = today.getMonth();
  const next = {
    year: today.getFullYear() + Number(month >= 8),
    term: month >= 2 && month < 8 ? "2학기" : "1학기",
  };
  const half =
    last && seasons.indexOf(last.term as (typeof seasons)[number]) < 2;
  const following = last
    ? { year: last.year + Number(!half), term: half ? "2학기" : "1학기" }
    : next;
  return {
    id: uid(),
    ...(termKey(following) < termKey(next) ? next : following),
    leave: false,
    courses: [],
    limit: 18,
  };
}
export function estimate(d: Data, p = activePlan(d)) {
  const total = evaluate(d.profile, d.courses).find(
    (r) => r.id === "total" && r.verified,
  );
  if (!total?.required) return "확인 필요";
  if (total.current >= total.required) return "학점 도달";
  const taken: Course[] = [];
  const reached = () =>
    evaluate(d.profile, d.courses, taken).some(
      (r) => r.id === "total" && r.current >= total.required,
    );
  if (reached()) return "이수 중";
  for (const s of upcoming(p)) {
    taken.push(...s.courses);
    if (s.courses.length && reached()) return period(s);
  }
  return "계획 부족";
}
export function diagnosis(results: Result[], terms: number) {
  const total = results.find(
    (r) => r.id === "total" && r.verified && r.required > 0,
  );
  if (!total) return;
  const remaining = Math.max(
    0,
    Math.round((total.required - total.current) * 10) / 10,
  );
  const pending = results.filter(
    (r) =>
      r.id !== "total" &&
      r.verified &&
      r.required > 0 &&
      (r.status === "미충족" || r.status === "이수 중"),
  );
  const manual = results.filter((r) => !r.verified);
  const average =
    Math.ceil(Math.round(remaining * 10) / Math.max(1, terms)) / 10;
  return { remaining, pending, manual, average };
}
export function planCapacity(p: Plan) {
  const active = upcoming(p);
  const margin = active.map(
    (s) => Math.round((s.limit - sum(s.courses)) * 10) / 10,
  );
  return {
    terms: active.length,
    room: Math.round(margin.reduce((n, x) => n + Math.max(0, x), 0) * 10) / 10,
    overloaded: active.filter((_, i) => margin[i] < 0).map(period),
  };
}
export const assign = (x: Subject, s: Semester): Course => ({
  ...x,
  id: uid(),
  year: s.year,
  term: s.term,
  grade: "이수 중",
  accepted: true,
});
export function warnings(s: Semester, d: Data, p: Plan) {
  if (s.leave) return [];
  const before = [...d.courses, ...planned(p)].filter(
    (x) =>
      termKey(x) < termKey(s) &&
      x.accepted !== false &&
      !["F", "NP", "W"].includes(x.grade),
  );
  const list = collisionWarnings(s.courses);
  if (s.courses.some((c) => c.meeting) && s.courses.some((c) => !c.meeting))
    list.push("시간표가 없는 과목은 충돌 검사에서 제외했습니다.");
  if (sum(s.courses) > s.limit) list.push("최대 학점을 초과했습니다.");
  for (const c of s.courses) {
    const note = useDetailedEE(d.profile) ? reviewNote(c.code) : "";
    if (note) list.push(c.name + " · " + note);
    if (beforeFirst(c.code, s.year))
      list.push(c.name + " · 최초 개설 예정일 이전입니다.");
    else if (reference(c.code)?.first)
      list.push(c.name + " · 실제 개설 여부를 확인하세요.");
    const offered =
      c.offered ??
      (useDetailedEE(d.profile)
        ? catalog.find((x) => x.code === c.code)?.offered
        : undefined);
    if (!c.meeting && offered?.length && !offered.includes(s.term))
      list.push(c.name + " · 교과과정표와 학기가 다릅니다.");
    const missing = c.prereqs?.filter(
      (code) => !before.some((r) => r.code === code),
    );
    if (missing?.length)
      list.push(c.name + " · 선수과목 " + missing.join(", "));
    if (c.category !== "채플" && before.some((x) => x.code === c.code))
      list.push(c.name + " · 중복 또는 재수강 확인");
  }
  return list;
}
