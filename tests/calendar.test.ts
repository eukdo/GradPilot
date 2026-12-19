import { describe, expect, it } from "vitest";
import {
  buildCalendar,
  classEvents,
  deadlineEvents,
  fold,
  icsText,
  termRange,
} from "@/lib/calendar";
import { calendarToken, readCalendarToken } from "@/lib/server/calendar";
import { googleAddUrl } from "@/components/CalendarSync";
import type { Notice } from "@/lib/notices";

const notice = (id: string, date: string): Notice => ({
  id,
  title: "국가장학금 2차 신청, 안내",
  url: "https://www.yonsei.ac.kr/x/" + id,
  published: "2026-12-10 09:00",
  publisher: "장학취업팀",
  excerpt: "",
  topics: [],
  dates: [{ date, kind: "마감", context: "신청 기간" }],
});

describe("calendar feed", () => {
  it("repeats each class weekly from its first meeting day until 종강", () => {
    // 2027-03-02 is a Tuesday; a Monday class first meets 03-08.
    const [mon, wed] = classEvents(
      [
        { name: "회로이론", code: "EEE2010", campus: "신촌", day: 0, start: 9, end: 11 },
        { name: "전자기학", code: "EEE3010", campus: "신촌", day: 2, start: 13, end: 14 },
      ],
      termRange(2027, "1학기"),
    );
    expect(mon).toMatchObject({ start: "20270308T090000", end: "20270308T105000", until: "20270621" });
    expect(wed).toMatchObject({ start: "20270303T130000", end: "20270303T135000" });
    const ics = buildCalendar([mon], new Date("2027-01-01T00:00:00Z"));
    expect(ics).toContain("DTSTART;TZID=Asia/Seoul:20270308T090000\r\n");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;UNTIL=20270621T145959Z\r\n");
    expect(ics).toContain("LOCATION:신촌캠퍼스\r\n");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("adds upcoming notice deadlines as all-day events", () => {
    const [e] = deadlineEvents([notice("a", "2026-12-24"), notice("old", "2026-12-01")], "2026-12-19");
    expect(e).toMatchObject({ allDay: "2026-12-24", summary: "마감 · 국가장학금 2차 신청, 안내" });
    const ics = buildCalendar([e]);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261224\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20261225\r\n");
    expect(ics).toContain("SUMMARY:마감 · 국가장학금 2차 신청\\, 안내");
  });

  it("escapes text and folds long lines at 75 bytes", () => {
    expect(icsText("a;b,c\\d\ne")).toBe("a\\;b\\,c\\\\d\\ne");
    const line = "SUMMARY:" + "가".repeat(60);
    const parts = fold(line).split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });
});

describe("calendar link", () => {
  const id = "097a9874-7bac-4ee3-a380-8f27735045b6";
  it("only accepts links signed with the server key", () => {
    const token = calendarToken(id, "k1")!;
    expect(readCalendarToken(token, "k1")).toBe(id);
    expect(readCalendarToken(token + ".ics", "k1")).toBe(id);
    expect(readCalendarToken(token, "k2")).toBeNull();
    const other = calendarToken("859acaea-a7bb-4775-ab77-ee75befa0dba", "k1")!;
    expect(readCalendarToken(other.split(".")[0] + "." + token.split(".")[1], "k1")).toBeNull();
    expect(calendarToken(id, "")).toBeNull();
  });
  it("opens Google Calendar's add-by-URL screen", () => {
    expect(googleAddUrl("https://makhakgi.vercel.app/api/calendar/x.ics")).toBe(
      "https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fmakhakgi.vercel.app%2Fapi%2Fcalendar%2Fx.ics",
    );
  });
});
