import { seoulNow } from "./today";

/** One weekday timetable of the 신촌 ↔ 국제캠퍼스 shuttle. */
export type ShuttleSchedule = {
  label: string;
  /** Inclusive, Korea time, YYYY-MM-DD. */
  from: string;
  until: string;
  source: string;
  /** Shown under the times when part of the timetable could not be checked. */
  note?: string;
  /** Departure times "HH:MM" from each campus. */
  departures: { 신촌: string[]; 국제: string[] };
};

/**
 * Official timetables from the school's notice board. Weekdays only; no
 * service on Saturdays, Sundays or public holidays.
 * 2026-2학기: https://www.yonsei.ac.kr/bbs/sc/58/943967/artclView.do
 * 2026 겨울방학: https://www.yonsei.ac.kr/bbs/sc/58/945030/artclView.do — the
 * web table lists 07:30·11:00·12:30·17:30 without a clean direction split
 * (the summer one had the same four); assumed the same from both campuses.
 * 17:30 from 국제 stops only at 연세대 정문.
 */
export const SHUTTLES: ShuttleSchedule[] = [
  {
    label: "2026학년도 2학기",
    from: "2026-09-01",
    until: "2026-12-21",
    source: "https://www.yonsei.ac.kr/bbs/sc/58/943967/artclView.do",
    departures: {
      신촌: [
        "07:00", "07:20", "07:40", "08:30", "09:30", "10:30", "11:30",
        "12:30", "13:30", "14:00", "14:30", "15:10", "16:30", "17:00",
        "17:30", "18:00", "18:20", "18:30", "19:00", "19:20", "20:00",
        "21:00", "22:00", "22:50",
      ],
      국제: [
        "07:00", "07:20", "07:40", "08:10", "08:30", "09:30", "10:30",
        "11:30", "12:30", "13:30", "14:30", "15:10", "16:10", "16:30",
        "16:50", "17:00", "17:40", "18:10", "18:30", "19:00", "19:40",
        "20:00", "20:30", "20:50",
      ],
    },
  },
  {
    label: "2026학년도 겨울방학",
    from: "2026-12-22",
    until: "2027-02-26",
    source: "https://www.yonsei.ac.kr/bbs/sc/58/945030/artclView.do",
    note: "국제 17:30 출발은 연세대 정문에만 내려요. 방학엔 포털에서 좌석 예약이 필요해요.",
    departures: {
      신촌: ["07:30", "11:00", "12:30", "17:30"],
      국제: ["07:30", "11:00", "12:30", "17:30"],
    },
  },
];

/** Seat reservation and the latest timetables. */
export const SHUTTLE_LINKS = {
  notices: "https://www.yonsei.ac.kr/sc/363/subview.do",
  reserve: "https://www.yonsei.ac.kr/sc/364/subview.do",
};

/** A shuttle takes about 70 minutes between campuses; plan 80 with walking. */
export const RIDE_MINUTES = 80;

export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

const isoDate = (n: ReturnType<typeof seoulNow>) =>
  n.year +
  "-" +
  String(n.month).padStart(2, "0") +
  "-" +
  String(n.date).padStart(2, "0");

/** The timetable in force today, or why there is none. */
export function shuttleToday(now = new Date()) {
  const n = seoulNow(now);
  const today = isoDate(n);
  const schedule = SHUTTLES.find((s) => s.from <= today && today <= s.until);
  if (!schedule)
    return { schedule: undefined, reason: "noSchedule" as const, minute: 0 };
  if (n.weekday > 4) return { schedule, reason: "weekend" as const, minute: 0 };
  return {
    schedule,
    reason: undefined,
    minute: Math.floor(n.hour * 60 + 1e-6),
  };
}

/** The next `count` departures from `from` after `minute` (minutes since 0시). */
export function nextDepartures(
  schedule: ShuttleSchedule,
  from: "신촌" | "국제",
  minute: number,
  count = 3,
) {
  return schedule.departures[from]
    .filter((t) => toMinutes(t) >= minute)
    .slice(0, count);
}

/**
 * The last departure from `from` that still reaches the other campus by
 * `classStart` (minutes since 0시), and not before `minute`.
 */
export function shuttleFor(
  schedule: ShuttleSchedule,
  from: "신촌" | "국제",
  classStart: number,
  minute = 0,
) {
  const fit = schedule.departures[from].filter(
    (t) => toMinutes(t) >= minute && toMinutes(t) + RIDE_MINUTES <= classStart,
  );
  return fit.at(-1);
}
