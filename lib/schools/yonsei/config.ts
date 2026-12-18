import type { CommonRequirements, SchoolPolicy } from "../types";
import policy from "./data/policy.json";

/** 연세대 공통 재수강·대체 과목 정책(data/policy.json). */
export const yonseiPolicy: SchoolPolicy = policy;
export const yonseiName = policy.school;

const chapelCodes = Array.from({ length: 8 }, (_, i) => "YCA100" + (i + 1));

/**
 * 연세대 전용 공통 요건. 다른 학교는 이 값을 비워 두면 채플·기독교·RC 요건이 생기지 않는다.
 * 학과·학번별 예외(의예과 채플 2회, UIC 과목명 등)는 program-rules.ts가 덮어쓴다.
 */
export const yonseiCommon: CommonRequirements = {
  chapel: {
    title: "채플",
    count: 4,
    description: "통과한 채플을 학기별로 한 번씩 셉니다.",
    match: [{ categories: ["채플"] }, { codes: ["UCA1101", ...chapelCodes] }],
  },
  religion: {
    title: "기독교의 이해",
    credits: 3,
    description: "기독교의 이해 영역 과목 중 한 과목입니다.",
    match: [
      { areas: ["기독교의 이해"] },
      { codes: ["YCA1101", "YCA1102", "YCA1103"] },
    ],
  },
  writing: {
    title: "글쓰기",
    credits: 3,
    description: "글쓰기와 글쓰기(심화) 중 한 과목입니다.",
    codes: ["UCA1203", "YCB1101", "YCB1201"],
  },
  residential: {
    title: "RC교육",
    names: {
      UCR1007: "YONSEI RC 101",
      UCR1015: "사회참여",
      UCR1013: "RC자기주도활동(1)",
      UCR1014: "RC자기주도활동(2)",
    },
  },
  service: {
    title: "사회봉사",
    description: "자율선택 사회봉사 이수 시 사회참여도 인정합니다.",
    codes: ["UCI2001"],
  },
};
