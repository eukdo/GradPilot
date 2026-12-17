import type { Program } from "./programs";
import { history } from "./history";
import classification from "./program-index.json";

// 대학요람 학부대학의 전공-교양 교차인정표. 각 학과 소속 학생만 적용한다.
const shared: Record<string, string> = {
  RUS3127: "문학과 예술",
  ANT1001: "인간과 역사",
  CFS3123: "인간과 역사",
  CFS2104: "인간과 역사",
  CFS2106: "인간과 역사",
  PHI1001: "인간과 역사",
  PSY2103: "인간과 역사",
  PHI1002: "가치와 윤리",
  EDU2002: "국가와 사회공동체",
  SOC1002: "국가와 사회공동체",
  SOC1004: "국가와 사회공동체",
  ANT2105: "지역사회와 세계",
  ANT2106: "지역사회와 세계",
  BIZ1101: "논리와 수리",
  LIS1102: "논리와 수리",
  STA2105: "논리와 수리",
  CHE4112: "정보와 기술",
  BTE2703: "정보와 기술",
  POL4835: "정보와 기술",
  HID1105: "정보와 기술",
  HID3131: "정보와 기술",
};
export function crossCredits(p: Program) {
  if (p.department.startsWith("UIC ")) return {};
  return Object.fromEntries(
    Object.entries(shared).filter(([code]) =>
      p.prefixes.includes(code.slice(0, 3)),
    ),
  );
}
export function requiredGroups(p: Program) {
  if (p.department === "경제학부" && p.year === 2026)
    return [
      ["STA1002"],
      ["STA2105"],
      ["ECO1003", "ECO1105"],
      ["ECO1103"],
      ["ECO1104"],
      ["ECO1101"],
      ["ECO2101"],
      ["ECO2102"],
    ];
  if (p.department === "응용통계학과" && p.year === 2026)
    return [
      "STA1002",
      "STA2102",
      "ECO1003",
      "ECO1105",
      "STA2105",
      "STA3109",
      "STA3126",
    ].map((x) => [x]);
  if (
    p.department.startsWith("사학과") ||
    !p.parts ||
    p.prefixes.length !== 1 ||
    ["ARC", "BSP", "CAS", "CHM", "MED", "DEN", "PHM"].includes(p.prefixes[0])
  )
    return [];
  const tags = (
    classification as Record<number, { tags: Record<string, number> }>
  )[p.year].tags;
  const records = history[p.year].records;
  // Only show an entire block when the listed credits add up to the departmental subtotal.
  return [1, 2].flatMap((tag) => {
    const codes = Object.keys(tags).filter(
      (c) => c.startsWith(p.prefixes[0]) && tags[c] === tag,
    );
    if (
      !codes.length ||
      !codes.every((c) => records[c]?.[1]) ||
      codes.reduce((s, c) => s + records[c][1]!, 0) !== p.parts![tag - 1]
    )
      return [];
    return codes.map((c) => [c]);
  });
}
