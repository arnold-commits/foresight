/**
 * U.S. federal tax constants for TAX YEAR 2026.
 *
 * Annual update procedure: this is intentionally the ONLY file that changes
 * when the IRS publishes new inflation adjustments. Every number cites its
 * source. Verified 2026-06-12.
 */

import type { FilingStatus } from "./types";

export const TAX_YEAR = 2026;

export interface TaxBracket {
  /** Rate applies to taxable income above `over`, up to the next bracket. */
  rate: number;
  over: number;
}

/**
 * 2026 federal income tax brackets.
 * Source: IRS Rev. Proc. 2025-32 (irs.gov/pub/irs-drop/rp-25-32.pdf),
 * reflecting One Big Beautiful Bill Act (OBBBA) permanence of TCJA rates.
 */
export const FEDERAL_BRACKETS: Record<FilingStatus, TaxBracket[]> = {
  single: [
    { rate: 0.1, over: 0 },
    { rate: 0.12, over: 12_400 },
    { rate: 0.22, over: 50_400 },
    { rate: 0.24, over: 105_700 },
    { rate: 0.32, over: 201_775 },
    { rate: 0.35, over: 256_225 },
    { rate: 0.37, over: 640_600 },
  ],
  married_joint: [
    { rate: 0.1, over: 0 },
    { rate: 0.12, over: 24_800 },
    { rate: 0.22, over: 100_800 },
    { rate: 0.24, over: 211_400 },
    { rate: 0.32, over: 403_550 },
    { rate: 0.35, over: 512_450 },
    { rate: 0.37, over: 768_700 },
  ],
};

/** 2026 standard deduction. Source: IRS Rev. Proc. 2025-32 §2.15. */
export const STANDARD_DEDUCTION: Record<FilingStatus, number> = {
  single: 16_100,
  married_joint: 32_200,
};

/**
 * Self-employment tax (IRC §1401/§1402): 12.4% Social Security + 2.9% Medicare
 * on 92.35% of net SE earnings; half of SE tax is deductible (IRC §164(f)).
 * Rates are statutory, not inflation-indexed.
 */
export const SE_TAX = {
  netEarningsFactor: 0.9235,
  socialSecurityRate: 0.124,
  medicareRate: 0.029,
};

/**
 * 2026 Social Security taxable wage base.
 * Source: SSA 2026 COLA fact sheet (announced Oct 2025): $184,500.
 */
export const SS_WAGE_BASE = 184_500;

/** Employee + employer FICA rates (statutory, IRC §3101/§3111). */
export const FICA = {
  socialSecurityRate: 0.062, // each side, up to SS_WAGE_BASE
  medicareRate: 0.0145, // each side, no cap
};

/**
 * FUTA: 6.0% on first $7,000 of wages, net 0.6% after full state credit
 * (IRC §3301/§3302). Wage base is statutory.
 */
export const FUTA = {
  effectiveRate: 0.006,
  wageBase: 7_000,
};

/**
 * Additional Medicare Tax (IRC §3101(b)(2)): 0.9% on earned income above
 * threshold. Thresholds are statutory, NOT inflation-indexed.
 */
export const ADDITIONAL_MEDICARE = {
  rate: 0.009,
  threshold: { single: 200_000, married_joint: 250_000 } as Record<
    FilingStatus,
    number
  >,
};

/**
 * Qualified Business Income deduction (IRC §199A), made permanent by OBBBA.
 * 2026 taxable-income thresholds where the W-2 wage / SSTB limits begin.
 * Source: Rev. Proc. 2025-32: $201,775 single, $403,500 married filing jointly.
 * Above the threshold the engine applies the 50%-of-W-2-wages limit (the
 * 25%+UBIA alternative and the phase-in range are not modeled; flagged).
 */
export const QBI = {
  rate: 0.2,
  threshold: { single: 201_775, married_joint: 403_500 } as Record<
    FilingStatus,
    number
  >,
};

/**
 * Section 179 expensing, raised by OBBBA §70301 and inflation-indexed.
 * Source (2026): deduction limit $2,560,000; phase-out begins at $4,090,000
 * (Rev. Proc. 2025-32).
 */
export const SECTION_179 = {
  limit: 2_560_000,
  phaseOutStart: 4_090_000,
};

/**
 * Months (1-based, month 1 = January of year 1) when quarterly estimated
 * federal taxes are due within a simulation year: Apr 15, Jun 15, Sep 15,
 * and Jan 15 of the following year (IRC §6654(c)).
 */
export const ESTIMATED_TAX_MONTH_OFFSETS = [4, 6, 9, 13];
