// 공지에서 장학금과 취업·진로 소식을 골라 내 학적(학과·학번·막학기)에 맞는지
// 제목과 본문 앞부분의 낱말로 판정한다. 확실히 안 맞는 것만 숨기고, 애매하면
// "확인 필요"로 남긴다. 원문 확인은 늘 사용자 몫이다.
import type { Notice } from "./notices";

export type Me = {
  department: string;
  /** 입학 연도 (22학번 → 2022) */
  admission: number;
  /** 학년 (1–4). 4는 졸업 예정 학기까지 포함한다. */
  grade: number;
  /** 이번이나 다음 학기에 졸업하는가 */
  graduating: boolean;
};
export type Fit = "맞음" | "확인 필요" | "제외";
export type Verdict = { fit: Fit; reasons: string[] };

/** 학적에서 학년과 졸업 예정 여부를 어림한다. 막학기 앱이라 4학년이면 졸업 예정으로 본다. */
export function meFrom(
  profile: { department: string; year: number },
  today = new Date(),
): Me {
  // 3월에 학년이 바뀐다.
  const schoolYear = today.getFullYear() - (today.getMonth() < 2 ? 1 : 0);
  const grade = Math.max(1, Math.min(4, schoolYear - profile.year + 1));
  return {
    department: profile.department,
    admission: profile.year,
    grade,
    graduating: grade >= 4,
  };
}

const SCHOLARSHIP = /장학|학자금|근로\s*장학|등록금\s*지원|생활비\s*지원/;
// 장학생 "채용"(기업 연계 장학) 은 장학이자 취업 소식이다.
const JOB =
  /채용|인턴|구인|입사|신입(?!생)|경력|설명회|상담회|박람회|잡\s*페어|커리어|취업|진로|직무|현직자|멘토링|부트캠프|아카데미|교육생|양성\s*과정|공모전/;
// 학생 대상이 아닌 교직원 채용 공고.
const STAFF =
  /(교원|교수|강사|직원|조교|연구원|연구교수|박사후|근로자|계약직|시간제)\s*(채용|모집|공개채용|임용)|임용\s*신청/;

const WONJU = /미래캠퍼스|원주|\/bbs\/wj\//;
const GRAD_ONLY = /대학원생|석사|박사|석·박사|석박사|학위논문/;
const UNDERGRAD = /학부|학부생|학사|대학생|재학생/;
const ENGINEERING =
  /공과대학|공대|공학|이공계|이공|전기|전자|반도체|EE\b|ICT|소프트웨어|SW|AI|인공지능|로봇|통신|전력|에너지/;
const OTHER_FIELD =
  /의과대학|의학|간호|치의|치과|약학|약대|신학|음악|미술|체육|교육과학|생활과학|사범|법학|경영대학|상경|문과대학|인문|사회과학|예술|디자인|언더우드|UIC|국제학/;
const FRESHMEN = /신입생|새내기|1학년\s*(재학생)?\s*(대상|만|에\s*한)/;
const NOT_GRADUATING =
  /졸업\s*예정자\s*(는\s*)?(제외|불가|신청\s*불가)|졸업\s*학기\s*(재학생\s*)?(제외|불가)|잔여\s*학기\s*\d|남은\s*학기|(\d)\s*학기\s*이상\s*(남은|잔여|재학\s*예정)|의무\s*재학/;
const GRADUATING_OK = /졸업\s*예정자|4학년|고학년|졸업반/;

function gradeWords(text: string): number[] | undefined {
  const range = text.match(/([1-4])\s*(?:학년)?\s*[~∼～-]\s*([1-4])\s*학년/);
  if (range) {
    const out: number[] = [];
    for (let g = +range[1]; g <= +range[2]; g++) out.push(g);
    return out;
  }
  const list = text.match(
    /((?:[1-4]\s*(?:학년)?\s*(?:[,·/]|및)\s*)*[1-4])\s*학년/,
  );
  return list ? [...list[1].matchAll(/[1-4]/g)].map((m) => +m[0]) : undefined;
}

export const isScholarship = (n: Notice) =>
  n.topics.includes("장학") || SCHOLARSHIP.test(n.title);

export const isCareer = (n: Notice) =>
  (n.board === "ee-career" || !isScholarship(n) || /채용|인턴/.test(n.title)) &&
  (n.board === "ee-career" ||
    n.topics.includes("취업·창업") ||
    JOB.test(n.title)) &&
  !STAFF.test(n.title) &&
  !WONJU.test(n.url + n.title);

/** 장학 공지가 나에게 맞는지. */
export function scholarshipFit(n: Notice, me: Me): Verdict {
  const text = n.title + " " + n.excerpt;
  const why: string[] = [];
  let fit: Fit = "확인 필요";
  const out = (r: string): Verdict => ({ fit: "제외", reasons: [r] });

  if (WONJU.test(n.url + text)) return out("미래캠퍼스(원주) 대상");
  if (GRAD_ONLY.test(n.title) && !UNDERGRAD.test(text))
    return out("대학원생 대상");
  if (FRESHMEN.test(text)) return out("신입생 대상");
  if (me.graduating && NOT_GRADUATING.test(text))
    return out("졸업 예정자는 신청할 수 없음");
  const grades = gradeWords(text);
  if (grades && !grades.includes(me.grade)) {
    if (!(me.graduating && GRADUATING_OK.test(text)))
      return out(grades.join("·") + "학년 대상");
  }

  if (n.board) {
    fit = "맞음";
    why.push("학부 공지");
  } else if (/전기전자/.test(text)) {
    fit = "맞음";
    why.push("전기전자공학부 대상");
  } else if (ENGINEERING.test(text)) {
    fit = "맞음";
    why.push("이공계 대상");
  } else if (OTHER_FIELD.test(text)) {
    why.push("다른 단과대 대상일 수 있음");
  } else {
    fit = "맞음";
    why.push("전체 학생 대상으로 보임");
  }
  if (grades) why.push(grades.join("·") + "학년");
  if (me.graduating && GRADUATING_OK.test(text)) why.push("졸업 예정자 가능");
  if (/평점|평량|GPA|성적\s*\d/.test(text)) why.push("성적 기준 있음");
  if (/소득|분위|구간|기초|차상위|가계/.test(text)) why.push("소득 기준 있음");
  if (/추천/.test(text)) why.push("학과 추천");
  return { fit, reasons: why };
}

export type CareerKind = "인턴" | "채용" | "설명회·상담" | "교육·프로그램";
export function careerKind(n: Notice): CareerKind {
  const t = n.title;
  if (/인턴/.test(t)) return "인턴";
  if (/설명회|상담회|박람회|페어|포럼|특강|현직자|멘토링/.test(t))
    return "설명회·상담";
  if (
    /채용|신입(?!생)|경력|모집\s*공고|입사|장학생/.test(t) &&
    !/교육생|과정/.test(t)
  )
    return "채용";
  return "교육·프로그램";
}

/** 공과대학·전기전자 관련이면 앞에 둔다. */
export function careerRelevant(n: Notice) {
  return n.board === "ee-career" || n.board === "ee-academic"
    ? 2
    : ENGINEERING.test(n.title + " " + n.excerpt)
      ? 1
      : 0;
}
