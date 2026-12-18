import { describe, expect, it } from "vitest";
import {
  chance,
  estimateCutoff,
  planMileage,
  type MileageCourse,
} from "@/lib/mileage";

const course = (
  id: string,
  extra: Partial<MileageCourse> = {},
): MileageCourse => ({
  id,
  name: id,
  importance: 3,
  required: false,
  hasAlternative: true,
  ...extra,
});

describe("mileage plan", () => {
  it("prefers a past cutoff, then demand, then a flat guess", () => {
    expect(estimateCutoff(course("a", { pastCutoff: 20 }), 36)).toEqual({
      cutoff: 20,
      basis: "지난 커트라인",
    });
    expect(
      estimateCutoff(course("b", { capacity: 40, applicants: 120 }), 36).basis,
    ).toBe("정원 대비 신청");
    expect(estimateCutoff(course("c"), 36)).toEqual({
      cutoff: 12.6,
      basis: "정보 없음",
    });
  });

  it("chance rises with the bid", () => {
    expect(chance(30, 20, 36)).toBeGreaterThan(chance(20, 20, 36));
    expect(chance(20, 20, 36)).toBeCloseTo(0.5);
  });

  it("never exceeds the budget or the per-course cap, and favors required courses", () => {
    const plan = planMileage(
      [
        course("must", {
          required: true,
          hasAlternative: false,
          pastCutoff: 30,
        }),
        course("nice", { importance: 2, pastCutoff: 30 }),
        course("easy", { capacity: 60, applicants: 20 }),
      ],
      72,
      36,
    );
    expect(plan.spent).toBeLessThanOrEqual(72);
    for (const a of plan.advice) expect(a.bid).toBeLessThanOrEqual(36);
    const by = Object.fromEntries(plan.advice.map((a) => [a.id, a]));
    expect(by.must.bid).toBeGreaterThanOrEqual(by.nice.bid);
    expect(by.must.risk).not.toBe("위험");
  });
});
