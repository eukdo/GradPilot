import type { Tier } from "../supabase/functions/_shared/billing";

export type { Tier };
export const features = {
  courses: "free",
  planner: "free",
  audit: "free",
  grades: "free",
  compare: "pro",
  advisor: "pro",
  report: "pro",
  simulation: "free",
  autoPlan: "pro",
} as const;
export type Feature = keyof typeof features;

export const featureNames: Record<Feature, string> = {
  courses: "과목 관리",
  planner: "수강 계획",
  audit: "졸업요건 분석",
  grades: "성적 관리",
  compare: "계획 비교",
  advisor: "학업 상담",
  report: "PDF 리포트",
  simulation: "학점 시뮬레이션",
  autoPlan: "AI 수강 설계",
};

/**
 * Billing is enforced only when NEXT_PUBLIC_BILLING=1. Without it every
 * feature stays open (preview), so local and guest-only builds are unchanged.
 */
export const billingEnabled = process.env.NEXT_PUBLIC_BILLING === "1";

export function canUse(
  feature: Feature,
  tier: Tier = "free",
  enforce = billingEnabled,
) {
  return !enforce || tier === "pro" || features[feature] === "free";
}
