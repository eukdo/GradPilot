// Shared by the browser (lib/reviews.ts) and the server planner: no "use client".

/** Per-course totals from course_review_summaries(). */
export type ReviewSummary = {
  reviews: number;
  rating: number;
  easy: number;
  great: number;
};
export type Badge = "꿀강" | "명강";

/** Fewer reviews than this show no average and no badge. */
export const minReviews = 3;
export const reviewCode = /^[A-Z]{2,5}\d{4}$/;

/**
 * 꿀강: at least half of the reviewers tagged it easy to do well.
 * 명강: at least half tagged it well taught and the average is 4.0 or more.
 */
export function badgesFor(s: ReviewSummary | undefined): Badge[] {
  if (!s || s.reviews < minReviews) return [];
  const out: Badge[] = [];
  if (s.easy * 2 >= s.reviews) out.push("꿀강");
  if (s.great * 2 >= s.reviews && s.rating >= 4) out.push("명강");
  return out;
}

export type ReviewPreference = "none" | "easy" | "great" | "both";

/**
 * Ranking bonus for AI 수강 설계, on the planner's score scale (a matching
 * interest is worth up to ~32). Only courses with enough reviews count, and
 * the bonus never makes an ineligible course eligible.
 */
export function reviewBonus(
  s: ReviewSummary | undefined,
  want: ReviewPreference | undefined,
) {
  if (!want || want === "none" || !s || s.reviews < minReviews) return 0;
  const badges = badgesFor(s);
  // Shrink small samples toward zero so 3 reviews weigh less than 30.
  const trust = s.reviews / (s.reviews + 3);
  let bonus = 0;
  if (want === "easy" || want === "both")
    bonus +=
      (30 * (s.easy / s.reviews) + (badges.includes("꿀강") ? 12 : 0)) * trust;
  if (want === "great" || want === "both")
    bonus +=
      (24 * (s.great / s.reviews) +
        8 * (s.rating - 3) +
        (badges.includes("명강") ? 12 : 0)) *
      trust;
  return bonus;
}
