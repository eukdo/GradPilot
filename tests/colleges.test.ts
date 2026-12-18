import { test, expect } from "vitest";
import { programs, type Program } from "@/lib/programs";
import {
  designationsFor,
  sectionFor,
  designatedCategory,
} from "@/lib/program-designations";
import { catalogFor } from "@/lib/program-courses";
import { evaluate, hasCurriculum } from "@/lib/engine";
import { initialProfile, type Course } from "@/lib/types";
import extracted from "@/lib/program-requirements.json";

const profileOf = (p: Program, track = "단일전공") => ({
  ...initialProfile,
  department: p.department,
  year: p.year,
  track,
});
const colleges = [...new Set(programs.map((p) => p.college))];

function sampleStudent(p: Program, skip?: string) {
  // A student who took the first course of every designated slot, as listed in the
  // department's own catalog for that cohort.
  const catalog = catalogFor(profileOf(p));
  const d = designationsFor(p);
  const courses: Course[] = [];
  for (const slot of [...d.core, ...d.required]) {
    if (slot[0] === skip) continue;
    // UIC 전공이 필수로 요구하는 UIC 선택 과목(Introduction to Economics 등)은 전공 목록에 없다.
    const subject =
      catalog.find((c) => slot.includes(c.code)) ??
      (p.department.startsWith("UIC ")
        ? {
            code: slot[0],
            name: slot[0],
            category: "선택교양",
            credits: 3,
            level: 1000,
          }
        : undefined);
    expect(subject, p.year + p.department + " " + slot.join("/")).toBeDefined();
    courses.push({
      ...subject!,
      id: subject!.code,
      grade: "A0",
      year: p.year + 1,
      term: "1학기",
    });
  }
  return courses;
}

test("the extracted bulletin data covers every cohort and keeps page provenance", () => {
  const data = extracted as unknown as Record<string, { pages: number[] }[]>;
  for (let year = 2022; year <= 2026; year++) {
    expect(data[year].length, String(year)).toBeGreaterThan(55);
    for (const s of data[year]) expect(s.pages.length).toBeGreaterThan(0);
  }
});

test("every college has at least one sample student judged by its own designations", () => {
  const covered: string[] = [];
  for (const college of colleges) {
    const sample = programs
      .filter((p) => p.college === college)
      .sort((a, b) => b.year - a.year)
      .find((p) => {
        const d = designationsFor(p);
        return d.core.length + d.required.length > 0;
      });
    if (!sample) continue;
    covered.push(college);
    const d = designationsFor(sample);
    const slots = [...d.core, ...d.required];
    const done = evaluate(profileOf(sample), sampleStudent(sample));
    const specified = done.find((r) => r.id === "specified")!;
    expect(specified.required, college).toBe(slots.length);
    expect(specified.status, college + " " + sample.department).toBe("충족");

    // Dropping one designated course leaves exactly that slot open.
    const skipped = slots[0][0];
    const partial = evaluate(profileOf(sample), sampleStudent(sample, skipped));
    const open = partial.find((r) => r.id === "specified")!;
    expect(open.status).toBe("미충족");
    expect(open.current).toBe(slots.length - 1);
  }
  expect(covered.sort()).toEqual(
    [
      "문과대학",
      "상경대학",
      "경영대학",
      "이과대학",
      "공과대학",
      "생명시스템대학",
      "인공지능융합대학",
      "신과대학",
      "사회과학대학",
      "생활과학대학",
      "교육과학대학",
      "음악대학",
      "간호대학",
      "글로벌인재대학",
      "언더우드국제대학",
      "약학대학",
    ].sort(),
  );
  // 의과·치과는 예과 표에 본과 과목이 섞여 지정 과목 합계가 공시 학점과 맞지 않으므로
  // 지정 과목을 추정하지 않고 학점 규칙과 진급·졸업 조건 메모만 보여 준다.
  for (const college of colleges.filter((c) => !covered.includes(c)))
    for (const p of programs.filter((p) => p.college === college))
      expect(
        evaluate(profileOf(p), []).some((r) => r.id === "specified"),
        p.department,
      ).toBe(false);
});

test("designations always add up to the published 전공기초·전공필수 credits", () => {
  for (const p of programs) {
    const d = designationsFor(p);
    const s = sectionFor(p);
    if (!s || d.corrected) continue;
    const credits = (slots: string[][]) =>
      slots.reduce(
        (n, slot) => n + Math.max(...slot.map((c) => s.credits[c] ?? 0)),
        0,
      );
    if (d.core.length)
      expect(credits(d.core), p.year + p.department).toBe(p.parts![0]);
    if (d.required.length)
      expect(credits(d.required), p.year + p.department).toBe(p.parts![1]);
  }
});

test("course classification and graduation judgement use the same designated list", () => {
  for (const p of programs.filter((p) => p.year === 2026)) {
    const d = designationsFor(p);
    const catalog = new Map(catalogFor(profileOf(p)).map((c) => [c.code, c]));
    for (const code of [...d.core, ...d.required].flat()) {
      const c = catalog.get(code);
      if (!c) continue;
      expect(c.category, p.department + " " + code).toBe(
        designatedCategory(p, code),
      );
    }
  }
});

test("all departments share one judgement path, including the former EE special case", () => {
  const ids = (p: Program, track?: string) =>
    evaluate(profileOf(p, track), []).map((r) => r.id);
  for (const p of programs) {
    expect(hasCurriculum(profileOf(p)), p.year + p.department).toBe(true);
    const list = ids(p);
    expect(list[0]).toBe("total");
    expect(list.at(-1)).toBe("review");
  }
  const ee = programs.find(
    (p) => p.department === "전기전자공학부" && p.year === 2022,
  )!;
  // 이전 NON-ABEEK 전용 표를 쓰던 학적도 같은 공과대학 규칙과 요람 추출 결과로 판정한다.
  expect(ids(ee, "단일전공 (NON-ABEEK)")).toEqual(ids(ee));
  const results = evaluate(profileOf(ee), []);
  expect(results.find((r) => r.id === "specified")?.required).toBe(10);
  expect(results.find((r) => r.id === "lab")?.required).toBe(1);
  expect(results.find((r) => r.id === "note-design")?.verified).toBe(false);
});

test("footnoted substitutions count in place of the designated course", () => {
  const ee = programs.find(
    (p) => p.department === "전기전자공학부" && p.year === 2022,
  )!;
  const courses = sampleStudent(ee, "EEE4610");
  courses.push({
    code: "ENG4005",
    name: "AIM캡스톤디자인",
    category: "전공선택",
    credits: 3,
    level: 4000,
    id: "aim",
    grade: "P",
    year: 2025,
    term: "1학기",
  });
  expect(
    evaluate(profileOf(ee), courses).find((r) => r.id === "specified")?.status,
  ).toBe("충족");
});

test("UIC programs use the Common Curriculum and the stated major requirements", () => {
  const ids = (dep: string, year: number) =>
    evaluate(
      profileOf(programs.find((p) => p.department === dep && p.year === year)!),
      [],
    );
  const econ = ids("UIC 경제학전공", 2024);
  for (const id of [
    "chapel",
    "religion",
    "rc",
    "writing",
    "civilization",
    "lhp",
    "reasoning",
    "literacy",
    "seminar",
  ])
    expect(
      econ.some((r) => r.id === id),
      id,
    ).toBe(true);
  expect(econ.find((r) => r.id === "seminar")?.required).toBe(4);
  expect(econ.find((r) => r.id === "specified")?.required).toBe(7);
  const nano = ids("UIC 나노과학공학전공", 2024);
  expect(nano.find((r) => r.id === "seminar")?.required).toBe(2);
  expect(nano.find((r) => r.id === "science")?.required).toBe(6);
  expect(nano.some((r) => r.id === "literacy")).toBe(false);
  // CLC와 PSIR은 필수 과목 없이 전공 학점만 요구한다.
  expect(
    ids("UIC 비교문학과문화전공", 2026).some((r) => r.id === "specified"),
  ).toBe(false);
  // 2025~2026 JCL은 네 과목 중 세 과목이다.
  const jcl = programs.find(
    (p) => p.department === "UIC 사회정의리더십전공" && p.year === 2026,
  )!;
  expect(designationsFor(jcl).required).toHaveLength(3);
  expect(new Set(designationsFor(jcl).required.flat()).size).toBe(4);
});

test("medical and nursing programs show their progression conditions", () => {
  const notes = (dep: string, year: number) =>
    evaluate(
      profileOf(programs.find((p) => p.department === dep && p.year === year)!),
      [],
    );
  const med = notes("의예과", 2024);
  expect(med.find((r) => r.id === "progress")?.verified).toBe(false);
  expect(med.find((r) => r.id === "med-statistics")?.required).toBe(3);
  expect(
    notes("의학과", 2022).find((r) => r.id === "progress")?.description,
  ).toContain("160학점");
  expect(
    notes("간호학과", 2025).find((r) => r.id === "specified"),
  ).toBeDefined();
  expect(
    notes("약학과", 2022).find((r) => r.id === "pharmacy-science")?.required,
  ).toBe(5);
});
