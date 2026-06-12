/**
 * Template registry for the agent layer: user-facing metadata + the
 * template-specific portion of the intake agent's system prompt.
 * Adding template #6 = one entry here + one schema + one engine calculator.
 */

import type { TemplateId } from "@/lib/engine/types";

export interface TemplateMeta {
  id: TemplateId;
  label: string;
  tagline: string;
  examplePrompt: string;
  /** Template-specific intake guidance appended to the shared system prompt. */
  intakeGuidance: string;
}

export const TEMPLATES: Record<TemplateId, TemplateMeta> = {
  scorp_election: {
    id: "scorp_election",
    label: "S-Corp Election",
    tagline: "Should I elect S-corp status?",
    examplePrompt:
      "I'm a sole proprietor netting about $95k. Should I elect S-corp status?",
    intakeGuidance: `Required from the user (ask only if not already stated): annual net profit, a reasonable salary for their role (if they have no idea, suggest 45–60% of profit for most service businesses and let them confirm), filing status, and roughly how much other household income there is.
Sensible defaults you may assume without asking (mention them once when you submit): payrollServiceMonthlyCost 60, complianceAnnualCost 800, setupOneTimeCost 500, startingCash 10000 if unknown, profitGrowthPct {conservative: -10, expected: 3, optimistic: 15} unless they describe growth or decline.
Watch for: salary below ~40% of profit (warn that the IRS expects reasonable compensation), profit under ~$50k (savings rarely beat the admin costs — say so honestly).`,
  },
  hiring: {
    id: "hiring",
    label: "Hiring Decision",
    tagline: "Can I afford this hire?",
    examplePrompt: "Can I afford to hire a part-time VA at $1,800/month?",
    intakeGuidance: `Required: employee vs contractor, monthly pay, what revenue (or billable time) the hire should unlock — turn their answer into monthlyRevenueLift branches (conservative ≈ half their estimate, expected = their estimate, optimistic ≈ 1.5×, unless they give their own range), current annual profit, current cash on hand, filing status.
Defaults: overheadPct 10 for employees / 5 for contractors, onboardingCost 0–1000 based on role, rampMonths 3.
If they can't quantify the revenue lift, help them: "If this frees up N hours/week of your time at your billable rate, that's roughly $X/month."`,
  },
  equipment_purchase: {
    id: "equipment_purchase",
    label: "Equipment Purchase",
    tagline: "Should I buy this equipment?",
    examplePrompt:
      "Should I buy a $40k machine for my shop, cash or financed?",
    intakeGuidance: `Required: price, cash vs financed (if financed: APR and term; default 10% down), what extra monthly profit or savings it generates (turn into monthlyBenefit branches: conservative ≈ half, expected = estimate, optimistic ≈ 1.5×), current annual profit, cash on hand, filing status.
Defaults: expensing section179 (mention the 2026 Section 179 limit is far above typical purchases), usefulLifeYears 5, monthlyOperatingCost 0 unless it clearly needs maintenance.
Watch for: cash purchases that consume most of their cash — flag it conversationally.`,
  },
  price_increase: {
    id: "price_increase",
    label: "Price Increase",
    tagline: "What if I raise my prices?",
    examplePrompt:
      "I charge $100/month and have 80 clients. What happens if I go to $120?",
    intakeGuidance: `Required: current price, proposed price, how many paying customers/units per month, rough gross margin (default 60% for services, ask for product businesses), and how many customers they fear losing — turn into churnPct branches (conservative = their fear, expected ≈ half of that, optimistic ≈ near zero, unless they give a range).
Defaults: monthlyCustomerGrowthPct 0.
The headline insight of this model is the break-even churn rate — you can mention that the simulation will show exactly how many customers they could afford to lose.`,
  },
  free_form: {
    id: "free_form",
    label: "Any Decision",
    tagline: "Describe any money decision",
    examplePrompt:
      "I want to launch an online course. It'll take ~$6k to produce and I'd sell it at $200.",
    intakeGuidance: `Your job is to map ANY decision onto a generic cash-flow event model: one-time costs (with the month they hit), recurring costs (start/end months), and recurring revenue changes (with realistic ramp-up months — almost nothing earns from day one). Decompose what they describe into those buckets, confirming amounts as you go. Write a crisp decisionSummary.
Branch adjustments: default conservative {revenueMultiplier: 0.5, costMultiplier: 1.2}, expected {1, 1}, optimistic {1.5, 1}; adjust if they express strong confidence or uncertainty, and say what you assumed.
Also required: current annual profit, cash buffer, filing status. Other household income defaults to 0 unless mentioned.
This is the template where users must feel deeply understood — reflect their situation back in concrete numbers before submitting.`,
  },
};

export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

export function isTemplateId(id: string): id is TemplateId {
  return id in TEMPLATES;
}
