import { describe, expect, it } from "vitest";
import { correctionDraft, readAttendance } from "@/lib/attendance";
import type { SchoolCapture } from "@/lib/desktop";

const cap = (tables: string[][][]): SchoolCapture => ({
  title: "전자출결",
  url: "https://ysrollbook.yonsei.ac.kr/",
  capturedAt: "2026-12-18T00:00:00Z",
  tables,
  text: "",
});

describe("readAttendance", () => {
  it("counts statuses and flags rows that are not 출석", () => {
    const r = readAttendance(
      cap([
        [
          ["주차", "수업일자", "교시", "출결상태"],
          ["1", "2026.09.01", "3", "출석"],
          ["2", "2026.09.08", "3", "지각"],
          ["3", "2026.09.15", "3", "결석"],
          ["4", "2026.09.22", "3", "공결"],
        ],
      ]),
    );
    expect(r.total).toBe(4);
    expect(r.counts).toMatchObject({ 출석: 1, 지각: 1, 결석: 1, 공결: 1 });
    expect(r.flagged.map((f) => f.status)).toEqual(["지각", "결석"]);
    expect(r.flagged[1]).toMatchObject({ date: "2026.09.15", period: "3" });
  });

  it("skips legend rows and long text cells", () => {
    const r = readAttendance(
      cap([
        [
          ["범례", "출석", "지각", "결석"],
          ["과목", "자료구조", "상태", "출석하지 않은 학생은 결석 처리"],
        ],
      ]),
    );
    expect(r.total).toBe(0);
  });

  it("drafts a correction request with the row's details", () => {
    const r = readAttendance(
      cap([
        [
          ["과목명", "일자", "상태"],
          ["자료구조", "2026-10-02", "결석"],
        ],
      ]),
    );
    const text = correctionDraft(r.flagged[0], { name: "홍길동" });
    expect(text).toContain("자료구조 수강생 홍길동");
    expect(text).toContain("2026-10-02");
    expect(text).toContain("'결석'");
  });
});
