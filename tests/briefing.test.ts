import { describe, expect, it } from "vitest";
import { briefing, briefingLines, briefingMessage, mondayOf } from "@/lib/briefing";
import { briefingDue } from "@/lib/use-weekly-briefing";
import { emptyData } from "./transcript";
import type { Notice } from "@/lib/notices";
import type { Course, Data } from "@/lib/types";

const notice = (id: string, published: string, deadline?: string): Notice => ({
  id,
  title: "공지 " + id,
  url: "https://www.yonsei.ac.kr/x/" + id,
  published,
  publisher: "학사지원팀",
  excerpt: "",
  topics: [],
  dates: deadline ? [{ date: deadline, kind: "마감", context: "신청 기간" }] : [],
});
const course = (code: string, time: string): Course => ({
  id: code,
  code,
  name: code === "EEE3310" ? "전자회로" : "통신이론",
  category: "전공선택",
  credits: 3,
  level: 3000,
  year: 2026,
  term: "2학기",
  grade: "이수 중",
  meeting: {
    section: code + "-01-00",
    time,
    campus: "신촌",
    sourceTerm: "2026-2학기",
    source: "편람",
  },
});
const data: Data = {
  ...emptyData,
  courses: [course("EEE3310", "월3,4/수3"), course("EEE3520", "화5,6,7")],
};
// Monday 2026-12-14, 08:00 Korea time.
const monday = new Date("2026-12-13T23:00:00Z");

describe("weekly briefing", () => {
  it("finds the Monday of a week", () => {
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2026-12-21")).toBe("2026-12-21");
  });
  it("sums the week's classes, deadlines this week and last week's notices", () => {
    const b = briefing(
      data,
      [
        notice("a", "2026-12-12 10:00", "2026-12-16"),
        notice("b", "2026-12-01 10:00", "2026-12-25"),
        notice("c", "2026-12-05 10:00"),
      ],
      monday,
    );
    expect(b.week).toBe("2026-12-14");
    expect(b.classes).toMatchObject({ live: true, hours: 6, byDay: [["월", 2], ["화", 3], ["수", 1]] });
    expect(b.deadlines.map((x) => x.title)).toEqual(["공지 a"]);
    expect(b.fresh.map((x) => x.title)).toEqual(["공지 a"]);
    expect(briefingLines(b)).toEqual([
      "수업 6시간 · 월 2 화 3 수 1",
      "마감 1건 · 12/16(수) 공지 a",
      "새 공지 1건 · 공지 a",
    ]);
    expect(briefingMessage(b)).toMatchObject({
      title: "이번 주 브리핑 · 12월 14일 주",
      url: "/#home",
      tag: "weekly-2026-12-14",
    });
  });
  it("still says something in a quiet week", () => {
    const b = briefing(null, [], monday);
    expect(briefingLines(b)).toEqual(["이번 주는 수업이 없어요", "이번 주 마감은 없어요"]);
  });
  it("is due once a week, from Monday 08:00", () => {
    expect(briefingDue("2026-12-14", null, new Date("2026-12-13T22:00:00Z"))).toBe(false);
    expect(briefingDue("2026-12-14", null, monday)).toBe(true);
    expect(briefingDue("2026-12-14", "2026-12-14", monday)).toBe(false);
    expect(briefingDue("2026-12-14", "2026-12-07", new Date("2026-12-16T01:00:00Z"))).toBe(true);
  });
});
