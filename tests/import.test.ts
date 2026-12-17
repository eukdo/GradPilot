import { expect, test } from "vitest";
import { catalog } from "../lib/catalog";
import { portalReport } from "../lib/portal-report";
import {
  exportCSV,
  keyOf,
  parseDelimited,
  parseTable,
  parseTranscript,
  validCourse,
} from "../lib/import";

test("transcript extraction skips private fields, joins term headings and reads grades and codes", () => {
  const text = [
    "이름 : 김학생 학번 2022100000",
    "2023학년도 제1학기",
    "전필 EEE2010-01 기초회로이론 3.0 A+",
    "MAT1011 공학수학(1) 3 B",
    "2023-2 EEE2040 디지털논리회로 3 C0",
    "주민등록번호 111111-1111111",
    "UCA1101 채플 0.5 P",
  ].join("\n");
  const items = parseTranscript(text, catalog);
  expect(items).toHaveLength(4);
  expect(items[0].course).toMatchObject({
    year: 2023,
    term: "1학기",
    credits: 3,
    grade: "A+",
    code: "EEE2010",
    category: "전공필수",
  });
  expect(items[1].course.grade).toBe("B0");
  expect(items[2].course.term).toBe("2학기");
  expect(items[3].course.credits).toBe(0.5);
  expect(JSON.stringify(items)).not.toContain("111111");
});
test("CSV round trip preserves meaningful enrollment fields, duplicate keys and quoted names", () => {
  const items = parseDelimited(
    '성명,수강연도,학기,학정번호,과목명,학점,성적,재수강,인정여부\n김학생,2024,여름학기,EEE2010,"기초, 회로이론",3,A-,예,아니오',
    catalog,
  );
  expect(items).toHaveLength(1);
  const { course } = items[0];
  expect(course).toMatchObject({
    year: 2024,
    term: "여름학기",
    name: "기초, 회로이론",
    retake: true,
    accepted: false,
    grade: "A-",
  });
  expect(JSON.stringify(items)).not.toContain("김학생");
  const csv = exportCSV([course]);
  const again = parseDelimited(csv, catalog)[0].course;
  expect({ ...again, id: course.id }).toEqual(course);
  expect(keyOf(again)).toEqual(keyOf(course));
  expect(exportCSV([{ ...course, name: "=BAD()" }])).toContain("'=BAD()");
  expect(validCourse(again, 4.3)).toBe(true);
  expect(validCourse(again, 4.5)).toBe(false);
});
test("marks OCR rows and missing information for review and refuses personal identifiers", () => {
  const records = parseTranscript(
    "ABC1234 새로운강의 3 A+\n성명 김학생 EEE2010 3 B+",
    catalog,
    true,
  );
  expect(records).toHaveLength(1);
  expect(records[0].notes).toEqual(
    expect.arrayContaining(["목록 외", "OCR", "학기"]),
  );
  expect(validCourse(records[0].course, 4.3)).toBe(false);
  expect(
    parseTable(
      [
        ["학정번호", "과목명"],
        ["ABC1234", "000000-1000000"],
      ],
      catalog,
    ),
  ).toEqual([]);
});
test("parses multiple subjects on the same PDF line", () => {
  const result = parseTranscript(
    "2023 1학기 EEE2010 기초회로이론 3 A+   MAT1011 공학수학(1) 3 B0",
    catalog,
  );
  expect(result.map((item) => item.course.code)).toEqual([
    "EEE2010",
    "MAT1011",
  ]);
});

test("OCR 보정은 알려진 번호만 사용하고 원래 코드를 남긴다", () => {
  const rows = parseTranscript(
    "2024년 2학기\nEEE2O1O 기초회로이론 3A +\nEEE − 2040 디지털논리회로 3 B −\nZZZ2O1O 기타 3 A0",
    catalog,
    true,
  );
  expect(rows[0].course).toMatchObject({
    code: "EEE2010",
    grade: "A+",
    credits: 3,
    year: 2024,
    term: "2학기",
  });
  expect(rows[0].notes).toContain("학정번호 보정 EEE2O1O → EEE2010");
  expect(rows[1].course).toMatchObject({ code: "EEE2040", grade: "B-" });
  expect(rows.some((r) => r.course.code === "ZZZ2010")).toBe(false);
});
test("포털 PDF에서 분리된 학정번호와 성적 기호를 같은 행에서 읽는다", () => {
  const cells = [
    [32, "2025년 1학기"],
    [410, "ＫＯＲ"],
    [437, "1001"],
    [480, "01"],
    [525, "한국어문학의이해"],
    [725, "3"],
    [766, "A"],
    [777, "+"],
  ] as const;
  const result = portalReport(
    cells.map(([x, text]) => ({ x, y: 100, text })),
    1000,
    catalog,
    { layout: true },
  );
  expect(result?.[0].course).toMatchObject({
    code: "KOR1001",
    year: 2025,
    term: "1학기",
    grade: "A+",
  });
});
