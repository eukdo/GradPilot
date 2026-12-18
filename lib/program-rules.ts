import {
  crossCredits,
  designationsFor,
  extraRulesFor,
  uic,
  type Note,
} from "./program-designations";
import type { Profile } from "./types";
import type { RuleSet } from "./engine";
import { programFor, sourcesFor, type Program } from "./programs";
import { areas } from "./catalog";
import { source } from "./history";
import base from "./yonsei-policy.json";

type Rule = RuleSet["requirements"][number];
const cache = new Map<string, RuleSet>();
export const majors = ["전공기초", "전공필수", "전공선택"];
const noteTitles: Record<Note["kind"], string> = {
  design: "설계 요건",
  lab: "실험 요건",
  language: "어학·외국어 요건",
  thesis: "졸업논문·시험·작품",
};
/** 의·치·약학 계열의 진급·졸업 조건. 대학요람 원문을 요약한다. */
function progressNote(p: Program): [string, string] | undefined {
  if (p.department === "의예과")
    return [
      "의학과 진학 요건",
      "수료 82학점 이상, 평량평균 2.3 이상, 의예과 재학 중 취득한 TOEFL iBT 100·TOEIC 860·TEPS 392점 이상 영어 성적 제출, 의예과 포트폴리오 제출이 필요하고 6학기 안에 충족하지 못하면 제적됩니다." +
        (p.year >= 2023
          ? " 2023학번부터 사회봉사 60시간 증빙도 제출합니다."
          : ""),
    ];
  if (p.department === "의학과")
    return [
      "의학과 졸업 요건",
      "학칙에 따른 160학점 이상을 이수하고 의학과 개설 교과목 최종 평가에서 모두 Pass 이상을 받아야 합니다.",
    ];
  if (p.department === "치의예과" && p.year >= 2024)
    return [
      "치의학과 진급 요건",
      "재학 중 평량평균 2.0 이상, 치의예과 재학 중 취득한 TOEFL iBT 80·TOEIC 750·New TEPS 355점 이상 영어 성적, 국제캠퍼스 RC 자기주도활동 두 학기, 치의예과 교과과정 학점을 모두 이수해야 하며 6학기 안에 충족하지 못하면 제적됩니다.",
    ];
  if (p.department === "간호학과")
    return [
      "종합시험",
      "종합시험(P/NP) 과목에서 P를 받아야 졸업할 수 있습니다." +
        (p.year < 2024 ? " 전공선택은 3과목 6학점 이상 필수입니다." : ""),
    ];
}
export function programRules(profile: Profile): RuleSet | undefined {
  const p = programFor(profile);
  if (!p) return;
  const key = JSON.stringify([profile.department, p.year, profile.track]);
  const existing = cache.get(key);
  if (existing) return existing;
  const double = profile.track === "복수전공";
  const requirements: Rule[] = [];
  const cross = crossCredits(p);
  const designated = designationsFor(p);
  const extra = extraRulesFor(p, profile.track);
  function add(
    id: string,
    title: string,
    required: number,
    description: string,
    opts: Partial<Rule> = {},
  ) {
    if (required > 0 || opts.verified === false)
      requirements.push({
        id,
        title,
        required,
        description,
        verified: true,
        unit: "학점",
        ...opts,
      });
  }
  const glc = p.college === "글로벌인재대학",
    med = p.department === "의예과",
    dent = p.department === "치의예과";
  const cs = p.college === "인공지능융합대학" && p.total === 130;
  const engineering = p.college === "공과대학";
  const basic = p.basic;
  const major = double ? p.double! : p.major;
  add(
    "total",
    med || dent ? "예과 수료 학점" : "총 이수 학점",
    p.total,
    "인정한 취득 학점을 한 번씩 셉니다. 전공과 교양을 모두 채워도 총학점이 부족할 수 있습니다.",
  );
  add(
    "major",
    double ? "제1전공 이수 학점" : "전공 이수 학점",
    major,
    "이수 구분이 전공기초·전공필수·전공선택인 과목을 합산합니다. 다른 학과 과목은 학과 교과과정표와 대학요람 전공 간 교차인정 규정(한도 포함)에 있는 것만 셉니다. 따로 인정받은 과목은 과목 수정에서 전공 인정을 직접 지정하세요.",
    { categories: majors },
  );
  // 학과 교과과정표에서 추출한 지정 과목. 모든 학과가 같은 규칙으로 판정한다.
  const slots = [
    ...designated.core,
    ...designated.required,
    ...designated.elective,
  ];
  const underwood = p.college === "언더우드국제대학";
  if (slots.length && (!double || p.department === "경영학과")) {
    const kinds = [
      designated.core.length
        ? "전공기초 " + designated.core.length + "과목"
        : "",
      designated.required.length
        ? "전공필수 " + designated.required.length + "과목"
        : "",
    ].filter(Boolean);
    add(
      "specified",
      "전공 지정 과목",
      slots.length,
      (underwood
        ? "대학요람 UIC 전공의 Major Requirements에 적힌 필수 과목(" +
          uic[p.year].majors[p.prefixes[0]].credits +
          "학점)입니다."
        : "교과과정표에서 학점 합계가 학과 기준과 일치하는 " +
          kinds.join(", ") +
          (designated.elective.length ? "과 전선필수 과목" : "") +
          "입니다.") +
        " 한 칸에 여러 과목이 있으면 그중 하나를 셉니다. 예외와 대체 이수는 학과에서 확인하세요." +
        (designated.remarks.length ? " " + designated.remarks.join(" ") : ""),
      { slots, unit: "과목" },
    );
  }
  if (designated.lab && !double) {
    const { codes, courses, credits } = designated.lab;
    add(
      "lab",
      "전공선택 지정 실험",
      courses ?? credits ?? 0,
      "교과과정표 주석의 실험 과목 중 " +
        (courses ? courses + "과목" : credits + "학점") +
        " 이상입니다. 대학원 실험의 대체 인정은 학과에 확인하세요.",
      courses ? { codes, minCourses: courses, unit: "과목" } : { codes },
    );
  }
  if (!double && p.parts) {
    p.parts.forEach((count, i) =>
      add(
        ["core", "required", "elective"][i],
        majors[i],
        count,
        "학과 교과과정표의 " +
          majors[i] +
          " 학점 기준입니다. 지정 과목과 대체 인정은 학과표를 확인하세요.",
        { categories: [majors[i]] },
      ),
    );
  }
  if (underwood) addUic(p);
  if (p.department === "경영학과")
    add(
      "economics",
      "경제학개론",
      1,
      "지역과 세계 영역 경제학개론을 이수하세요. 경제학입문과 구분됩니다.",
      { codes: ["ECO1002"], unit: "과목" },
    );
  if (p.department === "경제학부" || p.department === "경영학과")
    add(
      "statistics",
      "통계학입문",
      3,
      "논리와 수리 영역 통계학입문 이수를 확인합니다.",
      { codes: ["STA1001"] },
    );
  if (basic) {
    add(
      "common",
      glc ? "GLC 교양기초" : "교양기초",
      basic,
      "채플과 공통기초 이수 학점을 합산합니다. 면제와 대체 이수는 학과에 확인하세요.",
      { categories: ["공통기초", "채플"] },
    );
    add(
      "chapel",
      "채플",
      med ? 2 : 4,
      "통과한 채플을 학기별로 한 번씩 셉니다.",
      {
        unit: "회",
        any: [
          { categories: ["채플"] },
          {
            codes: [
              "UCA1101",
              ...Array.from({ length: 8 }, (_, i) => "YCA100" + (i + 1)),
            ],
          },
        ],
      },
    );
    if (basic >= 7 && !glc)
      add("writing", "글쓰기", 3, "글쓰기와 글쓰기(심화) 중 한 과목입니다.", {
        codes: ["UCA1203", "YCB1101", "YCB1201"],
      });
    add(
      "religion",
      "기독교의 이해",
      3,
      "기독교의 이해 영역 과목 중 한 과목입니다.",
      {
        any: [
          { areas: ["기독교의 이해"] },
          { codes: ["YCA1101", "YCA1102", "YCA1103"] },
        ],
      },
    );
  }
  if (p.department === "사회복지학과")
    add(
      "service",
      "사회봉사",
      1,
      "자율선택 사회봉사 이수 시 사회참여도 인정합니다.",
      { codes: ["UCI2001"], unit: "과목" },
    );
  if (p.rc) {
    const ids =
      med && p.year === 2026
        ? ["UCR1015", "UCR1013", "UCR1014"]
        : glc
          ? ["UCR1007"]
          : basic === 5
            ? ["UCR1015"]
            : p.rc === 1
              ? ["UCR1007"]
              : p.rc === 3
                ? ["UCR1007", "UCR1015", "UCR1013", "UCR1014"]
                : ["UCR1007", "UCR1015"];
    add(
      "rc",
      "RC교육",
      p.rc,
      "이수 대상은 " +
        ids
          .map(
            (code) =>
              ({
                UCR1007: "YONSEI RC 101",
                UCR1015: "사회참여",
                UCR1013: "RC자기주도활동(1)",
                UCR1014: "RC자기주도활동(2)",
              })[code],
          )
          .join(", ") +
        "입니다.",
      {
        slots: ids.map((code) =>
          code === "UCR1015" && (p.department === "사회복지학과" || med)
            ? ["UCR1015", "UCI2001"]
            : [code],
        ),
      },
    );
  }
  /** UIC Common Curriculum. 소속(인문사회·이공)에 따라 과목 수가 다르다. */
  function addUic(p: Program) {
    const year = uic[p.year];
    const prefix = p.prefixes[0];
    const stem = ["BIO", "NSE", "UBC", "ESE"].includes(prefix);
    const underwoodHss = ["CLC", "ECO", "ISM", "POL"].includes(prefix);
    const cc =
      "UIC Common Curriculum(" +
      p.year +
      " 대학요람 PDF " +
      year.cc.page +
      "쪽)";
    const literacy = [
      ...new Set(Object.values(uic).flatMap((y) => y.cc.literacy)),
    ];
    add("chapel", "채플", 4, "통과한 채플을 학기별로 한 번씩 셉니다.", {
      unit: "회",
      any: [
        { categories: ["채플"] },
        { codes: Array.from({ length: 8 }, (_, i) => "YCA100" + (i + 1)) },
      ],
    });
    add(
      "religion",
      "Understanding Christianity",
      3,
      cc + "의 기독교 과목 중 한 과목입니다.",
      {
        any: [
          { areas: ["기독교의 이해"] },
          { codes: ["YCA1101", "YCA1102", "YCA1103"] },
        ],
      },
    );
    add("rc", "Yonsei RC101", 1, "RC 필수 과목입니다.", { codes: ["UCR1007"] });
    add(
      "writing",
      "Freshman Writing Intensive Seminar",
      1,
      cc + " 필수 과목입니다.",
      {
        slots: [["UIC1101"]],
        unit: "과목",
      },
    );
    add(
      "civilization",
      stem
        ? "Western 또는 Eastern Civilization"
        : "Western·Eastern Civilization",
      stem ? 1 : 2,
      stem ? "두 과목 중 한 과목입니다." : "두 과목을 모두 이수합니다.",
      {
        slots: stem ? [["UIC1561", "UIC1581"]] : [["UIC1561"], ["UIC1581"]],
        unit: "과목",
      },
    );
    add(
      "lhp",
      "CC L-H-P Series",
      stem ? 3 : 6,
      "World Literature·History·Philosophy 과목입니다.",
      { codes: year.cc.lhp },
    );
    if (stem)
      add(
        "reasoning",
        "Critical Reasoning 또는 RDQM",
        1,
        "Critical Reasoning과 Research Design and Quantitative Methods 중 한 과목입니다.",
        { slots: [["UIC2101", "UIC2151"]], unit: "과목" },
      );
    else {
      add("reasoning", "Critical Reasoning", 1, cc + " 필수 과목입니다.", {
        slots: [["UIC2101"]],
        unit: "과목",
      });
      add(
        "literacy",
        "Science Literacy·Research Design",
        3,
        "대학요람 목록의 과학 소양 과목 또는 RDQM 한 과목입니다. 다른 요건과 중복 인정되지 않으며, 목록은 학교가 추가할 수 있습니다.",
        { codes: literacy.filter((c) => c !== "UIC2101") },
      );
    }
    const seminars = underwoodHss ? 4 : 2;
    add(
      "seminar",
      "UIC Seminar",
      seminars,
      "UIC35XX·UIC36XX 과목입니다." +
        (underwoodHss
          ? " 교환학생으로 한 학기 나가면 3과목, 두 학기면 2과목으로 줄어듭니다."
          : ""),
      { codes: year.cc.seminar, minCourses: seminars, unit: "과목" },
    );
    if (stem)
      add(
        "science",
        "Basic Science",
        6,
        "Calculus·Physics·Chemistry·Biology Ⅰ·Ⅱ 여덟 과목 중 여섯 과목(18학점)입니다. 전공 학점에는 들어가지 않습니다.",
        {
          codes: ["MAT", "PHY", "CHE", "BIO"].flatMap((x) => [
            x + "1001",
            x + "1002",
          ]),
          minCourses: 6,
          unit: "과목",
        },
      );
    const major = year.majors[prefix];
    if (prefix === "ASP" && major?.lhp) {
      add(
        "as-lhp",
        "AS LHP Series",
        12,
        "Asian Studies 전공 필수 AS LHP 과목입니다.",
        {
          codes: major.lhp,
        },
      );
      add(
        "language",
        "UIC 언어 과목",
        6,
        "한 언어를 2학기 이수합니다. UIC 언어 과목만 인정합니다.",
        {
          codes: year.cc.language,
        },
      );
    } else if (!stem)
      add(
        "language",
        "외국어 요건",
        0,
        "UIC Language and Arts 과목 또는 UIC 외 외국어 과목 중 3학점입니다. 공인 어학 성적으로 면제될 수 있습니다. 대학요람 " +
          cc +
          "을 확인하세요.",
        { verified: false },
      );
  }
  const liberal = ["필수교양", "선택교양"];
  const groups = areas.slice(1, -1);
  if (p.general) {
    add(
      "liberal",
      glc ? "GLC 대학교양" : "대학교양",
      p.general,
      "교양 과목 중 졸업에 반영되는 영역만 합산합니다. 영역이 없는 과목은 이수 과목에서 지정하세요." +
        (Object.keys(cross).length
          ? " 소속 전공 교차인정은 최대 2과목, 6학점까지 합산합니다."
          : ""),
      glc
        ? { categories: liberal, prefixes: ["GLC"] }
        : {
            categories: liberal,
            areas: cs ? groups.filter((x) => x !== "정보와 기술") : groups,
          },
    );
    if (!glc) {
      const count = basic === 5 || dent ? 4 : med ? 6 : cs ? 5 : 8;
      add(
        "areas",
        cs || basic === 5 ? "인문·사회 6개 영역 중 이수" : "교양 영역 수",
        count,
        "체육과 건강은 제외합니다. 같은 영역은 한 번만 셉니다.",
        {
          unit: "영역",
          categories: liberal,
          areas: dent
            ? groups.slice(0, 7).filter((a) => a !== "언어와 표현")
            : cs || basic === 5
              ? groups.slice(0, 6)
              : groups,
        },
      );
      if (!cs && !med && basic !== 5)
        add(
          "technology",
          "정보와 기술",
          3,
          "정보와 기술 영역 또는 해당 학과에서 승인한 교차인정 과목을 확인합니다.",
          { categories: liberal, areas: ["정보와 기술"] },
        );
      if (engineering)
        add(
          "humanities",
          "인문·사회 영역",
          4,
          "문학과 예술부터 지역과 세계까지 여섯 영역 중 네 영역입니다.",
          { unit: "영역", categories: liberal, areas: groups.slice(0, 6) },
        );
      if (engineering || cs)
        add(
          "math",
          "공학수학(1)·(2)",
          6,
          "일반 및 심화 과목을 각각 한 번만 셉니다.",
          {
            slots: [
              ["MAT1011", "MAT1013"],
              ["MAT1012", "MAT1014"],
            ],
          },
        );
      if (cs)
        add(
          "science",
          "물리·화학·생물 실험",
          6,
          "공학 물리·화학·생물 및 실험 중 두 과목을 확인합니다.",
          {
            codes: [
              "PHY1011",
              "PHY1012",
              "CHE1011",
              "CHE1012",
              "BIO1011",
              "BIO1012",
            ],
            minCourses: 2,
          },
        );
    }
  }
  if ((med || dent) && p.year === 2026) {
    if (dent)
      add("dent-english", "치의예과 영어", 3, "English for Dentistry", {
        codes: ["YCF1415"],
      });
  }
  // 의예과 이수 요건: 2024학번부터 고급 화학·생물 및 실험을 각각 필수로, 통계학입문을 논리와 수리에서 필수로 이수한다.
  if ((med && p.year >= 2024) || (dent && p.year === 2026))
    add("dent-basic", "고급 생물·화학 및 실험", 6, "전공기초 두 과목입니다.", {
      slots: [["BIO1102"], ["CHE1102"]],
    });
  if (med && p.year >= 2024)
    add(
      "med-statistics",
      "통계학입문",
      3,
      "의예과 이수 요건상 논리와 수리 영역에서 필수로 이수합니다.",
      { codes: ["STA1001"] },
    );
  if (p.department === "약학과")
    add(
      "pharmacy-science",
      "대학교양 필수이수",
      5,
      "미분적분학과벡터해석(1), 일반물리학및실험(1), 일반화학및실험(1)·(2), 일반생물학및실험(1)입니다(약학과 졸업이수요건, 총 15학점).",
      {
        slots: [
          ["MAT1001"],
          ["PHY1001"],
          ["CHE1001"],
          ["CHE1002"],
          ["BIO1001"],
        ],
        unit: "과목",
      },
    );
  const progress = progressNote(p);
  if (progress)
    add(
      "progress",
      progress[0],
      0,
      progress[1] +
        " (" +
        p.year +
        " 대학요람 PDF " +
        (p.page ?? "") +
        "쪽 부근) 성적표만으로는 판정하지 않습니다.",
      { verified: false },
    );
  // program-overrides.json의 확인된 학과 규칙: 같은 id는 바꾸고 새 id는 추가한다.
  for (const rule of extra.rules) {
    const at = requirements.findIndex((r) => r.id === rule.id);
    if (at >= 0) requirements[at] = rule;
    else requirements.push(rule);
  }
  if (p.upper) {
    const local = p.college === "생활과학대학" && !double;
    add(
      "upper",
      local ? "전공 3000·4000단위" : "3000·4000단위",
      local ? 36 : 45,
      local
        ? "자기 전공으로 분류한 3000·4000단위 과목을 합산합니다."
        : "성적표상 과목 단위 기준입니다.",
      { levels: [3000, 4000], ...(local ? { categories: majors } : {}) },
    );
  }
  for (const kind of Object.keys(noteTitles) as Note["kind"][]) {
    const notes = designated.notes.filter((n) => n.kind === kind);
    if (!notes.length || (kind === "lab" && designated.lab)) continue;
    add(
      "note-" + kind,
      noteTitles[kind],
      0,
      notes
        .slice(0, 2)
        .map(
          (n) =>
            "“" + n.text + "” (" + p.year + " 대학요람 PDF " + n.page + "쪽)",
        )
        .join(" ") + " 원문에서 해당 학번 적용 여부를 확인하세요.",
      { verified: false },
    );
  }
  add(
    "review",
    "학과별 추가 졸업 조건",
    0,
    [
      p.note,
      "지정 과목·대체 인정·졸업시험·논문·어학·평점 등 별도 조건은 공식 자료로 확인하세요.",
      double
        ? "제1전공 학점만 계산합니다. 제2전공 및 중복 인정은 별도입니다."
        : "",
    ]
      .filter(Boolean)
      .join(" "),
    { verified: false },
  );
  const rules: RuleSet = {
    cross,
    majorPrefixes: double
      ? [
          ...p.prefixes,
          ...(cs ? ["MAT"] : []),
          ...(engineering ? ["MAT"] : []),
          ...(p.department === "경제학부" ? ["STA"] : []),
          ...(p.department === "응용통계학과" ? ["ECO"] : []),
        ]
      : undefined,
    profile: {
      school: profile.school,
      department: profile.department,
      year: p.year,
      track: profile.track,
    },
    revision: "입학년도 기준",
    source: p.college + " · " + p.department + " · 대학요람",
    sources: [
      ...sourcesFor(p),
      ...designated.pages.slice(0, 1).map((page) => source(p.year, page)),
    ],
    equivalents: { YCB1101: "UCA1203", ...extra.equivalents },
    areaAliases: base.areaAliases,
    gradePolicy: base.gradePolicy,
    requirements,
  };
  cache.set(key, rules);
  return rules;
}
