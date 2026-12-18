import { test, expect } from "vitest";
import {
  catalog,
  reference,
  sourceLink,
  matchesCourse,
  beforeFirst,
} from "@/lib/catalog";
import { design } from "@/lib/recommender";
import { emptyData } from "./transcript";
import {
  planned,
  warnings,
  assign,
  nextSemester,
  activePlan,
} from "@/lib/academic";
import { parseDelimited } from "@/lib/import";
import { evaluate } from "@/lib/engine";
import refs from "@/lib/yonsei-sources.json";
const course = (code: string) => catalog.find((c) => c.code === code)!;
test("sources and curriculum records match, with no area placeholders", () => {
  const codes = new Set(catalog.map((c) => c.code));
  expect(codes.size).toBe(catalog.length);
  expect(codes.has("UCA0000")).toBe(false);
  for (const key of Object.keys(refs)) {
    expect(codes.has(key)).toBe(true);
    expect(new URL(sourceLink(key)[0]).hostname.endsWith(".yonsei.ac.kr")).toBe(
      true,
    );
  }
  expect(course("CAS4133").offered).toEqual(["1학기"]);
  expect(course("SCT4318").name).toBe("반도체패키징");
  expect(course("EEE4548").offered).toEqual(["2학기"]);
  expect(course("EEE3313").offered).toEqual(["1학기", "2학기"]);
});
test("renames preserve printed transcript names and known codes", () => {
  const c = course("EEE3314");
  for (const q of ["eee-3314", "머신 러닝", "기초인공지능"])
    expect(matchesCourse(c, q)).toBe(true);
  const rows = parseDelimited(
    "학정번호,과목명,학점,성적,수강연도,수강학기\nEEE3314,기초인공지능,3,A0,2024,2학기\nEEE3314,전자기학,3,A0,2024,2학기",
    catalog,
  );
  expect(rows[0].course.name).toBe("기초인공지능");
  expect(rows[0].notes).not.toContain("과목명");
  expect(rows[1].notes).toContain("과목명");
});
test("first offering is not a recurring timetable or an approved elective", () => {
  const upcoming = catalog.filter((c) => reference(c.code)?.first);
  expect(upcoming.map((c) => c.code).sort()).toEqual([
    "DAA4500",
    "EEE4626",
    "NUR5153",
  ]);
  for (const c of upcoming) {
    expect(beforeFirst(c.code, 2026)).toBe(true);
    expect(beforeFirst(c.code, 2027)).toBe(false);
    expect(c.offered).toBeUndefined();
  }
  const term = { ...nextSemester(emptyData), year: 2026 };
  term.courses.push(
    assign(course("EEE4626"), term),
    assign(course("PSY2103"), term),
  );
  expect(warnings(term, emptyData, activePlan(emptyData)).join(" ")).toContain(
    "최초 개설 예정일 이전",
  );
  const r = evaluate(emptyData.profile, [], term.courses);
  for (const req of ["elective", "humanities"])
    expect(r.find((x) => x.id === req)?.current).toBe(0);
  const proposal = design(emptyData, {
    start: { year: 2027, term: "1학기" },
    count: 8,
    limit: 21,
    interests: ["인공지능과 머신러닝"],
    useGrades: false,
    extend: false,
  });
  expect(planned(proposal.plan).some((c) => reference(c.code)?.review)).toBe(
    false,
  );
});
