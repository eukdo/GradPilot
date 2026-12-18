import { source } from "../../history";
import type { Profile } from "../../types";

// Values in each row refer to entry cohorts 2022 to 2026, in order.
// Department tables take precedence over summary totals (notably Engineering).
export type Program = {
  department: string;
  college: string;
  year: number;
  prefixes: string[];
  total: number;
  major: number;
  double?: number;
  general: number;
  basic: number;
  rc: number;
  upper: number;
  parts?: number[];
  page?: number;
  note?: string;
};
const guidePages = [80, 83, 82, 80, 82];
const guides = [12803, 12804, 12805, 12806, 12827];
const regPages = [128, 131, 129, 131, 134];
export function sourcesFor(p: Program) {
  const i = p.year - 2022;
  const guide =
    "https://yonseirc.yonsei.ac.kr/uc/guidance/click-yonsei.do?articleNo=" +
    (12468 + i) +
    "&attachNo=" +
    guides[i] +
    "&mode=download#page=" +
    guidePages[i];
  const reg = source(p.year, regPages[i], i === 4 ? 1013217 : 982032 + i * 2);
  return [guide, source(p.year, p.page ?? [396, 397, 402, 411, 195][i]), reg];
}
const all: Program[] = [];
for (let year = 2022; year <= 2026; year++) {
  const i = year - 2022;
  // Single-major table pages. The three columns are introductory, required and elective.
  const details: Record<string, [number[], number[]?]> = {
    KOR: [
      [18, 16, 18, 18, 18],
      [12, 0, 45],
    ],
    CLL: [
      [27, 25, 28, 28, 20],
      [0, 6, 51],
    ],
    ELL: [
      [33, 31, 35, 35, 24],
      [0, 15, 33],
    ],
    GER: [
      [44, 42, 46, 46, 27],
      [0, 18, 39],
    ],
    FRE: [
      [49, 47, 53, 53, 31],
      [0, 18, 39],
    ],
    RUS: [
      [55, 53, 58, 58, 35],
      [0, 18, 39],
    ],
    HIS: [
      [60, 57, 63, 63, 37],
      [6, 4, 38],
    ],
    PHI: [
      [76, 73, 78, 79, 43],
      [6, 21, 21],
    ],
    LIS: [
      [83, 80, 86, 88, 46],
      [3, 3, 42],
    ],
    PSY: [
      [89, 85, 91, 94, 49],
      [0, 6, 42],
    ],
    ECO: [[96, 92, 98, 101, 52], i < 3 ? [9, 6, 33] : [15, 9, 24]],
    STA: [[103, 100, 106, 110, 55], i < 3 ? [12, 6, 30] : [15, 6, 27]],
    BIZ: [
      [111, 107, 112, 117, 58],
      [18, 9, 21],
    ],
    MAT: [
      [130, 126, 132, 136, 64],
      [0, 9, i ? 51 : 57],
    ],
    PHY: [[138, 133, 139, 143, 67], i < 2 ? [5, 27, 30] : [3, 27, 32]],
    CHE: [
      [143, 139, 144, 149, 70],
      [0, 29, 31],
    ],
    ESS: [
      [147, 143, 149, 153, 73],
      [6, 3, 51],
    ],
    AST: [
      [154, 149, 156, 160, 75],
      [12, 6, 30],
    ],
    ATM: [[158, 154, 160, 164, 78], i ? [9, 12, 42] : [12, 15, 36]],
    THE: [[275, 277, 280, 285, 140], i < 3 ? [3, 19, 38] : [3, 17, 40]],
    POL: [
      [284, 287, 289, 296, 144],
      [3, 0, 48],
    ],
    PUB: [
      [294, 298, 301, 307, 146],
      [6, 0, i >= 2 ? 45 : 48],
    ],
    COM: [
      [300, 304, 307, 314, 149],
      [6, 12, 30],
    ],
    // 2022~2025 전공선택 33학점에는 전선필수 사회복지현장실습 3학점이 들어 있다.
    SOW: [[307, 311, 315, 321, 151], i === 4 ? [3, 15, 30] : [3, 12, 33]],
    SOC: [[313, 317, 320, 327, 153], i === 4 ? [6, 6, 36] : [3, 6, 39]],
    ANT: [
      [319, 323, 326, 333, 156],
      [0, 6, 42],
    ],
    CNT: [
      [342, 345, 349, 357, 168],
      [3, 12, 39],
    ],
    FNS: [[347, 350, 354, 362, 170], i === 4 ? [3, 12, 39] : [0, 0, 48]],
    HID: [
      [352, 354, 358, 366, 172],
      [12, 6, 36],
    ],
    CFS: [
      [356, 359, 362, 371, 174],
      [0, 12, 42],
    ],
    DSN: [[361, 364, 367, 376, 176], i === 4 ? [3, 12, 36] : [3, 14, 34]],
    EDU: [
      [370, 372, 376, 385, 182],
      [0, 3, 45],
    ],
  };
  let college = "문과대학";
  const add = (
    department: string,
    prefix: string,
    total: number,
    major: number,
    double: number | undefined,
    general = 24,
    opts: Partial<Program> = {},
  ) => {
    const p: Program = {
      department,
      college,
      year,
      prefixes: prefix.split(" "),
      total,
      major,
      double,
      general,
      basic: 8,
      rc: i ? 2 : 1,
      upper: 45,
      ...opts,
    };
    const detail = details[prefix];
    if (detail && college !== "언더우드국제대학") {
      p.page = detail[0][i];
      p.parts = detail[1];
      if (p.parts) p.major = p.parts.reduce((a, b) => a + b, 0);
    }
    all.push(p);
  };
  for (const [k, name] of Object.entries({
    KOR: "국어국문",
    CLL: "중어중문",
    GER: "독어독문",
    FRE: "불어불문",
    RUS: "노어노문",
    ELL: "영어영문",
    HIS: "사",
    PHI: "철",
    LIS: "문헌정보",
    PSY: "심리",
  }))
    add(
      name + "학과",
      k,
      135,
      ["KOR", "CLL", "GER", "FRE", "RUS"].includes(k) ? 57 : 48,
      36,
      24,
      { note: "제2외국어 지정 과목과 학과별 필수 이수를 확인하세요." },
    );
  const his = all.find((x) => x.department === "사학과" && x.year === year)!;
  {
    // 2022 사학 졸업요건표는 전공필수 4~5, 전공선택 37~38학점으로 두 분야를 한 행에 적는다.
    his.major = [48, 49, 52, 52, 52][i];
    his.double = i ? 40 : 36;
    his.parts = [6, 4, his.major - 10];
    his.note =
      "사학과 세부 분야에 따라 한국사는 1학점이 더 필요합니다. 세부 분야 미선택 시 최소치만 표시합니다.";
    all.push({
      ...his,
      department: "사학과(한국사)",
      major: i ? his.major + 1 : 48,
      double: i ? 41 : 36,
      parts: [6, 5, i ? his.major - 10 : 37],
      note: "한국사 세부 분야 기준입니다.",
    });
  }
  college = "상경대학";
  add("경제학부", "ECO", 126, 48, 36);
  add("응용통계학과", "STA", 126, 48, 36);
  if (i >= 3)
    add("상경계열", "ECO STA", 126, 72, undefined, 24, {
      note: "전공 배정과 세부 이수 유형을 확인하세요.",
    });
  college = "경영대학";
  add("경영학과", "BIZ", 126, 48, 48);
  college = "이과대학";
  for (const [prefix, name] of Object.entries({
    MAT: "수학과",
    PHY: "물리학과",
    CHE: "화학과",
    ESS: "지구시스템과학과",
    AST: "천문우주학과",
    ATM: "대기과학과",
  })) {
    const atm = prefix === "ATM";
    add(
      name,
      prefix,
      135,
      atm ? 63 : prefix === "PHY" ? 62 : prefix === "MAT" && !i ? 66 : 60,
      atm ? 39 : 36,
      33,
      atm
        ? { note: "심화학점 중 전공 18학점 및 제외 과목을 별도로 확인하세요." }
        : {},
    );
  }
  college = "공과대학";
  const engPage = [164, 159, 166, 170, 81][i];
  const eng = (
    name: string,
    prefix: string,
    old: number[],
    current: number[],
    dbl: number,
    gen = 33,
  ) => {
    const parts = i === 4 ? current : old;
    const arch = name === "건축학전공(5년제)";
    const dual =
      i === 3
        ? ["SYS", "DIT"].includes(prefix) || arch
          ? undefined
          : 36
        : i === 4 && ["SYS", "DIT"].includes(prefix)
          ? undefined
          : arch && i !== 4
            ? undefined
            : dbl;
    add(
      name,
      prefix,
      arch ? 160 : 130,
      parts.reduce((a, b) => a + b, 0),
      dual,
      i === 4
        ? gen
        : arch || prefix === "IIE"
          ? 27
          : prefix === "CRP"
            ? 30
            : prefix === "ARC"
              ? 33
              : prefix === "MST"
                ? 36
                : 39,
      {
        page: engPage,
        parts,
        basic: 8,
        note: "공과대학 전공기초·필수·선택 총괄표를 적용합니다. 공학수학의 교양·전공 구분과 설계학점, 인증 요건은 학과표에서 확인하세요.",
      },
    );
  };
  eng("화공생명공학과", "DAA", [3, 21, 39], [9, 24, 36], 69);
  eng("전기전자공학부", "EEE", [6, 24, 30], [12, 24, 30], 66);
  eng("건축공학전공(4년제)", "ARC", [3, 39, 25], [9, 39, 25], 73, 27);
  eng("도시공학과", "CRP", i ? [3, 15, 45] : [6, 15, 42], [6, 15, 45], 54, 27);
  eng("건설환경공학전공", "CEE", [3, 6, 54], [12, 24, 33], 63);
  eng("기계공학부", "MEU", i >= 2 ? [6, 24, 36] : [6, 27, 33], [6, 24, 36], 66);
  eng("신소재공학부", "MST", [6, 18, 42], [6, 18, 42], i === 4 ? 66 : 69);
  eng("산업공학과", "IIE", [6, 0, 57], [6, 0, 57], 51, 27);
  eng("시스템반도체공학과", i ? "SYS" : "SSE", [12, 36, 21], [18, 36, 21], 75);
  if (i) eng("디스플레이융합공학과", "DIT", [9, 36, 21], [9, 36, 21], 72);
  eng("건축학전공(5년제)", "ARC", [0, 102, 18], [0, 102, 18], 120, 27);
  college = "생명시스템대학";
  add(
    "시스템생물학과",
    "BIO LSB",
    135,
    57,
    36,
    36,
    i === 4 ? { page: 117, parts: [0, 24, 33] } : { parts: [0, 24, 33] },
  );
  add("생화학과", "BCH LSB", 135, 54, 36, 36, {
    ...(i === 4 ? { page: 120 } : {}),
    parts: [3, 18, 33],
  });
  add("생명공학과", "BTE LSB", 140, 66, 36, i === 4 ? 33 : 36, {
    ...(i === 4 ? { page: 123 } : {}),
    parts: i ? [9, 18, 39] : [6, 18, 42],
  });
  college = "인공지능융합대학";
  const aiPage = [257, 253, 257, 261, 125][i];
  const compute = {
    parts: i >= 3 ? [21, 9, 27] : [9, 18, 30],
    page: aiPage,
    note: "학과별 전공필수와 타 학과 전공선택 인정 범위를 확인하세요.",
  };
  add(
    "컴퓨터과학과",
    i >= 3 ? "CAS" : i ? "CCO CSI" : "CAC CSI",
    130,
    57,
    i >= 3 ? 48 : 54,
    27,
    compute,
  );
  add(
    "인공지능학과",
    i >= 3 ? "CAS" : i ? "CCO AAI" : "CAC CSI",
    130,
    57,
    i >= 3 ? 48 : 54,
    27,
    compute,
  );
  if (i >= 3) {
    add("인공지능시스템학과", "CAS", 130, 57, 48, 27, compute);
    add("첨단컴퓨팅학부", "CAS", 130, 57, 48, 27, {
      ...compute,
      note: "세부 학과에 따라 전공필수 과목이 달라집니다. 전공 진입 후 학과를 변경하세요.",
    });
  }
  const fusion = {
    page: i ? aiPage : engPage,
    basic: 5,
    rc: i ? 1 : 0,
    parts: [25, 15, 30],
    note: "전공별 실습·설계 및 조기 졸업 요건을 확인하세요.",
  };
  add(
    "IT융합공학전공",
    i >= 3 ? "SIT IIT" : "IIT",
    126,
    i >= 2 ? 70 : 73,
    undefined,
    12,
    { ...fusion, parts: i >= 2 ? fusion.parts : [25, 18, 30] },
  );
  if (i >= 3)
    add("지능형반도체전공", "SIT SCT", 126, 73, undefined, 12, {
      ...fusion,
      parts: [25, 18, 30],
    });
  if (i === 4)
    add("모빌리티시스템전공", "SIT MBT", 126, 70, undefined, 12, fusion);
  college = "신과대학";
  add("신학과", "THE", 135, 60, 36);
  college = "사회과학대학";
  for (const [prefix, name] of Object.entries({
    POL: "정치외교학과",
    PUB: "행정학과",
    COM: "언론홍보영상학부",
    SOW: "사회복지학과",
    SOC: "사회학과",
    ANT: "문화인류학과",
  }))
    add(
      name,
      prefix,
      126,
      prefix === "POL" ? 51 : prefix === "PUB" ? (i >= 2 ? 51 : 54) : 48,
      prefix === "POL" ? 39 : 36,
    );
  college = "생활과학대학";
  for (const [prefix, name] of Object.entries({
    FNS: "식품영양학과",
    CNT: "의류환경학과",
    HID: "실내건축학과",
    CFS: "아동·가족학과",
    DSN: i >= 2 ? "통합디자인학과" : "생활디자인학과",
  }))
    add(
      name,
      prefix,
      126,
      prefix === "FNS" ? 48 : prefix === "DSN" ? 51 : 54,
      36,
      24,
      { upper: 36 },
    );
  college = "교육과학대학";
  add("교육학부", "EDU", 126, 48, 36);
  // 졸업요건표의 전공기초 이론·실기 열을 전공기초 하나로 합친다.
  add("체육교육학과", "PED", 126, 62, 36, 24, { upper: 0, parts: [25, 0, 37] });
  add("스포츠응용산업학과", "SLS", 126, 57, 36, 24, {
    upper: 0,
    parts: [5, 0, 52],
  });
  college = "음악대학";
  const music = {
    page: [324, 327, 331, 338, 157][i],
    rc: 0,
    upper: 0,
    note: "개인 실기, 합주 횟수, 졸업 연주 및 세부전공별 추가 요건을 확인하세요.",
  };
  for (const [name, prefix, major] of [
    ["성악과", "VOM", 85],
    ["피아노과", "BSP", 96],
    ["관현악과", "BSP", 98],
    ["작곡과", "CMP", 76],
    ["교회음악과(오르간)", "CHM", [74, 74, 98, 96, 96][i]],
    ["교회음악과(하프시코드)", "CHM", [74, 74, 76, 81, 81][i]],
    ["교회음악과(합창지휘)", "CHM", [74, 90, 104, 100, 100][i]],
  ] as const)
    add(name, prefix, 140, major, major, 24, {
      ...music,
      parts: [16, major - 16, 0],
    });
  college = "간호대학";
  add("간호학과", "NUR", 126, i >= 2 ? 90 : 92, i === 4 ? undefined : 92, 24, {
    upper: 0,
    parts: [18, 66, i >= 2 ? 6 : 8],
    note: "임상실습, 인증과 국가시험 관련 조건을 확인하세요.",
  });
  college = "약학대학";
  add("약학과", "PHM", 225, 185, undefined, 30, {
    upper: 0,
    parts: i >= 2 ? [0, 125, 60] : [0, 128, 57],
    note: "6년제 기준입니다. 실무실습과 진급 조건은 별도입니다.",
  });
  const medicine = {
    basic: 0,
    upper: 0,
    rc: 0,
    note: "예과와 본과의 학점은 별도입니다. 진급 및 임상실습과 과정별 성적 기준은 대학에서 확인하세요.",
  };
  college = "의과대학";
  const medPage = [627, 641, 655, 676, 275][i];
  add(
    "의예과",
    "MED",
    82,
    i < 2 ? 24 : i === 4 ? 37 : 29,
    undefined,
    i < 2 ? 21 : 18,
    {
      ...medicine,
      basic: 7,
      rc: 2,
      parts: [6, i < 2 ? 18 : 23, i === 4 ? 8 : 0],
      page: medPage,
    },
  );
  add("의학과", "MED", 160, 0, undefined, 0, { ...medicine, page: medPage });
  college = "치과대학";
  const denPage = [644, 659, 676, 687, 281][i];
  add("치의예과", "DEN", 76, i === 4 ? 45 : 42, undefined, 18, {
    ...medicine,
    page: denPage,
    parts: [6, 36, i === 4 ? 3 : 0],
    basic: 8,
    rc: i >= 2 ? 3 : 0,
  });
  add("치의학과", "DEN", 160, 0, undefined, 0, {
    ...medicine,
    page: denPage + 3,
  });
  college = "글로벌인재대학";
  // 학과별 졸업요건표의 전기·전필·전선 학점
  const glcParts: Record<string, number[]> = {
    GIC: i >= 2 ? [9, 9, 30] : [6, 0, 42],
    GKE: [0, 42, 6],
    GCM: [6, 0, 42],
    GBL: [18, 12, 24],
    GAI: [18, 12, 24],
  };
  for (const [prefix, name] of Object.entries({
    GIC: "국제통상전공",
    GKE: "한국언어문화교육전공",
    GCM: "문화미디어전공",
    GBL: "바이오생활공학전공",
    GAI: "응용정보공학전공",
  }))
    add(
      name,
      prefix,
      126,
      ["GBL", "GAI"].includes(prefix) ? 54 : 48,
      prefix === "GKE" ? 45 : 36,
      i >= 2 ? 12 : 9,
      {
        basic: 11,
        rc: 1,
        page: [606, 612, 626, 644, 262][i],
        parts: glcParts[prefix],
        note: "GLC 교양, 영어 면제 및 TOPIK 등 언어 자격을 확인하세요.",
      },
    );
  college = "언더우드국제대학";
  for (const [prefix, name] of Object.entries({
    CLC: "비교문학과문화",
    ECO: "경제학",
    ISM: "국제학",
    POL: "정치외교학",
    BIO: "생명과학공학",
    ASP: "아시아학",
    CDM: "문화디자인경영",
    IID: "정보인터랙션디자인",
    CTM: "창의기술경영",
    JCL: "사회정의리더십",
    QRM: "계량위험관리",
    STP: "과학기술정책",
    SDC: "지속개발협력",
    NSE: "나노과학공학",
    UBC: "바이오융합",
    ESE: "에너지환경융합",
  })) {
    const ised = ["NSE", "UBC", "ESE"].includes(prefix);
    const stem = ised || prefix === "BIO";
    const hass = ["CDM", "IID", "CTM"].includes(prefix);
    const j = Object.keys({ CLC: 1, ECO: 1, ISM: 1, POL: 1, BIO: 1 }).includes(
      prefix,
    )
      ? 0
      : ised
        ? i === 0
          ? 11
          : 10
        : prefix === "ASP"
          ? 4
          : i
            ? 6
            : 7;
    add(
      "UIC " + name + "전공",
      prefix,
      stem ? 135 : 126,
      stem ? 57 : hass ? 45 : 42,
      ised && i === 4 ? 48 : 36,
      0,
      {
        basic: 0,
        rc: 0,
        upper: 0,
        page: [440, 441, 446, 454, 204][i] + j,
        note: "Common Curriculum, 영어 강의, 언어 요건과 이공계 기초과학은 UIC 소속별 표를 확인하세요.",
      },
    );
  }
}
export const programs = all;
const aliases: Record<string, string> = {
  "건축공학(4년제)전공": "건축공학전공(4년제)",
  "건축학(5년제)전공": "건축학전공(5년제)",
  기계공학과: "기계공학부",
  경제학과: "경제학부",
  전기전자공학과: "전기전자공학부",
  컴퓨터과학: "컴퓨터과학과",
  컴퓨터공학과: "컴퓨터과학과",
  건축학전공: "건축학전공(5년제)",
  건축공학전공: "건축공학전공(4년제)",
  건설환경공학과: "건설환경공학전공",
  사회환경시스템공학부: "건설환경공학전공",
  화공생명공학전공: "화공생명공학과",
  도시공학전공: "도시공학과",
  산업공학전공: "산업공학과",
  IT융합공학과: "IT융합공학전공",
  교육학과: "교육학부",
  아동가족학과: "아동·가족학과",
};
export function programFor(p: Profile) {
  if (
    p.school !== "연세대학교 신촌캠퍼스" ||
    p.transfer ||
    !["단일전공", "단일전공 (NON-ABEEK)", "복수전공"].includes(p.track)
  )
    return;
  const raw = p.department.trim();
  const dep = Object.hasOwn(aliases, raw) ? aliases[raw] : raw;
  const row = all.find((r) => r.year === p.year && r.department === dep);
  if (
    !row ||
    (p.track === "복수전공" && !row.double) ||
    (p.track === "단일전공 (NON-ABEEK)" && row.college !== "공과대학")
  )
    return;
  return row;
}

// 학정번호 앞 세 글자로 개설 학과를 찾는다. 여러 학과가 같은 접두어를 쓰면 대학 이름을 쓴다.
let owners: Map<string, string> | undefined;
export function departmentOf(code: string) {
  if (!owners) {
    const found = new Map<string, Set<string>>();
    const colleges = new Map<string, Set<string>>();
    for (const p of [...all].sort((a, b) => b.year - a.year)) {
      const prefix = p.prefixes[0];
      if (!prefix) continue;
      if (!found.has(prefix)) found.set(prefix, new Set());
      if (!colleges.has(prefix)) colleges.set(prefix, new Set());
      found.get(prefix)!.add(p.department);
      colleges.get(prefix)!.add(p.college);
    }
    owners = new Map();
    for (const [prefix, names] of found)
      owners.set(
        prefix,
        names.size === 1
          ? [...names][0]
          : colleges.get(prefix)!.size === 1
            ? [...colleges.get(prefix)!][0]
            : [...names][0],
      );
  }
  return owners.get(code.slice(0, 3).toUpperCase());
}
