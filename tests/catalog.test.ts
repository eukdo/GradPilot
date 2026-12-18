import { test, expect } from "vitest";
import {
  catalog,
  reference,
  sourceLink,
  matchesCourse,
} from "@/lib/catalog";
import { design } from "@/lib/server/design";
import { emptyData } from "./transcript";
import { planned } from "@/lib/academic";
import { parseDelimited } from "@/lib/import";
import refs from "@/lib/schools/yonsei/data/sources.json";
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
test("review-only courses are never planned automatically", () => {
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
  expect(catalog.some((c) => ["EEE4626", "DAA4500", "NUR5153"].includes(c.code))).toBe(false);
});
