import { pdfText } from "@/lib/import-reader";
import { test, expect } from "vitest";
import { catalog } from "@/lib/catalog";
import { parseTable, parseDelimited, parseTranscript } from "@/lib/import";
import { consolidate, readBatch } from "@/lib/import-batch";

test("pasted consecutive term tables, repeated headers, mixed order and merged dates", () => {
  const text =
    "2023년 1학기\n학정번호\t교과목명\t학점\t등급\nEEE2010\t기초회로이론\t3\tB0\n2023년 2학기\n성적\t과목명\t학정번호\nA+\t디지털논리회로\tEEE2040\n수강연도학기\t학정번호\t성적\n2024-1\tMAT1011\tA0\n\tPHY1011\tA+\n2024-2\tMAT1012\tA+";
  const result = parseDelimited(text, catalog).map((r) => r.course);
  expect(result.map((c) => [c.year, c.term, c.code, c.grade])).toEqual([
    [2023, "1학기", "EEE2010", "B0"],
    [2023, "2학기", "EEE2040", "A+"],
    [2024, "1학기", "MAT1011", "A0"],
    [2024, "1학기", "PHY1011", "A+"],
    [2024, "2학기", "MAT1012", "A+"],
  ]);
  expect(
    parseTable(
      [
        ["학정번호", "성적"],
        ["EEE2010", "A+"],
      ],
      catalog,
      "2024-2",
    )[0].course,
  ).toMatchObject({ year: 2024, term: "2학기" });
});
test("short input supports grade with code or unique course title and rejects ambiguous guesses", () => {
  const rows = parseDelimited(
    "2024-1\nEEE2010 A+\n디지털논리회로 B+\n기초인공지능 A0\nEnglish Communication for SciEng B0\n2024-2\nEEE2010 A0",
    catalog,
  );
  expect(rows.map((x) => x.course.code)).toEqual([
    "EEE2010",
    "",
    "EEE3314",
    "",
    "EEE2010",
  ]);
  expect(rows[1].notes).toContain("동명 과목");
  expect(rows[0].course.credits).toBe(3);
  expect(
    parseDelimited(
      "연도\t학기\t과목명\t성적\n2022\t1\t기초회로이론\tA0",
      catalog,
    )[0].course.code,
  ).toEqual("EEE2010");
});
test("only identical records are skipped, preserving retakes and records missing dates", () => {
  const rows = parseTranscript(
    "2023-1\nEEE2010 3 A0\nEEE2010-02 3 A0\nEEE2010 3 B+\n2023-2\nEEE2010 3 A0",
    catalog,
  );
  const res = consolidate(rows, [rows[0].course], 4.3);
  expect(res.skipped).toBe(2);
  expect(res.rows.map((x) => x.course.grade)).toEqual(["B+", "A0"]);
  expect(consolidate(rows, [], 4.3).skipped).toBe(1);
  const unknown = parseTranscript("EEE2010 A+\nEEE2010 A+", catalog);
  expect(consolidate(unknown, [], 4.3).rows).toHaveLength(2);
});
test("batch errors are isolated, file names stay private and cancellation stops later reads", async () => {
  const files = Array.from(
    { length: 4 },
    (_, i) => new File(["text"], "private" + i + ".csv"),
  );
  const ctrl = new AbortController();
  const out = await readBatch(
    files,
    ctrl.signal,
    async (f) => {
      if (f === files[1]) throw Error("bad");
      return parseTranscript("EEE2010 A0", catalog);
    },
    () => {},
  );
  expect(out.entries.map((x) => x.source)).toEqual([1, 3, 4]);
  expect(out.failures).toHaveLength(1);
  expect(JSON.stringify(out)).not.toContain("private");
  let seen = 0;
  await expect(
    readBatch(
      files,
      ctrl.signal,
      async () => {
        seen++;
        ctrl.abort();
        return [];
      },
      () => {},
    ),
  ).rejects.toThrow();
  expect(seen).toBe(1);
});

test("aligned PDF columns carry separate semester headings", () => {
  const rows = [
    {
      y: 500,
      parts: [
        { x: 330, text: "2023년 2학기" },
        { x: 20, text: "2023년 1학기" },
      ],
    },
    {
      y: 480,
      parts: [
        { x: 20, text: "EEE2010 기초회로이론 3 A0" },
        { x: 330, text: "EEE2040 디지털논리회로 3 A+" },
      ],
    },
  ];
  expect(
    parseTranscript(pdfText(rows, 300), catalog).map((r) => r.course.term),
  ).toEqual(["1학기", "2학기"]);
  expect(pdfText([rows[1]], 300)).toContain("A0 EEE2040");
});
