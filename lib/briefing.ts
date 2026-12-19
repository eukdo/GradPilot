// 주간 브리핑: Monday morning, one notification with this week's classes,
// the deadlines that fall in the week, and notices posted since last Monday.
import { seoulToday, upcoming, type Notice } from "./notices";
import { weekClasses } from "./today";
import type { Data } from "./types";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

export type Briefing = {
  /** Monday of the week, YYYY-MM-DD (Korea). */
  week: string;
  classes: { label: string; live: boolean; hours: number; byDay: [string, number][] };
  deadlines: { title: string; date: string; left: number; url: string }[];
  fresh: { title: string; url: string; published: string }[];
};

/** Monday of the Korea-time week containing `today` (YYYY-MM-DD). */
export function mondayOf(today: string) {
  const d = new Date(today + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function briefing(
  data: Data | null,
  notices: Notice[],
  now = new Date(),
): Briefing {
  const today = seoulToday(now);
  const week = mondayOf(today);
  const left = 6 - Math.round((Date.parse(today) - Date.parse(week)) / 86400000);
  const lastWeek = new Date(Date.parse(today) - 7 * 86400000)
    .toISOString()
    .slice(0, 10);
  let classes: Briefing["classes"] = { label: "", live: false, hours: 0, byDay: [] };
  if (data) {
    const w = weekClasses(data, now);
    const hours = new Map<number, number>();
    for (const b of w.blocks) hours.set(b.day, (hours.get(b.day) ?? 0) + b.end - b.start);
    classes = {
      label: w.label,
      live: w.live,
      hours: [...hours.values()].reduce((a, b) => a + b, 0),
      byDay: [...hours]
        .sort((a, b) => a[0] - b[0])
        .map(([day, h]) => [DAYS[day], h]),
    };
  }
  return {
    week,
    classes,
    deadlines: upcoming(notices, today, left).map((x) => ({
      title: x.notice.title,
      date: x.date,
      left: x.left,
      url: x.notice.url,
    })),
    fresh: notices
      .filter((n) => n.published.slice(0, 10) >= lastWeek)
      .sort((a, b) => b.published.localeCompare(a.published))
      .map((n) => ({ title: n.title, url: n.url, published: n.published })),
  };
}

const dateLabel = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${DAYS[(d.getUTCDay() + 6) % 7]})`;
};

/** The briefing as notification lines (also shown in the app). */
export function briefingLines(b: Briefing) {
  const lines: string[] = [];
  if (b.classes.live && b.classes.hours)
    lines.push(
      `수업 ${b.classes.hours}시간 · ` +
        b.classes.byDay.map(([d, h]) => `${d} ${h}`).join(" "),
    );
  else lines.push("이번 주는 수업이 없어요");
  if (b.deadlines.length)
    lines.push(
      `마감 ${b.deadlines.length}건 · ` +
        b.deadlines
          .slice(0, 2)
          .map((x) => `${dateLabel(x.date)} ${x.title}`)
          .join(" / ") +
        (b.deadlines.length > 2 ? ` 외 ${b.deadlines.length - 2}건` : ""),
    );
  else lines.push("이번 주 마감은 없어요");
  if (b.fresh.length)
    lines.push(`새 공지 ${b.fresh.length}건 · ${b.fresh[0].title}`);
  return lines;
}

export function briefingMessage(b: Briefing) {
  const d = new Date(b.week + "T00:00:00Z");
  return {
    title: `이번 주 브리핑 · ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 주`,
    body: briefingLines(b).join("\n"),
    url: "/#home",
    tag: "weekly-" + b.week,
  };
}
