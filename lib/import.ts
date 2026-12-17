import { sameName, reference, beforeFirst } from "./catalog";
import {
  byTitle,
  needsConfirmation,
  suggestedCategory,
  groupFor,
  areaFor,
  historical,
  normalizeTitle,
} from "./history";
import Papa from "papaparse";
import {
  categories,
  grades,
  seasons,
  uid,
  type Course,
  type Subject,
} from "./types";
export type Entry = { course: Course; notes: string[]; source?: number };
const aliases = {
  code: [
    "학정번호",
    "학수번호",
    "학정번호-분반",
    "학정번호-분반-실습",
    "과목코드",
    "교과목번호",
    "code",
  ],
  name: ["과목명", "교과목명", "강의명", "name"],
  category: [
    "이수구분",
    "과목종별",
    "종별",
    "교과구분",
    "이수영역",
    "과목구분",
    "구분",
    "category",
  ],
  credits: ["학점", "이수학점", "취득학점", "credits"],
  grade: ["성적", "등급", "평점등급", "취득성적", "평가", "성적등급", "grade"],
  year: ["수강연도", "연도", "년도", "학년도", "수강년도", "year"],
  term: [
    "수강학기",
    "학기",
    "연도학기",
    "년도학기",
    "학년도학기",
    "수강연도학기",
    "term",
  ],
  level: ["과목단위", "단위구분", "단위", "level"],
  area: ["영역", "교양영역", "area"],
  retake: ["재수강여부", "재수강", "retake"],
  accepted: ["인정여부", "인정", "accepted"],
};
const fields = Object.keys(aliases) as (keyof typeof aliases)[];
const short: Record<string, string> = {
  전기: "전공기초",
  전필: "전공필수",
  전선: "전공선택",
  필교: "필수교양",
  선교: "선택교양",
  일선: "일반선택",
  공기: "공통기초",
  교기: "공통기초",
  대교: "필수교양",
  학선: "선택교양",
  RC: "필수교양",
};
export const template = fields.map((f) => aliases[f][0]);
export function exportCSV(rows: Course[]) {
  return (
    "\ufeff" +
    Papa.unparse(
      [
        template,
        ...rows.map((c) =>
          fields.map((f) =>
            f === "retake"
              ? c.retake
                ? "예"
                : "아니오"
              : f === "accepted"
                ? c.accepted === false
                  ? "아니오"
                  : "예"
                : (c[f] ?? ""),
          ),
        ),
      ],
      { escapeFormulae: true },
    )
  );
}
export const normalCode = (v: string) =>
  v
    .normalize("NFKC")
    .replace(/[‐‑‒–—−]/g, "-")
    .trim()
    .toUpperCase()
    .replace(/^([A-Z]{2,5})\s*[- ]?\s*(\d{4})(?:[-.]\d{1,3}){0,2}$/, "$1$2");
export const keyOf = (c: Course) =>
  [c.year, c.term, normalCode(c.code)].join("/");
export function hasSensitiveText(s: string) {
  return /(?:\d[-\s]*){8,}|주민등록|생년월일|학\s*번|성\s*명|이름\s*[:：]|@|(?:Student\s*ID|Student\s*Name)\b/i.test(
    s,
  );
}
export function validCourse(c: Course, scale: number) {
  return (
    c.name.trim().length > 0 &&
    c.name.length <= 100 &&
    !hasSensitiveText(c.name) &&
    /^[a-z0-9가-힣_.-]{1,30}$/i.test(c.code) &&
    !hasSensitiveText(c.code) &&
    Number.isInteger(c.year) &&
    c.year >= 1900 &&
    c.year <= 2200 &&
    seasons.some((s) => s === c.term) &&
    c.credits >= 0 &&
    c.credits <= 30 &&
    Number.isInteger(c.credits * 10) &&
    Number.isInteger(c.level) &&
    c.level >= 0 &&
    c.level <= 9999 &&
    (c.area?.length ?? 0) <= 120 &&
    categories.some((f) => f === c.category) &&
    grades.some((g) => g === c.grade) &&
    (scale !== 4.5 || !c.grade.endsWith("-"))
  );
}
function semester(s: string) {
  const v = s.replaceAll(/\s|학기|계절|제/g, "");
  const mapping: Record<string, string> = {
    "1": "1학기",
    "2": "2학기",
    여름: "여름학기",
    하계: "여름학기",
    동계: "겨울학기",
    겨울: "겨울학기",
  };
  return Object.hasOwn(mapping, v) ? mapping[v] : "";
}
type Raw = Partial<Record<keyof typeof aliases, string>>;
function entry(row: Raw, catalog: Subject[], ocr = false): Entry | null {
  const code = normalCode(row.code ?? "");
  if (!code || hasSensitiveText(code) || hasSensitiveText(row.name ?? ""))
    return null;
  const match = catalog.find((c) => c.code === code);
  const notes: string[] = [];
  const year = Number(row.year?.replace(/학년도|년도|년/g, ""));
  const record = historical(code, year);
  const name = row.name || record?.name || match?.name || "";
  const area = areaFor(name, year, code);
  const chapel = /^YCA100[1-8]$/.test(code) && /^채플|^CHAPEL/i.test(name);
  const term = semester(row.term ?? "");
  const grade = (row.grade ?? "")
    .normalize("NFKC")
    .replace(/[−–]/g, "-")
    .replace(/^([a-d])\s+([+\-0o])$/i, "$1$2")
    .toUpperCase()
    .replace(/^([A-D])O?$/, "$10")
    .replace(/^이수중$/, "이수 중");
  const category = chapel
    ? "채플"
    : row.category && categories.some((c) => c === row.category)
      ? row.category
      : match?.category === "필수교양" &&
          ["MAT2016", "MAT2017", "UCR1007", "ENG1108"].includes(code)
        ? match.category
        : (row.category && Object.hasOwn(short, row.category)
            ? short[row.category]
            : undefined) ||
          (match?.category !== "미분류" ? match?.category : undefined) ||
          suggestedCategory(name, year, code);
  const credits = row.credits
    ? Number(row.credits.replace("학점", ""))
    : (record?.credits ?? match?.credits);
  const level = Number(
    row.level?.replace("단위", "") ||
      match?.level ||
      Number(code.match(/\d/)?.[0] || 0) * 1000,
  );
  if (ocr) notes.push("OCR");
  if (!row.category && match?.department && category.startsWith("전공"))
    notes.push("전공 구분 확인");
  if (!match && !record && !area && !chapel && !groupFor(name, year))
    notes.push("목록 외");
  if (
    category === "미분류" ||
    (row.category &&
      !Object.hasOwn(short, row.category) &&
      !categories.some((x) => x === row.category))
  )
    notes.push("이수 구분");
  if (grade === "W") notes.push("수강철회 · 제외");
  if (reference(code)?.review) notes.push("인정 확인");
  if (year && beforeFirst(code, year)) notes.push("개설 전");
  if (
    (match || record) &&
    !(match && sameName(match, name)) &&
    !(record && normalizeTitle(record.name) === normalizeTitle(name)) &&
    !chapel
  )
    notes.push("과목명");
  if (
    !row.credits ||
    !Number.isFinite(credits) ||
    ((record?.credits ?? match?.credits) != null &&
      (record?.credits ?? match?.credits) !== credits)
  )
    notes.push("학점");
  if (match && match.category !== "미분류" && match.category !== category)
    notes.push("구분");
  if (!year || !term) notes.push("학기");
  if (!grades.some((g) => g === grade)) notes.push("성적");
  return {
    notes,
    course: {
      ...match,
      id: uid(),
      code,
      name,
      year: Number.isInteger(year) ? year : 0,
      term,
      grade: grades.some((g) => g === grade) ? grade : "",
      category: categories.some((c) => c === category) ? category : "",
      credits: credits !== undefined && Number.isFinite(credits) ? credits : -1,
      level: Number.isInteger(level) ? level : 0,
      area:
        row.area && !hasSensitiveText(row.area)
          ? row.area
          : (match?.area ?? area),
      retake: /^(?:예|true|1|재수강|y|o)$/i.test(row.retake ?? ""),
      accepted:
        grade !== "W" &&
        !/^(?:아니오|아니요|미인정|불인정|제외|false|0|n|x)$/i.test(
          row.accepted ?? "",
        ),
    },
  };
}
export function readPeriod(value: string) {
  return value.match(
    /\b((?:19|20)\d\d)\s*(?:학년도|년도|년|[./-])?\s*제?\s*(1|2|여름|겨울|하계|동계)\s*(?:계절)?(?:학기|학기제|계절제)?(?!\d)/,
  );
}
function fromName(row: Raw, catalog: Subject[], freeText = false) {
  if (row.code || !row.name || !row.grade || hasSensitiveText(row.name ?? ""))
    return entry(row, catalog);
  const year = Number(row.year?.replace(/학년도|년도|년/g, ""));
  const found = byTitle(row.name, year);
  const candidates = found.length
    ? found
    : catalog.filter((c) => sameName(c, row.name!)).map((c) => c.code);
  if (
    candidates.length !== 1 ||
    (found.length === 1 && needsConfirmation(row.name, year, found[0]))
  ) {
    if (
      freeText &&
      !row.credits &&
      !candidates.length &&
      !groupFor(row.name, year)
    )
      return null;
    if (
      !/^(?:[A-D][0O+-]?|F|P|NP|W|인정)$/i.test(row.grade) ||
      !row.name.trim() ||
      row.name.length > 90 ||
      /누계|평균|합계|신청학점|취득학점|성적증명|^학과|담당교수|^교수|^소속|^학생\s|^연락처/.test(
        row.name,
      )
    )
      return null;
    const pending = entry({ ...row, code: "미지정" }, catalog);
    if (pending) {
      pending.course.code = "";
      pending.notes = [
        candidates.length > 1 ? "동명 과목" : "학정번호 확인",
        ...pending.notes.filter((x) => x !== "목록 외"),
      ];
    }
    return pending;
  }
  const result = entry({ ...row, code: candidates[0] }, catalog);
  result?.notes.push("학정번호 추정");
  return result;
}

export function parseTable(
  data: string[][],
  catalog: Subject[],
  sheetName = "",
) {
  const rows = data.map((row) =>
    Array.from(row, (v) => v?.normalize("NFKC").trim() || ""),
  );
  const headers = rows.map((row) =>
    row.map((cell) =>
      fields.find((f) =>
        aliases[f].includes(cell.replaceAll(/\s/g, "").toLowerCase()),
      ),
    ),
  );
  const isHeader = (h: (typeof headers)[number]) =>
    h.length >= 2 &&
    (h.includes("code") || (h.includes("name") && h.includes("grade")));
  const sheet = readPeriod(sheetName);
  if (!headers.some(isHeader))
    return parseTranscript(
      [sheet?.[0] ?? "", ...rows.map((r) => r.join(" "))].join("\n"),
      catalog,
    );
  let header: (typeof headers)[number] = [];
  let context = sheet;
  const out: Entry[] = [];
  for (const [i, row] of rows.entries()) {
    if (isHeader(headers[i])) {
      header = headers[i];
      continue;
    }
    const obj: Raw = {};
    header.forEach((field, j) => {
      if (field) obj[field] = row[j];
    });
    const heading = readPeriod(row.join(" "));
    if (
      heading &&
      (!obj.grade || !obj.code) &&
      row.filter(Boolean).length <= 2
    ) {
      context = heading;
      continue;
    }
    if (!obj.code && !obj.name) continue;
    if (
      obj.code &&
      /^(?:합계|총계|평균|소계|평점|누계|학기계|총학점)/.test(obj.code)
    )
      continue;
    const combined = readPeriod(obj.term || "") || readPeriod(obj.year || "");
    if (combined) {
      obj.year = combined[1];
      obj.term = combined[2];
    }
    if (!obj.year && !obj.term && context) {
      obj.year = context[1];
      obj.term = context[2];
    }
    if (obj.year && obj.term && semester(obj.term) && /^\d{4}$/.test(obj.year))
      context = readPeriod(obj.year + " " + obj.term);
    const item = fromName(obj, catalog);
    if (item) out.push(item);
  }
  return out;
}
export function parseDelimited(text: string, catalog: Subject[]) {
  return parseTable(
    Papa.parse<string[]>(text, {
      skipEmptyLines: "greedy",
      delimiter: text.includes("\t") ? "\t" : undefined,
      delimitersToGuess: [",", "\t", ";"],
    }).data,
    catalog,
  );
}
// Keep only course-shaped fragments, never store full transcript or unmatched lines.
export function parseTranscript(text: string, catalog: Subject[], ocr = false) {
  const out: Entry[] = [];
  let year = "",
    term = "";
  const codePattern = /\b[A-Z]{2,5}[\s-]?\d{4}(?:[-.]\d{1,3}){0,2}(?!\d)/gi;
  for (const original of text.normalize("NFKC").split(/\r?\n/)) {
    // Normalize only course-shaped tokens; never join unrelated number columns.
    let line = original
      .replace(/[‐‑‒–—−]/g, "-")
      .replace(/\b([a-z]{2,5})\s*[- ]\s*(\d{4})(?!\d)/gi, "$1$2")
      .replace(/(\d(?:학점)?)([A-D][+0O-]?|NP|F|P|W)(?=\s|$)/gi, "$1 $2")
      .replace(/\b([A-D])\s+([+\-0O])(?=\s|$)/gi, "$1$2");
    const corrections = new Map<string, string>();
    if (ocr) {
      const edition = Number(readPeriod(line)?.[1] ?? year);
      line = line.replace(
        /\b([A-Z]{2,5})[\s-]?([0-9OIL]{4})(?=[\s.,|\-]|$)/gi,
        (raw, prefix: string, digits: string) => {
          if (!/\d/.test(digits) || !/[OIL]/i.test(digits)) return raw;
          const code =
            prefix.toUpperCase() +
            digits.replace(/O/gi, "0").replace(/[IL]/gi, "1");
          if (
            !historical(code, edition) &&
            !catalog.some((x) => x.code === code)
          )
            return raw;
          corrections.set(code, raw);
          return code;
        },
      );
    }
    if (
      hasSensitiveText(
        line.replace(/\b[A-Z]{2,5}\d{4}[-.]\d{2}[-.]\d{2}\b/gi, ""),
      )
    )
      continue;
    const when = readPeriod(line);
    if (when) {
      year = when[1];
      term = when[2];
    }
    const parts = line.replace(when?.[0] ?? "", "").replace(/[,|]/g, " ");
    const codes = [...parts.matchAll(codePattern)];
    if (!codes.length) {
      const simple = parts
        .trim()
        .match(
          /^(.+?)\s+(?:(\d{1,2}(?:\.\d+)?)\s+)?([A-D][+\-0O]?|F|NP|P|W|인정|이수 중)$/i,
        );
      if (simple) {
        const item = fromName(
          { year, term, name: simple[1], credits: simple[2], grade: simple[3] },
          catalog,
          true,
        );
        if (item) {
          if (ocr) item.notes.push("OCR");
          out.push(item);
        }
      }
    }
    codes.forEach((m, i) => {
      const after = parts
        .slice(m.index! + m[0].length, codes[i + 1]?.index)
        .trim();
      const prefix = parts.slice(0, m.index).trim().split(/\s+/).at(-1) ?? "";
      const category = [...categories, ...Object.keys(short)].find(
        (c) => prefix === c || after.split(/\s+/).includes(c),
      );
      const grade = after.match(
        /(?:^|\s)([A-D][+\-0O]?|F|NP|P|W|인정|이수 중)(?=\s|$)/i,
      );
      const credits = after.match(
        /(?:^|\s)(\d{1,2}(?:\.\d+)?)(?:학점)?(?=\s|$)/,
      );
      if (!grade && !credits) return;
      const name = after
        .slice(
          0,
          Math.min(grade?.index ?? Infinity, credits?.index ?? Infinity),
        )
        .replace(category || "", "")
        .trim();
      const item = entry(
        {
          year,
          term,
          code: m[0],
          name,
          category,
          credits: credits?.[1],
          grade: grade?.[1],
          retake: after.includes("재수강") ? "예" : "",
        },
        catalog,
        ocr,
      );
      if (item) {
        const before = corrections.get(item.course.code);
        if (before)
          item.notes.push("학정번호 보정 " + before + " → " + item.course.code);
        out.push(item);
      }
    });
  }
  return out;
}
