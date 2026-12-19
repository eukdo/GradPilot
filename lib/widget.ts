// What the iPhone widget (Scriptable) shows: the next class and the nearest
// notice deadlines. Pure, so the server route and tests share it.
import { seoulToday, upcoming, type Notice } from "./notices";
import { seoulNow, weekClasses } from "./today";
import type { Data } from "./types";

export const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

export type WidgetClass = {
  name: string;
  code: string;
  campus: string;
  /** "오늘", "내일" or a weekday like "목". */
  when: string;
  start: string; // "13:00"
  end: string;
  /** Minutes until it starts; 0 while it is running. */
  minutes: number;
  running: boolean;
};

export type WidgetDeadline = {
  title: string;
  publisher: string;
  date: string;
  left: number;
  url: string;
};

export type WidgetSummary = {
  updated: string;
  term: string;
  next: WidgetClass | null;
  deadlines: WidgetDeadline[];
};

const hhmm = (h: number) =>
  String(Math.floor(h)).padStart(2, "0") +
  ":" +
  String(Math.round((h % 1) * 60)).padStart(2, "0");

/**
 * The class running now or starting next this week, wrapping to next week.
 * Only during a running semester: a planned timetable has no "next class".
 */
export function nextClass(d: Data | null, now = new Date()): WidgetClass | null {
  if (!d) return null;
  const week = weekClasses(d, now);
  if (!week.live || !week.blocks.length) return null;
  const t = seoulNow(now);
  const at = t.weekday * 24 + t.hour;
  const list = week.blocks.map((b) => ({ b, s: b.day * 24 + b.start, e: b.day * 24 + b.end }));
  const hit =
    list.find((x) => x.s <= at && at < x.e) ??
    list.find((x) => x.s > at) ??
    { ...list[0], s: list[0].s + 7 * 24, e: list[0].e + 7 * 24 };
  const running = hit.s <= at;
  const minutes = running ? 0 : Math.round((hit.s - at) * 60);
  const ahead = Math.floor(hit.s / 24) - t.weekday;
  return {
    name: hit.b.name,
    code: hit.b.code,
    campus: hit.b.campus,
    when: ahead === 0 ? "오늘" : ahead === 1 ? "내일" : ahead >= 7 ? "다음 주 " + DAYS[hit.b.day] : DAYS[hit.b.day],
    start: hhmm(hit.b.start),
    end: hhmm(hit.b.end),
    minutes,
    running,
  };
}

export function widgetSummary(
  d: Data | null,
  notices: Notice[],
  now = new Date(),
  count = 3,
): WidgetSummary {
  return {
    updated: now.toISOString(),
    term: d ? weekClasses(d, now).label : "",
    next: nextClass(d, now),
    deadlines: upcoming(notices, seoulToday(now))
      .slice(0, count)
      .map((x) => ({
        title: x.notice.title,
        publisher: x.notice.publisher,
        date: x.date,
        left: x.left,
        url: x.notice.url,
      })),
  };
}
