export const features = {
  courses: "free",
  planner: "free",
  audit: "free",
  grades: "free",
  compare: "pro",
  advisor: "pro",
  report: "pro",
  simulation: "pro",
  autoPlan: "pro",
} as const;
export interface BillingProvider {
  entitlement: (userId: string) => Promise<"free" | "pro">;
}
export function canUse(
  feature: keyof typeof features,
  tier: "free" | "pro" = "free",
  preview = true,
) {
  return preview || tier === "pro" || features[feature] === "free";
}
