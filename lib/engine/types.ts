/**
 * Shared types for the Foresight calculation engine.
 *
 * ARCHITECTURAL RULE: everything under lib/engine/ is pure, deterministic,
 * dependency-free TypeScript. The LLM never computes a number; it only
 * extracts parameters (validated in lib/agents/) and narrates EngineOutput.
 */

export type BranchId = "conservative" | "expected" | "optimistic";

export type FilingStatus = "single" | "married_joint";

export type TemplateId =
  | "scorp_election"
  | "hiring"
  | "equipment_purchase"
  | "price_increase"
  | "free_form";

export interface MonthPoint {
  /** 1-based simulation month (1..36). Month 1 is treated as January. */
  month: number;
  /** Projected cash at end of month, including the decision's effects. */
  cashPosition: number;
  /** After-tax net income accrued this month (tax on accrual basis). */
  netIncome: number;
  /** Tax actually paid this month (quarterly estimated-tax schedule). */
  taxPaid: number;
  /** Cumulative cash difference vs. doing nothing, under this branch's assumptions. */
  deltaVsBaseline: number;
}

export interface TimelineEvent {
  month: number;
  branchId: BranchId | "all";
  kind: "break_even" | "tax_payment" | "payback" | "note";
  label: string;
}

export interface BranchSummary {
  endingCash: number;
  totalTaxPaid: number;
  /** Cumulative 36-month cash impact of the decision vs. doing nothing. */
  netBenefit: number;
  /** First month the decision pulls ahead of doing nothing (null = never within horizon). */
  breakEvenMonth: number | null;
  lowestCash: { month: number; amount: number };
}

export interface BranchResult {
  id: BranchId;
  label: string;
  /** Human-readable assumptions that drive this branch (shown in UI + given to narrator). */
  assumptions: string[];
  months: MonthPoint[];
  summary: BranchSummary;
}

export interface HeadlineMetric {
  id: string;
  label: string;
  value: number;
  format: "currency" | "percent" | "months" | "number";
  branchId?: BranchId;
  description?: string;
}

export interface EngineFlag {
  id: string;
  severity: "info" | "warning";
  message: string;
}

export interface EngineOutput {
  templateId: TemplateId;
  taxYear: number;
  horizonMonths: number;
  /** Do-nothing projection charted alongside branches (expected-case assumptions). */
  baseline: { label: string; months: MonthPoint[] };
  branches: BranchResult[];
  events: TimelineEvent[];
  headline: HeadlineMetric[];
  flags: EngineFlag[];
}

/** Per-branch numeric assumption, e.g. revenue lift or churn. */
export interface BranchValues {
  conservative: number;
  expected: number;
  optimistic: number;
}

export const BRANCH_IDS: BranchId[] = ["conservative", "expected", "optimistic"];

export const BRANCH_LABELS: Record<BranchId, string> = {
  conservative: "Conservative",
  expected: "Expected",
  optimistic: "Optimistic",
};
