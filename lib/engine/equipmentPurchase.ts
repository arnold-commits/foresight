/**
 * Template 3: Equipment / Asset Purchase.
 * Cash vs. financed purchase with Section 179 expensing or straight-line
 * depreciation. Depreciation is non-cash: it appears in taxable income, not
 * in the cash-flow line.
 */

import { calcSolePropAnnualTax, round2 } from "./tax";
import { SECTION_179 } from "./taxConstants2026";
import {
  HORIZON_MONTHS,
  SIM_YEARS,
  TAX_YEAR,
  annualTotals,
  attachBaselineDelta,
  breakEvenEvents,
  buildMonthlySeries,
  dedupeFlags,
  makeBranch,
  pct,
  taxPaymentEvents,
  yearOfMonth,
} from "./shared";
import type {
  BranchValues,
  EngineFlag,
  EngineOutput,
  FilingStatus,
} from "./types";
import { BRANCH_IDS } from "./types";

export interface EquipmentPurchaseParams {
  price: number;
  paymentMethod: "cash" | "finance";
  /** Finance-only fields. */
  downPaymentPct?: number;
  aprPct?: number;
  termMonths?: number;
  expensing: "section179" | "straight_line";
  usefulLifeYears: number;
  /** Added monthly profit (new revenue or cost savings), per branch. */
  monthlyBenefit: BranchValues;
  /** Maintenance, supplies, insurance for the asset. */
  monthlyOperatingCost: number;
  currentAnnualProfit: number;
  filingStatus: FilingStatus;
  otherHouseholdIncome: number;
  startingCash: number;
}

interface LoanSchedule {
  payment: number;
  interestForYear: number[];
}

function amortize(principal: number, aprPct: number, termMonths: number): LoanSchedule {
  const r = pct(aprPct) / 12;
  const payment =
    r === 0
      ? principal / termMonths
      : (principal * r) / (1 - Math.pow(1 + r, -termMonths));
  const interestForYear = [0, 0, 0];
  let balance = principal;
  for (let m = 1; m <= Math.min(termMonths, HORIZON_MONTHS); m++) {
    const interest = balance * r;
    interestForYear[yearOfMonth(m)] += interest;
    balance -= payment - interest;
  }
  return { payment: round2(payment), interestForYear };
}

export function simulateEquipmentPurchase(
  params: EquipmentPurchaseParams
): EngineOutput {
  const flags: EngineFlag[] = [];
  const financed = params.paymentMethod === "finance";
  const downPayment = financed
    ? params.price * pct(params.downPaymentPct ?? 0)
    : params.price;
  const loan = financed
    ? amortize(
        params.price - downPayment,
        params.aprPct ?? 0,
        params.termMonths ?? 36
      )
    : null;
  const loanPayment = (m: number) =>
    loan && m <= (params.termMonths ?? 36) ? loan.payment : 0;

  // Depreciation deduction per simulation year (non-cash).
  const deductionByYear = (taxableBeforeDeduction: number[]): number[] => {
    if (params.expensing === "section179") {
      // §179 is limited to business taxable income; the excess carries forward.
      const ded = [0, 0, 0];
      let remaining = Math.min(params.price, SECTION_179.limit);
      if (params.price > SECTION_179.limit) {
        flags.push({
          id: "sec179_over_limit",
          severity: "info",
          message: "Purchase price exceeds the 2026 Section 179 limit; the excess would use bonus/MACRS depreciation (not modeled).",
        });
      }
      for (let y = 0; y < SIM_YEARS && remaining > 0; y++) {
        const usable = Math.max(0, Math.min(remaining, taxableBeforeDeduction[y]));
        ded[y] = usable;
        remaining -= usable;
        if (y === 0 && remaining > 0) {
          flags.push({
            id: "sec179_income_limit",
            severity: "info",
            message:
              "Section 179 is capped at business income for the year; the unused portion carries forward to later years in this model.",
          });
        }
      }
      return ded;
    }
    const annual = params.price / params.usefulLifeYears;
    return [0, 1, 2].map((y) => (y < params.usefulLifeYears ? annual : 0));
  };

  const baselineTax = calcSolePropAnnualTax({
    profit: params.currentAnnualProfit,
    otherIncome: params.otherHouseholdIncome,
    status: params.filingStatus,
  });
  const noBuy = buildMonthlySeries({
    startingCash: params.startingCash,
    pretaxCashFlow: () => params.currentAnnualProfit / 12,
    annualTax: [baselineTax.total, baselineTax.total, baselineTax.total],
  });

  const branches = BRANCH_IDS.map((branchId) => {
    const benefit = params.monthlyBenefit[branchId];
    // Operating delta that flows through profit (excludes purchase principal).
    const operatingDelta = (m: number) => benefit - params.monthlyOperatingCost;
    const operatingByYear = annualTotals(operatingDelta);
    const interestByYear = loan ? loan.interestForYear : [0, 0, 0];
    const taxableBeforeDeduction = operatingByYear.map(
      (op, y) => params.currentAnnualProfit + op - interestByYear[y]
    );
    const deductions = deductionByYear(taxableBeforeDeduction);
    const taxByYear = taxableBeforeDeduction.map(
      (t, y) =>
        calcSolePropAnnualTax({
          profit: Math.max(0, t - deductions[y]),
          otherIncome: params.otherHouseholdIncome,
          status: params.filingStatus,
        }).total
    );

    const buySeries = buildMonthlySeries({
      startingCash: params.startingCash,
      pretaxCashFlow: (m) =>
        params.currentAnnualProfit / 12 +
        operatingDelta(m) -
        loanPayment(m) -
        (m === 1 ? downPayment : 0),
      annualTax: taxByYear,
    });

    const { months, breakEvenMonth } = attachBaselineDelta(buySeries, noBuy);
    return makeBranch(
      branchId,
      [
        `Asset adds ${formatUsd(benefit)}/mo in profit`,
        financed
          ? `Financed: ${formatUsd(loan!.payment)}/mo at ${params.aprPct}% APR over ${params.termMonths} months`
          : `Paid in cash up front (${formatUsd(params.price)})`,
        params.expensing === "section179"
          ? "Expensed in year 1 via Section 179"
          : `Depreciated straight-line over ${params.usefulLifeYears} years`,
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
  if (expected.summary.breakEvenMonth === null) {
    flags.push({
      id: "never_breaks_even",
      severity: "warning",
      message: "The purchase does not pay for itself within 36 months in the expected case.",
    });
  }

  // Year-1 expensing tax benefit in the expected case (vs. no deduction at all).
  const expectedOperating = annualTotals(
    (m) => params.monthlyBenefit.expected - params.monthlyOperatingCost
  );
  const expectedInterest = loan ? loan.interestForYear : [0, 0, 0];
  const taxableY1 =
    params.currentAnnualProfit + expectedOperating[0] - expectedInterest[0];
  const dedY1 = deductionByYear(
    expectedOperating.map((op, y) => params.currentAnnualProfit + op - expectedInterest[y])
  )[0];
  const year1TaxBenefit = round2(
    calcSolePropAnnualTax({
      profit: Math.max(0, taxableY1),
      otherIncome: params.otherHouseholdIncome,
      status: params.filingStatus,
    }).total -
      calcSolePropAnnualTax({
        profit: Math.max(0, taxableY1 - dedY1),
        otherIncome: params.otherHouseholdIncome,
        status: params.filingStatus,
      }).total
  );

  return {
    templateId: "equipment_purchase",
    taxYear: TAX_YEAR,
    horizonMonths: HORIZON_MONTHS,
    baseline: { label: "Don't buy", months: noBuy },
    branches,
    events: [
      {
        month: 1,
        branchId: "all",
        kind: "note",
        label: financed ? "Purchase (down payment)" : "Purchase (paid in cash)",
      },
      ...breakEvenEvents(branches, "purchase has paid for itself"),
      ...taxPaymentEvents(),
    ],
    headline: [
      {
        id: "payback_month",
        label: "Pays for itself by month",
        value: expected.summary.breakEvenMonth ?? -1,
        format: "months",
        branchId: "expected",
      },
      {
        id: "year1_tax_benefit",
        label: "Year-1 tax savings from write-off",
        value: year1TaxBenefit,
        format: "currency",
        branchId: "expected",
      },
      {
        id: "monthly_payment",
        label: financed ? "Monthly loan payment" : "Up-front cash",
        value: financed ? loan!.payment : params.price,
        format: "currency",
      },
      {
        id: "net_benefit_3yr",
        label: "3-year net benefit",
        value: expected.summary.netBenefit,
        format: "currency",
        branchId: "expected",
      },
    ],
    flags: dedupeFlags(flags),
  };
}

const formatUsd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
