// 학기 회고: one semester on one page. Courses, credits, GPA against the
// semesters before it, and a short note per course the owner writes.
import { gpa } from "./engine";
import { forProgram } from "./major-scope";
import { ordered, period } from "./academic";
import { termKey, type Course, type Data } from "./types";

export type TermRef = { year: number; term: string };

const numeric = (c: Course) => /^(?:[ABCD][0+-]?|F)$/.test(c.grade);
const passed = (c: Course) =>
  c.accepted !== false &&
  (["P", "인정"].includes(c.grade) || (numeric(c) && c.grade !== "F"));
const round = (x: number) => Math.round(x * 100) / 100;

/** Semesters with at least one course, newest first. */
export function retroTerms(d: Data): (TermRef & { label: string; live: boolean })[] {
  const seen = new Map<string, TermRef & { live: boolean }>();
  for (const c of ordered(d.courses)) {
    const label = period(c);
    const live = c.grade === "이수 중";
    const prev = seen.get(label);
    seen.set(label, {
      year: c.year,
      term: c.term,
      live: (prev?.live ?? false) || live,
    });
  }
  return [...seen.entries()]
    .map(([label, t]) => ({ ...t, label }))
    .sort((a, b) => termKey(b) - termKey(a));
}

/**
 * The semester to open first: the newest one whose grades are in, or the
 * newest one at all.
 */
export function defaultTerm(d: Data) {
  const terms = retroTerms(d);
  return terms.find((t) => !t.live) ?? terms[0] ?? null;
}

export type Retro = {
  label: string;
  courses: Course[];
  /** Credits signed up for (W and 이수 중 included). */
  attempted: number;
  /** Credits passed. */
  earned: number;
  /** Term GPA, null when no letter grade yet. */
  gpa: number | null;
  major: number | null;
  /** GPA over every semester up to and including this one. */
  cumulative: number | null;
  /** This term's GPA minus the previous graded term's. */
  change: number | null;
  /** Credits by category, largest first. */
  categories: { name: string; credits: number }[];
  /** Letter grade counts, A+ first. */
  grades: { grade: string; count: number }[];
  /** Best letter grades of the term (ties included), at most three. */
  best: Course[];
  retakes: Course[];
  pending: number;
};

export function retro(d: Data, t: TermRef): Retro {
  const scale = d.profile.scale;
  const label = period(t);
  const key = termKey(t);
  const courses = d.courses
    .filter((c) => c.year === t.year && c.term === t.term)
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
    );
  const mine = forProgram(d.profile, courses);
  const graded = mine.filter((c) => numeric(c) && c.accepted !== false);
  const termGpa = graded.length ? round(gpa(mine, scale)) : null;
  const major = graded.some((c) => c.category.startsWith("전공"))
    ? round(gpa(mine, scale, true))
    : null;
  const upTo = forProgram(
    d.profile,
    d.courses.filter((c) => termKey(c) <= key),
  );
  const cumulative = upTo.some((c) => numeric(c) && c.accepted !== false)
    ? round(gpa(upTo, scale))
    : null;
  // The previous semester that has letter grades.
  const before = retroTerms(d)
    .filter((x) => termKey(x) < key)
    .map((x) =>
      forProgram(
        d.profile,
        d.courses.filter((c) => c.year === x.year && c.term === x.term),
      ),
    )
    .find((rows) => rows.some((c) => numeric(c) && c.accepted !== false));
  const change =
    termGpa !== null && before ? round(termGpa - gpa(before, scale)) : null;
  const byCategory = new Map<string, number>();
  for (const c of courses)
    if (passed(c) || c.grade === "이수 중")
      byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + c.credits);
  const order = ["A+", "A0", "A-", "B+", "B0", "B-", "C+", "C0", "C-", "D+", "D0", "D-", "F", "P", "NP", "W"];
  const counts = new Map<string, number>();
  for (const c of courses)
    if (order.includes(c.grade)) counts.set(c.grade, (counts.get(c.grade) ?? 0) + 1);
  const rank = (c: Course) => order.indexOf(c.grade);
  const top = graded.length ? Math.min(...graded.map(rank)) : -1;
  return {
    label,
    courses,
    attempted: courses.reduce((a, c) => a + c.credits, 0),
    earned: courses.filter(passed).reduce((a, c) => a + c.credits, 0),
    gpa: termGpa,
    major,
    cumulative,
    change,
    categories: [...byCategory]
      .map(([name, credits]) => ({ name, credits }))
      .sort((a, b) => b.credits - a.credits || a.name.localeCompare(b.name)),
    grades: order
      .filter((g) => counts.has(g))
      .map((grade) => ({ grade, count: counts.get(grade)! })),
    best: top < 0 || top > order.indexOf("B+") ? [] : graded.filter((c) => rank(c) === top).slice(0, 3),
    retakes: courses.filter((c) => c.retake),
    pending: courses.filter((c) => c.grade === "이수 중").length,
  };
}

/** Notes the owner writes on the page, kept on this device. */
export type RetroNotes = Record<
  string,
  { summary?: string; next?: string; courses?: Record<string, string> }
>;
export const RETRO_KEY = "makhakgi.retro";

export function readNotes(store: Pick<Storage, "getItem"> | undefined): RetroNotes {
  try {
    const raw = JSON.parse(store?.getItem(RETRO_KEY) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** Plain text of the page, for copying into a diary or a message. */
export function retroText(r: Retro, scale: number, notes: RetroNotes[string] = {}) {
  const f = (x: number | null) => (x === null ? "–" : x.toFixed(2));
  const lines = [
    `${r.label} 회고`,
    `이수 ${r.earned}학점 / 신청 ${r.attempted}학점 · 평점 ${f(r.gpa)}/${scale} · 전공 ${f(r.major)} · 누적 ${f(r.cumulative)}`,
    "",
    ...r.courses.map((c) => {
      const memo = notes.courses?.[c.code || c.id]?.trim();
      return `- ${c.name} (${c.credits}학점, ${c.grade})${memo ? " · " + memo : ""}`;
    }),
  ];
  if (notes.summary?.trim()) lines.push("", "돌아보며: " + notes.summary.trim());
  if (notes.next?.trim()) lines.push("다음 학기엔: " + notes.next.trim());
  return lines.join("\n");
}
