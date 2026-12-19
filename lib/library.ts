// Reads the 학술문화처 도서관 screens that the desktop app brings in
// (read-only): reading-room seat status and the student's own loans. The
// parsers go by column names and number patterns, not exact layout, so a
// renamed column or a card layout without a table still reads.
import type { SchoolRow } from "@/lib/desktop";
import { daysUntil } from "@/lib/notices";

export type SeatRoom = {
  name: string;
  total: number;
  used: number;
  free: number;
};

export type Loan = {
  title: string;
  loaned: string;
  due: string;
  renewals: string;
  /** Days left until due (negative when overdue), null without a due date. */
  left: number | null;
};

const num = (s: string | undefined) => {
  const m = /\d[\d,]*/.exec(s ?? "");
  return m ? Number(m[0].replace(/,/g, "")) : null;
};
const field = (row: SchoolRow, words: RegExp) =>
  Object.entries(row.fields).find(([k]) => words.test(k.replace(/\s+/g, "")))?.[1];

const TOTAL = /전체|총|좌석수|^좌석$|total|seats/i;
const USED = /사용|이용중|배정|used|occupied/i;
const FREE = /잔여|남은|빈|가능|available|remain/i;
const ROOM = /열람실|실명|room|장소|구역|이름|명칭/i;

function room(name: string, total: number | null, used: number | null, free: number | null): SeatRoom | null {
  if (total === null && used !== null && free !== null) total = used + free;
  if (total === null || total <= 0) return null;
  if (free === null && used !== null) free = total - used;
  if (used === null && free !== null) used = total - free;
  if (free === null || used === null || free < 0 || free > total) return null;
  return { name: name.trim(), total, used, free };
}

/** "잔여 23 / 전체 120", "23/120", "사용 97 잔여 23" on one line or row. */
function fromText(name: string, text: string): SeatRoom | null {
  const t = text.replace(/,/g, "");
  const n = (re: RegExp) => {
    const m = re.exec(t);
    return m ? Number(m[1]) : null;
  };
  const total = n(/(?:전체|총|좌석수|total)\s*[:：]?\s*(\d+)/i);
  const used = n(/(?:사용|이용중|배정|used)\s*(?:좌석)?\s*[:：]?\s*(\d+)/i);
  const free = n(/(?:잔여|남은|빈|가능|available)\s*(?:좌석)?\s*[:：]?\s*(\d+)/i);
  if (total !== null || (used !== null && free !== null)) return room(name, total, used, free);
  // Bare "23 / 120": the smaller side is the free count.
  const pair = /(\d+)\s*\/\s*(\d+)/.exec(t);
  if (pair) {
    const [a, b] = [Number(pair[1]), Number(pair[2])];
    return room(name, Math.max(a, b), null, Math.min(a, b));
  }
  return null;
}

const nameOf = (s: string) =>
  s
    .replace(/(전체|총|좌석수|사용|이용중|잔여|남은|가능|available|total|used)\s*(좌석)?\s*[:：]?\s*\d+.*$/i, "")
    .replace(/\d+\s*\/\s*\d+.*$/, "")
    .replace(/[|:：·-]\s*$/, "")
    .trim();

export function readSeatRooms(rows: SchoolRow[], text = ""): SeatRoom[] {
  const out: SeatRoom[] = [];
  for (const r of rows) {
    const values = Object.values(r.fields);
    const name =
      field(r, ROOM) ?? values.find((v) => v && num(v) === null) ?? values.find((v) => /[가-힣A-Za-z]/.test(v)) ?? "";
    let got = room(name, num(field(r, TOTAL)), num(field(r, USED)), num(field(r, FREE)));
    if (!got) got = fromText(name || nameOf(r.text), r.text.replace(name, " "));
    if (got && got.name) out.push(got);
  }
  if (!out.length && text) {
    // Card layouts: a room name line followed by its numbers.
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    lines.forEach((line, i) => {
      const own = nameOf(line);
      const got = fromText(own || lines[i - 1] || "", line);
      if (got && got.name && /[가-힣A-Za-z]/.test(got.name)) out.push(got);
    });
  }
  const seen = new Set<string>();
  return out.filter((r) => !seen.has(r.name) && seen.add(r.name));
}

const DATE = /(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/;
export function isoDate(s: string | undefined) {
  const m = DATE.exec(s ?? "");
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
}

const TITLE = /서명|자료명|도서명|제목|표제|title/i;
const DUE = /반납예정|반납기한|반납일|예정일|due/i;
const LOANED = /대출일|대출일자|loan(ed)?date|checkout/i;
const RENEW = /연장|renew/i;

export function readLoans(rows: SchoolRow[], today: string): Loan[] {
  const out: Loan[] = [];
  for (const r of rows) {
    const values = Object.values(r.fields);
    let due = isoDate(field(r, DUE));
    const loaned = isoDate(field(r, LOANED));
    if (!due) {
      // No headers: the later of two dates in the row is the due date.
      const dates = values.map(isoDate).filter(Boolean).sort();
      if (dates.length >= 2) due = dates[dates.length - 1];
      else continue;
    }
    const title =
      field(r, TITLE) ??
      values.filter((v) => !isoDate(v) && /[가-힣A-Za-z]/.test(v)).sort((a, b) => b.length - a.length)[0] ??
      "";
    if (!title) continue;
    out.push({
      title: title.trim(),
      loaned,
      due,
      renewals: (field(r, RENEW) ?? "").trim(),
      left: due ? daysUntil(due, today) : null,
    });
  }
  return out.sort((a, b) => (a.left ?? 9999) - (b.left ?? 9999));
}

export const dueLabel = (left: number | null) =>
  left === null ? "날짜 확인" : left < 0 ? `${-left}일 연체` : left === 0 ? "오늘 반납" : `D-${left}`;

// Loans the desktop app last read: title and due date only, kept on this PC
// so the tray can warn the day before a book is due.
const KEY = "makhakgi.library.loans";
export type SavedLoans = { at: string; loans: { title: string; due: string }[] };
export function saveLoans(loans: Loan[], now = new Date()) {
  try {
    const v: SavedLoans = { at: now.toISOString(), loans: loans.map(({ title, due }) => ({ title, due })) };
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}
export function savedLoans(): SavedLoans | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}

/** Loans due tomorrow or today, or overdue, that have not been alerted yet. */
export function dueAlerts(saved: SavedLoans | null, today: string, done: string[]) {
  const seen = new Set(done);
  const hits = (saved?.loans ?? [])
    .map((l) => ({ ...l, left: daysUntil(l.due, today) }))
    .filter((l) => l.left <= 1 && !seen.has(l.due + l.title + today));
  return {
    out: hits.map((l) => ({
      title: l.left < 0 ? "도서 연체 중" : l.left === 0 ? "오늘 반납할 책" : "내일 반납할 책",
      body: l.title,
    })),
    done: [...done, ...hits.map((l) => l.due + l.title + today)].slice(-100),
  };
}
