import { describe, expect, it } from "vitest";
import { diffNotices, snapshotOf, worthAlert } from "@/lib/notice-watch";
import type { Notice } from "@/lib/notices";

const n = (id: string, title: string, topics: string[] = []): Notice => ({
  id,
  title,
  url: "https://www.yonsei.ac.kr/x",
  published: "2026-12-18 10:00",
  publisher: "학사지원팀",
  excerpt: "본문",
  topics,
  dates: [],
});

describe("diffNotices", () => {
  it("treats the first look as a baseline", () => {
    expect(diffNotices(null, [n("1", "a")]).first).toBe(true);
  });
  it("finds added, changed and removed notices", () => {
    const seen = snapshotOf([n("1", "a"), n("2", "b")]);
    const d = diffNotices(seen, [n("1", "a (수정)"), n("3", "c")]);
    expect(d.added.map((x) => x.id)).toEqual(["3"]);
    expect(d.changed.map((x) => x.id)).toEqual(["1"]);
    expect(d.removed).toEqual(["2"]);
  });
  it("alerts only for study-related topics", () => {
    expect(worthAlert(n("1", "x", ["장학"]))).toBe(true);
    expect(worthAlert(n("2", "y", ["취업·창업"]))).toBe(false);
  });
});

import { alertsFor } from "@/lib/use-desktop-alerts";
describe("alertsFor", () => {
  it("stays quiet on the first run and alerts new study notices later", () => {
    const a = n("1", "장학 신청", ["장학"]);
    const first = alertsFor([a], null, "2026-12-18");
    expect(first.out).toEqual([]);
    const b = n("2", "수강 정정 안내", ["수강"]);
    const c = n("3", "채용 설명회", ["취업·창업"]);
    const later = alertsFor([a, b, c], first.next, "2026-12-18");
    expect(later.out.map((x) => x.body)).toEqual(["수강 정정 안내"]);
  });
});
