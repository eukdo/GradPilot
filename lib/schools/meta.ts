import yonseiPolicy from "./yonsei/data/policy.json";

/**
 * 소개 페이지처럼 졸업 규칙까지 불러올 필요가 없는 곳에서 쓰는 가벼운 학교 목록.
 * lib/schools/index.ts의 schools와 순서·이름을 맞춘다(tests/schools.test.ts가 확인).
 */
export const schoolMeta = [
  { id: "yonsei", name: yonseiPolicy.school, years: [2022, 2026] as const },
];
export const supportedSchools = schoolMeta.map((s) => s.name).join(", ");
export const supportedYears = (() => {
  const from = Math.min(...schoolMeta.map((s) => s.years[0]));
  const to = Math.max(...schoolMeta.map((s) => s.years[1]));
  return from + "~" + to;
})();
