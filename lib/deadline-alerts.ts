// Deadline reminders for the desktop app: 수강신청, 등록금, 장학 and other
// deadlines found in school notices, plus the student's own deadlines.
// A reminder fires once per stage (D-7, D-3, D-1, 당일 by default); the
// stages already sent and the student's settings stay on this device only.
import { daysUntil, upcoming, type Notice } from "./notices";
import { worthAlert } from "./notice-watch";

export const KINDS = ["수강신청", "등록금", "장학", "졸업", "기타 공지", "내 일정"] as const;
export type DeadlineKind = (typeof KINDS)[number];

export type Deadline = {
  key: string;
  kind: DeadlineKind;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  url?: string;
};
export type MyDeadline = { id: string; title: string; date: string };
export type AlertSettings = {
  /** Days before the deadline that get a reminder; 0 = the day itself. */
  days: number[];
  kinds: Record<DeadlineKind, boolean>;
  /** No reminders before this hour (Korea time); they wait until then. */
  quietUntil: number;
};

export const STAGES = [14, 7, 3, 1, 0];
export const DEFAULT_SETTINGS: AlertSettings = {
  days: [7, 3, 1, 0],
  kinds: { 수강신청: true, 등록금: true, 장학: true, 졸업: true, "기타 공지": true, "내 일정": true },
  quietUntil: 8,
};

const RULES: [Exclude<DeadlineKind, "기타 공지" | "내 일정">, RegExp][] = [
  ["수강신청", /수강\s*(신청|변경|철회|취소)|희망과목|장바구니|계절(학기|제)\s*(수강|신청)/],
  ["등록금", /등록금|분할\s*납부|납부|등록\s*기간|(?<!재)등록\s*안내/],
  ["장학", /장학|학자금|국가근로|근로\s*장학/],
  ["졸업", /졸업|학위\s*청구|졸업\s*논문|졸업\s*시험/],
];

/** What a notice deadline is about, from the title first, then the words near the date. */
export function kindOf(title: string, context = ""): DeadlineKind {
  for (const text of [title, context])
    for (const [kind, re] of RULES) if (re.test(text)) return kind;
  return "기타 공지";
}

/** Deadlines worth a reminder: notice deadlines and the student's own. */
export function collectDeadlines(
  notices: Notice[],
  mine: MyDeadline[],
  today: string,
  horizon = 30,
): Deadline[] {
  const fromNotices = upcoming(notices, today, horizon).flatMap((u): Deadline[] => {
    const kind = kindOf(u.notice.title, u.context);
    if (kind === "기타 공지" && !worthAlert(u.notice)) return [];
    return [{ key: "n" + u.notice.id, kind, title: u.notice.title, date: u.date, url: u.notice.url }];
  });
  const own = mine
    .filter((m) => m.title.trim() && /^\d{4}-\d\d-\d\d$/.test(m.date))
    .filter((m) => {
      const left = daysUntil(m.date, today);
      return left >= 0 && left <= horizon;
    })
    .map((m): Deadline => ({ key: "m" + m.id, kind: "내 일정", title: m.title.trim(), date: m.date }));
  return [...own, ...fromNotices].sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  );
}

export const dLabel = (left: number) => (left === 0 ? "D-day" : "D-" + left);

const WEEK = "일월화수목금토";
export function dateLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}월 ${d}일(${WEEK[w]})`;
}

export type Reminder = { title: string; body: string; url?: string };

/**
 * Reminders due now. Each deadline gets at most one reminder per check: the
 * nearest stage it has reached that was not sent yet. Reaching a stage also
 * marks the earlier (larger) ones as sent, so a deadline first seen at D-2
 * gets one D-3 reminder, not three.
 */
export function dueReminders(
  deadlines: Deadline[],
  sent: string[],
  today: string,
  settings: AlertSettings,
  hour: number,
) {
  const done = new Set(sent);
  const days = [...new Set(settings.days)].filter((d) => d >= 0).sort((a, b) => b - a);
  const due: (Deadline & { left: number })[] = [];
  const marks: string[] = [];
  if (hour >= settings.quietUntil && days.length)
    for (const d of deadlines) {
      if (!settings.kinds[d.kind]) continue;
      const left = daysUntil(d.date, today);
      if (left < 0) continue;
      const reached = days.filter((s) => s >= left);
      if (!reached.length) continue;
      const stage = reached.at(-1)!;
      const id = (s: number) => `${d.key}|${d.date}|${s}`;
      if (!done.has(id(stage))) due.push({ ...d, left });
      reached.forEach((s) => marks.push(id(s)));
    }
  const out: Reminder[] = [];
  if (due.length > 3) {
    out.push({
      title: `다가오는 마감 ${due.length}개`,
      body: due
        .slice(0, 4)
        .map((d) => `${dLabel(d.left)} ${d.kind} · ${d.title}`)
        .join("\n"),
    });
  } else {
    due.forEach((d) =>
      out.push({
        title: `${d.kind === "내 일정" ? "내 마감" : d.kind + " 마감"} ${dLabel(d.left)}`,
        body: `${d.title}\n${dateLabel(d.date)}${d.left === 0 ? " 오늘" : "까지"}`,
        url: d.url,
      }),
    );
  }
  const next = [...new Set([...sent, ...marks])].slice(-400);
  return { out, next };
}

/** Short lines for the tray menu, soonest first. */
export function trayItems(deadlines: Deadline[], today: string, settings: AlertSettings, limit = 6) {
  return deadlines
    .filter((d) => settings.kinds[d.kind])
    .slice(0, limit)
    .map((d) => {
      const left = daysUntil(d.date, today);
      const title = d.title.length > 34 ? d.title.slice(0, 33) + "…" : d.title;
      return { label: `${dLabel(left)}  ${d.kind} · ${title}`, url: d.url };
    });
}

// ------------------------------------------------------------ device storage
const SETTINGS_KEY = "makhakgi.deadlines.settings";
const MINE_KEY = "makhakgi.deadlines.mine";
const SENT_KEY = "makhakgi.deadlines.sent";

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

export function readSettings(): AlertSettings {
  const s = readJson<Partial<AlertSettings>>(SETTINGS_KEY, {});
  return {
    days: Array.isArray(s.days) ? s.days.filter((d) => STAGES.includes(d)) : DEFAULT_SETTINGS.days,
    kinds: { ...DEFAULT_SETTINGS.kinds, ...(s.kinds || {}) },
    quietUntil: typeof s.quietUntil === "number" ? s.quietUntil : DEFAULT_SETTINGS.quietUntil,
  };
}
export const writeSettings = (s: AlertSettings) => {
  writeJson(SETTINGS_KEY, s);
  emit();
};
export const readMine = (): MyDeadline[] => readJson<MyDeadline[]>(MINE_KEY, []);
export const writeMine = (m: MyDeadline[]) => {
  writeJson(MINE_KEY, m);
  emit();
};
export const readSent = (): string[] => readJson<string[]>(SENT_KEY, []);
export const writeSent = (s: string[]) => writeJson(SENT_KEY, s);

// Settings changes re-run the check without waiting for the next interval.
const listeners = new Set<() => void>();
export const onDeadlineSettings = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const emit = () => listeners.forEach((l) => l());
