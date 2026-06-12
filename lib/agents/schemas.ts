/**
 * Zod schemas for every template's parameter set. These are the contract
 * between the intake agent and the engine: the agent's submit_parameters tool
 * output MUST validate against the template's schema before the engine runs.
 * If validation fails, the agent is told why and asks again — it never guesses.
 *
 * Shapes mirror the engine's param interfaces in lib/engine/ exactly.
 */

import { z } from "zod";
import type { TemplateId } from "@/lib/engine/types";

const filingStatus = z
  .enum(["single", "married_joint"])
  .describe("Federal filing status");

const branchValues = (description: string) =>
  z
    .object({
      conservative: z.number(),
      expected: z.number(),
      optimistic: z.number(),
    })
    .describe(description);

const money = (description: string) => z.number().min(0).describe(description);

export const sCorpElectionSchema = z.object({
  annualNetProfit: z
    .number()
    .min(1_000)
    .describe("Current annual Schedule C net profit in dollars"),
  reasonableSalary: z
    .number()
    .min(0)
    .describe("Proposed reasonable W-2 salary under the S-corp"),
  filingStatus,
  otherHouseholdIncome: money(
    "Other household income (spouse W-2, investments); 0 if none"
  ),
  startingCash: money("Current business cash on hand"),
  payrollServiceMonthlyCost: money(
    "Monthly payroll service cost (e.g. Gusto ~$50-80); default 60"
  ),
  complianceAnnualCost: money(
    "Extra annual compliance cost: 1120-S prep, state fees; default 800"
  ),
  setupOneTimeCost: money(
    "One-time formation/election cost; default 500"
  ),
  profitGrowthPct: branchValues(
    "Annual profit growth % per branch, e.g. {conservative: -10, expected: 3, optimistic: 15}"
  ),
});

export const hiringSchema = z.object({
  hireType: z.enum(["employee", "contractor"]),
  monthlyPay: z.number().min(1).describe("Gross monthly pay in dollars"),
  overheadPct: z
    .number()
    .min(0)
    .max(100)
    .describe("Overhead as % of pay: tools, insurance, software; default 10 for employees, 5 for contractors"),
  onboardingCost: money(
    "One-time cost at month 1: recruiting, equipment, training; default 0"
  ),
  rampMonths: z
    .number()
    .int()
    .min(0)
    .max(24)
    .describe("Months for the hire to reach full productivity; default 3"),
  monthlyRevenueLift: branchValues(
    "Steady-state added monthly revenue (or owner-time value freed) attributable to the hire, per branch"
  ),
  currentAnnualProfit: money("Owner's current annual business profit"),
  filingStatus,
  otherHouseholdIncome: money("Other household income; 0 if none"),
  startingCash: money("Current business cash on hand"),
});

export const equipmentPurchaseSchema = z
  .object({
    price: z.number().min(1).describe("Purchase price in dollars"),
    paymentMethod: z.enum(["cash", "finance"]),
    downPaymentPct: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe("Down payment % (finance only); default 10"),
    aprPct: z
      .number()
      .min(0)
      .max(50)
      .optional()
      .describe("Loan APR % (finance only)"),
    termMonths: z
      .number()
      .int()
      .min(1)
      .max(120)
      .optional()
      .describe("Loan term in months (finance only)"),
    expensing: z
      .enum(["section179", "straight_line"])
      .describe("section179 = expense fully in year 1; straight_line = depreciate over useful life"),
    usefulLifeYears: z
      .number()
      .int()
      .min(1)
      .max(20)
      .describe("Useful life in years (used for straight-line); default 5"),
    monthlyBenefit: branchValues(
      "Added monthly profit from the asset (new revenue or cost savings), per branch"
    ),
    monthlyOperatingCost: money(
      "Monthly maintenance/supplies/insurance for the asset; default 0"
    ),
    currentAnnualProfit: money("Owner's current annual business profit"),
    filingStatus,
    otherHouseholdIncome: money("Other household income; 0 if none"),
    startingCash: money("Current business cash on hand"),
  })
  .refine(
    (p) =>
      p.paymentMethod === "cash" ||
      (p.aprPct !== undefined && p.termMonths !== undefined),
    { message: "Financed purchases require aprPct and termMonths" }
  );

export const priceIncreaseSchema = z.object({
  currentPrice: z.number().min(0.01).describe("Current price per customer/unit"),
  newPrice: z.number().min(0.01).describe("Proposed new price"),
  monthlyCustomers: z
    .number()
    .min(1)
    .describe("Paying customers (or units sold) per month today"),
  grossMarginPct: z
    .number()
    .min(1)
    .max(100)
    .describe("Contribution margin % on the current price; default 60 for services"),
  churnPct: branchValues(
    "% of customers expected to leave over the increase, per branch, e.g. {conservative: 20, expected: 8, optimistic: 2}"
  ),
  monthlyCustomerGrowthPct: z
    .number()
    .min(-50)
    .max(100)
    .describe("Underlying monthly customer growth %; default 0"),
  currentAnnualProfit: money("Owner's current annual business profit"),
  filingStatus,
  otherHouseholdIncome: money("Other household income; 0 if none"),
  startingCash: money("Current business cash on hand"),
});

export const freeFormSchema = z.object({
  decisionSummary: z
    .string()
    .min(5)
    .max(200)
    .describe("One-sentence summary of the decision being modeled"),
  oneTimeCosts: z
    .array(
      z.object({
        label: z.string(),
        amount: z.number().min(0),
        month: z.number().int().min(1).max(36).describe("Simulation month it hits (1 = now)"),
      })
    )
    .describe("One-time costs; empty array if none"),
  recurringCosts: z
    .array(
      z.object({
        label: z.string(),
        monthlyAmount: z.number().min(0),
        startMonth: z.number().int().min(1).max(36),
        endMonth: z
          .number()
          .int()
          .min(1)
          .max(36)
          .nullable()
          .describe("null = runs through the whole 36-month horizon"),
      })
    )
    .describe("Recurring monthly costs; empty array if none"),
  revenueDeltas: z
    .array(
      z.object({
        label: z.string(),
        monthlyAmount: z
          .number()
          .describe("Steady-state monthly amount; negative for lost revenue"),
        startMonth: z.number().int().min(1).max(36),
        rampMonths: z
          .number()
          .int()
          .min(0)
          .max(36)
          .describe("Months to ramp linearly from 0 to steady state"),
      })
    )
    .describe("Recurring revenue changes; empty array if none"),
  branchAdjustments: z
    .object({
      conservative: z.object({
        revenueMultiplier: z.number().min(0).max(3),
        costMultiplier: z.number().min(0).max(3),
      }),
      expected: z.object({
        revenueMultiplier: z.number().min(0).max(3),
        costMultiplier: z.number().min(0).max(3),
      }),
      optimistic: z.object({
        revenueMultiplier: z.number().min(0).max(3),
        costMultiplier: z.number().min(0).max(3),
      }),
    })
    .describe(
      "Per-branch multipliers on revenue and costs, e.g. conservative {revenueMultiplier: 0.5, costMultiplier: 1.2}, expected {1, 1}, optimistic {1.4, 1}"
    ),
  currentAnnualProfit: money("Owner's current annual business profit"),
  filingStatus,
  otherHouseholdIncome: money("Other household income; 0 if none"),
  startingCash: money("Current business/personal cash buffer for this decision"),
});

export const TEMPLATE_SCHEMAS: Record<TemplateId, z.ZodTypeAny> = {
  scorp_election: sCorpElectionSchema,
  hiring: hiringSchema,
  equipment_purchase: equipmentPurchaseSchema,
  price_increase: priceIncreaseSchema,
  free_form: freeFormSchema,
};
