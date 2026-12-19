import { describe, expect, it } from "vitest";
import { emptyData } from "@/lib/initial";
import type { Course, Data } from "@/lib/types";
import type { Notice } from "@/lib/notices";
import { nextClass, widgetSummary } from "@/lib/widget";
import { widgetToken, widgetUser } from "@/lib/server/widget";
import { widgetScript } from "@/lib/widget-script";

const course = (code: string, name: string, time: string): Course => ({
  id: code,
  code,
  name,
  credits: 3,
  category: "전공선택",
  year: 2026,
  term: "2학기",
  grade: "이수 중",
  meeting: { section: code + "-01-00", time, campus: "신촌", sourceTerm: "2026-2학기", source: "편람" },
} as unknown as Course);

const data: Data = {
  ...emptyData,
  courses: [course("EEE3310", "전자회로", "월3,4/수3,4"), course("EEE4100", "통신이론", "목6,7")],
};
// Korea time = UTC + 9.
const kst = (iso: string) => new Date(Date.parse(iso + "+09:00"));

describe("nextClass", () => {
  it("finds the class starting next today", () => {
    expect(nextClass(data, kst("2026-12-14T09:30"))).toMatchObject({
      name: "전자회로", when: "오늘", start: "11:00", end: "13:00", minutes: 90, running: false,
    });
  });
  it("shows the class running now", () => {
    expect(nextClass(data, kst("2026-12-14T12:10"))).toMatchObject({ name: "전자회로", running: true, minutes: 0 });
  });
  it("names tomorrow and later weekdays", () => {
    expect(nextClass(data, kst("2026-12-15T20:00"))).toMatchObject({ when: "내일", start: "11:00" });
    expect(nextClass(data, kst("2026-12-16T14:00"))).toMatchObject({ name: "통신이론", when: "내일", start: "14:00" });
  });
  it("wraps to next week after the last class", () => {
    expect(nextClass(data, kst("2026-12-18T10:00"))).toMatchObject({ name: "전자회로", when: "월" });
    expect(nextClass(data, kst("2026-12-14T08:00"))?.when).toBe("오늘");
  });
  it("is empty during a break or without data", () => {
    expect(nextClass(data, kst("2027-01-10T10:00"))).toBeNull();
    expect(nextClass(null)).toBeNull();
  });
});

describe("widgetSummary", () => {
  const notice = (id: string, date: string): Notice => ({
    id, title: "공지 " + id, url: "https://www.yonsei.ac.kr/x/" + id, published: "2026-12-10 09:00",
    publisher: "학사팀", excerpt: "", topics: [], dates: [{ date, kind: "마감", context: "신청 기간" }],
  });
  it("lists the nearest deadlines first", () => {
    const s = widgetSummary(data, [notice("b", "2026-12-30"), notice("a", "2026-12-20"), notice("c", "2026-12-01")], kst("2026-12-18T10:00"));
    expect(s.deadlines.map((x) => [x.title, x.left])).toEqual([["공지 a", 2], ["공지 b", 12]]);
    expect(s.term).toBe("2026년 2학기");
  });
});

describe("widget token", () => {
  const id = "0b9c6a8e-3f0e-4b1e-9d2c-5a7f1e2d3c4b";
  it("round-trips and rejects tampering", () => {
    const t = widgetToken(id, "k")!;
    expect(widgetUser(t, "k", [])).toBe(id);
    expect(widgetUser(t, "other", [])).toBeNull();
    expect(widgetUser(t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"), "k", [])).toBeNull();
    expect(widgetUser("nope", "k", [])).toBeNull();
    expect(widgetToken(id, null)).toBeNull();
  });
  it("only serves the owner when one is set", () => {
    const t = widgetToken(id, "k")!;
    expect(widgetUser(t, "k", [id])).toBe(id);
    expect(widgetUser(t, "k", ["11111111-1111-1111-1111-111111111111"])).toBeNull();
  });
});

describe("widgetScript", () => {
  it("embeds the link and is valid JavaScript", () => {
    const s = widgetScript("https://x.app/api/widget?t=a\"b");
    expect(s).toContain('const URL_ = "https://x.app/api/widget?t=a\\"b";');
    expect(() => new Function("return (async () => {" + s + "})")).not.toThrow();
  });
});
