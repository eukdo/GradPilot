import { describe, expect, it } from "vitest";
import { cleanName, normalizeTasks, openTasks, parseWhen, shortCourse } from "@/lib/learnus";
import { collectDeadlines, DEFAULT_SETTINGS, dueReminders, learnusDeadlines, trayItems } from "@/lib/deadline-alerts";

// 2026-12-19 14:00 in Korea
const NOW = Date.UTC(2026, 11, 19, 5, 0);
const kst = (m: number, d: number, h: number, min: number, y = 2026) => Date.UTC(y, m - 1, d, h - 9, min);

describe("parseWhen", () => {
  it("reads Korean and English Moodle dates as Korea time", () => {
    expect(parseWhen("2026년 12월 20일 일요일, 오후 11:59", NOW)).toBe(kst(12, 20, 23, 59));
    expect(parseWhen("12월 22일 화요일, 오전 9:00", NOW)).toBe(kst(12, 22, 9, 0));
    expect(parseWhen("Sunday, 20 December, 11:59 PM", NOW)).toBe(kst(12, 20, 23, 59));
    expect(parseWhen("December 21, 2026, 12:00 AM", NOW)).toBe(kst(12, 21, 0, 0));
    expect(parseWhen("내일, 23:59", NOW)).toBe(kst(12, 20, 23, 59));
    expect(parseWhen("오늘, 오후 6:00", NOW)).toBe(kst(12, 19, 18, 0));
  });
  it("puts a January date seen in December into next year", () => {
    expect(parseWhen("1월 5일 월요일, 오후 11:59", NOW)).toBe(kst(1, 5, 23, 59, 2027));
  });
  it("gives up on text without a date", () => {
    expect(parseWhen("", NOW)).toBeNull();
    expect(parseWhen("제출 안 함", NOW)).toBeNull();
  });
});

describe("normalizeTasks", () => {
  it("cleans names, labels kinds, dedupes and drops past items", () => {
    const tasks = normalizeTasks(
      [
        { id: "1", name: "3주차 리포트 is due", type: "assign", course: "전자회로(1) (EEE3310-01)", due: kst(12, 21, 23, 59), url: "https://ys.learnus.org/mod/assign/view.php?id=1" },
        { id: "1", name: "3주차 리포트 is due", type: "assign", due: kst(12, 21, 23, 59) },
        { id: "2", name: "중간 퀴즈 마감", type: "quiz", course: "신호및시스템", when: "2026년 12월 20일 일요일, 오전 10:00" },
        { id: "3", name: "지난 과제", type: "assign", due: kst(12, 10, 23, 59) },
        { id: "4", name: "날짜 없음", type: "vod", when: "" },
      ],
      NOW,
    );
    expect(tasks.map((t) => [t.name, t.kind, t.course, t.date, t.time])).toEqual([
      ["중간 퀴즈", "퀴즈", "신호및시스템", "2026-12-20", "10:00"],
      ["3주차 리포트", "과제", "전자회로(1)", "2026-12-21", "23:59"],
    ]);
  });
  it("helpers", () => {
    expect(cleanName("과제: 실험 보고서 마감")).toBe("실험 보고서");
    expect(shortCourse("[2026-2] 전자기학 (EEE2040-02)")).toBe("전자기학");
  });
});

describe("LearnUs in the deadline list and reminders", () => {
  const tasks = normalizeTasks(
    [
      { id: "a", name: "퀴즈 2", type: "quiz", course: "전자기학", due: kst(12, 19, 16, 30), url: "https://ys.learnus.org/mod/quiz/view.php?id=9" },
      { id: "b", name: "설계 과제", type: "assign", course: "전자회로(1)", due: kst(12, 22, 23, 59) },
    ],
    NOW,
  );
  const lu = learnusDeadlines(tasks, NOW);

  it("merges with notice and own deadlines, timed ones first on the same day", () => {
    const list = collectDeadlines([], [{ id: "x", title: "토익 성적 등록", date: "2026-12-19" }], "2026-12-19", 30, lu);
    expect(list.map((d) => d.title)).toEqual(["퀴즈 · 퀴즈 2 (전자기학)", "토익 성적 등록", "과제 · 설계 과제 (전자회로(1))"]);
    expect(trayItems(list, "2026-12-19", DEFAULT_SETTINGS)[0].label).toBe("D-day 16:30  LearnUs · 퀴즈 · 퀴즈 2 (전자기학)");
  });

  it("sends a 곧 마감 reminder within 3 hours, once, without a second D-day one", () => {
    const first = dueReminders(lu, [], "2026-12-19", DEFAULT_SETTINGS, 14, NOW);
    expect(first.out.map((r) => r.title)).toEqual(["곧 마감 · 2시간 30분 남음", "LearnUs 마감 D-3"]);
    expect(first.out[0].url).toContain("/mod/quiz/");
    expect(first.out[1].body).toBe("과제 · 설계 과제 (전자회로(1))\n12월 22일(화) 23:59까지");
    const again = dueReminders(lu, first.next, "2026-12-19", DEFAULT_SETTINGS, 15, NOW + 3600000);
    expect(again.out).toEqual([]);
  });

  it("still sends 곧 마감 in quiet hours, and respects the LearnUs switch", () => {
    const early = learnusDeadlines(normalizeTasks([{ id: "c", name: "퀴즈 3", type: "quiz", due: kst(12, 20, 9, 0) }], NOW), NOW);
    const at7 = kst(12, 20, 7, 0);
    expect(dueReminders(early, [], "2026-12-20", DEFAULT_SETTINGS, 7, at7).out[0].title).toBe("곧 마감 · 2시간 남음");
    const off = { ...DEFAULT_SETTINGS, kinds: { ...DEFAULT_SETTINGS.kinds, LearnUs: false } };
    expect(dueReminders(early, [], "2026-12-20", off, 7, at7).out).toEqual([]);
  });

  it("openTasks drops what has passed", () => {
    expect(openTasks(tasks, kst(12, 19, 17, 0)).map((t) => t.name)).toEqual(["설계 과제"]);
  });
});
