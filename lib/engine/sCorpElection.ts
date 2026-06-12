/**
 * Template 1: S-Corp Election.
 * Compares staying a sole proprietor vs. electing S-corp status with a
 * reasonable W-2 salary. Branches vary the business's profit trajectory;
 * the do-nothing counterfactual for each branch shares that trajectory so
 * deltaVsBaseline isolates the election itself.
 */

import { calcSCorpAnnualTax, calcSolePropAnnualTax, round2 } from "./tax";
import {
  HORIZON_MONTHS,
  SIM_YEARS,
  TAX_YEAR,
  attachBaselineDelta,
  breakEvenEvents,
  buildMonthlySeries,
  makeBranch,
  pct,
  taxPaymentEvents,
  yearOfMonth,
} from "./shared";
import type {
  BranchId,
  BranchValues,
  EngineFlag,
  EngineOutput,
  FilingStatus,
  MonthPoint,
} from "./types";
import { BRANCH_IDS } from "./types";

export interface SCorpElectionParams {
  /** Current annual Schedule C net profit. */
  annualNetProfit: number;
  /** Proposed reasonable W-2 salary under the S-corp. */
  reasonableSalary: number;
  filingStatus: FilingStatus;
  /** Spouse W-2, investment income, etc. (affects brackets). */
  otherHouseholdIncome: number;
  startingCash: number;
  /** Payroll service subscription (e.g. Gusto). */
  payrollServiceMonthlyCost: number;
  /** Extra annual compliance: 1120-S prep, state franchise/registered agent. */
  complianceAnnualCost: number;
  /** One-time formation/election cost at month 1. */
  setupOneTimeCost: number;
  /** Annual profit growth %, per branch (e.g. -10 / 3 / 15). */
  profitGrowthPct: BranchValues;
}

export function simulateSCorpElection(params: SCorpElectionParams): EngineOutput {
  const flags: EngineFlag[] = [];
  const adminAnnual =
    params.payrollServiceMonthlyCost * 12 + params.complianceAnnualCost;

  const profitForYear = (branch: BranchId, y: number) =>
    params.annualNetProfit * Math.pow(1 + pct(params.profitGrowthPct[branch]), y);

  // Per-year tax under each regime, per branch.
  const yearCalcs = (branch: BranchId) =>
    Array.from({ length: SIM_YEARS }, (_, y) => {
      const profit = profitForYear(branch, y);
      const soleProp = calcSolePropAnnualTax({
        profit,
        otherIncome: params.otherHouseholdIncome,
        status: params.filingStatus,
      });
      const sCorp = calcSCorpAnnualTax({
        profit,
        salary: params.reasonableSalary,
        annualAdminCost: adminAnnual,
        otherIncome: params.otherHouseholdIncome,
        status: params.filingStatus,
      });
      return { profit, soleProp, sCorp };
    });

  const expectedCalcs = yearCalcs("expected");

  // Flags from the expected case.
  const salaryRatio = params.reasonableSalary / params.annualNetProfit;
  if (params.reasonableSalary >= params.annualNetProfit) {
    flags.push({
      id: "salary_exceeds_profit",
      severity: "warning",
      message:
        "The proposed salary is at or above current profit — there would be no distributions, so an S-corp saves nothing and adds cost.",
    });
  } else if (salaryRatio < 0.35) {
    flags.push({
      id: "salary_ratio_low",
      severity: "warning",
      message: `The proposed salary is ${Math.round(
        salaryRatio * 100
      )}% of profit. The IRS requires "reasonable compensation"; very low salary ratios are a common audit trigger.`,
    });
  }
  if (expectedCalcs[0].sCorp.k1Income < 0) {
    flags.push({
      id: "negative_k1",
      severity: "warning",
      message:
        "After salary, payroll taxes, and admin costs the business would run at a pass-through loss in year 1.",
    });
  }
  if (expectedCalcs[0].soleProp.qbiLimited || expectedCalcs[0].sCorp.qbiLimited) {
    flags.push({
      id: "qbi_limited",
      severity: "info",
      message:
        "Taxable income is above the §199A threshold, so the QBI deduction was limited by the W-2 wage rule (simplified model — a CPA should confirm).",
    });
  }
  const year1Savings = round2(
    expectedCalcs[0].soleProp.total - expectedCalcs[0].sCorp.total
  );
  const year1NetBenefit = round2(year1Savings - adminAnnual - params.setupOneTimeCost);
  if (year1NetBenefit < 0) {
    flags.push({
      id: "negative_year1_benefit",
      severity: "warning",
      message:
        "In year 1, payroll/compliance costs and setup exceed the expected tax savings.",
    });
  }
  flags.push({
    id: "state_taxes_not_modeled",
    severity: "info",
    message:
      "State income/franchise taxes are not modeled and vary widely (some states tax S-corps directly or don't recognize the election).",
  });

  const branches = BRANCH_IDS.map((branchId) => {
    const calcs = yearCalcs(branchId);

    // Electing: business pays admin + setup; payroll taxes withheld monthly,
    // income tax + additional Medicare paid quarterly.
    const electSeries = buildMonthlySeries({
      startingCash: params.startingCash,
      pretaxCashFlow: (m) => {
        const y = yearOfMonth(m);
        let flow = calcs[y].profit / 12 - adminAnnual / 12;
        if (m === 1) flow -= params.setupOneTimeCost;
        return flow;
      },
      annualTax: calcs.map(
        (c) => c.sCorp.incomeTax + c.sCorp.additionalMedicare
      ),
      monthlyTax: (m) => {
        const c = calcs[yearOfMonth(m)].sCorp;
        return (c.employeeFica + c.employerPayrollTax) / 12;
      },
    });

    // Same-trajectory counterfactual: stay a sole prop.
    const stay = buildMonthlySeries({
      startingCash: params.startingCash,
      pretaxCashFlow: (m) => calcs[yearOfMonth(m)].profit / 12,
      annualTax: calcs.map((c) => c.soleProp.total),
    });

    const { months, breakEvenMonth } = attachBaselineDelta(electSeries, stay);
    const growth = params.profitGrowthPct[branchId];
    return makeBranch(
      branchId,
      [
        `Profit ${growth >= 0 ? "grows" : "declines"} ${Math.abs(growth)}% per year`,
        `Reasonable salary of ${formatUsd(params.reasonableSalary)} holds steady`,
        `Payroll + compliance run ${formatUsd(adminAnnual)}/yr`,
      ],
      months,
      breakEvenMonth
    );
  });

  // Charted baseline: stay sole prop on the expected trajectory.
  const baselineMonths: MonthPoint[] = buildMonthlySeries({
    startingCash: params.startingCash,
    pretaxCashFlow: (m) => expectedCalcs[yearOfMonth(m)].profit / 12,
    annualTax: expectedCalcs.map((c) => c.soleProp.total),
  });

  const threeYearNetBenefit =
    branches.find((b) => b.id === "expected")!.summary.netBenefit;

  return {
    templateId: "scorp_election",
    taxYear: TAX_YEAR,
    horizonMonths: HORIZON_MONTHS,
    baseline: { label: "Stay sole proprietor", months: baselineMonths },
    branches,
    events: [
      { month: 1, branchId: "all", kind: "note", label: "S-corp election + setup" },
      ...breakEvenEvents(branches, "election has paid for itself"),
      ...taxPaymentEvents(),
    ],
    headline: [
      {
        id: "year1_tax_savings",
        label: "Year-1 tax savings",
        value: year1Savings,
        format: "currency",
        branchId: "expected",
        description: "Federal tax under sole prop minus under S-corp, before admin costs",
      },
      {
        id: "year1_net_benefit",
        label: "Year-1 net benefit",
        value: year1NetBenefit,
        format: "currency",
        branchId: "expected",
        description: "Tax savings minus payroll/compliance costs and setup",
      },
      {
        id: "net_benefit_3yr",
        label: "3-year net benefit",
        value: threeYearNetBenefit,
        format: "currency",
        branchId: "expected",
      },
      {
        id: "salary_ratio",
        label: "Salary as % of profit",
        value: round2(salaryRatio * 100),
        format: "percent",
      },
    ],
    flags,
  };
}

const formatUsd = (n: number) =>
  `$${Math.round(n).toLocaleString("en-US")}`;
