import { describe, expect, it } from "vitest";
import { defaultTerm, retro, retroTerms, retroText, readNotes } from "@/lib/retro";
import { emptyData } from "./transcript";
import type { Course, Data } from "@/lib/types";

let n = 0;
const course = (
  name: string,
  grade: string,
  year: number,
  term: string,
  extra: Partial<Course> = {},
): Course => ({
  id: "c" + n++,
  code: "TST" + String(1000 + n),
  name,
  category: "전공선택",
  credits: 3,
  level: 3000,
  year,
  term,
  grade,
  ...extra,
});
const data = (courses: Course[]): Data => ({
  ...emptyData,
  profile: { ...emptyData.profile, scale: 4.3 },
  courses,
});

const d = data([
  course("회로이론", "B0", 2026, "1학기"),
  course("신호및시스템", "B+", 2026, "1학기"),
  course("전자기학", "A+", 2026, "2학기"),
  course("반도체공학", "A0", 2026, "2학기"),
  course("글쓰기", "P", 2026, "2학기", { category: "필수교양", credits: 2 }),
  course("드롭한 과목", "W", 2026, "2학기"),
  course("종합설계", "이수 중", 2027, "1학기", { category: "전공필수" }),
]);

describe("retro", () => {
  it("lists semesters newest first and opens the newest graded one", () => {
    expect(retroTerms(d).map((t) => t.label)).toEqual([
      "2027년 1학기",
      "2026년 2학기",
      "2026년 1학기",
    ]);
    expect(defaultTerm(d)?.label).toBe("2026년 2학기");
  });
  it("sums credits and compares GPA with the previous semester", () => {
    const r = retro(d, { year: 2026, term: "2학기" });
    expect(r.attempted).toBe(11);
    expect(r.earned).toBe(8);
    expect(r.gpa).toBe(4.15);
    expect(r.major).toBe(4.15);
    expect(r.change).toBe(1); // 1학기 3.15
    expect(r.cumulative).toBe(3.65);
    expect(r.best.map((c) => c.name)).toEqual(["전자기학"]);
    expect(r.categories).toEqual([
      { name: "전공선택", credits: 6 },
      { name: "필수교양", credits: 2 },
    ]);
    expect(r.grades.map((g) => g.grade)).toEqual(["A+", "A0", "P", "W"]);
  });
  it("leaves GPA empty while grades are pending", () => {
    const r = retro(d, { year: 2027, term: "1학기" });
    expect(r.gpa).toBeNull();
    expect(r.change).toBeNull();
    expect(r.pending).toBe(1);
  });
  it("writes the page as text with the notes", () => {
    const r = retro(d, { year: 2026, term: "2학기" });
    const code = r.courses.find((c) => c.name === "전자기학")!.code;
    const text = retroText(r, 4.3, {
      summary: "전공에 집중한 학기",
      courses: { [code]: "과제 많지만 배울 게 많음" },
    });
    expect(text).toContain("2026년 2학기 회고");
    expect(text).toContain("평점 4.15/4.3");
    expect(text).toContain("- 전자기학 (3학점, A+) · 과제 많지만 배울 게 많음");
    expect(text).toContain("돌아보며: 전공에 집중한 학기");
  });
  it("ignores broken saved notes", () => {
    expect(readNotes({ getItem: () => "{oops" })).toEqual({});
    expect(readNotes({ getItem: () => "[]" })).toEqual({});
  });
});
