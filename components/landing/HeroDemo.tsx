"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { runEngine } from "@/lib/engine";
import type { SCorpElectionParams } from "@/lib/engine";
import { BranchTimeline } from "@/components/timeline/BranchTimeline";
import { formatMetricValue } from "@/lib/format";

/**
 * The wow moment: a real simulation — the deterministic engine running in
 * your browser right now — drawing itself, no signup, no LLM.
 */
const DEMO_PARAMS: SCorpElectionParams = {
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

export function HeroDemo() {
  const [output, setOutput] = useState<ReturnType<typeof runEngine> | null>(null);

  useEffect(() => {
    // Small delay so the chart's draw animation happens in view.
    const t = setTimeout(
      () => setOutput(runEngine("scorp_election", DEMO_PARAMS)),
      400
    );
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xl shadow-slate-200/60 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm">
            💬
          </div>
          <p className="rounded-2xl rounded-tl-md bg-slate-100 px-4 py-2.5 text-sm text-slate-700">
            &ldquo;I&apos;m a sole proprietor netting about $95k. Should I
            elect S-corp status?&rdquo;
          </p>
        </div>

        <div className="mt-4">
          {output ? (
            <>
              <BranchTimeline output={output} />
              <div className="mt-3 grid grid-cols-3 gap-2">
                {output.headline.slice(0, 3).map((m) => (
                  <div key={m.id} className="rounded-xl bg-slate-50 p-3 text-center">
                    <p className="text-[11px] text-slate-500">{m.label}</p>
                    <p className="text-sm font-semibold tabular-nums sm:text-base">
                      {formatMetricValue(m)}
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex h-72 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 sm:h-80">
              <p className="animate-pulse text-sm text-slate-400">
                Running 36-month scenarios…
              </p>
            </div>
          )}
        </div>

        <p className="mt-3 text-center text-xs text-slate-400">
          Live simulation, computed in your browser just now — 2026 federal tax
          rules, deterministic math, zero AI-generated numbers.{" "}
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            Model your own decision →
          </Link>
        </p>
      </div>
    </div>
  );
}
