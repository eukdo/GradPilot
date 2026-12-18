import { areas } from "../../catalog";
import type { School } from "../types";
import { yonseiCommon, yonseiName, yonseiPolicy } from "./config";
import { programRules } from "./program-rules";
import { programFor, programs } from "./programs";

/** 연세대학교 신촌캠퍼스. 2022~2026학번 대학요람 기준. */
export const yonsei: School = {
  id: "yonsei",
  name: yonseiName,
  shortName: "연세대",
  tracks: [
    "단일전공",
    "전공 미정",
    "단일전공 (NON-ABEEK)",
    "단일전공 (ABEEK)",
    "복수전공",
    "부전공",
  ],
  programs,
  programFor,
  rules: programRules,
  policy: yonseiPolicy,
  common: yonseiCommon,
  liberalAreas: areas,
  links: {
    portal: { name: "연세포탈", url: "https://portal.yonsei.ac.kr/ui/" },
    bulletin: "대학요람",
  },
  features: {
    sections: true,
    syllabus: true,
    noticeFeed: true,
    bulletinHistory: true,
    campuses: ["신촌", "국제"],
  },
};
