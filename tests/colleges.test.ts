import { test, expect } from "vitest";
import { programs, type Program } from "@/lib/schools/yonsei/programs";
import {
  designationsFor,
  sectionFor,
  designatedCategory,
} from "@/lib/schools/yonsei/program-designations";
import { catalogFor } from "@/lib/program-courses";
import { evaluate, hasCurriculum } from "@/lib/engine";
import { initialProfile, type Course } from "@/lib/types";
import extracted from "@/lib/schools/yonsei/data/program-requirements.json";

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
  // 매 학기 듣는 과목(전공실기 등)은 같은 학정번호로 여러 칸을 채우므로 학기를 나눠 넣는다.
  const taken = new Map<string, number>();
  for (const slot of [...d.core, ...d.required, ...d.elective]) {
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
    const n = taken.get(subject!.code) ?? 0;
    taken.set(subject!.code, n + 1);
    courses.push({
      ...subject!,
      id: subject!.code + "-" + n,
      grade: "A0",
      year: p.year + 1 + Math.floor(n / 2),
      term: n % 2 ? "2학기" : "1학기",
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
    const slots = [...d.core, ...d.required, ...d.elective];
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
      "의과대학",
      "치과대학",
    ].sort(),
  );
  // 지정 과목이 없는 과정(의학과·치의학과 본과 등)은 지정 과목 요건을 만들지 않는다.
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
  // NON-ABEEK 학적도 같은 경로를 쓰고, program-overrides.json의 확인된 규칙만 더한다.
  const nonAbeek = ids(ee, "단일전공 (NON-ABEEK)");
  expect(nonAbeek.filter((id) => !extraIds.includes(id))).toEqual(
    ids(ee).filter((id) => !extraIds.includes(id)),
  );
  expect(nonAbeek.at(-1)).toBe("review");
  const results = evaluate(profileOf(ee), []);
  expect(results.find((r) => r.id === "specified")?.required).toBe(10);
  expect(results.find((r) => r.id === "lab")?.required).toBe(1);
  expect(results.find((r) => r.id === "note-design")?.verified).toBe(false);
});

const extraIds = ["physics", "science", "choices"];
const ee2022 = () =>
  programs.find((p) => p.department === "전기전자공학부" && p.year === 2022)!;
const row = (code: string, credits = 3, grade = "A0"): Course => ({
  code,
  name: code,
  category: code.startsWith("EEE") ? "전공선택" : "필수교양",
  credits,
  level: Number(code[3]) * 1000,
  id: code,
  grade,
  year: 2024,
  term: "1학기",
});

test("EE 2022 NON-ABEEK restores the engineering math, science and elective list rules", () => {
  const ee = ee2022();
  const find = (track: string, id: string, courses: Course[] = []) =>
    evaluate(profileOf(ee, track), courses).find((r) => r.id === id);
  const nonAbeek = "단일전공 (NON-ABEEK)";
  // 일반 단일전공은 공과대학 공통 규칙 그대로다.
  expect(find("단일전공", "math")?.required).toBe(6);
  for (const id of extraIds) expect(find("단일전공", id)).toBeUndefined();

  expect(find(nonAbeek, "math")?.required).toBe(15);
  expect(find(nonAbeek, "math")?.missing).toEqual([
    "MAT1011",
    "MAT1012",
    "MAT2016",
    "MAT2017",
    "ENG1108",
  ]);
  const math = ["MAT1013", "MAT1014", "MAT2016", "MAT2017", "ENG1108"].map(
    (c) => row(c),
  );
  expect(find(nonAbeek, "math", math)?.status).toBe("충족");
  expect(find(nonAbeek, "math", math.slice(0, 4))?.status).toBe("미충족");

  const physics = [row("PHY1016"), row("PHY1012")];
  expect(find(nonAbeek, "physics", physics)?.status).toBe("충족");
  expect(find(nonAbeek, "physics", physics.slice(0, 1))?.status).toBe("미충족");

  // 화학·생물은 서로 다른 두 칸이어야 한다. 기본과 심화는 한 칸이다.
  expect(
    find(nonAbeek, "science", [row("CHE1011"), row("BIO1012")])?.status,
  ).toBe("충족");
  expect(
    find(nonAbeek, "science", [row("CHE1011"), row("CHE1014")])?.status,
  ).toBe("미충족");

  // 전공선택 지정 목록 9과목(27학점). 지정 실험은 세지 않는다.
  const list = [
    "EEE2112",
    "EEE3543",
    "EEE3547",
    "EEE3410",
    "EEE3430",
    "EEE3450",
    "EEE3510",
    "EEE3530",
    "EEE3210",
  ].map((c) => row(c));
  const lab = row("EEE4549");
  expect(find(nonAbeek, "choices", list)?.status).toBe("충족");
  expect(find(nonAbeek, "choices", [...list.slice(0, 8), lab])?.status).toBe(
    "미충족",
  );
  // 옛 학정번호는 새 번호로 인정한다(EEE2110 → EEE3543).
  expect(
    find(nonAbeek, "choices", [
      ...list.slice(0, 1),
      row("EEE2110"),
      ...list.slice(2),
    ])?.status,
  ).toBe("충족");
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
