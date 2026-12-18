import { expect, test } from "vitest";
import { emptyData, sample } from "./transcript";
import { design } from "@/lib/recommender";
import { normalize } from "@/lib/cloudData";
import { periods, parseSectionTable } from "@/lib/section-rows.mjs";
import {
  arrange,
  scheduleFor,
  collisionWarnings,
  asSections,
  type SectionRow,
} from "@/lib/timetable";
import { planned } from "@/lib/academic";
import sections from "@/lib/yonsei-sections.json";
import { linksFrom } from "../server/yonsei.mjs";
const options = {
  start: { year: 2026, term: "1학기" },
  count: 2,
  limit: 18,
  interests: ["문학과 창작"],
  useGrades: false,
  extend: false,
};
test("연세포탈 이론·실습 및 복수 요일을 모두 보존하고 불완전한 표기는 거절", () => {
  expect(periods("월7,8,수8")).toEqual([8, 9, 73]);
  expect(periods("화9,10(화11,12)")).toEqual([42, 43, 44, 45]);
  expect(periods("(월5,6)/수5,6")).toEqual([6, 7, 70, 71]);
  expect(periods("화5/목-1,0")).toEqual([38, 96, 97]);
  for (const s of ["", "미정", "월1,2/시간미정", "수25", "월3(화5", "월10:00"])
    expect(periods(s)).toEqual([]);
});
test("연세포탈 표의 복합 학정번호와 폐강 구분, 학부대학 엑셀의 분리된 실습분반을 판독", () => {
  const data = parseSectionTable([
    ["학기", "캠퍼스", "학정번호-분반-실습", "학점", "폐강 여부", "강의시간"],
    ["2027-1학기", "신촌", "EEE2010-01-00", "3", "", "수3,4"],
    ["2027-1학기", "신촌", "EEE2010-02-00", "3", "폐강", "화5"],
    ["2027-1학기", "국제", "EEE2010-03-00", "3", "", "추후공지"],
  ]);
  expect(data).toEqual([["2027-1학기", "EEE2010-01-00", 3, "신촌", "수3,4"]]);
  expect(
    parseSectionTable(
      [
        ["학정번호", "분반", "실습", "학점", "캠퍼스", "강의시간", "강의시간"],
        ["YCD1103", "3", "1", "3", "국제", "화5/목4,5", "anytime"],
      ],
      "2026-2학기",
    ),
  ).toEqual([["2026-2학기", "YCD1103-03-01", 3, "국제", "화5/목4,5"]]);
  expect(
    linksFrom(
      '<a data-article-no="15037"><span class="b-title">2026-2학기 신촌캠퍼스 개설 교양교과목 강의유형 및 강의시간 공지</span></a>',
    ),
  ).toEqual([{ id: "15037", campus: "신촌", term: "2026-2학기" }]);
});
test("첫 분반이 실습과 충돌하면 앞서 고른 과목의 분반도 교체", () => {
  const imported: SectionRow[] = [
    ["2027-1학기", "EEE2010-01-00", 3, "신촌", "월1(화3)"],
    ["2027-1학기", "EEE2010-02-00", 3, "신촌", "수1"],
    ["2027-1학기", "EEE2030-01-00", 3, "신촌", "화3"],
    ["2027-1학기", "EEE2030-02-00", 3, "신촌", "월1"],
  ];
  const subjects = ["EEE2010", "EEE2030"].map((code) => ({
    ...sample.courses[0],
    code,
    credits: 3,
  }));
  const data = scheduleFor(2027, "1학기", { mode: "only", imported })!;
  expect(arrange(subjects, data)?.[0].section).toBe("EEE2010-02-00");
  expect(
    arrange(
      subjects,
      scheduleFor(2027, "1학기", {
        mode: "only",
        imported,
        unavailable: "수1",
      })!,
    ),
  ).toBeUndefined();
  expect(
    scheduleFor(2027, "2학기", { mode: "only", imported }),
  ).toBeUndefined();
});
test("실제 2026년 자료에서 전공·교양을 혼합하고 금지 시간, 캠퍼스 및 저장 후 충돌 검증", () => {
  const rows = asSections(sections);
  expect(rows.length).toBeGreaterThan(3500);
  const d = {
    ...emptyData,
    courses: sample.courses.filter((c) => c.year < 2026),
  };
  const result = design(d, {
    ...options,
    timetable: { mode: "only", campus: "신촌", unavailable: "월1,2/금5" },
  });
  const restored = normalize({
    ...d,
    plans: [result.plan],
    active: result.plan.id,
  });
  expect(result.chosen).toHaveLength(2);
  for (const semester of restored.plans[0].semesters) {
    expect(collisionWarnings(semester.courses)).toEqual([]);
    expect(semester.courses.some((c) => c.category.startsWith("전공"))).toBe(
      true,
    );
    expect(semester.courses.some((c) => c.category.includes("교양"))).toBe(
      true,
    );
    for (const c of semester.courses) {
      const m = c.meeting!;
      expect(m.campus).toBe("신촌");
      expect(
        rows.some(
          (r) =>
            r[0] === c.year + "-" + c.term &&
            r[1] === m.section &&
            r[4] === m.time,
        ),
      ).toBe(true);
      expect(
        periods(m.time).some((n: number) => periods("월1,2/금5").includes(n)),
      ).toBe(false);
    }
  }
});
test("미공개 학기를 실제 개설로 간주하지 않으며 2026년 동학기 모의 계획을 구분", () => {
  const opt = { ...options, start: { year: 2027, term: "1학기" }, count: 1 };
  expect(() => design(sample, { ...opt, timetable: { mode: "only" } })).toThrow(
    /분반 자료가 없습니다/,
  );
  const simulated = design(sample, { ...opt, timetable: { mode: "practice" } });
  expect(simulated.chosen.length).toBe(1);
  expect(
    planned(simulated.plan).every(
      (c) => c.meeting?.sourceTerm === "2026-1학기",
    ),
  ).toBe(true);
  const projected = design(sample, { ...opt, timetable: { mode: "auto" } });
  expect(projected.scheduleNotes.join("")).toContain("미확인");
  expect(planned(projected.plan).some((c) => c.meeting)).toBe(false);
});

test("강의 정보는 최신 학기부터 보여 주고 실시간 교양 공지가 같은 학기 편람을 대신함", async () => {
  const { offerings } = await import("@/lib/timetable");
  const bundledTerms = offerings("ANT2101").map((o) => o.term);
  expect(bundledTerms[0]).toBe("2026-1학기");
  const live: SectionRow[] = [
    ["2026-1학기", "ANT2101-02-00", 3, "신촌", "화1,2,3"],
    ["2027-1학기", "ANT2101-01-00", 3, "신촌", "월1,2,3"],
    ["2027-1학기", "ANT9999-01-00", 3, "신촌", "월1,2,3"],
  ];
  const list = offerings("ant2101", live);
  expect(list.map((o) => o.term)).toEqual([...new Set(["2027-1학기", ...bundledTerms])]);
  expect(list[0]).toMatchObject({ source: "교양 공지", sections: [{ section: "ANT2101-01-00" }] });
  const spring = list.find((o) => o.term === "2026-1학기")!;
  expect(spring.source).toBe("교양 공지");
  expect(spring.sections.map((s) => s.section)).toEqual(["ANT2101-02-00"]);
  expect(offerings("ZZZ0000")).toEqual([]);
});
