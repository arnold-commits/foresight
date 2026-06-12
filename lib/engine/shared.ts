/**
 * Series-building helpers shared by every template calculator.
 */

import { ESTIMATED_TAX_MONTH_OFFSETS, TAX_YEAR } from "./taxConstants2026";
import { round2 } from "./tax";
import type {
  BranchId,
  BranchResult,
  BranchSummary,
  MonthPoint,
  TimelineEvent,
} from "./types";
import { BRANCH_LABELS } from "./types";

export const HORIZON_MONTHS = 36;
export const SIM_YEARS = 3;

export { TAX_YEAR };

/** Simulation year (0-based) a 1-based month belongs to. */
export const yearOfMonth = (month: number) => Math.floor((month - 1) / 12);

/**
 * Quarterly estimated-tax cash schedule. Year y's liability is paid in four
 * installments in months y*12 + {4, 6, 9, 13} (Apr/Jun/Sep/next-Jan).
 * Installments that would land beyond the horizon are settled in the final
 * month so ending cash never hides an accrued liability.
 */
export function buildTaxPaymentSchedule(annualTax: number[]): Map<number, number> {
  const schedule = new Map<number, number>();
  const add = (month: number, amount: number) => {
    if (amount === 0) return;
    const m = Math.min(month, HORIZON_MONTHS);
    schedule.set(m, (schedule.get(m) ?? 0) + amount);
  };
  annualTax.forEach((tax, y) => {
    for (const offset of ESTIMATED_TAX_MONTH_OFFSETS) {
      add(y * 12 + offset, tax / 4);
    }
  });
  return schedule;
}

export interface SeriesInput {
  startingCash: number;
  /** Pre-tax cash inflow for month m (1..36), before any tax payments. */
  pretaxCashFlow: (month: number) => number;
  /** Tax liability for each simulation year, paid via the quarterly schedule. */
  annualTax: number[];
  /** Tax withheld/paid monthly (e.g. payroll taxes under an S-corp). */
  monthlyTax?: (month: number) => number;
}

/** Build a 36-month cash series (deltaVsBaseline filled in later via zip). */
export function buildMonthlySeries(input: SeriesInput): MonthPoint[] {
  const { startingCash, pretaxCashFlow, annualTax, monthlyTax } = input;
  const quarterly = buildTaxPaymentSchedule(annualTax);
  const months: MonthPoint[] = [];
  let cash = startingCash;
  for (let m = 1; m <= HORIZON_MONTHS; m++) {
    const pretax = pretaxCashFlow(m);
    const withheld = monthlyTax ? monthlyTax(m) : 0;
    const estimatedPaid = quarterly.get(m) ?? 0;
    cash += pretax - withheld - estimatedPaid;
    // Accrual view: quarterly-paid liability spread evenly + this month's withholding.
    const accruedTax = annualTax[yearOfMonth(m)] / 12 + withheld;
    months.push({
      month: m,
      cashPosition: round2(cash),
      netIncome: round2(pretax - accruedTax),
      taxPaid: round2(withheld + estimatedPaid),
      deltaVsBaseline: 0,
    });
  }
  return months;
}

/**
 * Fill deltaVsBaseline on a branch series given its same-assumptions
 * do-nothing counterfactual, and find the break-even month: the first month
 * the branch is at or above the counterfactual after having been below it.
 */
export function attachBaselineDelta(
  branch: MonthPoint[],
  counterfactual: MonthPoint[]
): { months: MonthPoint[]; breakEvenMonth: number | null } {
  let wasBehind = false;
  let breakEvenMonth: number | null = null;
  const months = branch.map((point, i) => {
    const delta = round2(point.cashPosition - counterfactual[i].cashPosition);
    if (delta < -0.005) wasBehind = true;
    if (wasBehind && breakEvenMonth === null && delta >= 0) {
      breakEvenMonth = point.month;
    }
    return { ...point, deltaVsBaseline: delta };
  });
  // Never behind at all: the decision pays from the start.
  if (!wasBehind && months.length > 0 && months[0].deltaVsBaseline >= 0) {
    const everAhead = months.some((p) => p.deltaVsBaseline > 0.005);
    breakEvenMonth = everAhead ? 1 : null;
  }
  return { months, breakEvenMonth };
}

export function summarizeBranch(months: MonthPoint[], breakEvenMonth: number | null): BranchSummary {
  let lowest = { month: months[0].month, amount: months[0].cashPosition };
  let totalTaxPaid = 0;
  for (const p of months) {
    totalTaxPaid += p.taxPaid;
    if (p.cashPosition < lowest.amount) {
      lowest = { month: p.month, amount: p.cashPosition };
    }
  }
  const last = months[months.length - 1];
  return {
    endingCash: last.cashPosition,
    totalTaxPaid: round2(totalTaxPaid),
    netBenefit: last.deltaVsBaseline,
    breakEvenMonth,
    lowestCash: lowest,
  };
}

export function makeBranch(
  id: BranchId,
  assumptions: string[],
  months: MonthPoint[],
  breakEvenMonth: number | null
): BranchResult {
  return {
    id,
    label: BRANCH_LABELS[id],
    assumptions,
    months,
    summary: summarizeBranch(months, breakEvenMonth),
  };
}

/** Quarterly estimated-tax markers (rendered as small ticks on the chart). */
export function taxPaymentEvents(): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (let y = 0; y < SIM_YEARS; y++) {
    for (const offset of ESTIMATED_TAX_MONTH_OFFSETS) {
      const m = y * 12 + offset;
      if (m <= HORIZON_MONTHS) {
        events.push({
          month: m,
          branchId: "all",
          kind: "tax_payment",
          label: "Quarterly estimated tax due",
        });
      }
    }
  }
  return events;
}

export function breakEvenEvents(
  branches: BranchResult[],
  label = "Breaks even vs. doing nothing"
): TimelineEvent[] {
  return branches.flatMap((b) =>
    b.summary.breakEvenMonth === null || b.summary.breakEvenMonth === 1
      ? []
      : [
          {
            month: b.summary.breakEvenMonth,
            branchId: b.id,
            kind: "break_even" as const,
            label: `${b.label}: ${label}`,
          },
        ]
  );
}

/** Annual totals helper: sums monthly values per simulation year. */
export function annualTotals(perMonth: (m: number) => number): number[] {
  const totals = [0, 0, 0];
  for (let m = 1; m <= HORIZON_MONTHS; m++) {
    totals[yearOfMonth(m)] += perMonth(m);
  }
  return totals;
}

/** Linear ramp multiplier: 0→1 across `rampMonths`, from `startMonth`. */
export function rampFactor(month: number, startMonth: number, rampMonths: number): number {
  if (month < startMonth) return 0;
  if (rampMonths <= 0) return 1;
  return Math.min(1, (month - startMonth + 1) / rampMonths);
}

export const pct = (p: number) => p / 100;

/** Keep the first flag per id (calculators may emit duplicates across branches). */
export function dedupeFlags<T extends { id: string }>(flags: T[]): T[] {
  const seen = new Set<string>();
  return flags.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
}
