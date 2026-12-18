// 여러 학교 구조: 학교 목록, 학교별 공통 요건 켜기·끄기, 학교 없는 학적 처리.
import { describe, expect, test } from "vitest";
import { evaluate, policyFor, type RuleSet } from "@/lib/engine";
import {
  defaultSchool,
  programFor,
  rulesFor,
  schoolLabel,
  schoolOf,
  schools,
} from "@/lib/schools";
import { commonRequirement } from "@/lib/schools/common";
import { schoolMeta } from "@/lib/schools/meta";
import type { CommonRequirements } from "@/lib/schools/types";
import { uid, type Course, type Profile } from "@/lib/types";

const yonseiProfile: Profile = {
  school: "연세대학교 신촌캠퍼스",
  department: "경영학과",
  year: 2024,
  track: "단일전공",
  scale: 4.3,
};

describe("학교 목록", () => {
  test("가벼운 학교 목록과 실제 목록의 순서·이름이 같다", () => {
    expect(schoolMeta.map((s) => [s.id, s.name])).toEqual(
      schools.map((s) => [s.id, s.name]),
    );
    for (const meta of schoolMeta) {
      const years = schoolOf({ school: meta.name })!.programs.map(
        (p) => p.year,
      );
      expect([Math.min(...years), Math.max(...years)]).toEqual([...meta.years]);
    }
  });
  test("학적의 학교 이름으로 학교·학과·규칙을 찾는다", () => {
    expect(schoolOf(yonseiProfile)?.id).toBe("yonsei");
    expect(programFor(yonseiProfile)?.department).toBe("경영학과");
    expect(rulesFor(yonseiProfile)?.profile.school).toBe(defaultSchool.name);
    expect(schoolLabel(yonseiProfile)).toBe("연세대");
  });
  test("등록되지 않은 학교는 규칙 없이 참고 학점만 낸다", () => {
    const other = { ...yonseiProfile, school: "영남대학교" };
    expect(schoolOf(other)).toBeUndefined();
    expect(programFor(other)).toBeUndefined();
    expect(schoolLabel(other)).toBe("영남대학교");
    expect(policyFor(other)).toBe(defaultSchool.policy);
    const course: Course = {
      id: uid(),
      code: "ABC1001",
      name: "과목",
      category: "전공선택",
      credits: 3,
      level: 1,
      year: 2024,
      term: "1학기",
      grade: "A0",
    };
    const [total] = evaluate(other, [course]);
    expect(total).toMatchObject({ id: "total", current: 3, verified: false });
  });
});

describe("학교별 공통 요건", () => {
  test("설정이 없는 학교에는 채플·종교·RC 요건이 생기지 않는다", () => {
    const none: CommonRequirements = {};
    for (const id of [
      "chapel",
      "religion",
      "writing",
      "residential",
      "service",
    ] as const)
      expect(commonRequirement(none, id)).toBeUndefined();
  });
  test("켜진 요건은 학과 예외로 덮어쓸 수 있다", () => {
    const chapel = commonRequirement(defaultSchool.common, "chapel", {
      required: 2,
    });
    expect(chapel).toMatchObject({ id: "chapel", required: 2, unit: "회" });
    const rc = commonRequirement(defaultSchool.common, "residential", {
      required: 1,
      slots: [["UCR1007"]],
    });
    expect(rc).toMatchObject({ id: "rc", required: 1 });
    expect(rc?.description).toContain("YONSEI RC 101");
  });
  test("연세대 학과 규칙에 채플·기독교 요건이 들어간다", () => {
    const ids = rulesFor(yonseiProfile)!.requirements.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["chapel", "religion", "rc"]));
  });
  test("다른 학교의 규칙 묶음도 같은 엔진으로 판정한다", () => {
    const profile: Profile = {
      ...yonseiProfile,
      school: "예시대학교",
      department: "예시학과",
    };
    const rules: RuleSet = {
      profile: {
        school: profile.school,
        department: profile.department,
        year: profile.year,
        track: profile.track,
      },
      revision: "test",
      source: "예시 요람",
      sources: [],
      ...defaultSchool.policy,
      gradePolicy: { ...defaultSchool.policy.gradePolicy, repeatable: [] },
      requirements: [
        {
          id: "total",
          title: "총 이수 학점",
          required: 6,
          unit: "학점",
          description: "",
          verified: true,
        },
      ],
    };
    const course = (code: string): Course => ({
      id: uid(),
      code,
      name: code,
      category: "전공선택",
      credits: 3,
      level: 1,
      year: 2024,
      term: "1학기",
      grade: "B0",
    });
    const result = evaluate(
      profile,
      [course("ABC1001"), course("ABC1002")],
      undefined,
      [rules],
    );
    expect(result.map((r) => [r.id, r.status])).toEqual([["total", "충족"]]);
  });
});
