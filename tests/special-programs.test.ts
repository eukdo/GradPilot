import { test, expect } from "vitest";
import { programs, type Program } from "@/lib/schools/yonsei/programs";
import { designationsFor } from "@/lib/schools/yonsei/program-designations";
import { catalogFor } from "@/lib/program-courses";
import { evaluate } from "@/lib/engine";
import { crossRules } from "@/lib/major-scope";
import { initialProfile, type Course } from "@/lib/types";

const profileOf = (p: Program) => ({
  ...initialProfile,
  department: p.department,
  year: p.year,
  track: "단일전공",
});
const special = programs.filter(
  (p) =>
    p.college === "음악대학" ||
    ["의예과", "치의예과", "건축학전공(5년제)"].includes(p.department),
);
const find = (p: Program, department: string, year: number) =>
  programs.find((q) => q.department === department && q.year === year)!;
function take(p: Program, codes: string[]): Course[] {
  const catalog = catalogFor(profileOf(p));
  const seen = new Map<string, number>();
  return codes.map((code) => {
    const c = catalog.find((x) => x.code === code)!;
    expect(c, p.year + p.department + " " + code).toBeDefined();
    const n = seen.get(code) ?? 0;
    seen.set(code, n + 1);
    return {
      ...c,
      id: code + n,
      grade: "A0",
      year: p.year + Math.floor(n / 2),
      term: n % 2 ? "2학기" : "1학기",
    };
  });
}

test("의예·치의예·음악·건축(5년제) programs have designated courses in their catalog", () => {
  expect(special.length).toBe(5 * (7 + 3));
  for (const p of special) {
    const d = designationsFor(p);
    expect(d.required.length, p.year + p.department).toBeGreaterThan(0);
    expect(d.corrected).toBe(true);
    const catalog = new Set(catalogFor(profileOf(p)).map((c) => c.code));
    for (const slot of [...d.core, ...d.required, ...d.elective])
      expect(
        slot.some((code) => catalog.has(code)),
        p.year + p.department + " " + slot.join("/"),
      ).toBe(true);
  }
});

test("a course taken every semester fills one slot per semester and is not a retake", () => {
  const p = find(special[0], "관현악과", 2026);
  const eight = take(p, Array(8).fill("BSP1121"));
  const result = evaluate(profileOf(p), eight);
  expect(result.find((r) => r.id === "specified")!.current).toBe(8);
  expect(result.find((r) => r.id === "required")!.current).toBe(24);
  expect(result.find((r) => r.id === "total")!.current).toBe(24);
});

test("church music sub-majors add their own required courses", () => {
  const organ = designationsFor(find(special[0], "교회음악과(오르간)", 2026));
  const harpsichord = designationsFor(
    find(special[0], "교회음악과(하프시코드)", 2026),
  );
  const choral = designationsFor(
    find(special[0], "교회음악과(합창지휘)", 2026),
  );
  expect(organ.required.flat()).toContain("CHM3201");
  expect(harpsichord.required.flat()).not.toContain("CHM3201");
  expect(harpsichord.required.flat()).toContain("CHM2664");
  expect(choral.required.filter((s) => s[0] === "CHM2655")).toHaveLength(4);
  // 합창지휘는 콘서트콰이어만 인정한다.
  expect(choral.required.flat()).not.toContain("CHM1207");
  expect(organ.required.flat()).toContain("CHM1207");
});

test("의예과 1학년 courses are classified as the bulletin designates them", () => {
  const p = find(special[0], "의예과", 2026);
  const catalog = catalogFor(profileOf(p));
  const category = (code: string) =>
    catalog.find((c) => c.code === code)?.category;
  expect(category("MED1112")).toBe("전공필수");
  expect(category("MED1110")).toBe("전공필수");
  expect(category("CHE1102")).toBe("전공기초");
  expect(category("MED1111")).toBe("전공선택");
  const rules = evaluate(profileOf(p), []);
  expect(rules.find((r) => r.id === "med-elective")?.required).toBe(8);
  // 2022학번은 의학의 이해 과정이며 의학물리가 전공선택이다.
  const old = designationsFor(find(special[0], "의예과", 2022));
  expect(old.required.flat()).toContain("MED1101");
  expect(old.required.flat()).not.toContain("MED1110");
});

test("치의예과 2022 counts 의사소통입문 and general chemistry/biology", () => {
  const d = designationsFor(find(special[0], "치의예과", 2022));
  expect(d.required).toHaveLength(14);
  expect(d.required.flat()).toContain("DEN2060");
  expect(d.core).toEqual([["BIO1101"], ["CHE1101", "CHE1102"]]);
  const now = designationsFor(find(special[0], "치의예과", 2026));
  expect(now.elective).toEqual([["DEN2070", "STA1001", "DEN2022"]]);
});

test("건축학(5년제) needs one of 철골구조해석 and 철근콘크리트구조해석", () => {
  for (const year of [2022, 2024, 2026]) {
    const p = find(special[0], "건축학전공(5년제)", year);
    const d = designationsFor(p);
    expect(d.required).toHaveLength(27);
    const codes = d.required
      .filter((s) => s.length === 1)
      .map((s) => s[0])
      .concat("ARC3203");
    const result = evaluate(profileOf(p), take(p, codes));
    expect(result.find((r) => r.id === "specified")!.status).toBe("충족");
  }
});

test("2024·2025 시스템생물학 cross-listing keeps the whole course list", () => {
  for (const [year, codes] of [
    [2024, ["CHE2103", "CHE3110", "BCH4112", "BCH3123", "BTE2201", "BTE4402"]],
    [2025, ["CHE2103", "CHE3110", "BCH3123", "BTE2201"]],
  ] as const) {
    const p = programs.find(
      (q) => q.department === "시스템생물학과" && q.year === year,
    )!;
    const rule = crossRules(profileOf(p)).find((r) => r.id === "bio");
    expect(rule?.codes, String(year)).toEqual(codes);
  }
});
