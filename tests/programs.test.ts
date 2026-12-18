import { test, expect } from "vitest";
import { emptyData } from "./transcript";
import { programs, programFor } from "@/lib/schools/yonsei/programs";
import { candidates, catalogFor } from "@/lib/program-courses";
import { evaluate, hasCurriculum } from "@/lib/engine";
import { creditMix } from "@/lib/recommender";
import { design } from "@/lib/server/design";
import { planned, sum } from "@/lib/academic";
import { preferenceFor } from "@/lib/program-model";
import { majorNote } from "@/lib/major-scope";
import type { Course } from "@/lib/types";
const opts = {
  start: { year: 2027, term: "1학기" },
  count: 1,
  limit: 18,
  interests: ["경제와 금융"],
  extend: false,
  useGrades: false,
};
const student = (department: string, year = 2026) => ({
  ...emptyData,
  profile: { ...emptyData.profile, department, year, track: "단일전공" },
});
test("first-year majors are spread across semesters and chapel and RC do not replace regular liberal courses", () => {
  for (const dept of ["경영학과", "컴퓨터과학과", "국어국문학과"]) {
    const draft = design(student(dept), {
      ...opts,
      count: 2,
      interests: ["문학과 창작"],
    });
    expect(draft.chosen).toHaveLength(2);
    for (const s of draft.chosen) {
      const mix = creditMix(s.courses);
      expect(mix.majorCredits, dept).toBeGreaterThan(0);
      expect(mix.liberalCredits, dept).toBeGreaterThanOrEqual(6);
      expect(
        s.courses.some((c) =>
          [
            "문학과 예술",
            "인간과 역사",
            "언어와 표현",
            "가치와 윤리",
            "국가와 사회공동체",
            "지역사회와 세계",
          ].includes(c.area ?? ""),
        ),
      ).toBe(true);
      expect(
        creditMix(
          s.courses.filter(
            (c) => c.category === "채플" || c.code.startsWith("UCR"),
          ),
        ).liberalCredits,
      ).toBe(0);
    }
  }
});
test("all annual single-major profiles can preview a plan within the credit limit", () => {
  const failed: string[] = [],
    noMajor: string[] = [];
  const seen = new Set<string>();
  for (const p of programs) {
    const key = p.department + p.year;
    expect(seen.has(key)).toBe(false);
    seen.add(key);
    const data = student(p.department, p.year);
    const results = evaluate(data.profile, []);
    expect(results.find((r) => r.id === "total")?.required, key).toBe(p.total);
    expect(results.find((r) => r.id === "review")?.verified).toBe(false);
    if (p.major)
      expect(results.find((r) => r.id === "major")?.required).toBe(p.major);
    if (p.parts)
      expect(
        p.parts.reduce((a, b) => a + b, 0),
        key,
      ).toBe(p.major);
    const available = candidates(p);
    if (!available.some((c) => c.category.startsWith("전공")))
      noMajor.push(key);
    const preview = design(data, opts);
    const rows = planned(preview.plan);
    if (!rows.length) failed.push(key);

    expect(sum(rows)).toBeLessThanOrEqual(opts.limit);
    expect(new Set(rows.map((c) => c.code)).size).toBe(rows.length);
  }
  expect(seen.size).toBe(438);
  expect(failed).toEqual([]);
  expect(noMajor).toEqual([]);
}, 90000);
test("annual rules do not leak across departments, years or tracks", () => {
  const biz = student("경영학과");
  expect(
    catalogFor(biz.profile).find((c) => c.code === "BIZ1101")?.category,
  ).toBe("전공기초");
  expect(
    catalogFor(student("경제학부").profile).find((c) => c.code === "BIZ1101")
      ?.category,
  ).not.toBe("전공기초");
  expect(
    catalogFor(student("컴퓨터과학과").profile).find(
      (c) => c.code === "CAS3101",
    )?.category,
  ).toBe("전공필수");
  expect(
    catalogFor(student("인공지능학과").profile).find(
      (c) => c.code === "CAS3101",
    )?.category,
  ).not.toBe("전공필수");
  expect(hasCurriculum(student("디스플레이융합공학과", 2022).profile)).toBe(
    false,
  );
  expect(hasCurriculum({ ...biz.profile, transfer: 3 })).toBe(false);
  expect(hasCurriculum(student("경영학과", 2027).profile)).toBe(false);
  expect(
    evaluate({ ...student("경제학부").profile, track: "복수전공" }, []).find(
      (r) => r.id === "major",
    )?.required,
  ).toBe(36);
});
test("E5 ranks candidates by topic and designs an extendable multi-semester plan", () => {
  const data = student("경영학과");
  const courses = candidates(programFor(data.profile)!);
  const finance = preferenceFor(data, courses, ["회계와 재무"], false);
  expect(finance("BIZ1101")).toBeGreaterThan(finance("BIZ1102"));
  const draft = design(data, { ...opts, count: 8 });
  const rows = planned(draft.plan);
  expect(rows.some((c) => c.code === "YCS1001" || c.code === "YCS1002")).toBe(
    true,
  );
  expect(rows.some((c) => c.code === "BIZ1101")).toBe(true);
  expect(rows.filter((c) => c.category === "채플").length).toBe(4);
  expect(rows.every((c) => !c.code.startsWith("EEE"))).toBe(true);
  expect(draft.chosen.every((s) => sum(s.courses) <= 18)).toBe(true);
});

test("cross-credit fulfills two categories with one entry and never doubles total credits", () => {
  const data = student("경영학과");
  const c = catalogFor(data.profile).find((c) => c.code === "BIZ1101")!;
  const row = { ...c, year: 2026, term: "1학기", grade: "A0", id: "a" };
  const result = evaluate(data.profile, [row]);
  for (const id of ["total", "liberal", "major", "core"])
    expect(result.find((r) => r.id === id)?.current).toBe(3);
  expect(result.find((r) => r.id === "areas")?.current).toBe(1);
  expect(
    evaluate({ ...student("경제학부").profile, track: "복수전공" }, [row]).find(
      (r) => r.id === "major",
    )?.current,
  ).toBe(0);
  const draft = design({ ...data, courses: [row] }, { ...opts, count: 2 });
  expect(draft.review.length).toBeGreaterThan(0);
  expect(
    planned(draft.plan).some(
      (c) => c.code === row.code || draft.review.some((s) => s.code === c.code),
    ),
  ).toBe(false);
  expect(draft.results.find((r) => r.id === "total")?.current).toBe(
    3 + sum(planned(draft.plan)),
  );
});
test("all dual profiles with published first major credits keep their separate review", () => {
  const dual = programs.filter((p) => p.double);
  expect(dual).toHaveLength(394);
  for (const p of dual) {
    const data = student(p.department, p.year);
    const results = evaluate({ ...data.profile, track: "복수전공" }, []);
    expect(results.find((r) => r.id === "major")?.required).toBe(p.double);
    expect(results.find((r) => r.id === "review")?.description).toContain(
      "제2전공",
    );
  }
});
test("학과를 바꾸면 이전 학과 전공 과목은 새 학과 전공으로 세지 않는다", () => {
  const profile = (department: string) => ({
    ...emptyData.profile,
    department,
    year: 2023,
    track: "단일전공",
  });
  const eee = catalogFor(profile("전기전자공학부"));
  const ell = catalogFor(profile("영어영문학과")).find(
    (c) => c.category === "전공필수",
  )!;
  const taken = (code: string, rows = eee, extra = {}) => ({
    ...rows.find((c) => c.code === code)!,
    id: code,
    year: 2023,
    term: "1학기",
    grade: "A0",
    ...extra,
  });
  const courses = [
    taken("EEE2010"),
    // 성적표에서 불러온 과목처럼 소속 학과 정보가 없어도 학정번호로 구분한다.
    taken("EEE2040", eee, { department: undefined }),
    taken(ell.code, [ell]),
  ];
  const results = evaluate(profile("영어영문학과"), courses);
  const of = (id: string) => results.find((r) => r.id === id)!;
  expect(of("major").current).toBe(ell.credits);
  expect(of("required").current).toBe(ell.credits);
  expect(of("major").courses.map((c) => c.code)).toEqual([ell.code]);
  expect(of("total").current).toBe(6 + ell.credits);
  // 원래 학과에서는 그대로 전공으로 센다.
  const own = evaluate(profile("전기전자공학부"), courses);
  expect(own.find((r) => r.id === "major")!.current).toBe(6);
  // 결과에 담긴 과목은 저장된 원본 객체다.
  expect(of("total").courses).toContain(courses[0]);
});
test("교차인정 과목은 대학요람 한도 안에서 전공선택으로 센다", () => {
  const profile = (department: string, year = 2026) => ({
    ...emptyData.profile,
    department,
    year,
    track: "단일전공",
  });
  let n = 0;
  const row = (code: string, extra: Partial<Course> = {}): Course => ({
    id: code + n++,
    code,
    name: code,
    credits: 3,
    level: Number(code[3]) * 1000,
    category: "일반선택",
    year: 2026,
    term: "1학기",
    grade: "A0",
    ...extra,
  });
  const of = (rs: ReturnType<typeof evaluate>, id: string) =>
    rs.find((r) => r.id === id)!;
  // 영어영문학과: UIC 비교문학 지정 과목은 2과목(6학점)까지.
  const clc = [
    row("CLC2107"),
    row("CLC2402", { term: "2학기" }),
    row("CLC3703", { year: 2027 }),
  ];
  const ell = evaluate(profile("영어영문학과"), clc);
  expect(of(ell, "major").current).toBe(6);
  expect(of(ell, "major").courses.map((c) => c.code)).toEqual([
    "CLC2107",
    "CLC2402",
  ]);
  // 계획 과목도 같은 한도를 나눠 쓴다.
  const planned = evaluate(profile("영어영문학과"), clc.slice(0, 1), [
    row("CLC4702", { year: 2027 }),
    row("CLC4707", { year: 2027, term: "2학기" }),
  ]);
  expect(of(planned, "major").current).toBe(6);
  // 경제학부: 경영대학 3과목 중 최대 6학점.
  const eco = evaluate(profile("경제학부"), [
    row("BIZ1101", { category: "전공기초" }),
    row("BIZ3108", { term: "2학기" }),
    row("BIZ2119", { year: 2027 }),
  ]);
  expect(of(eco, "major").current).toBe(6);
  // 천문우주학과 교과과정표의 고등미적분학은 다른 학과 학정번호여도 전공기초다.
  const ast = evaluate(profile("천문우주학과"), [
    row("MAT2001", { category: "전공기초" }),
    row("PHY3110"),
    row("PHY3111"),
    row("PHY2103"),
  ]);
  expect(of(ast, "major").current).toBe(9);
  // 교양으로 분류한 과목은 교차인정 대상으로 끌어오지 않는다.
  const liberal = evaluate(profile("영어영문학과"), [
    row("CLC2107", { category: "선택교양" }),
  ]);
  expect(of(liberal, "major").current).toBe(0);
});
test("과목별로 현재 학과 전공 인정을 직접 지정할 수 있다", () => {
  const profile = {
    ...emptyData.profile,
    department: "영어영문학과",
    year: 2026,
    track: "단일전공",
  };
  const base = {
    credits: 3,
    level: 2000,
    year: 2026,
    term: "1학기",
    grade: "A0",
  };
  const eee: Course = {
    ...base,
    id: "e",
    code: "EEE2010",
    name: "기초회로이론",
    category: "전공필수",
  };
  const ell: Course = {
    ...base,
    id: "l",
    code: "ELL2101",
    name: "영어학입문",
    category: "전공필수",
  };
  const major = (rows: Course[]) =>
    evaluate(profile, rows).find((r) => r.id === "major")!.current;
  expect(major([eee, ell])).toBe(3);
  expect(major([{ ...eee, countsAsMajor: true }, ell])).toBe(6);
  expect(major([eee, { ...ell, countsAsMajor: false }])).toBe(0);
  expect(majorNote(profile, [eee], "e")?.kind).toBe("outside");
});
