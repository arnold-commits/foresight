import { describe, expect, it } from "vitest";
import { runEngine } from "./index";
import type {
  EquipmentPurchaseParams,
  FreeFormParams,
  HiringDecisionParams,
  PriceIncreaseParams,
  SCorpElectionParams,
} from "./index";
import type { EngineOutput } from "./types";

function expectWellFormed(out: EngineOutput) {
  expect(out.horizonMonths).toBe(36);
  expect(out.taxYear).toBe(2026);
  expect(out.branches).toHaveLength(3);
  expect(out.branches.map((b) => b.id)).toEqual([
    "conservative",
    "expected",
    "optimistic",
  ]);
  for (const b of out.branches) {
    expect(b.months).toHaveLength(36);
    expect(b.months[0].month).toBe(1);
    expect(b.months[35].month).toBe(36);
    expect(b.assumptions.length).toBeGreaterThan(0);
    for (const p of b.months) {
      expect(Number.isFinite(p.cashPosition)).toBe(true);
      expect(Number.isFinite(p.taxPaid)).toBe(true);
    }
  }
  expect(out.baseline.months).toHaveLength(36);
  expect(out.headline.length).toBeGreaterThanOrEqual(3);
}

const scorpParams: SCorpElectionParams = {
  annualNetProfit: 95_000,
  reasonableSalary: 50_000,
  filingStatus: "single",
  otherHouseholdIncome: 0,
  startingCash: 20_000,
  payrollServiceMonthlyCost: 60,
  complianceAnnualCost: 800,
  setupOneTimeCost: 500,
  profitGrowthPct: { conservative: -10, expected: 3, optimistic: 15 },
};

describe("simulateSCorpElection", () => {
  const out = runEngine("scorp_election", scorpParams);

  it("produces a well-formed output", () => expectWellFormed(out));

  it("is deterministic", () => {
    expect(runEngine("scorp_election", scorpParams)).toEqual(out);
  });

  it("shows positive expected tax savings at 95k/50k", () => {
    const savings = out.headline.find((h) => h.id === "year1_tax_savings")!;
    expect(savings.value).toBeGreaterThan(2_000);
    const benefit = out.branches.find((b) => b.id === "expected")!.summary.netBenefit;
    expect(benefit).toBeGreaterThan(0);
  });

  it("optimistic branch ends with at least the expected branch's benefit", () => {
    const byId = Object.fromEntries(out.branches.map((b) => [b.id, b.summary]));
    expect(byId.optimistic.netBenefit).toBeGreaterThanOrEqual(byId.expected.netBenefit);
  });

  it("flags a salary at/above profit as pointless", () => {
    const bad = runEngine("scorp_election", {
      ...scorpParams,
      reasonableSalary: 95_000,
    });
    expect(bad.flags.some((f) => f.id === "salary_exceeds_profit")).toBe(true);
  });

  it("flags suspiciously low salary ratios", () => {
    const low = runEngine("scorp_election", {
      ...scorpParams,
      reasonableSalary: 20_000,
    });
    expect(low.flags.some((f) => f.id === "salary_ratio_low")).toBe(true);
  });

  it("always discloses that state taxes are not modeled", () => {
    expect(out.flags.some((f) => f.id === "state_taxes_not_modeled")).toBe(true);
  });
});

const hiringParams: HiringDecisionParams = {
  hireType: "contractor",
  monthlyPay: 1_800,
  overheadPct: 5,
  onboardingCost: 1_000,
  rampMonths: 3,
  monthlyRevenueLift: { conservative: 1_200, expected: 2_500, optimistic: 4_000 },
  currentAnnualProfit: 95_000,
  filingStatus: "single",
  otherHouseholdIncome: 0,
  startingCash: 15_000,
};

describe("simulateHiringDecision", () => {
  const out = runEngine("hiring", hiringParams);

  it("produces a well-formed output", () => expectWellFormed(out));

  it("computes contractor fully loaded cost without employer taxes", () => {
    const cost = out.headline.find((h) => h.id === "fully_loaded_cost")!;
    expect(cost.value).toBeCloseTo(1_800 * 1.05, 2);
  });

  it("adds employer FICA + FUTA for employees", () => {
    const emp = runEngine("hiring", { ...hiringParams, hireType: "employee" });
    const cost = emp.headline.find((h) => h.id === "fully_loaded_cost")!;
    // 1,800 + 5% overhead + (21,600 * 7.65% + 7,000 * 0.6%) / 12
    expect(cost.value).toBeCloseTo(1_890 + (21_600 * 0.0765 + 42) / 12, 1);
  });

  it("expected branch eventually pays for itself; conservative does not", () => {
    const byId = Object.fromEntries(out.branches.map((b) => [b.id, b.summary]));
    expect(byId.expected.breakEvenMonth).not.toBeNull();
    expect(byId.expected.netBenefit).toBeGreaterThan(0);
    // 1,200 lift never covers ~1,890 cost
    expect(byId.conservative.netBenefit).toBeLessThan(0);
  });

  it("flags a hire that never breaks even", () => {
    const bad = runEngine("hiring", {
      ...hiringParams,
      monthlyRevenueLift: { conservative: 0, expected: 500, optimistic: 900 },
    });
    expect(bad.flags.some((f) => f.id === "never_breaks_even")).toBe(true);
  });
});

const equipmentParams: EquipmentPurchaseParams = {
  price: 40_000,
  paymentMethod: "cash",
  expensing: "section179",
  usefulLifeYears: 5,
  monthlyBenefit: { conservative: 800, expected: 1_500, optimistic: 2_400 },
  monthlyOperatingCost: 150,
  currentAnnualProfit: 95_000,
  filingStatus: "single",
  otherHouseholdIncome: 0,
  startingCash: 60_000,
};

describe("simulateEquipmentPurchase", () => {
  const out = runEngine("equipment_purchase", equipmentParams);

  it("produces a well-formed output", () => expectWellFormed(out));

  it("cash purchase dents month-1 cash by the full price", () => {
    const expected = out.branches.find((b) => b.id === "expected")!;
    const baselineM1 = out.baseline.months[0].cashPosition;
    expect(expected.months[0].cashPosition).toBeCloseTo(
      baselineM1 - 40_000 + 1_500 - 150,
      0
    );
  });

  it("section 179 produces a year-1 tax benefit", () => {
    const benefit = out.headline.find((h) => h.id === "year1_tax_benefit")!;
    expect(benefit.value).toBeGreaterThan(5_000);
  });

  it("straight-line expensing yields a smaller year-1 tax benefit", () => {
    const sl = runEngine("equipment_purchase", {
      ...equipmentParams,
      expensing: "straight_line",
    });
    const slBenefit = sl.headline.find((h) => h.id === "year1_tax_benefit")!;
    const s179Benefit = out.headline.find((h) => h.id === "year1_tax_benefit")!;
    expect(slBenefit.value).toBeLessThan(s179Benefit.value);
    expect(slBenefit.value).toBeGreaterThan(0);
  });

  it("financing keeps early cash higher than paying cash", () => {
    const fin = runEngine("equipment_purchase", {
      ...equipmentParams,
      paymentMethod: "finance",
      downPaymentPct: 10,
      aprPct: 9,
      termMonths: 48,
    });
    const finM1 = fin.branches.find((b) => b.id === "expected")!.months[0];
    const cashM1 = out.branches.find((b) => b.id === "expected")!.months[0];
    expect(finM1.cashPosition).toBeGreaterThan(cashM1.cashPosition);
  });

  it("amortization: zero-APR financing pays exactly principal", () => {
    const fin = runEngine("equipment_purchase", {
      ...equipmentParams,
      paymentMethod: "finance",
      downPaymentPct: 0,
      aprPct: 0,
      termMonths: 36,
    });
    const payment = fin.headline.find((h) => h.id === "monthly_payment")!;
    expect(payment.value).toBeCloseTo(40_000 / 36, 1);
  });
});

const priceParams: PriceIncreaseParams = {
  currentPrice: 100,
  newPrice: 120,
  monthlyCustomers: 80,
  grossMarginPct: 60,
  churnPct: { conservative: 20, expected: 8, optimistic: 2 },
  monthlyCustomerGrowthPct: 0,
  currentAnnualProfit: 95_000,
  filingStatus: "single",
  otherHouseholdIncome: 0,
  startingCash: 15_000,
};

describe("simulatePriceIncrease", () => {
  const out = runEngine("price_increase", priceParams);

  it("produces a well-formed output", () => expectWellFormed(out));

  it("computes the break-even churn rate from first principles", () => {
    // c* = Δp / (Δp + p·m) = 20 / (20 + 60) = 25%
    const be = out.headline.find((h) => h.id === "breakeven_churn")!;
    expect(be.value).toBeCloseTo(25, 2);
  });

  it("monthly profit delta matches the formula at expected churn", () => {
    // N·Δp − c·N·(Δp + p·m) = 80·20 − .08·80·80 = 1600 − 512 = 1088
    const delta = out.headline.find((h) => h.id === "monthly_profit_delta")!;
    expect(delta.value).toBeCloseTo(1_088, 1);
  });

  it("warns when a branch's churn exceeds break-even", () => {
    const bad = runEngine("price_increase", {
      ...priceParams,
      churnPct: { conservative: 30, expected: 8, optimistic: 2 },
    });
    expect(
      bad.flags.some((f) => f.id === "churn_exceeds_breakeven_conservative")
    ).toBe(true);
    const conservative = bad.branches.find((b) => b.id === "conservative")!;
    expect(conservative.summary.netBenefit).toBeLessThan(0);
  });
});

const freeFormParams: FreeFormParams = {
  decisionSummary: "Launch a paid online course",
  oneTimeCosts: [{ label: "Course production", amount: 6_000, month: 1 }],
  recurringCosts: [
    { label: "Hosting platform", monthlyAmount: 99, startMonth: 1, endMonth: null },
  ],
  revenueDeltas: [
    { label: "Course sales", monthlyAmount: 1_500, startMonth: 2, rampMonths: 4 },
  ],
  branchAdjustments: {
    conservative: { revenueMultiplier: 0.5, costMultiplier: 1.2 },
    expected: { revenueMultiplier: 1, costMultiplier: 1 },
    optimistic: { revenueMultiplier: 1.5, costMultiplier: 1 },
  },
  currentAnnualProfit: 95_000,
  filingStatus: "single",
  otherHouseholdIncome: 0,
  startingCash: 12_000,
};

describe("simulateFreeForm", () => {
  const out = runEngine("free_form", freeFormParams);

  it("produces a well-formed output", () => expectWellFormed(out));

  it("expected case recovers the up-front cost and pays back", () => {
    const expected = out.branches.find((b) => b.id === "expected")!;
    expect(expected.summary.breakEvenMonth).not.toBeNull();
    expect(expected.summary.netBenefit).toBeGreaterThan(0);
  });

  it("applies branch multipliers in the right direction", () => {
    const byId = Object.fromEntries(out.branches.map((b) => [b.id, b.summary]));
    expect(byId.conservative.netBenefit).toBeLessThan(byId.expected.netBenefit);
    expect(byId.expected.netBenefit).toBeLessThan(byId.optimistic.netBenefit);
  });

  it("respects recurring cost end months", () => {
    const ended = runEngine("free_form", {
      ...freeFormParams,
      recurringCosts: [
        { label: "Hosting", monthlyAmount: 99, startMonth: 1, endMonth: 6 },
      ],
    });
    expect(
      ended.branches.find((b) => b.id === "expected")!.summary.netBenefit
    ).toBeGreaterThan(
      out.branches.find((b) => b.id === "expected")!.summary.netBenefit
    );
  });

  it("honors one-time cost month placement", () => {
    const later = runEngine("free_form", {
      ...freeFormParams,
      oneTimeCosts: [{ label: "Course production", amount: 6_000, month: 6 }],
    });
    const m1Later = later.branches.find((b) => b.id === "expected")!.months[0];
    const m1Now = out.branches.find((b) => b.id === "expected")!.months[0];
    expect(m1Later.cashPosition).toBeGreaterThan(m1Now.cashPosition);
  });
});

describe("engine-wide invariants", () => {
  const outputs: EngineOutput[] = [
    runEngine("scorp_election", scorpParams),
    runEngine("hiring", hiringParams),
    runEngine("equipment_purchase", equipmentParams),
    runEngine("price_increase", priceParams),
    runEngine("free_form", freeFormParams),
  ];

  it("every output carries quarterly tax payment events", () => {
    for (const out of outputs) {
      const taxEvents = out.events.filter((e) => e.kind === "tax_payment");
      expect(taxEvents.length).toBeGreaterThanOrEqual(10);
      expect(taxEvents.every((e) => e.month >= 1 && e.month <= 36)).toBe(true);
    }
  });

  it("deltaVsBaseline is zero-consistent: branch cash = counterfactual + delta", () => {
    for (const out of outputs) {
      for (const b of out.branches) {
        // Cross-check the summary against the final month.
        expect(b.summary.netBenefit).toBe(b.months[35].deltaVsBaseline);
        expect(b.summary.endingCash).toBe(b.months[35].cashPosition);
      }
    }
  });
});
