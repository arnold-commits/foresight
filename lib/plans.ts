/**
 * Plan & entitlement definitions. The `plan` column on foresight_profiles is
 * the source of truth for which plan a user is on; these constants define what
 * each plan is entitled to. Stripe checkout is stubbed behind
 * NEXT_PUBLIC_STRIPE_ENABLED until payments ship.
 */

export type Plan = "free" | "pro" | "practice";

export interface PlanEntitlements {
  label: string;
  priceMonthlyUsd: number;
  /** null = unlimited */
  simulationLimit: number | null;
  watermarkedBriefs: boolean;
  whiteLabel: boolean;
}

export const PLANS: Record<Plan, PlanEntitlements> = {
  free: {
    label: "Free",
    priceMonthlyUsd: 0,
    simulationLimit: 2,
    watermarkedBriefs: true,
    whiteLabel: false,
  },
  pro: {
    label: "Pro",
    priceMonthlyUsd: 29,
    simulationLimit: null,
    watermarkedBriefs: false,
    whiteLabel: false,
  },
  practice: {
    label: "Practice",
    priceMonthlyUsd: 99,
    simulationLimit: null,
    watermarkedBriefs: false,
    whiteLabel: true,
  },
};

export function canCreateSimulation(plan: Plan, simulationsUsed: number) {
  const limit = PLANS[plan].simulationLimit;
  return limit === null || simulationsUsed < limit;
}

export const STRIPE_ENABLED =
  process.env.NEXT_PUBLIC_STRIPE_ENABLED === "true";
