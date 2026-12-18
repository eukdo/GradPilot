import model from "./course-embeddings.json";
import type { ReviewPreference } from "./review-badges";
import {
  addedCost,
  arrange,
  bestArrangements,
  heavy,
  scheduleFor,
  type Arrangement,
  timetablePool,
  type TimetableOptions,
  type Meeting,
} from "./timetable";
import { catalog, reference, areas } from "./catalog";
import {
  activePlan,
  assign,
  nextSemester,
  planned,
  sum,
  warnings,
} from "./academic";
import { preferenceFor } from "./program-model";
import { candidates } from "./program-courses";
import { programFor } from "./programs";
import { programRules } from "./program-rules";
import { normalizeTitle, history, historicSubject } from "./history";
import { evaluate } from "./engine";
import {
  termKey,
  uid,
  type Data,
  type Subject,
  type Plan,
  type Semester,
  type Result,
} from "./types";

export const fields = model.fields;
const vectors: Record<string, number[]> = model.vectors;
const unit = (x: number[]) => {
  const length = Math.hypot(...x) || 1;
  return x.map((v) => v / length);
};
const dot = (x: number[], y: number[]) =>
  x.reduce((a, b, i) => a + b * y[i], 0);
const mean = vectors[catalog[0].code].map(
  (_, i) =>
    catalog.reduce((a, c) => a + vectors[c.code][i], 0) / catalog.length,
);
const feature = (key: string) => unit(vectors[key].map((x, i) => x - mean[i]));
const features = Object.fromEntries(
  Object.keys(vectors).map((k) => [k, feature(k)]),
);

// Fit a regularized linear preference model over centered E5 features locally.
// Grade signals are used only when opted in. They do not predict future grades.
export function fitPreferences(d: Data, interests: string[], adapt: boolean) {
  const samples: { x: number[]; y: number; weight: number }[] = [];
  for (const f of interests)
    if (fields.includes(f)) samples.push({ x: features[f], y: 1, weight: 3 });
  if (adapt) {
    const latest = new Map<string, string>();
    for (const c of [...d.courses].sort((a, b) => termKey(a) - termKey(b))) {
      if (
        c.accepted !== false &&
        Object.hasOwn(features, c.code) &&
        c.grade !== "이수 중"
      )
        latest.set(c.code, c.grade);
    }
    for (const [code, grade] of latest) {
      if (!/^[A-DF]/.test(grade)) continue;
      const y = grade[0] === "A" ? 1 : grade[0] === "B" ? 0.35 : -0.35;
      samples.push({ x: features[code], y, weight: 0.45 });
    }
  }
  // Cold start uses the curriculum's foundational subjects as positive examples.
  if (!samples.length)
    for (const c of catalog.filter((c) => c.category === "전공기초"))
      samples.push({ x: features[c.code], y: 1, weight: 1 });
  const weights = mean.map(() => 0);
  const rate = 0.85 / (0.35 + samples.reduce((n, r) => n + r.weight, 0));
  for (let step = 0; step < 65; step++) {
    const gradient = weights.map((w) => 0.35 * w);
    for (const { x, y, weight } of samples) {
      const residual = (dot(weights, x) - y) * weight;
      for (let i = 0; i < x.length; i++) gradient[i] += residual * x[i];
    }
    for (let i = 0; i < weights.length; i++) weights[i] -= rate * gradient[i];
  }
  const direction = unit(weights);
  return (code: string) =>
    Object.hasOwn(features, code) ? dot(direction, features[code]) : 0;
}
export interface Options {
  start: { year: number; term: string };
  count: number;
  limit: number;
  /** 전공 관심 분야. Also used for 교양 when liberalInterests is absent. */
  interests: string[];
  /** 교양 관심 분야. */
  liberalInterests?: string[];
  /** 꿀강·명강 preference from our own course reviews. */
  reviewPreference?: ReviewPreference;
  useGrades: boolean;
  extend: boolean;
  liberalTarget?: 3 | 6 | 9;
  timetable?: TimetableOptions;
  fillLast?: boolean;
}
export function liberalGoal(limit: number, target?: Options["liberalTarget"]) {
  const cap = 3 * Math.max(0, Math.floor(limit / 3) - 1);
  return Math.min(target ?? (limit >= 15 ? 6 : 3), cap);
}
export const major = (c: Subject) => c.category.startsWith("전공");
// Short RC activities and chapel must not fill a regular general-education slot.
export const liberal = (c: Subject) =>
  ["필수교양", "선택교양", "공통기초"].includes(c.category) &&
  !c.code.startsWith("UCR") &&
  c.code !== "UCI2001";
const breadthAreas = new Set(areas.slice(1, 7));
export const humanities = (c: Subject) =>
  liberal(c) && !!c.area && breadthAreas.has(c.area);
export function creditMix(rows: Subject[]) {
  const majorCredits = sum(rows.filter(major));
  const liberalCredits = sum(rows.filter(liberal));
  return {
    majorCredits,
    liberalCredits,
    other: sum(rows) - majorCredits - liberalCredits,
  };
}

export function firstTerm(d: Data, extend: boolean) {
  const p = activePlan(d);
  const term = nextSemester(d, extend ? p : { ...p, semesters: [] });
  return { year: term.year, term: term.term };
}
export function openRequirements(rows: Result[]) {
  return rows.filter(
    (r) => r.verified && ["이수 중", "미충족"].includes(r.status),
  );
}
