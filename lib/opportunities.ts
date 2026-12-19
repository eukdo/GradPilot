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
  /** 내가 해당하는 특별 대상(기본은 없음). 여기 없는 대상 전용 공지는 숨긴다. */
  traits?: Trait[];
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

/**
 * 특정 배경을 가진 학생만 받는 장학·채용. 사용자가 "해당"으로 켜지 않은
 * 대상 전용 공지는 제외한다. 제목에 나오거나, 본문에서 "대상·한함·만·자격"
 * 과 함께 나와야 전용으로 본다. 본문에 그냥 나오면(우대 등) 꼬리표만 단다.
 */
export const TRAITS = [
  {
    id: "북한이탈",
    label: "북한이탈주민",
    re: /북한\s*(이탈|배경|출신)|탈북|새터민|남북하나재단|하나원/,
  },
  { id: "다문화", label: "다문화가정", re: /다문화|이주\s*배경|중도\s*입국/ },
  {
    id: "외국인",
    label: "외국인 유학생·재외국민",
    re: /외국인\s*(유학생|학생|전형|대상|재학생)|(?<!해외\s*)유학생|재외\s*(국민|동포)|외국\s*국적|international\s*students?/i,
  },
  {
    id: "장애",
    label: "장애 학생",
    re: /장애\s*(인|학생|대학생|청년)|장애인|중증\s*장애/,
  },
  {
    id: "보훈",
    label: "국가유공자·보훈 가족",
    re: /국가\s*유공자|보훈|(독립|민주)\s*유공자|유공자\s*(자녀|후손|가족)|참전\s*용사/,
  },
  {
    id: "농어촌",
    label: "농어촌·도서벽지 출신",
    re: /농어촌|도서\s*벽지|농(업|어업)인\s*자녀|어업인\s*자녀|농협\s*장학/,
  },
  {
    id: "가정",
    label: "한부모·조손·자립준비청년",
    re: /한부모|조손|아동\s*(복지|양육)\s*시설|보호\s*종료|자립\s*준비\s*청년|가정\s*위탁|보육원/,
  },
  {
    id: "저소득",
    label: "기초·차상위 등 저소득",
    re: /기초\s*(생활)?\s*수급|차상위|저소득/,
  },
  {
    id: "여학생",
    label: "여학생",
    re: /여학생|여대생|여성\s*(공학도|공학인|과학기술인|인재|엔지니어|리더|전용|대상)|WISET|여성공학/,
  },
  {
    id: "특기자",
    label: "체육·예체능 특기자",
    re: /체육\s*특기자|운동\s*선수|학생\s*선수|예체능\s*특기/,
  },
] as const;
export type Trait = (typeof TRAITS)[number]["id"];

// "다문화 아동 멘토 모집"처럼 그 대상을 돕는 활동은 누구나 할 수 있다.
const HELPER =
  /멘토|멘토링|튜터|튜터링|도우미|버디|서포터|봉사|교육\s*기부|학습\s*지원단/;
// 출신 지역을 따지는 장학(향토·지역 인재). 고향을 모르니 확인 필요로 둔다.
const HOMETOWN =
  /향토|지역\s*인재|(시|군|구|도)민\s*장학|(시|군|구)\s*출신|출신\s*(학생|대학생)|거주\s*(대학생|학생)|(시|군)\s*(인재|장학)\s*(육성|재단|회)/;

function onlyFor(
  n: Notice,
  me: Me,
): { out?: string; notes: string[] } {
  const notes: string[] = [];
  const mine = new Set<string>(me.traits ?? []);
  const helper = HELPER.test(n.title);
  for (const t of TRAITS) {
    if (mine.has(t.id)) continue;
    const m = n.title.match(t.re);
    const word = m?.[0] ?? n.excerpt.match(t.re)?.[0];
    if (!word) continue;
    if (helper) continue;
    if (m) return { out: t.label + " 대상", notes };
    // 본문: "북한이탈주민 대학생 대상", "장애인에 한함", "자격: ... 장애인" 등
    const i = n.excerpt.indexOf(word);
    const around = n.excerpt.slice(Math.max(0, i - 25), i + word.length + 25);
    if (
      /대상|한함|한하여|한해|에\s*한|만\s*(신청|지원|가능)|자격|전형|전용/.test(
        around,
      ) &&
      !/우대|가산|우선|포함|가점/.test(around)
    )
      return { out: t.label + " 대상", notes };
    notes.push(t.label + " 우대");
  }
  return { notes };
}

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
  const special = onlyFor(n, me);
  if (special.out) return out(special.out);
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
  if (HOMETOWN.test(text)) {
    fit = "확인 필요";
    why.push("출신·거주 지역 조건");
  }
  why.push(...special.notes);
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

const EXPERIENCED =
  /경력\s*(직|사원|채용|자|\d+\s*년)|(\d+)\s*년\s*이상\s*(경력|근무)/;
const HIGH_SCHOOL = /고졸|특성화고|마이스터고|고등학교\s*졸업자/;

/** 취업·진로 공지가 나에게 맞는지. 장학처럼 확실히 안 맞는 것만 제외한다. */
export function careerFit(n: Notice, me: Me): Verdict {
  const text = n.title + " " + n.excerpt;
  const out = (r: string): Verdict => ({ fit: "제외", reasons: [r] });
  if (WONJU.test(n.url + text)) return out("미래캠퍼스(원주) 대상");
  if (GRAD_ONLY.test(n.title) && !UNDERGRAD.test(text))
    return out("대학원생 대상");
  if (FRESHMEN.test(text)) return out("신입생 대상");
  if (HIGH_SCHOOL.test(n.title)) return out("고졸 대상");
  if (EXPERIENCED.test(n.title) && !/신입|인턴/.test(n.title))
    return out("경력직 채용");
  const special = onlyFor(n, me);
  if (special.out) return out(special.out);
  const grades = gradeWords(text);
  if (grades && !grades.includes(me.grade)) {
    if (!(me.graduating && GRADUATING_OK.test(text)))
      return out(grades.join("·") + "학년 대상");
  }
  const why = [...special.notes];
  let fit: Fit = "맞음";
  if (OTHER_FIELD.test(text) && !ENGINEERING.test(text) && !n.board) {
    fit = "확인 필요";
    why.push("다른 전공 대상일 수 있음");
  }
  return { fit, reasons: why };
}
