import { catalog } from "../lib/catalog";
import {
  initialProfile,
  type Data,
  type Course,
  type Subject,
} from "../lib/types";
export const emptyData: Data = {
  profile: {
    ...initialProfile,
    department: "전기전자공학부",
    year: 2022,
    track: "단일전공 (NON-ABEEK)",
  },
  courses: [],
  active: "main",
  plans: [{ id: "main", name: "기본 졸업 계획", semesters: [] }],
  target: 3.8,
};
const extras: Subject[] = [
  {
    code: "UCA0000",
    name: "기독교의이해(영역)",
    category: "공통기초",
    credits: 3,
    level: 1000,
    area: "기독교의 이해",
    yearLevel: 1,
    offered: ["2학기"],
    department: "교양·기초",
  },
  {
    code: "DEMO001",
    name: "문학과 영화",
    area: "문학과 예술",
    category: "필수교양",
    credits: 3,
    level: 1000,
  },
  {
    code: "DEMO002",
    name: "현대 사회와 윤리",
    area: "가치와 윤리",
    category: "필수교양",
    credits: 3,
    level: 1000,
  },
  {
    code: "DEMO003",
    name: "심리학의 이해",
    category: "일반선택",
    credits: 3,
    level: 1000,
  },
  {
    code: "DEMO004",
    name: "인간과 역사",
    area: "인간과 역사",
    category: "필수교양",
    credits: 3,
    level: 1000,
  },
];
function rows(year: number, term: string, codes: string, marks = ""): Course[] {
  return codes.split(" ").map((code, i) => {
    const course = [...catalog, ...extras].find((x) => x.code === code);
    if (!course) throw new Error("누락된 예시 과목 " + code);
    return {
      ...course,
      id: year + term + code,
      year,
      term,
      grade: marks.split(" ")[i] || "이수 중",
      accepted: true,
    };
  });
}
export const sample: Data = {
  ...emptyData,
  courses: [
    ...rows(
      2022,
      "1학기",
      "EEE2113 MAT1011 PHY1011 ENG1108 UCA1203 UCA1101",
      "B+ A- B0 A0 A- P",
    ),
    ...rows(
      2022,
      "2학기",
      "UCR1007 MAT1012 PHY1012 UCA0000 DEMO001 CHE1011 UCA1101",
      "P A0 B+ A+ A0 A- P",
    ),
    ...rows(
      2024,
      "1학기",
      "EEE2020 EEE2010 EEE2040 MAT2016 CHE1012 UCA1101",
      "A- A0 B+ B+ A0 P",
    ),
    ...rows(
      2024,
      "2학기",
      "EEE2030 EEE2060 EEE2050 MAT2017 ENG3007 UCA1101",
      "A+ A0 A- B+ A+ P",
    ),
    ...rows(
      2026,
      "1학기",
      "EEE2111 EEE2112 EEE3410 ENG2004 DEMO003",
      "B+ B0 A0 A+ A0",
    ),
    ...rows(
      2026,
      "2학기",
      "EEE3430 EEE3510 EEE3530 EEE3210 DEMO002",
      "A+ A0 A+ A- A0",
    ),
  ],
  plans: [
    {
      id: "main",
      name: "기본 졸업 계획",
      semesters: [
        {
          id: "a",
          year: 2027,
          term: "1학기",
          limit: 18,
          leave: false,
          courses: rows(
            2027,
            "1학기",
            "EEE3313 EEE3543 EEE4110 EEE4423 ENG3008",
          ),
        },
        {
          id: "b",
          year: 2027,
          term: "2학기",
          limit: 18,
          leave: false,
          courses: rows(
            2027,
            "2학기",
            "EEE4610 EEE3547 EEE3450 ENG3006 ENG3405",
          ),
        },
        {
          id: "c",
          year: 2028,
          term: "1학기",
          limit: 18,
          leave: false,
          courses: rows(2028, "1학기", "EEE4140 EEE4320 EEE4340"),
        },
      ],
    },
  ],
};
