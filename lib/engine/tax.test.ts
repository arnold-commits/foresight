import { describe, expect, it } from "vitest";
import {
  calcAdditionalMedicare,
  calcEmployerPayrollTax,
  calcFederalIncomeTax,
  calcFicaPerSide,
  calcQbiDeduction,
  calcSCorpAnnualTax,
  calcSelfEmploymentTax,
  calcSolePropAnnualTax,
  marginalRateOnExtraProfit,
} from "./tax";

describe("calcFederalIncomeTax (2026 brackets, Rev. Proc. 2025-32)", () => {
  it("is zero at or below zero taxable income", () => {
    expect(calcFederalIncomeTax(0, "single")).toBe(0);
    expect(calcFederalIncomeTax(-5000, "single")).toBe(0);
  });

  it("computes tax exactly at the single 12% bracket top", () => {
    // 12,400 * 10% + (50,400 - 12,400) * 12% = 1,240 + 4,560 = 5,800
    expect(calcFederalIncomeTax(50_400, "single")).toBe(5_800);
  });

  it("computes tax inside the single 22% bracket", () => {
    // 5,800 + (80,000 - 50,400) * 22% = 5,800 + 6,512 = 12,312
    expect(calcFederalIncomeTax(80_000, "single")).toBe(12_312);
  });

  it("computes MFJ tax at the 12% bracket top", () => {
    // 24,800 * 10% + (100,800 - 24,800) * 12% = 2,480 + 9,120 = 11,600
    expect(calcFederalIncomeTax(100_800, "married_joint")).toBe(11_600);
  });

  it("applies the 37% bracket above $640,600 single", () => {
    const at = calcFederalIncomeTax(640_600, "single");
    expect(calcFederalIncomeTax(650_600, "single")).toBeCloseTo(at + 10_000 * 0.37, 2);
  });
});

describe("calcSelfEmploymentTax", () => {
  it("matches the canonical $100k example", () => {
    // 100,000 * 0.9235 = 92,350; * 15.3% = 14,129.55
    const se = calcSelfEmploymentTax(100_000);
    expect(se.netEarnings).toBe(92_350);
    expect(se.total).toBeCloseTo(14_129.55, 2);
    expect(se.halfDeduction).toBeCloseTo(7_064.78, 2);
  });

  it("caps the Social Security portion at the $184,500 wage base", () => {
    const se = calcSelfEmploymentTax(300_000);
    expect(se.socialSecurity).toBeCloseTo(184_500 * 0.124, 2);
    // Medicare is uncapped
    expect(se.medicare).toBeCloseTo(300_000 * 0.9235 * 0.029, 2);
  });

  it("is zero for a loss", () => {
    expect(calcSelfEmploymentTax(-10_000).total).toBe(0);
  });
});

describe("FICA / employer payroll tax", () => {
  it("computes one side of FICA at 7.65% under the wage base", () => {
    expect(calcFicaPerSide(50_000)).toBeCloseTo(50_000 * 0.0765, 2);
  });

  it("adds effective FUTA of 0.6% on the first $7,000", () => {
    expect(calcEmployerPayrollTax(50_000)).toBeCloseTo(
      50_000 * 0.0765 + 7_000 * 0.006,
      2
    );
  });
});

describe("calcAdditionalMedicare", () => {
  it("is zero below the threshold", () => {
    expect(calcAdditionalMedicare(150_000, "single")).toBe(0);
  });
  it("applies 0.9% above $200k single", () => {
    expect(calcAdditionalMedicare(250_000, "single")).toBeCloseTo(450, 2);
  });
});

describe("calcQbiDeduction", () => {
  it("gives 20% of QBI below the threshold", () => {
    const r = calcQbiDeduction({
      qbi: 80_000,
      taxableIncomeBeforeQbi: 90_000,
      status: "single",
      w2WagesPaid: 0,
    });
    expect(r.deduction).toBe(16_000);
    expect(r.limited).toBe(false);
  });

  it("caps at 20% of taxable income when lower than 20% of QBI", () => {
    const r = calcQbiDeduction({
      qbi: 80_000,
      taxableIncomeBeforeQbi: 50_000,
      status: "single",
      w2WagesPaid: 0,
    });
    expect(r.deduction).toBe(10_000);
  });

  it("applies the W-2 wage limit above the $201,775 single threshold", () => {
    const noWages = calcQbiDeduction({
      qbi: 250_000,
      taxableIncomeBeforeQbi: 250_000,
      status: "single",
      w2WagesPaid: 0,
    });
    expect(noWages.deduction).toBe(0);
    expect(noWages.limited).toBe(true);

    const withWages = calcQbiDeduction({
      qbi: 200_000,
      taxableIncomeBeforeQbi: 250_000,
      status: "single",
      w2WagesPaid: 60_000,
    });
    expect(withWages.deduction).toBe(30_000); // 50% of wages < 20% of QBI
    expect(withWages.limited).toBe(true);
  });
});

describe("calcSolePropAnnualTax", () => {
  it("computes the $95k sole prop case end-to-end", () => {
    const r = calcSolePropAnnualTax({
      profit: 95_000,
      otherIncome: 0,
      status: "single",
    });
    // SE tax: 95,000 * .9235 * .153 = 13,423.07
    expect(r.seTax).toBeCloseTo(13_423.07, 1);
    // AGI = 95,000 - 6,711.54 = 88,288.46; taxable before QBI = 72,188.46
    // QBI ded = 20% * (95,000 - 6,711.54) = 17,657.69 (within 20% of taxable)
    // wait: 20% of taxable (14,437.69) < 20% of QBI (17,657.69) -> capped
    expect(r.qbiDeduction).toBeCloseTo(14_437.69, 1);
    expect(r.taxableIncome).toBeCloseTo(72_188.46 - 14_437.69, 1);
    // Income tax on 57,750.77: 5,800 + (57,750.77-50,400)*.22 = 7,417.17
    expect(r.incomeTax).toBeCloseTo(7_417.17, 1);
    expect(r.total).toBeCloseTo(13_423.07 + 7_417.17, 1);
  });

  it("totals zero for zero profit and no other income", () => {
    const r = calcSolePropAnnualTax({ profit: 0, otherIncome: 0, status: "single" });
    expect(r.total).toBe(0);
  });
});

describe("calcSCorpAnnualTax", () => {
  it("saves payroll tax vs. sole prop at $95k profit / $50k salary", () => {
    const soleProp = calcSolePropAnnualTax({
      profit: 95_000,
      otherIncome: 0,
      status: "single",
    });
    const sCorp = calcSCorpAnnualTax({
      profit: 95_000,
      salary: 50_000,
      annualAdminCost: 0,
      otherIncome: 0,
      status: "single",
    });
    // Both FICA halves apply only to the 50k salary instead of SE tax on ~95k.
    expect(sCorp.employeeFica + sCorp.employerPayrollTax).toBeLessThan(soleProp.seTax);
    expect(sCorp.total).toBeLessThan(soleProp.total);
    // The savings should be in a plausible range (rough check, not exact):
    const savings = soleProp.total - sCorp.total;
    expect(savings).toBeGreaterThan(2_000);
    expect(savings).toBeLessThan(8_000);
  });

  it("caps salary at profit", () => {
    const r = calcSCorpAnnualTax({
      profit: 40_000,
      salary: 60_000,
      annualAdminCost: 0,
      otherIncome: 0,
      status: "single",
    });
    expect(r.effectiveSalary).toBe(40_000);
    expect(r.k1Income).toBeLessThan(0); // employer FICA pushes K-1 negative
  });

  it("uses owner salary as W-2 wages for the QBI limit", () => {
    const r = calcSCorpAnnualTax({
      profit: 400_000,
      salary: 150_000,
      annualAdminCost: 0,
      otherIncome: 0,
      status: "single",
    });
    // 20% of K-1 (~47.7k) is under 50% of the 150k salary, so no limit binds.
    expect(r.qbiLimited).toBe(false);
    expect(r.qbiDeduction).toBeGreaterThan(0);
  });
});

describe("marginalRateOnExtraProfit", () => {
  it("is between SE-only and combined-top rates for a mid-income owner", () => {
    const rate = marginalRateOnExtraProfit({
      profit: 95_000,
      otherIncome: 0,
      status: "single",
    });
    // SE marginal ~14.1% + income marginal ~22% * (1 - QBI fraction) - interactions
    expect(rate).toBeGreaterThan(0.2);
    expect(rate).toBeLessThan(0.45);
  });
});
