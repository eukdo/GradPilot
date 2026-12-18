import { test, expect } from "vitest";
import {
  earned,
  evaluate,
  gpa,
  needed,
  retakeBalance,
  basePolicy,
} from "@/lib/engine";
import { catalog } from "@/lib/catalog";
import { sample, emptyData } from "./transcript";
import {
  estimate,
  activePlan,
  planned,
  warnings,
  diagnosis,
  planCapacity,
} from "@/lib/academic";
import { generate } from "@/lib/server/design";
import { type Course } from "@/lib/types";
const profile = emptyData.profile;
const row = (code: string, grade = "A+", year = 2025): Course => ({
  ...catalog.find((x) => x.code === code)!,
  id: code + year,
  grade,
  term: "1학기",
  year,
});
const demo = sample.courses;
test("재수강권은 동일과목 이력과 명시적 재수강을 한 번씩만 차감한다", () => {
  const records = [
    row("EEE2010", "C0", 2023),
    { ...row("EEE2010", "B0", 2024), retake: true },
    row("EEE2010", "A0", 2025),
    { ...row("EEE2040"), retake: true },
    { ...row("EEE2010", "W", 2026), retake: true },
    { ...row("EEE2010", "이수 중", 2027), retake: true },
    { ...row("EEE2010", "C0", 2028), retake: true, accepted: false },
    { ...row("EEE2010", "P"), category: "채플", retake: true },
    row("EEE3310", "F", 2023),
    { ...row("EEE3310", "B0", 2024), retake: false },
  ];
  expect(retakeBalance(records.reverse()).remaining).toBe(3);
  expect(
    retakeBalance(
      Array.from({ length: 8 }, (_, i) => ({
        ...row("EEE2010", "C0", 2018 + i),
        retake: true,
      })),
    ).remaining,
  ).toBe(0);
});
test("총학점만 채우면 세부 미충족이 남고 별도 확인 사항은 분리된다", () => {
  const rows = Array.from({ length: 44 }, (_, i) => ({
    ...row("EEE2010"),
    id: "other" + i,
    code: "TST" + (1000 + i),
    category: "일반선택",
    credits: 3,
  }));
  const state = diagnosis(evaluate(profile, rows), 2)!;
  expect(state.remaining).toBe(0);
  expect(state.pending.some((r) => r.id === "required")).toBe(true);
  expect(state.manual.some((r) => r.id === "review")).toBe(true);
  expect(
    diagnosis(evaluate({ ...profile, department: "미등록" }, rows), 2),
  ).toBeUndefined();
});
test("계획에서 휴학은 제외하고 한도 초과는 다른 학기 여유로 상쇄하지 않는다", () => {
  const plan = activePlan(sample);
  const first = {
    ...plan.semesters[0],
    leave: false,
    limit: 1,
    courses: [row("EEE2010")],
  };
  const capacity = planCapacity({
    ...plan,
    semesters: [
      first,
      { ...first, leave: true },
      { ...first, courses: [], limit: 12 },
    ],
  });
  expect(capacity.room).toBe(12);
  expect(capacity.overloaded).toHaveLength(1);
  expect(capacity.terms).toBe(2);
  expect(diagnosis(evaluate(profile, demo), 3)?.average).toBe(12.4);
});
test("원본 성적과 계획 분리", () => {
  const now = evaluate(profile, demo);
  expect(earned(demo)).toBe(93);
  expect(now.find((r) => r.id === "specified")?.missing).toEqual(
    expect.arrayContaining(["EEE3313", "EEE4610"]),
  );
  const future = evaluate(profile, demo, planned(activePlan(sample)));
  expect(future.find((r) => r.id === "specified")?.status).toBe(
    "계획 반영 시 충족",
  );
  expect(estimate(sample)).toBe("2028년 1학기");
  expect(now.find((r) => r.id === "liberal")?.status).toBe("충족");
  expect(now.find((r) => r.id === "review")?.status).toBe("확인 필요");
  expect(now.find((r) => r.id === "note-design")?.status).toBe("확인 필요");
});
test("교과목 중복, 상위단위 동시 인정", () => {
  const c = row("EEE4610");
  const rows = evaluate(profile, [c, { ...c, code: "EEE4610-01" }]);
  for (const id of ["required", "upper", "total"])
    expect(rows.find((r) => r.id === id)?.current).toBe(3);
  expect(rows.find((r) => r.id === "specified")?.current).toBe(1);
});
test("채플 반복은 학기별 한 번, P 인정, NP 및 불인정 제외", () => {
  const c = row("UCA1101", "P");
  const rows = [
    c,
    c,
    { ...c, year: 2024 },
    row("EEE2113", "NP"),
    { ...row("EEE2020"), accepted: false },
  ];
  expect(earned(rows)).toBe(1);
  expect(gpa(rows, 4.3)).toBe(0);
  expect(evaluate(profile, rows).find((r) => r.id === "chapel")?.current).toBe(
    2,
  );
});
test("재수강과 평점 상한", () => {
  const courses = [
    row("EEE2010", "F", 2023),
    { ...row("EEE2010"), retake: true },
  ];
  expect(earned(courses)).toBe(3);
  expect(gpa(courses, 4.3)).toBe(4);
  expect(gpa([row("EEE2010"), row("MAT1011", "C0")], 4.3, true)).toBeCloseTo(
    4.3,
  );
  expect(gpa([row("EEE2010"), row("MAT1011", "C0")], 4.5)).toBeCloseTo(3.25);
  expect(needed([row("EEE2010", "C0")], 4.3, 4, 3)).toBeGreaterThan(4.3);
  expect(needed([row("EEE2010", "B0")], 4.3, 3.5, 3)).toBeCloseTo(4);
});
test("다른 학번과 다전공은 검증한 규칙이 없으면 유보", () => {
  for (const extra of [
    { track: "부전공" },
    { year: 2021 },
    { track: "단일전공 (ABEEK)" },
  ])
    expect(
      evaluate({ ...profile, ...extra }, demo).every((r) => !r.verified),
    ).toBe(true);
});
test("선택 조건, 인정학점, 재학 상태", () => {
  const rows = [row("CHE1011", "인정"), row("EEE4549", "이수 중")];
  expect(evaluate(profile, rows).find((r) => r.id === "lab")?.status).toBe(
    "이수 중",
  );
  expect(evaluate(profile, rows, []).find((r) => r.id === "total")?.current).toBe(
    6,
  );
  expect(evaluate(profile, rows, []).find((r) => r.id === "lab")?.status).toBe(
    "계획 반영 시 충족",
  );
});
test("계획 추천과 과부하", () => {
  const plan = generate(emptyData),
    s = plan.semesters[0];
  expect(s.courses.length).toBeGreaterThan(0);
  expect(warnings({ ...s, limit: 1 }, emptyData, plan)).toContain(
    "최대 학점을 초과했습니다.",
  );
  expect(
    evaluate(profile, []).find((r) => r.id === "total")?.sources?.length,
  ).toBeGreaterThan(0);
});
test("학정번호 분반, 대체 과목과 편입 기준", () => {
  const transfer = evaluate({ ...profile, transfer: 3 }, [
    row("UCA1101", "P"),
    row("UCA1101", "P", 2024),
  ]);
  // 편입 기준은 학과마다 달라 공통 판정에서 유보하고 취득 학점만 보여 준다.
  expect(transfer).toHaveLength(1);
  expect(transfer[0].verified).toBe(false);
  expect(transfer[0].status).toBe("확인 필요");
  const writing = row("UCA1203");
  expect(earned([writing, { ...writing, code: "YCB1101-01-00" }])).toBe(3);
  expect(
    evaluate(profile, [row("MAT1013"), row("MAT1011")]).find(
      (r) => r.id === "math",
    )?.current,
  ).toBe(3);
});
test("F 재수강 기회 사용 여부와 성적 하락", () => {
  const a = row("EEE2010", "F", 2023);
  const b = { ...row("EEE2010", "A0"), retake: false };
  expect(gpa([a, b], 4.3)).toBe(2);
  expect(gpa([a, { ...b, retake: true }], 4.3)).toBe(4);
  expect(
    earned([
      { ...a, grade: "A0" },
      { ...b, grade: "F", retake: true },
    ]),
  ).toBe(0);
});
test("학교별 규칙 추가 시 복수전공 필수 과목 및 면제", () => {
  const extra = { ...profile, track: "복수전공" };
  const custom = {
    ...basePolicy,
    revision: "테스트",
    source: "테스트",
    sources: [],
    profile: extra,
    requirements: [
      {
        id: "alt",
        title: "공통",
        required: 3,
        unit: "학점",
        description: "테스트용 규칙",
        verified: true,
        any: [{ codes: ["EEE2010"] }, { codes: ["EEE2030"] }],
      },
    ],
  };
  expect(evaluate(extra, [row("EEE2010")], undefined, [custom])[0].status).toBe(
    "충족",
  );
  expect(evaluate(extra, [row("MAT1011")], undefined, [custom])[0].status).toBe(
    "미충족",
  );
});
