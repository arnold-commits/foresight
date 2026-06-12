/**
 * Template 4: Price Increase.
 * One-time churn shock at the new price, branch-dependent churn rate, and the
 * signature metric: the break-even churn rate — how many customers you could
 * lose and still come out ahead.
 *
 * Profit delta per month (N = customers that month at the old trajectory):
 *   keep (1−c)·N customers, each contributing Δp extra (a price increase on
 *   existing units is pure margin); lose c·N customers, each costing their
 *   old contribution p·m.
 *     delta = N·Δp − c·N·(Δp + p·m)
 *   ⇒ break-even churn c* = Δp / (Δp + p·m)
 */

import { calcSolePropAnnualTax, round2 } from "./tax";
import {
  HORIZON_MONTHS,
  TAX_YEAR,
  annualTotals,
  attachBaselineDelta,
  breakEvenEvents,
  buildMonthlySeries,
  makeBranch,
  pct,
  taxPaymentEvents,
} from "./shared";
import type {
  BranchValues,
  EngineFlag,
  EngineOutput,
  FilingStatus,
} from "./types";
import { BRANCH_IDS } from "./types";

export interface PriceIncreaseParams {
  currentPrice: number;
  newPrice: number;
  /** Paying customers (or units sold) per month today. */
  monthlyCustomers: number;
  /** Contribution margin % on the current price. */
  grossMarginPct: number;
  /** % of customers lost when the increase lands, per branch. */
  churnPct: BranchValues;
  /** Underlying monthly customer growth %, applies with or without the change. */
  monthlyCustomerGrowthPct: number;
  currentAnnualProfit: number;
  filingStatus: FilingStatus;
  otherHouseholdIncome: number;
  startingCash: number;
}

export function simulatePriceIncrease(params: PriceIncreaseParams): EngineOutput {
  const flags: EngineFlag[] = [];
  const deltaP = params.newPrice - params.currentPrice;
  const margin = pct(params.grossMarginPct);
  const oldContribution = params.currentPrice * margin;

  const breakEvenChurn = round2(
    (deltaP / (deltaP + oldContribution)) * 100
  );

  const baselineTax = calcSolePropAnnualTax({
    profit: params.currentAnnualProfit,
    otherIncome: params.otherHouseholdIncome,
    status: params.filingStatus,
  });
  const noChange = buildMonthlySeries({
    startingCash: params.startingCash,
    pretaxCashFlow: () => params.currentAnnualProfit / 12,
    annualTax: [baselineTax.total, baselineTax.total, baselineTax.total],
  });

  const customersAt = (m: number) =>
    params.monthlyCustomers *
    Math.pow(1 + pct(params.monthlyCustomerGrowthPct), m - 1);

  const branches = BRANCH_IDS.map((branchId) => {
    const churn = pct(params.churnPct[branchId]);
    const monthlyDelta = (m: number) => {
      const n = customersAt(m);
      return n * deltaP - churn * n * (deltaP + oldContribution);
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
    const { months, breakEvenMonth } = attachBaselineDelta(series, noChange);
    return makeBranch(
      branchId,
      [
        `${params.churnPct[branchId]}% of customers leave over the increase`,
        `Price moves $${params.currentPrice} → $${params.newPrice}`,
        `${params.grossMarginPct}% contribution margin on the old price`,
      ],
      months,
      breakEvenMonth
    );
  });

  const expected = branches.find((b) => b.id === "expected")!;
  const expectedMonthlyDelta = round2(
    customersAt(1) * deltaP -
      pct(params.churnPct.expected) * customersAt(1) * (deltaP + oldContribution)
  );

  for (const b of branches) {
    if (params.churnPct[b.id] > breakEvenChurn && b.id !== "optimistic") {
      flags.push({
        id: `churn_exceeds_breakeven_${b.id}`,
        severity: "warning",
        message: `${b.label} churn (${params.churnPct[b.id]}%) is above the break-even rate of ${breakEvenChurn}% — that branch loses money.`,
      });
    }
  }
  if (deltaP <= 0) {
    flags.push({
      id: "not_an_increase",
      severity: "warning",
      message: "New price is not above the current price; this models a price cut.",
    });
  }

  return {
    templateId: "price_increase",
    taxYear: TAX_YEAR,
    horizonMonths: HORIZON_MONTHS,
    baseline: { label: "Keep current price", months: noChange },
    branches,
    events: [
      { month: 1, branchId: "all", kind: "note", label: "New price takes effect" },
      ...breakEvenEvents(branches, "increase has paid off"),
      ...taxPaymentEvents(),
    ],
    headline: [
      {
        id: "breakeven_churn",
        label: "Break-even churn rate",
        value: breakEvenChurn,
        format: "percent",
        description: `You can lose up to ${breakEvenChurn}% of customers and still come out ahead`,
      },
      {
        id: "monthly_profit_delta",
        label: "Monthly profit change",
        value: expectedMonthlyDelta,
        format: "currency",
        branchId: "expected",
      },
      {
        id: "annual_profit_delta",
        label: "Year-1 profit change",
        value: round2(expectedMonthlyDelta * 12),
        format: "currency",
        branchId: "expected",
      },
      {
        id: "net_benefit_3yr",
        label: "3-year net benefit (after tax)",
        value: expected.summary.netBenefit,
        format: "currency",
        branchId: "expected",
      },
    ],
    flags,
  };
}
