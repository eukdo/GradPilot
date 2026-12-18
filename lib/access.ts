/**
 * Features computed on the server (app/api/pro). Everything is free; these
 * only ask for a signed-in account so the server is not open to anyone.
 */
export type Feature = "compare" | "advisor" | "report" | "autoPlan";

export const featureNames: Record<Feature, string> = {
  compare: "계획 비교",
  advisor: "학업 상담",
  report: "PDF 리포트",
  autoPlan: "AI 수강 설계",
};

/**
 * Accounts exist only when Supabase is configured. Without it (local,
 * guest-only builds) the server features stay open to everyone.
 */
export const loginRequired =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export function canUse(signedIn: boolean, enforce = loginRequired) {
  return !enforce || signedIn;
}
