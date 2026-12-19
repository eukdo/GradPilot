import { describe, expect, it } from "vitest";
import { dueAlerts, isoDate, readLoans, readSeatRooms } from "@/lib/library";
import type { SchoolRow } from "@/lib/desktop";

const row = (fields: Record<string, string>): SchoolRow => ({
  fields,
  text: Object.values(fields).join(" | "),
});

describe("readSeatRooms", () => {
  it("reads a table keyed by header", () => {
    const rooms = readSeatRooms([
      row({ 열람실: "제1열람실", 전체좌석: "120", 사용좌석: "97", 잔여좌석: "23" }),
      row({ 열람실: "노트북열람실", 전체좌석: "80", 사용좌석: "80", 잔여좌석: "0" }),
    ]);
    expect(rooms).toEqual([
      { name: "제1열람실", total: 120, used: 97, free: 23 },
      { name: "노트북열람실", total: 80, used: 80, free: 0 },
    ]);
  });

  it("fills a missing column from the other two", () => {
    expect(readSeatRooms([row({ 구역: "A", 사용: "10", 잔여: "30" })])).toEqual([
      { name: "A", total: 40, used: 10, free: 30 },
    ]);
  });

  it("reads rows without headers and card text", () => {
    expect(readSeatRooms([row({ 열1: "제2열람실", 열2: "15 / 200" })])[0]).toEqual({
      name: "제2열람실",
      total: 200,
      used: 185,
      free: 15,
    });
    const text = "중앙도서관\n멀티미디어실 잔여 5 / 전체 40\n그룹스터디존 사용 12 잔여 8";
    expect(readSeatRooms([], text)).toEqual([
      { name: "멀티미디어실", total: 40, used: 35, free: 5 },
      { name: "그룹스터디존", total: 20, used: 12, free: 8 },
    ]);
  });

  it("ignores rows that are not seat counts", () => {
    expect(readSeatRooms([row({ 공지: "운영시간 안내", 날짜: "2026-12-19" })])).toEqual([]);
  });
});

describe("readLoans", () => {
  it("reads titles and due dates and sorts by urgency", () => {
    const loans = readLoans(
      [
        row({ 서명: "회로이론", 대출일: "2026.12.01", 반납예정일: "2026.12.29", 연장횟수: "0" }),
        row({ 서명: "신호및시스템", 대출일: "2026.11.20", 반납예정일: "2026.12.18", 연장횟수: "1" }),
      ],
      "2026-12-19",
    );
    expect(loans.map((l) => [l.title, l.left, l.renewals])).toEqual([
      ["신호및시스템", -1, "1"],
      ["회로이론", 10, "0"],
    ]);
  });

  it("uses the later date when there are no headers", () => {
    const [l] = readLoans([row({ 열1: "전자기학", 열2: "2026-12-10", 열3: "2026-12-24" })], "2026-12-19");
    expect(l).toMatchObject({ title: "전자기학", due: "2026-12-24", left: 5 });
  });

  it("parses Korean date forms", () => {
    expect(isoDate("2026년 1월 5일")).toBe("2026-01-05");
  });
});

describe("dueAlerts", () => {
  const saved = { at: "", loans: [{ title: "회로이론", due: "2026-12-20" }, { title: "전자기학", due: "2026-12-30" }] };
  it("alerts once a day for books due tomorrow", () => {
    const first = dueAlerts(saved, "2026-12-19", []);
    expect(first.out).toEqual([{ title: "내일 반납할 책", body: "회로이론" }]);
    expect(dueAlerts(saved, "2026-12-19", first.done).out).toEqual([]);
    expect(dueAlerts(saved, "2026-12-20", first.done).out[0].title).toBe("오늘 반납할 책");
  });
});
