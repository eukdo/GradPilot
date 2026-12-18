// Mileage allocation for Yonsei course registration. The model is adapted
// from the MIT-licensed yonsei-skills mileage strategy: estimate a cutoff
// for each course, turn a bid into a rough chance with a logistic curve,
// and pick the integer split that maximizes value-weighted chances.
// Everything here is a planning signal, never a guarantee.

export type MileageCourse = {
  id: string;
  name: string;
  /** 정원 */
  capacity?: number;
  /** 현재 신청 인원 */
  applicants?: number;
  /** 지난 학기 최저 성공 마일리지(알고 있으면) */
  pastCutoff?: number;
  /** 1–5 */
  importance: number;
  required: boolean;
  /** true when another course or section could replace this one */
  hasAlternative: boolean;
};
export type CutoffBasis = "지난 커트라인" | "정원 대비 신청" | "정보 없음";
export type MileageAdvice = {
  id: string;
  name: string;
  bid: number;
  chance: number;
  risk: "안정" | "보통" | "위험";
  cutoff: number;
  basis: CutoffBasis;
};
export type MileagePlan = {
  total: number;
  cap: number;
  spent: number;
  advice: MileageAdvice[];
};

/** 2026 Yonsei undergraduate defaults: 72 points, at most 36 on one course. */
export const DEFAULT_TOTAL = 72;
export const DEFAULT_CAP = 36;

export function estimateCutoff(
  c: MileageCourse,
  cap: number,
): { cutoff: number; basis: CutoffBasis } {
  if (c.pastCutoff !== undefined && c.pastCutoff >= 0)
    return { cutoff: Math.min(cap, c.pastCutoff), basis: "지난 커트라인" };
  if (c.capacity && c.capacity > 0 && c.applicants !== undefined) {
    const ratio = c.applicants / c.capacity;
    const share = Math.max(0.08, Math.min(0.82, (ratio - 0.65) / 2.2));
    return {
      cutoff: Math.round(cap * share * 10) / 10,
      basis: "정원 대비 신청",
    };
  }
  return { cutoff: Math.round(cap * 0.35 * 10) / 10, basis: "정보 없음" };
}

export function chance(bid: number, cutoff: number, cap: number) {
  const scale = Math.max(1.5, cap * 0.08);
  const x = Math.max(-60, Math.min(60, -(bid - cutoff) / scale));
  return 1 / (1 + Math.exp(x));
}

const value = (c: MileageCourse) =>
  c.importance + (c.required ? 3 : 0) + (c.hasAlternative ? 0 : 1);

export function planMileage(
  courses: MileageCourse[],
  total = DEFAULT_TOTAL,
  cap = DEFAULT_CAP,
): MileagePlan {
  total = Math.max(0, Math.min(500, Math.floor(total)));
  cap = Math.max(0, Math.min(total, Math.floor(cap)));
  const est = courses.map((c) => estimateCutoff(c, cap));
  // states[spent] = best [score, bids] using exactly `spent` points.
  let states: ([number, number[]] | null)[] = Array(total + 1).fill(null);
  states[0] = [0, []];
  courses.forEach((c, i) => {
    const next: typeof states = Array(total + 1).fill(null);
    const v = value(c);
    states.forEach((s, spent) => {
      if (!s) return;
      for (let bid = 0; bid <= Math.min(cap, total - spent); bid++) {
        const score = s[0] + v * chance(bid, est[i].cutoff, cap) - bid * 0.002;
        const slot = next[spent + bid];
        if (!slot || score > slot[0])
          next[spent + bid] = [score, [...s[1], bid]];
      }
    });
    states = next;
  });
  let best = 0;
  states.forEach((s, spent) => {
    if (s && (!states[best] || s[0] > states[best]![0])) best = spent;
  });
  const bids = states[best]?.[1] ?? [];
  const advice = courses.map((c, i): MileageAdvice => {
    const p = chance(bids[i] ?? 0, est[i].cutoff, cap);
    return {
      id: c.id,
      name: c.name,
      bid: bids[i] ?? 0,
      chance: p,
      risk: p >= 0.8 ? "안정" : p >= 0.5 ? "보통" : "위험",
      cutoff: est[i].cutoff,
      basis: est[i].basis,
    };
  });
  return { total, cap, spent: best, advice };
}
