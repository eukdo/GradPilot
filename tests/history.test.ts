import { test, expect } from "vitest";
import {
  historical,
  liberalMatches,
  source,
  history,
  groupFor,
  areaFor,
  byTitle,
  years,
  suggestedCategory,
} from "@/lib/history";
import { generalCatalog } from "@/lib/catalog";
import { departmentOf } from "@/lib/schools/yonsei/programs";
import { offeredTerms } from "@/lib/timetable";
import { initialProfile } from "@/lib/types";
import { evaluate, earned } from "@/lib/engine";
import { parseTranscript, parseDelimited, validCourse } from "@/lib/import";
import { portalReport } from "@/lib/portal-report";

test("every bulletin contains all 14 groups and non-engineering records", () => {
  expect(years).toEqual([2026, 2025, 2024, 2023, 2022]);
  for (const year of years) {
    const { liberal, records } = history[year];
    expect(new Set(liberal.map(([g]) => g)).size).toBe(14);
    expect(new Set(liberal.map(([g, n]) => g + n)).size).toBe(liberal.length);
    expect(Object.keys(records).length).toBeGreaterThan(3900);
    expect(historical("KOR1001", year)?.name).toBe("한국어문학의이해");
    expect(historical("ELL3703", year)?.name).toBe("19세기영국소설(1)");
    expect(historical("ECO1001", year)?.name).toBe("경제학입문");
    expect(historical("toString", year)).toBeUndefined();
    expect(groupFor("BOOK CLUB(3)", year)).toBe("자율선택");
    expect(groupFor("RC자기주도활동(1)", year)).toBe("RC교육");
    expect(areaFor("배드 민턴", year, "")).toBe("체육과 건강");
    expect(groupFor("명예특임교수강의시리즈", year)).toBeUndefined();
  }
  expect(groupFor("정의,평화,창조의보존", 2026)).toBe("가치와윤리");
  expect(historical("EEE3314", 2024)?.name).toBe("기초인공지능");
  expect(historical("EEE3314", 2026)?.name).toBe("머신러닝");
});
test("neutral profiles honor explicit categories, flag ambiguity, and never apply EE requirements", () => {
  const rows = parseTranscript(
    "2024-1\n전필 BIZ1101 회계원리(1) 3 A+\nEEE2010 B0\n디지털논리회로 A0\n성명 가상 A0\n소속 대학 A+\n배드민턴 P\n새로운강의 3 B+",
    generalCatalog,
  );
  expect(rows).toHaveLength(5);
  expect(rows[0].course.category).toBe("전공필수");
  expect(rows[1].course.category).toBe("미분류");
  expect(rows[2].notes).toContain("동명 과목");
  expect(byTitle("디지털논리회로", 2024)).toEqual(
    expect.arrayContaining(["DIT2102", "EEE2040"]),
  );
  expect(rows[3].course.area).toBe("체육과 건강");
  expect(rows[4].course.code).toBe("");
  expect(validCourse(rows[4].course, 4.3)).toBe(false);
  expect(
    evaluate(
      initialProfile,
      rows.slice(0, 2).map((x) => x.course),
    ),
  ).toMatchObject([{ current: 6, required: 0, verified: false }]);
  expect(
    parseDelimited(
      "연도,학기,학정번호,과목명,성적,이수구분\n2025,2,MAT2016,공학수학(3),A0,전선",
      generalCatalog,
    )[0].course.category,
  ).toBe("전공선택");
});
test("multi-page Yonsei portal layout keeps only course columns, withdrawal has no credit", () => {
  const state = {};
  const cell = (x: number, text: string, y = 100) => ({ x, text, y });
  const first = portalReport(
    [
      cell(15, "학정번호 분반 평가", 140),
      cell(30, "2024학년도", 105),
      cell(30, "여름학기", 95),
      cell(375, "전기"),
      cell(410, "KOR1001"),
      cell(480, "02"),
      cell(525, "한국어문학", 105),
      cell(525, "의이해", 95),
      cell(667, "강사정보"),
      cell(725, "3"),
      cell(769, "B+"),
      cell(845, "R"),
    ],
    1000,
    generalCatalog,
    state,
  )!;
  const second = portalReport(
    [
      cell(415, "BIZ1101"),
      cell(524, "회계원리(1)"),
      cell(725, "3"),
      cell(769, "W"),
    ],
    1000,
    generalCatalog,
    state,
  )!;
  expect(first[0].course).toMatchObject({
    year: 2024,
    term: "여름학기",
    name: "한국어문학의이해",
    credits: 3,
    retake: true,
    grade: "B+",
  });
  expect(second[0].course).toMatchObject({
    year: 2024,
    term: "여름학기",
    accepted: false,
    grade: "W",
  });
  expect(JSON.stringify(first)).not.toContain("강사정보");
  expect(
    earned([first[0].course, { ...second[0].course, accepted: true }]),
  ).toBe(3);
});

test("department-specific names do not supply unverified liberal education codes", () => {
  expect(liberalMatches("채플", 2026)).not.toContain("MED3402");
  expect(liberalMatches("배드민턴", 2026)).not.toContain("SLS1115");
  expect(liberalMatches("한문(1)", 2026)).toContain("YCF1201");
  expect(source(2026, 296, history[2026].records.YCF1201[3])).toContain(
    "/1012669/download.do#page=296",
  );
  expect(
    parseTranscript("2026-1\n배드민턴 1 P", generalCatalog)[0].course.code,
  ).toBe("");
  expect(
    parseTranscript("2026-1\nSLS1115 배드민턴 3 A0", generalCatalog)[0].course
      .area,
  ).toBeUndefined();
});

test("대학교양 학정번호 접두어로 영역을 정하고 2022년 이전 수강 과목도 분류한다", () => {
  expect(suggestedCategory("명예특임교수강의시리즈", 2026, "YCD1998")).toBe("필수교양");
  expect(areaFor("명예특임교수강의시리즈", 2026, "YCD1998")).toBe("문학과 예술");
  expect(areaFor("GREAT BOOKS & DEBATE", 2025, "YCH1999")).toBe("국가와 사회공동체");
  expect(suggestedCategory("한국근현대사", 2020, "")).toBe("필수교양");
  expect(areaFor("한국근현대사", 2020, "")).toBe("인간과 역사");
  expect(departmentOf("PHI2260")).toBe("철학과");
  expect(offeredTerms("EEE2010").size).toBeGreaterThan(0);
});
