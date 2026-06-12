/**
 * Federal tax math shared by every template calculator.
 * Pure functions, 2026 tax year (constants in taxConstants2026.ts).
 */

import {
  ADDITIONAL_MEDICARE,
  FEDERAL_BRACKETS,
  FICA,
  FUTA,
  QBI,
  SE_TAX,
  SS_WAGE_BASE,
  STANDARD_DEDUCTION,
} from "./taxConstants2026";
import type { FilingStatus } from "./types";

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Progressive federal income tax on taxable income (after deductions). */
export function calcFederalIncomeTax(
  taxableIncome: number,
  status: FilingStatus
): number {
  if (taxableIncome <= 0) return 0;
  const brackets = FEDERAL_BRACKETS[status];
  let tax = 0;
  for (let i = 0; i < brackets.length; i++) {
    const { rate, over } = brackets[i];
    const cap = i + 1 < brackets.length ? brackets[i + 1].over : Infinity;
    if (taxableIncome <= over) break;
    tax += (Math.min(taxableIncome, cap) - over) * rate;
  }
  return round2(tax);
}

export interface SeTaxResult {
  total: number;
  socialSecurity: number;
  medicare: number;
  /** Above-the-line deduction: half of SE tax. */
  halfDeduction: number;
  netEarnings: number;
}

/** Self-employment tax on Schedule C net profit. */
export function calcSelfEmploymentTax(netProfit: number): SeTaxResult {
  if (netProfit <= 0) {
    return { total: 0, socialSecurity: 0, medicare: 0, halfDeduction: 0, netEarnings: 0 };
  }
  const netEarnings = netProfit * SE_TAX.netEarningsFactor;
  const socialSecurity =
    Math.min(netEarnings, SS_WAGE_BASE) * SE_TAX.socialSecurityRate;
  const medicare = netEarnings * SE_TAX.medicareRate;
  const total = socialSecurity + medicare;
  return {
    total: round2(total),
    socialSecurity: round2(socialSecurity),
    medicare: round2(medicare),
    halfDeduction: round2(total / 2),
    netEarnings: round2(netEarnings),
  };
}

/** Both halves of FICA on W-2 wages (per side). */
export function calcFicaPerSide(annualWages: number): number {
  const ss = Math.min(annualWages, SS_WAGE_BASE) * FICA.socialSecurityRate;
  const medicare = annualWages * FICA.medicareRate;
  return round2(ss + medicare);
}

/** Employer payroll taxes on W-2 wages: employer FICA + effective FUTA. */
export function calcEmployerPayrollTax(annualWages: number): number {
  const futa = Math.min(annualWages, FUTA.wageBase) * FUTA.effectiveRate;
  return round2(calcFicaPerSide(annualWages) + futa);
}

/** Additional Medicare Tax (0.9%) on earned income above the threshold. */
export function calcAdditionalMedicare(
  earnedIncome: number,
  status: FilingStatus
): number {
  const excess = Math.max(0, earnedIncome - ADDITIONAL_MEDICARE.threshold[status]);
  return round2(excess * ADDITIONAL_MEDICARE.rate);
}

export interface QbiResult {
  deduction: number;
  /** True when the taxpayer is over the §199A threshold and the W-2 wage limit applied. */
  limited: boolean;
}

/**
 * §199A QBI deduction. Below the taxable-income threshold: 20% of QBI capped
 * at 20% of ordinary taxable income. Above it: additionally capped at 50% of
 * W-2 wages paid by the business (simplification — the 25%+UBIA alternative
 * and the phase-in band are not modeled).
 */
export function calcQbiDeduction(args: {
  qbi: number;
  taxableIncomeBeforeQbi: number;
  status: FilingStatus;
  w2WagesPaid: number;
}): QbiResult {
  const { qbi, taxableIncomeBeforeQbi, status, w2WagesPaid } = args;
  if (qbi <= 0 || taxableIncomeBeforeQbi <= 0) return { deduction: 0, limited: false };
  let deduction = Math.min(QBI.rate * qbi, QBI.rate * taxableIncomeBeforeQbi);
  let limited = false;
  if (taxableIncomeBeforeQbi > QBI.threshold[status]) {
    const wageLimit = 0.5 * w2WagesPaid;
    if (wageLimit < deduction) {
      deduction = wageLimit;
      limited = true;
    }
  }
  return { deduction: round2(deduction), limited };
}

export interface SolePropTaxResult {
  total: number;
  incomeTax: number;
  seTax: number;
  additionalMedicare: number;
  qbiDeduction: number;
  qbiLimited: boolean;
  taxableIncome: number;
}

/**
 * Total federal tax for a sole proprietor (or single-member LLC) with
 * Schedule C profit plus other household income (treated as unearned for the
 * Additional Medicare Tax). Standard deduction assumed.
 */
export function calcSolePropAnnualTax(args: {
  profit: number;
  otherIncome: number;
  status: FilingStatus;
}): SolePropTaxResult {
  const { profit, otherIncome, status } = args;
  const se = calcSelfEmploymentTax(profit);
  const agi = profit - se.halfDeduction + otherIncome;
  const taxableBeforeQbi = Math.max(0, agi - STANDARD_DEDUCTION[status]);
  const qbi = calcQbiDeduction({
    qbi: Math.max(0, profit - se.halfDeduction),
    taxableIncomeBeforeQbi: taxableBeforeQbi,
    status,
    w2WagesPaid: 0, // sole prop owner pays no W-2 wages to self
  });
  const taxableIncome = Math.max(0, taxableBeforeQbi - qbi.deduction);
  const incomeTax = calcFederalIncomeTax(taxableIncome, status);
  const additionalMedicare = calcAdditionalMedicare(se.netEarnings, status);
  return {
    total: round2(incomeTax + se.total + additionalMedicare),
    incomeTax,
    seTax: se.total,
    additionalMedicare,
    qbiDeduction: qbi.deduction,
    qbiLimited: qbi.limited,
    taxableIncome: round2(taxableIncome),
  };
}

export interface SCorpTaxResult {
  /** Total federal burden: income tax + both FICA halves + FUTA + addl Medicare. */
  total: number;
  incomeTax: number;
  employeeFica: number;
  employerPayrollTax: number;
  additionalMedicare: number;
  k1Income: number;
  qbiDeduction: number;
  qbiLimited: boolean;
  effectiveSalary: number;
}

/**
 * Total federal tax burden for an S-corp owner-employee: W-2 salary +
 * pass-through K-1 income. `annualAdminCost` (payroll service, 1120-S prep)
 * is deducted from K-1 here so callers treat it purely as a cash cost.
 */
export function calcSCorpAnnualTax(args: {
  profit: number;
  salary: number;
  annualAdminCost: number;
  otherIncome: number;
  status: FilingStatus;
}): SCorpTaxResult {
  const { profit, annualAdminCost, otherIncome, status } = args;
  // Salary cannot exceed what the business earns before payroll.
  const effectiveSalary = Math.max(0, Math.min(args.salary, profit));
  const employerPayrollTax = calcEmployerPayrollTax(effectiveSalary);
  const k1Income = profit - effectiveSalary - employerPayrollTax - annualAdminCost;
  const employeeFica = calcFicaPerSide(effectiveSalary);
  const agi = effectiveSalary + k1Income + otherIncome;
  const taxableBeforeQbi = Math.max(0, agi - STANDARD_DEDUCTION[status]);
  const qbi = calcQbiDeduction({
    qbi: k1Income,
    taxableIncomeBeforeQbi: taxableBeforeQbi,
    status,
    w2WagesPaid: effectiveSalary, // owner salary counts as W-2 wages for §199A
  });
  const taxableIncome = Math.max(0, taxableBeforeQbi - qbi.deduction);
  const incomeTax = calcFederalIncomeTax(taxableIncome, status);
  const additionalMedicare = calcAdditionalMedicare(effectiveSalary, status);
  return {
    total: round2(incomeTax + employeeFica + employerPayrollTax + additionalMedicare),
    incomeTax,
    employeeFica,
    employerPayrollTax,
    additionalMedicare,
    k1Income: round2(k1Income),
    qbiDeduction: qbi.deduction,
    qbiLimited: qbi.limited,
    effectiveSalary,
  };
}

/**
 * Effective combined marginal rate (income + SE tax, net of QBI) on an extra
 * dollar of sole-prop profit, computed numerically from the full calculation
 * so it inherits every interaction. Used by templates that model incremental
 * profit on top of an existing business.
 */
export function marginalRateOnExtraProfit(args: {
  profit: number;
  otherIncome: number;
  status: FilingStatus;
}): number {
  const delta = 1_000;
  const base = calcSolePropAnnualTax(args).total;
  const bumped = calcSolePropAnnualTax({ ...args, profit: args.profit + delta }).total;
  return Math.max(0, (bumped - base) / delta);
}
