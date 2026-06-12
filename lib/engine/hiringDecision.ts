/**
 * Template 2: Hiring Decision (employee or contractor).
 * Fully loaded cost vs. branch-dependent revenue lift, with the incremental
 * profit (or loss) taxed at the owner's true marginal rate.
 */

import {
  calcEmployerPayrollTax,
  calcSolePropAnnualTax,
  round2,
} from "./tax";
import {
  HORIZON_MONTHS,
  TAX_YEAR,
  annualTotals,
  attachBaselineDelta,
  breakEvenEvents,
  buildMonthlySeries,
  makeBranch,
  pct,
  rampFactor,
  taxPaymentEvents,
} from "./shared";
import type {
  BranchValues,
  EngineFlag,
  EngineOutput,
  FilingStatus,
} from "./types";
import { BRANCH_IDS } from "./types";

export interface HiringDecisionParams {
  hireType: "employee" | "contractor";
  monthlyPay: number;
  /** Overhead as % of pay: tools, insurance, software seats, workers' comp. */
  overheadPct: number;
  /** One-time cost at month 1: recruiting, equipment, training time. */
  onboardingCost: number;
  /** Months for the hire to reach full productivity. */
  rampMonths: number;
  /** Steady-state added monthly revenue attributable to the hire, per branch. */
  monthlyRevenueLift: BranchValues;
  currentAnnualProfit: number;
  filingStatus: FilingStatus;
  otherHouseholdIncome: number;
  startingCash: number;
}

export function simulateHiringDecision(params: HiringDecisionParams): EngineOutput {
  const flags: EngineFlag[] = [];

  const annualPay = params.monthlyPay * 12;
  const employerTaxAnnual =
    params.hireType === "employee" ? calcEmployerPayrollTax(annualPay) : 0;
  const fullyLoadedMonthly = round2(
    params.monthlyPay +
      params.monthlyPay * pct(params.overheadPct) +
      employerTaxAnnual / 12
  );

  const baselineTax = calcSolePropAnnualTax({
    profit: params.currentAnnualProfit,
    otherIncome: params.otherHouseholdIncome,
    status: params.filingStatus,
  });

  // Do-nothing counterfactual is branch-independent: current profit continues.
  const noHire = buildMonthlySeries({
    startingCash: params.startingCash,
    pretaxCashFlow: () => params.currentAnnualProfit / 12,
    annualTax: [baselineTax.total, baselineTax.total, baselineTax.total],
  });

  const branches = BRANCH_IDS.map((branchId) => {
    const lift = params.monthlyRevenueLift[branchId];
    const monthlyDelta = (m: number) =>
      lift * rampFactor(m, 1, params.rampMonths) -
      fullyLoadedMonthly -
      (m === 1 ? params.onboardingCost : 0);

    // Tax each year on actual profit including the hire's net impact.
    const deltaByYear = annualTotals(monthlyDelta);
    const hireTaxByYear = deltaByYear.map(
      (d) =>
        calcSolePropAnnualTax({
          profit: Math.max(0, params.currentAnnualProfit + d),
          otherIncome: params.otherHouseholdIncome,
          status: params.filingStatus,
        }).total
    );

    const hireSeries = buildMonthlySeries({
      startingCash: params.startingCash,
      pretaxCashFlow: (m) => params.currentAnnualProfit / 12 + monthlyDelta(m),
      annualTax: hireTaxByYear,
    });

    const { months, breakEvenMonth } = attachBaselineDelta(hireSeries, noHire);
    return makeBranch(
      branchId,
      [
        `Hire adds ${formatUsd(lift)}/mo in revenue once ramped`,
        `${params.rampMonths}-month ramp to full productivity`,
        `Fully loaded cost ${formatUsd(fullyLoadedMonthly)}/mo`,
      ],
      months,
      breakEvenMonth
    );
  });

  const expected = branches.find((b) => b.id === "expected")!;
  const conservative = branches.find((b) => b.id === "conservative")!;

  if (conservative.summary.lowestCash.amount < 0) {
    flags.push({
      id: "runway_risk",
      severity: "warning",
      message: `In the conservative case, cash goes negative (bottoming at ${formatUsd(
        conservative.summary.lowestCash.amount
      )} in month ${conservative.summary.lowestCash.month}).`,
    });
  }
  if (expected.summary.breakEvenMonth === null) {
    flags.push({
      id: "never_breaks_even",
      severity: "warning",
      message:
        "Even in the expected case, the hire does not pay for itself within 36 months.",
    });
  }
  if (params.hireType === "contractor") {
    flags.push({
      id: "contractor_classification",
      severity: "info",
      message:
        "Contractor costs assume a valid 1099 relationship. Misclassification (worker functions as an employee) carries back-tax risk.",
    });
  } else {
    flags.push({
      id: "employer_obligations",
      severity: "info",
      message:
        "Employee costs include employer FICA and federal unemployment, but not state unemployment insurance or mandated benefits, which vary by state.",
    });
  }

  const maxDrawdown = round2(
    Math.min(...expected.months.map((p) => p.deltaVsBaseline))
  );

  return {
    templateId: "hiring",
    taxYear: TAX_YEAR,
    horizonMonths: HORIZON_MONTHS,
    baseline: { label: "Don't hire", months: noHire },
    branches,
    events: [
      { month: 1, branchId: "all", kind: "note", label: "Hire starts (onboarding cost)" },
      ...breakEvenEvents(branches, "hire has paid for itself"),
      ...taxPaymentEvents(),
    ],
    headline: [
      {
        id: "fully_loaded_cost",
        label: "Fully loaded monthly cost",
        value: fullyLoadedMonthly,
        format: "currency",
        description:
          params.hireType === "employee"
            ? "Wages + employer payroll taxes + overhead"
            : "Contractor pay + overhead",
      },
      {
        id: "payback_month",
        label: "Pays for itself by month",
        value: expected.summary.breakEvenMonth ?? -1,
        format: "months",
        branchId: "expected",
      },
      {
        id: "max_drawdown",
        label: "Deepest cash dip vs. not hiring",
        value: maxDrawdown,
        format: "currency",
        branchId: "expected",
      },
      {
        id: "net_benefit_3yr",
        label: "3-year net benefit",
        value: expected.summary.netBenefit,
        format: "currency",
        branchId: "expected",
      },
    ],
    flags,
  };
}

const formatUsd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
