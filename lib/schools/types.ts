import type { RuleSet } from "../engine";
import type { Profile } from "../types";

/** 재수강·대체 과목·영역 이름처럼 학과와 상관없이 학교 전체에 걸리는 성적 정책. */
export type SchoolPolicy = Pick<
  RuleSet,
  "gradePolicy" | "equivalents" | "areaAliases"
>;

/**
 * 한 학교의 입학년도 1개 × 학과 1개 졸업 기준. 학교마다 필드를 더 붙일 수 있지만
 * 화면과 추천은 이 필드만 읽는다.
 */
export type ProgramBase = {
  department: string;
  college: string;
  year: number;
  total: number;
  major: number;
  double?: number;
  /** 학번 선택 화면에 보여 줄 안내. */
  note?: string;
};

type CourseFilter = {
  categories?: string[];
  codes?: string[];
  areas?: string[];
};

/**
 * 학교 전용 공통 요건(채플·종교 교양·글쓰기·RC 등). 값이 있으면 켜지고, 없으면 그 학교에는
 * 요건 자체가 생기지 않는다. 학과·학번별 예외(의예과 채플 2회 등)는 학교의 규칙 코드가
 * 만들 때 덮어쓴다.
 */
export type CommonRequirements = {
  /** 학기마다 한 번씩 세는 P/NP 활동(채플 등). */
  chapel?: {
    title: string;
    count: number;
    description: string;
    match: CourseFilter[];
  };
  /** 지정 영역 중 한 과목(기독교의 이해 등). */
  religion?: {
    title: string;
    credits: number;
    description: string;
    match: CourseFilter[];
  };
  /** 글쓰기처럼 정해진 과목 중 하나. */
  writing?: {
    title: string;
    credits: number;
    description: string;
    codes: string[];
  };
  /** 기숙형 교육(RC) 이수 과목. 학과마다 대상 과목이 달라 학교 코드가 고른다. */
  residential?: {
    title: string;
    names: Record<string, string>;
  };
  /** 사회봉사처럼 과목 1개로 채우는 요건. */
  service?: {
    title: string;
    description: string;
    codes: string[];
  };
};
export type CommonRequirementId = keyof CommonRequirements;

export type SchoolLinks = {
  /** 학생 포털(수강편람·성적 조회). */
  portal?: { name: string; url: string };
  /** 졸업 기준 원문을 부르는 이름. 예: 대학요람, 교육과정 이수지침. */
  bulletin: string;
};

/** 학교마다 데이터가 있을 때만 켜는 기능. 꺼져 있으면 화면에서 숨긴다. */
export type SchoolFeatures = {
  /** 개설 분반·시간표 데이터. */
  sections: boolean;
  /** 강의계획서 조회. */
  syllabus: boolean;
  /** 학교 공지에서 개설 교양을 가져오는 기능. */
  noticeFeed: boolean;
  /** 연도별 요람 과목 목록(과거 학번 이수 과목 확인). */
  bulletinHistory: boolean;
  /** 캠퍼스 이름. 하나뿐이면 캠퍼스 선택을 숨긴다. */
  campuses: string[];
};

/**
 * 학교 → 입학년도 → 학과. 새 학교는 lib/schools/<id>/index.ts에서 이 타입을 채우고
 * lib/schools/index.ts의 목록에 넣는다. 자세한 순서는 docs/schools.md.
 */
export type School = {
  id: string;
  /** Profile.school에 저장되는 정식 이름. 저장된 데이터와 맞춰야 하므로 바꾸지 않는다. */
  name: string;
  /** 좁은 화면과 문장 속에 쓰는 이름. 예: 연세대 */
  shortName: string;
  /** 예전에 저장된 이름이나 다른 표기. */
  aliases?: string[];
  /** 학번 선택에서 고를 수 있는 전공 유형. */
  tracks: string[];
  /** 졸업 기준이 등록된 입학년도 × 학과 목록. */
  programs: ProgramBase[];
  programFor(profile: Profile): ProgramBase | undefined;
  rules(profile: Profile): RuleSet | undefined;
  policy: SchoolPolicy;
  common: CommonRequirements;
  /** 교양 영역 이름(분류 선택지). */
  liberalAreas: string[];
  links: SchoolLinks;
  features: SchoolFeatures;
};
