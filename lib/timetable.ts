import bundled from "./yonsei-sections.json";
import { periods, sectionRow } from "./section-rows.mjs";
import type { Course, Subject } from "./types";
import { historicSubject } from "./history";

export const handbook =
  "https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=handbList&locale=ko";
export type SectionRow = [string, string, number, string, string];
export type Meeting = {
  section: string;
  time: string;
  campus: string;
  sourceTerm: string;
  source: "편람" | "교양 공지" | "가져온 자료";
};
export type TimetableOptions = {
  mode: "auto" | "only" | "practice";
  campus?: string;
  unavailable?: string;
  imported?: SectionRow[];
  notices?: SectionRow[];
};
export function asSections(rows: unknown): SectionRow[] {
  if (!Array.isArray(rows) || rows.length > 20000) return [];
  return rows.filter(
    (r): r is SectionRow =>
      Array.isArray(r) &&
      r.length === 5 &&
      typeof r[2] === "number" &&
      r.every((x, i) => i === 2 || typeof x === "string") &&
      !!sectionRow(r[0], r[1], r[2], r[3], r[4]),
  );
}
type Slot = Meeting & { mask: bigint; credits: number };
const maskOf = (slots: number[]) =>
  slots.reduce((a, n) => a | (BigInt(1) << BigInt(n)), BigInt(0));
export function scheduleFor(
  year: number,
  term: string,
  config: TimetableOptions,
) {
  const key = year + "-" + term;
  const own = config.imported?.filter((r) => r[0] === key) ?? [];
  const exact =
    bundled.some((r) => r[0] === key) ||
    config.notices?.some((r) => r[0] === key) ||
    own.length;
  const sourceTerm =
    !exact && config.mode === "practice" && year > 2026 ? "2026-" + term : key;
  const rows = new Map<
    string,
    { row: SectionRow; source: Meeting["source"] }
  >();
  const add = (list: SectionRow[], source: Meeting["source"]) => {
    for (const row of list)
      if (row[0] === sourceTerm) rows.set(row[1], { row, source });
  };
  add(bundled as SectionRow[], "편람");
  add(config.notices ?? [], "교양 공지");
  // An imported list supersedes all older sections of the same subject.
  const updates = new Set(own.map((r) => r[1].split("-")[0]));
  for (const id of rows.keys())
    if (updates.has(id.split("-")[0])) rows.delete(id);
  add(own, "가져온 자료");
  if (!rows.size) return;
  const busy = config.unavailable?.trim() ?? "";
  const blocked = maskOf(periods(busy));
  if (busy && !blocked)
    throw new Error("피할 시간은 월1,2/금5처럼 입력하세요.");
  const index = new Map<string, Slot[]>();
  for (const {
    row: [, section, credits, campus, time],
    source,
  } of rows.values()) {
    if (config.campus && campus !== config.campus) continue;
    const slots = periods(time);
    if (!slots.length) continue;
    const mask = maskOf(slots);
    if (mask & blocked) continue;
    const code = section.split("-")[0];
    const choices = index.get(code) ?? [];
    choices.push({ section, credits, campus, time, mask, sourceTerm, source });
    index.set(code, choices);
  }
  return {
    index,
    sourceTerm,
    simulation: key !== sourceTerm,
    count: rows.size,
  };
}
type Schedule = NonNullable<ReturnType<typeof scheduleFor>>;
export function sectionChoices(schedule: Schedule | undefined, code: string, others: Course[]) {
  const busy = others.flatMap(c => c.meeting ? [{name:c.name, mask:maskOf(periods(c.meeting.time))}] : []);
  return (schedule?.index.get(code) ?? []).map(({mask,credits,...meeting})=>({
    meeting,credits,
    conflict: busy.find(x=>Boolean(x.mask & mask))?.name,
  })).sort((a,b)=>a.meeting.section.localeCompare(b.meeting.section));
}
// Reassign earlier sections, starting with the most constrained course.
// Stop on a search budget rather than returning an unchecked combination.
export function arrange(
  rows: Subject[],
  schedule: Schedule,
  locked = new Map<string, string>(),
): Meeting[] | undefined {
  const order = rows
    .map((c, i) => {
      const fixed = locked.get(c.code);
      const masks = new Set<bigint>();
      const choices =
        schedule.index.get(c.code)?.filter((x) => {
          if (
            x.credits !== c.credits ||
            (fixed && x.section !== fixed) ||
            masks.has(x.mask)
          )
            return false;
          masks.add(x.mask);
          return true;
        }) ?? [];
      return { i, choices };
    })
    .sort((a, b) => a.choices.length - b.choices.length);
  const selected: Meeting[] = [];
  let budget = 6000;
  function visit(n: number, occupied: bigint): boolean {
    if (n === order.length) return true;
    const { i, choices } = order[n];
    for (const { mask, credits: _, ...meeting } of choices) {
      if (--budget < 0) return false;
      if (occupied & mask) continue;
      selected[i] = meeting;
      if (visit(n + 1, occupied | mask)) return true;
    }
    return false;
  }
  return visit(0, BigInt(0)) ? selected : undefined;
}
export function timetablePool(
  pool: Subject[],
  schedule: Schedule,
  includeGeneral: boolean,
) {
  const byCode = new Map(pool.map((c) => [c.code, c]));
  if (includeGeneral)
    for (const [code, choices] of schedule.index) {
      if (byCode.has(code) || !/^(YC|UC)/.test(code)) continue;
      const known = historicSubject(code, 2026);
      if (
        !known?.area ||
        known.category !== "필수교양" ||
        known.area === "체육과 건강"
      )
        continue;
      if (!choices.every((x) => x.credits === choices[0].credits)) continue;
      byCode.set(code, { ...known, credits: choices[0].credits, yearLevel: 1 });
    }
  return [...byCode.values()].filter((c) =>
    schedule.index.get(c.code)?.some((s) => s.credits === c.credits),
  );
}
export function collisionWarnings(courses: Course[]) {
  const seen = new Map<number, string>();
  const list: string[] = [];
  for (const c of courses) {
    if (!c.meeting) continue;
    const slots = periods(c.meeting.time);
    const other = slots.map((s) => seen.get(s)).find(Boolean);
    if (other) list.push(other + " · " + c.name + " 강의시간이 겹칩니다.");
    for (const s of slots) seen.set(s, c.name);
  }
  return list;
}
export function meetingText(c: Course) {
  const m = c.meeting;
  if (!m) return "";
  return [
    m.section,
    m.time,
    m.campus,
    m.sourceTerm === c.year + "-" + c.term ? m.source : m.sourceTerm + " 모의",
  ].join(" · ");
}
export type Offering = {
  term: string;
  source: Meeting["source"];
  sections: { section: string; credits: number; campus: string; time: string }[];
};
// Every term in which the bundled handbook or the live notices list a section
// of this course, newest first. Live notices replace the bundled copy of a term.
export function offerings(code: string, notices: SectionRow[] = []) {
  const prefix = code.trim().toUpperCase() + "-";
  const terms = new Map<string, Offering>();
  const add = (rows: SectionRow[], source: Meeting["source"]) => {
    const fresh = new Set<string>();
    for (const [term, section, credits, campus, time] of rows) {
      if (!section.startsWith(prefix)) continue;
      if (!fresh.has(term)) {
        fresh.add(term);
        terms.set(term, { term, source, sections: [] });
      }
      terms.get(term)!.sections.push({ section, credits, campus, time });
    }
  };
  add(bundled as SectionRow[], "편람");
  add(notices, "교양 공지");
  for (const o of terms.values())
    o.sections.sort((a, b) => a.section.localeCompare(b.section));
  return [...terms.values()].sort((a, b) => b.term.localeCompare(a.term));
}
