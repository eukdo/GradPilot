import { describe, expect, it } from "vitest";
import {
  collectDeadlines,
  DEFAULT_SETTINGS,
  dueReminders,
  kindOf,
  trayItems,
  type Deadline,
} from "@/lib/deadline-alerts";
import type { Notice } from "@/lib/notices";

const notice = (id: string, title: string, date: string, topics: string[] = []): Notice => ({
  id,
  title,
  url: "https://www.yonsei.ac.kr/bbs/sc/58/" + id + "/artclView.do",
  published: "2026-12-18 10:00",
  publisher: "학사지원팀",
  excerpt: "",
  topics,
  dates: [{ date, kind: "마감", context: "신청 기간 ~ " + date }],
});

describe("kindOf", () => {
  it("sorts deadlines into 수강신청, 등록금, 장학, 졸업", () => {
    expect(kindOf("2027-1학기 수강신청 안내")).toBe("수강신청");
    expect(kindOf("2027학년도 1학기 등록금 납부 안내")).toBe("등록금");
    expect(kindOf("교외장학금 신청 안내")).toBe("장학");
    expect(kindOf("2027년 2월 학부 졸업신청 최종 확인")).toBe("졸업");
    expect(kindOf("생활관 입사 안내")).toBe("기타 공지");
    expect(kindOf("안내", "분할 납부 신청 기간")).toBe("등록금");
  });
});

describe("collectDeadlines", () => {
  it("keeps study deadlines and the student's own, drops unrelated notices", () => {
    const list = collectDeadlines(
      [
        notice("1", "수강신청 안내", "2026-12-22", ["수강"]),
        notice("2", "채용 설명회 참가 신청", "2026-12-21", ["취업·창업"]),
      ],
      [
        { id: "a", title: "졸업논문 제출", date: "2026-12-20" },
        { id: "b", title: "지난 일", date: "2026-12-01" },
      ],
      "2026-12-19",
    );
    expect(list.map((d) => [d.kind, d.date])).toEqual([
      ["내 일정", "2026-12-20"],
      ["수강신청", "2026-12-22"],
    ]);
  });
});

const dl = (key: string, date: string, kind: Deadline["kind"] = "장학"): Deadline => ({
  key,
  kind,
  title: "국가장학금 2차 신청",
  date,
  url: "https://www.yonsei.ac.kr/x",
});

describe("dueReminders", () => {
  it("sends each stage once and skips stages already passed", () => {
    const first = dueReminders([dl("n1", "2026-12-21")], [], "2026-12-19", DEFAULT_SETTINGS, 9);
    expect(first.out).toHaveLength(1);
    expect(first.out[0].title).toBe("장학 마감 D-2");
    expect(first.out[0].body).toContain("12월 21일(월)까지");
    const again = dueReminders([dl("n1", "2026-12-21")], first.next, "2026-12-19", DEFAULT_SETTINGS, 15);
    expect(again.out).toEqual([]);
    const dayBefore = dueReminders([dl("n1", "2026-12-21")], first.next, "2026-12-20", DEFAULT_SETTINGS, 9);
    expect(dayBefore.out[0].title).toBe("장학 마감 D-1");
    const day = dueReminders([dl("n1", "2026-12-21")], dayBefore.next, "2026-12-21", DEFAULT_SETTINGS, 9);
    expect(day.out[0].title).toBe("장학 마감 D-day");
    expect(day.out[0].body).toContain("오늘");
  });
  it("waits for the quiet hours to end", () => {
    const r = dueReminders([dl("n1", "2026-12-19")], [], "2026-12-19", DEFAULT_SETTINGS, 6);
    expect(r.out).toEqual([]);
    expect(r.next).toEqual([]);
  });
  it("respects turned-off kinds and far deadlines", () => {
    const settings = { ...DEFAULT_SETTINGS, kinds: { ...DEFAULT_SETTINGS.kinds, 장학: false } };
    expect(dueReminders([dl("n1", "2026-12-20")], [], "2026-12-19", settings, 9).out).toEqual([]);
    expect(dueReminders([dl("n1", "2027-01-20")], [], "2026-12-19", DEFAULT_SETTINGS, 9).out).toEqual([]);
  });
  it("groups many reminders into one notification", () => {
    const many = ["1", "2", "3", "4"].map((k) => dl("n" + k, "2026-12-20"));
    const r = dueReminders(many, [], "2026-12-19", DEFAULT_SETTINGS, 9);
    expect(r.out).toHaveLength(1);
    expect(r.out[0].title).toBe("다가오는 마감 4개");
  });
});

describe("trayItems", () => {
  it("labels deadlines with D-days", () => {
    const items = trayItems([dl("n1", "2026-12-19", "등록금")], "2026-12-19", DEFAULT_SETTINGS);
    expect(items[0].label).toBe("D-day  등록금 · 국가장학금 2차 신청");
  });
});
