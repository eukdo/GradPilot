import { test, expect } from "vitest";
import { design } from "@/lib/server/design";
import {
  creditMix,
  fields,
  fitPreferences,
  type Options,
} from "@/lib/recommender";
import { planned, sum, activePlan } from "@/lib/academic";
import { sample } from "./transcript";
import { emptyData } from "./transcript";
import model from "@/lib/schools/yonsei/data/course-embeddings.json";
import { catalog } from "@/lib/catalog";
const config: Options = {
  start: { year: 2027, term: "1학기" },
  count: 2,
  limit: 15,
  useGrades: false,
  interests: [fields[0]],
  extend: false,
};
test("senior plans mix regular liberal courses with major credits even after completing general requirements", () => {
  const draft = design(sample, config);
  expect(draft.chosen).toHaveLength(2);
  for (const s of draft.chosen) {
    expect(creditMix(s.courses)).toEqual({
      majorCredits: 9,
      liberalCredits: 6,
      other: 0,
    });
    const breadth = s.courses.filter((c) => c.category === "필수교양");
    expect(new Set(breadth.map((c) => c.area)).size).toBe(2);
    expect(
      breadth.every((c) => draft.reasons[c.id].includes("남은 총학점 보충")),
    ).toBe(true);
  }
  for (const liberalTarget of [3, 6, 9] as const) {
    const plan = design(sample, { ...config, count: 1, liberalTarget });
    expect(creditMix(plan.chosen[0].courses).liberalCredits).toBe(
      liberalTarget,
    );
  }
});
test("a final missing required major takes precedence over optional general education", () => {
  const data = structuredClone(sample);
  const passed = planned(activePlan(data)).filter((c) => c.code !== "EEE4610");
  data.courses.push(...passed.map((c) => ({ ...c, grade: "P" })));
  const draft = design(data, {
    ...config,
    start: { year: 2029, term: "1학기" },
    liberalTarget: 9,
  });
  expect(planned(draft.plan).map((c) => c.code)).toEqual(["EEE4610"]);
});
test("every course and interest has a learned multilingual E5 vector", () => {
  for (const code of [...catalog.map((c) => c.code), ...fields])
    expect((model.vectors as Record<string, number[]>)[code]).toHaveLength(384);
  const ai = fitPreferences(sample, [fields[0]], false);
  const chips = fitPreferences(sample, [fields[1]], false);
  expect(ai("EEE4423")).toBeGreaterThan(ai("EEE4621"));
  expect(chips("EEE4621")).toBeGreaterThan(chips("EEE4423"));
  expect(fitPreferences(sample, [fields[0]], true)("EEE4423")).not.toBe(
    ai("EEE4423"),
  );
});
test("constraints survive interest changes and exclude redundant credit", () => {
  const ai = design(sample, config);
  const chips = design(sample, { ...config, interests: [fields[1]] });
  expect(planned(ai.plan).map((c) => c.code)).toContain("EEE4423");
  expect(planned(chips.plan).map((c) => c.code)).toContain("EEE4621");
  for (const plan of [ai.plan, chips.plan]) {
    const codes = planned(plan).map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(expect.arrayContaining(["EEE3313", "EEE4610"]));
    expect(
      planned(plan).some(
        (c) => c.category === "채플" || c.name.includes("심화"),
      ),
    ).toBe(false);
    for (const s of plan.semesters)
      expect(sum(s.courses)).toBeLessThanOrEqual(15);
  }
});
test("a satisfied plan has no extra semesters and unsupported profiles fail closed", () => {
  const extended = design(sample, {
    ...config,
    extend: true,
    start: { year: 2029, term: "1학기" },
  });
  expect(extended.chosen).toHaveLength(0);
  expect(extended.plan.semesters).toEqual(activePlan(sample).semesters);
  expect(() =>
    design({ ...sample, profile: { ...sample.profile, year: 2021 } }, config),
  ).toThrow();
});
test("first-time planning keeps course sequences in order and does not invent credits", () => {
  const { chosen, results } = design(emptyData, {
    ...config,
    count: 8,
    limit: 18,
  });
  const codes = chosen.map((s) => s.courses.map((c) => c.code));
  expect(codes[0]).toContain("MAT1011");
  expect(codes[0]).not.toContain("MAT2016");
  expect(codes.flat().filter((c) => c === "UCA1101")).toHaveLength(4);
  // 전 학과 공통 후보에 기독교의 이해 영역이 포함되어 계획으로 채울 수 있다.
  expect(results.find((r) => r.id === "religion")?.status).toBe(
    "계획 반영 시 충족",
  );
});
