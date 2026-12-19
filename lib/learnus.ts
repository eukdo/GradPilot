// LearnUs (ys.learnus.org, Moodle) assignment, quiz and video deadlines that
// the desktop app reads with the student's own signed-in session. The list
// is kept on this device only and merged into the app's deadline list,
// reminders and tray.
"use client";
import { useEffect, useState } from "react";
import { daysUntil, seoulToday } from "./notices";

/** One item as desktop/school.js returns it. */
export type LearnUsRaw = {
  id?: string;
  name: string;
  /** Moodle module: assign, quiz, vod, ... */
  type?: string;
  course?: string;
  url?: string;
  /** Deadline in epoch ms, when the page or the calendar API gave one. */
  due?: number | null;
  /** The date as shown on the page, when no exact time was found. */
  when?: string;
  overdue?: boolean;
};
export type LearnUsTask = {
  id: string;
  name: string;
  kind: string;
  course: string;
  url?: string;
  /** Epoch ms. */
  due: number;
  /** YYYY-MM-DD in Korea. */
  date: string;
  /** HH:MM in Korea. */
  time: string;
};

const KINDS: Record<string, string> = {
  assign: "과제",
  quiz: "퀴즈",
  vod: "동영상",
  forum: "토론",
  workshop: "상호평가",
  lesson: "학습",
  choice: "투표",
  feedback: "설문",
  zoom: "화상강의",
};
export const kindLabel = (type = "") => KINDS[type] ?? "활동";

/** "전자회로(1) (EEE3310-01)" → "전자회로(1)". */
export function shortCourse(name = "") {
  return name
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s*\(([A-Z]{2,4}\d{4}[^)]*)\)\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Moodle event names carry a suffix such as "is due" or "마감". */
export function cleanName(name = "") {
  return name
    .replace(/\s+/g, " ")
    .replace(/\s*(is due|closes|opens|due|마감(일|됨)?|종료|제출\s*마감)\s*$/i, "")
    .replace(/^(과제|퀴즈)\s*[:：]\s*/, "")
    .trim();
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Epoch ms for a wall-clock time in Korea. */
const kst = (y: number, m: number, d: number, h = 23, min = 59) => Date.UTC(y, m - 1, d, h - 9, min);
const parts = (ms: number) => {
  const k = new Date(ms + 9 * 3600000);
  return {
    date: `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`,
    time: `${pad(k.getUTCHours())}:${pad(k.getUTCMinutes())}`,
  };
};

const EN_MONTHS = "january february march april may june july august september october november december".split(" ");

/**
 * A deadline from the page's own wording, for when the calendar API was not
 * available: "2026년 12월 20일 일요일, 오후 11:59", "내일, 23:59",
 * "Sunday, 20 December, 11:59 PM". A date without a year is the next one.
 */
export function parseWhen(text: string, now = Date.now()): number | null {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return null;
  const today = seoulToday(new Date(now));
  const [ty, tm, td] = today.split("-").map(Number);

  let y: number | undefined, m: number | undefined, d: number | undefined;
  let k = t.match(/(?:(\d{4})\s*[년.\-/]\s*)?(\d{1,2})\s*[월.\-/]\s*(\d{1,2})\s*일?/);
  if (k) [y, m, d] = [k[1] ? +k[1] : undefined, +k[2], +k[3]];
  if (!m) {
    const e = t.toLowerCase().match(/(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?|([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?/);
    if (e) {
      const name = e[2] ?? e[4];
      const mi = EN_MONTHS.findIndex((x) => name && x.startsWith(name.slice(0, 3)));
      if (mi >= 0) [y, m, d] = [e[3] || e[6] ? +(e[3] ?? e[6]) : undefined, mi + 1, +(e[1] ?? e[5])];
    }
  }
  if (!m) {
    const shift = /오늘|today/i.test(t) ? 0 : /내일|tomorrow/i.test(t) ? 1 : /모레/.test(t) ? 2 : null;
    if (shift === null) return null;
    const base = new Date(Date.UTC(ty, tm - 1, td + shift));
    [y, m, d] = [base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate()];
  }
  if (!m || !d || m > 12 || d > 31) return null;

  let h = 23,
    min = 59;
  const clock = t.match(/(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (clock) {
    h = +clock[2];
    min = +clock[3];
    const ap = (clock[1] || clock[4] || "").toUpperCase();
    if ((ap === "오후" || ap === "PM") && h < 12) h += 12;
    if ((ap === "오전" || ap === "AM") && h === 12) h = 0;
  }
  if (y === undefined) {
    y = ty;
    // "1월 5일" seen in December is next January.
    if (kst(y, m, d, h, min) < now - 60 * 86400000) y += 1;
  }
  return kst(y, m, d, h, min);
}

/** Clean, dated tasks still ahead (or due within the last day), soonest first. */
export function normalizeTasks(raw: LearnUsRaw[], now = Date.now()): LearnUsTask[] {
  const seen = new Set<string>();
  const out: LearnUsTask[] = [];
  for (const r of raw) {
    const name = cleanName(r.name);
    if (!name) continue;
    const due = typeof r.due === "number" && r.due > 0 ? r.due : parseWhen(r.when ?? "", now);
    if (!due || due < now - 86400000) continue;
    const id = r.id || `${name}|${due}`;
    const key = `${name}|${due}`;
    if (seen.has(id) || seen.has(key)) continue;
    seen.add(id);
    seen.add(key);
    out.push({
      id,
      name,
      kind: kindLabel(r.type),
      course: shortCourse(r.course),
      url: r.url || undefined,
      due,
      ...parts(due),
    });
  }
  return out.sort((a, b) => a.due - b.due || a.name.localeCompare(b.name));
}

/** Tasks still ahead now, within `days` days (Korea dates). */
export function openTasks(tasks: LearnUsTask[], now = Date.now(), days = 30) {
  const today = seoulToday(new Date(now));
  return tasks.filter((t) => t.due > now && daysUntil(t.date, today) <= days);
}

export const dueText = (t: Pick<LearnUsTask, "date" | "time">) => {
  const [, m, d] = t.date.split("-").map(Number);
  return `${m}/${d} ${t.time}`;
};

/** "3시간 12분 남음" for deadlines within a day. */
export function leftText(due: number, now = Date.now()) {
  const min = Math.max(0, Math.round((due - now) / 60000));
  if (min < 60) return `${min}분 남음`;
  const h = Math.floor(min / 60);
  return `${h}시간${min % 60 ? ` ${min % 60}분` : ""} 남음`;
}

// ------------------------------------------------------------ device storage
const KEY = "makhakgi.learnus";
export type LearnUsStore = { at: number; tasks: LearnUsTask[] };

export function readLearnUs(): LearnUsStore {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && Array.isArray(v.tasks)) return { at: Number(v.at) || 0, tasks: v.tasks };
  } catch {}
  return { at: 0, tasks: [] };
}

const listeners = new Set<() => void>();
export function saveLearnUs(raw: LearnUsRaw[], now = Date.now()): LearnUsStore {
  const store = { at: now, tasks: normalizeTasks(raw, now) };
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {}
  listeners.forEach((l) => l());
  return store;
}
export const onLearnUs = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** The saved LearnUs list, updated whenever a new read is saved. */
export function useLearnUs() {
  const [store, setStore] = useState<LearnUsStore>({ at: 0, tasks: [] });
  useEffect(() => {
    const load = () => setStore(readLearnUs());
    load();
    const onStorage = (e: StorageEvent) => e.key === KEY && load();
    window.addEventListener("storage", onStorage);
    const off = onLearnUs(load);
    return () => {
      window.removeEventListener("storage", onStorage);
      off();
    };
  }, []);
  return store;
}

/** How often the desktop app re-reads LearnUs in the background. */
export const REFRESH_MS = 3 * 3600000;
