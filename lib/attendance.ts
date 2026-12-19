// Sorts an attendance page captured from 전자출결 (read-only). Works on any
// table whose cells hold a status word, so it does not depend on the exact
// layout of the school's screen.
import type { SchoolCapture } from "@/lib/desktop";

export const STATUSES = [
  "출석",
  "지각",
  "결석",
  "조퇴",
  "공결",
  "미처리",
] as const;
export type Status = (typeof STATUSES)[number];
const NOT_PRESENT: Status[] = ["지각", "결석", "조퇴", "미처리"];

export type AttendanceRow = {
  status: Status;
  cells: string[];
  header: string[];
  /** Best guesses from the header, empty when the table has no such column. */
  course: string;
  date: string;
  period: string;
};

const statusOf = (cell: string): Status | null => {
  const c = cell.replace(/\s+/g, "");
  if (!c || c.length > 6) return null;
  return STATUSES.find((s) => c === s || c === s + "처리") ?? null;
};

const pick = (header: string[], cells: string[], words: string[]) => {
  const i = header.findIndex((h) => words.some((w) => h.includes(w)));
  return i >= 0 ? (cells[i] ?? "") : "";
};
const DATE = /\d{4}[.\-/]\s?\d{1,2}[.\-/]\s?\d{1,2}|\d{1,2}[./]\d{1,2}\b/;

export function readAttendance(capture: SchoolCapture) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<
    Status,
    number
  >;
  const rows: AttendanceRow[] = [];
  for (const table of capture.tables) {
    const header = table[0] ?? [];
    // A header row has no status cell of its own.
    const body = header.some((h) => statusOf(h)) ? table : table.slice(1);
    for (const cells of body) {
      // Status is the cell that is only a status word; legend rows that list
      // every status are skipped.
      const found = cells.map(statusOf).filter((s): s is Status => !!s);
      if (found.length !== 1) continue;
      const status = found[0];
      counts[status]++;
      rows.push({
        status,
        cells,
        header,
        course: pick(header, cells, ["과목", "교과목", "강좌", "수업"]),
        date:
          pick(header, cells, ["일자", "날짜", "수업일"]) ||
          (cells.find((c) => DATE.test(c))?.match(DATE)?.[0] ?? ""),
        period: pick(header, cells, ["교시", "차시", "주차"]),
      });
    }
  }
  return {
    counts,
    total: rows.length,
    flagged: rows.filter((r) => NOT_PRESENT.includes(r.status)),
  };
}

/** A polite correction request the student edits and sends themselves. */
export function correctionDraft(
  row: AttendanceRow,
  opts: { name?: string; studentId?: string; reason?: string } = {},
) {
  const when = [row.date, row.period].filter(Boolean).join(" ") || "(날짜·교시)";
  const course = row.course || "(과목명)";
  const who = [opts.studentId, opts.name].filter(Boolean).join(" ") || "(학번 이름)";
  return [
    `교수님 안녕하세요. ${course} 수강생 ${who}입니다.`,
    ``,
    `${when} 수업의 출결이 전자출결에 '${row.status}'(으)로 기록되어 있어 확인을 부탁드리고자 연락드립니다.`,
    opts.reason?.trim() ||
      `저는 해당 수업에 출석했으며, (출석 사실을 보여 줄 수 있는 내용: 예) 수업 중 제출한 과제, 함께 수강한 학생, 출결 앱 오류 화면)을 첨부드립니다.`,
    ``,
    `확인 후 정정이 가능할지 검토해 주시면 감사하겠습니다.`,
    `${who} 드림`,
  ].join("\n");
}
