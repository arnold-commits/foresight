/**
 * Template 5: Free-Form Decision (the showcase).
 * The intake agent maps any decision onto a generic cash-flow event model:
 * one-time costs, recurring costs, ramped recurring revenue deltas, and
 * per-branch revenue/cost multipliers. The engine taxes the incremental
 * profit through the full sole-prop calculation.
 */

import { calcSolePropAnnualTax, round2 } from "./tax";
import {
  HORIZON_MONTHS,
  TAX_YEAR,
  annualTotals,
  attachBaselineDelta,
  breakEvenEvents,
  buildMonthlySeries,
  dedupeFlags,
  makeBranch,
  rampFactor,
  taxPaymentEvents,
} from "./shared";
import type {
  BranchId,
  EngineFlag,
  EngineOutput,
  FilingStatus,
} from "./types";
import { BRANCH_IDS } from "./types";

export interface OneTimeCost {
  label: string;
  amount: number;
  /** 1-based simulation month when it hits. */
  month: number;
}

export interface RecurringCost {
  label: string;
  monthlyAmount: number;
  startMonth: number;
  /** null/undefined = runs through the whole horizon. */
  endMonth?: number | null;
}

export interface RevenueDelta {
  label: string;
  /** Steady-state monthly amount (can be negative for lost revenue). */
  monthlyAmount: number;
  startMonth: number;
  /** Months to ramp linearly from 0 to steady state. */
  rampMonths: number;
}

export interface BranchAdjustment {
  /** Multiplier on all revenue deltas (e.g. 0.6 conservative, 1.3 optimistic). */
  revenueMultiplier: number;
  /** Multiplier on all costs (e.g. 1.2 conservative for overruns). */
  costMultiplier: number;
}

export interface FreeFormParams {
  /** One-sentence summary of the decision, set by the intake agent. */
  decisionSummary: string;
  oneTimeCosts: OneTimeCost[];
  recurringCosts: RecurringCost[];
  revenueDeltas: RevenueDelta[];
  branchAdjustments: Record<BranchId, BranchAdjustment>;
  currentAnnualProfit: number;
  filingStatus: FilingStatus;
  otherHouseholdIncome: number;
  startingCash: number;
}

export function simulateFreeForm(params: FreeFormParams): EngineOutput {
  const flags: EngineFlag[] = [];

  const baselineTax = calcSolePropAnnualTax({
    profit: params.currentAnnualProfit,
    otherIncome: params.otherHouseholdIncome,
    status: params.filingStatus,
  });
  const doNothing = buildMonthlySeries({
    startingCash: params.startingCash,
    pretaxCashFlow: () => params.currentAnnualProfit / 12,
    annualTax: [baselineTax.total, baselineTax.total, baselineTax.total],
  });

  const branches = BRANCH_IDS.map((branchId) => {
    const adj = params.branchAdjustments[branchId];

    const monthlyDelta = (m: number) => {
      let delta = 0;
      for (const r of params.revenueDeltas) {
        delta +=
          r.monthlyAmount *
          rampFactor(m, r.startMonth, r.rampMonths) *
          adj.revenueMultiplier;
      }
      for (const c of params.recurringCosts) {
        const ends = c.endMonth ?? HORIZON_MONTHS;
        if (m >= c.startMonth && m <= ends) {
          delta -= c.monthlyAmount * adj.costMultiplier;
        }
      }
      for (const o of params.oneTimeCosts) {
        if (o.month === m) delta -= o.amount * adj.costMultiplier;
      }
      return delta;
    };

    const deltaByYear = annualTotals(monthlyDelta);
    const taxByYear = deltaByYear.map(
      (d) =>
        calcSolePropAnnualTax({
          profit: Math.max(0, params.currentAnnualProfit + d),
          otherIncome: params.otherHouseholdIncome,
          status: params.filingStatus,
        }).total
    );

    const series = buildMonthlySeries({
      startingCash: params.startingCash,
      pretaxCashFlow: (m) => params.currentAnnualProfit / 12 + monthlyDelta(m),
      annualTax: taxByYear,
    });
    const { months, breakEvenMonth } = attachBaselineDelta(series, doNothing);

    if (params.currentAnnualProfit + deltaByYear[0] < 0) {
      flags.push({
        id: `business_loss_${branchId}`,
        severity: "warning",
        message: `${branchId === "conservative" ? "Conservative" : branchId === "expected" ? "Expected" : "Optimistic"} case: the decision pushes the business to an overall loss in year 1 (loss offsets against other income are simplified here).`,
      });
    }

    return makeBranch(
      branchId,
      [
        `Revenue effects at ${Math.round(adj.revenueMultiplier * 100)}% of plan`,
        `Costs at ${Math.round(adj.costMultiplier * 100)}% of plan`,
        ...params.revenueDeltas
          .slice(0, 2)
          .map((r) => `${r.label}: ${formatUsd(r.monthlyAmount)}/mo after ${r.rampMonths}-mo ramp`),
      ],
      months,
      breakEvenMonth
    );
  });

  const expected = branches.find((b) => b.id === "expected")!;
  const conservative = branches.find((b) => b.id === "conservative")!;

  if (conservative.summary.lowestCash.amount < 0) {
    flags.push({
      id: "cash_goes_negative",
      severity: "warning",
      message: `In the conservative case, cash bottoms at ${formatUsd(
        conservative.summary.lowestCash.amount
      )} in month ${conservative.summary.lowestCash.month}.`,
    });
  }
  if (expected.summary.breakEvenMonth === null && expected.summary.netBenefit < 0) {
    flags.push({
      id: "never_breaks_even",
      severity: "warning",
      message: "The decision does not pay for itself within 36 months in the expected case.",
    });
  }

  const totalOneTime = params.oneTimeCosts.reduce((s, o) => s + o.amount, 0);
  const maxDrawdown = round2(
    Math.min(0, ...expected.months.map((p) => p.deltaVsBaseline))
  );

  // Event markers for the user's own cost items (first two, to avoid clutter).
  const costEvents = params.oneTimeCosts.slice(0, 2).map((o) => ({
    month: Math.min(o.month, HORIZON_MONTHS),
    branchId: "all" as const,
    kind: "note" as const,
    label: o.label,
  }));

  return {
    templateId: "free_form",
    taxYear: TAX_YEAR,
    horizonMonths: HORIZON_MONTHS,
    baseline: { label: "Do nothing", months: doNothing },
    branches,
    events: [...costEvents, ...breakEvenEvents(branches), ...taxPaymentEvents()],
    headline: [
      {
        id: "net_benefit_3yr",
        label: "3-year net impact",
        value: expected.summary.netBenefit,
        format: "currency",
        branchId: "expected",
      },
      {
        id: "payback_month",
        label: "Pays for itself by month",
        value: expected.summary.breakEvenMonth ?? -1,
        format: "months",
        branchId: "expected",
      },
      {
        id: "upfront_commitment",
        label: "Up-front commitment",
        value: round2(totalOneTime),
        format: "currency",
      },
      {
        id: "max_drawdown",
        label: "Deepest cash dip vs. doing nothing",
        value: maxDrawdown,
        format: "currency",
        branchId: "expected",
      },
    ],
    flags: dedupeFlags(flags),
  };
}

const formatUsd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
