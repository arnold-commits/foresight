"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EngineOutput } from "@/lib/engine/types";
import { formatCurrency, monthLabel } from "@/lib/format";

const BRANCH_COLORS: Record<string, string> = {
  conservative: "#94a3b8",
  expected: "#0d9488",
  optimistic: "#f59e0b",
};

interface Row {
  month: number;
  baseline: number;
  conservative: number;
  expected: number;
  optimistic: number;
  [key: string]: number;
}

export function BranchTimeline({ output }: { output: EngineOutput }) {
  const byId = Object.fromEntries(output.branches.map((b) => [b.id, b]));
  const rows: Row[] = output.baseline.months.map((bm, i) => ({
    month: bm.month,
    baseline: bm.cashPosition,
    conservative: byId.conservative.months[i].cashPosition,
    expected: byId.expected.months[i].cashPosition,
    optimistic: byId.optimistic.months[i].cashPosition,
  }));

  const breakEvens = output.events.filter((e) => e.kind === "break_even");
  const notes = output.events.filter((e) => e.kind === "note");
  const taxMonths = new Set(
    output.events.filter((e) => e.kind === "tax_payment").map((e) => e.month)
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Your next 36 months, three ways</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {output.branches.map((b) => (
            <span key={b.id} className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: BRANCH_COLORS[b.id] }}
              />
              {b.label}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="h-0 w-4 border-t-2 border-dashed border-slate-300" />
            {output.baseline.label}
          </span>
        </div>
      </div>

      <div className="mt-4 h-72 sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 12, right: 12, bottom: 0, left: 4 }}>
            <CartesianGrid stroke="#f1f5f9" vertical={false} />
            <XAxis
              dataKey="month"
              tickFormatter={(m: number) => (m % 6 === 1 ? monthLabel(m) : "")}
              tickLine={false}
              axisLine={{ stroke: "#e2e8f0" }}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              interval={0}
            />
            <YAxis
              tickFormatter={(v: number) => formatCurrency(v, true)}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              width={56}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as Row;
                const isTaxMonth = taxMonths.has(row.month);
                return (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                    <p className="font-semibold text-slate-700">
                      {monthLabel(Number(label))}
                      {isTaxMonth && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-normal text-slate-500">
                          estimated tax due
                        </span>
                      )}
                    </p>
                    <div className="mt-2 space-y-1">
                      {(["optimistic", "expected", "conservative"] as const).map(
                        (id) => (
                          <p key={id} className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 capitalize text-slate-500">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ background: BRANCH_COLORS[id] }}
                              />
                              {id}
                            </span>
                            <span className="font-medium tabular-nums">
                              {formatCurrency(row[id])}
                            </span>
                          </p>
                        )
                      )}
                      <p className="flex items-center justify-between gap-6 border-t border-slate-100 pt-1 text-slate-400">
                        <span>{output.baseline.label}</span>
                        <span className="tabular-nums">
                          {formatCurrency(row.baseline)}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              }}
            />

            <Line
              dataKey="baseline"
              stroke="#cbd5e1"
              strokeDasharray="5 4"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              dataKey="conservative"
              stroke={BRANCH_COLORS.conservative}
              strokeWidth={2}
              dot={false}
              animationDuration={1200}
            />
            <Line
              dataKey="optimistic"
              stroke={BRANCH_COLORS.optimistic}
              strokeWidth={2}
              dot={false}
              animationDuration={1200}
            />
            <Line
              dataKey="expected"
              stroke={BRANCH_COLORS.expected}
              strokeWidth={3}
              dot={false}
              animationDuration={1200}
            />

            {notes.map((e, i) => (
              <ReferenceLine
                key={`note-${i}`}
                x={e.month}
                stroke="#94a3b8"
                strokeDasharray="2 3"
                label={{
                  value: e.label,
                  position: "top",
                  fontSize: 10,
                  fill: "#64748b",
                }}
              />
            ))}
            {breakEvens.map((e, i) => {
              const branch = byId[e.branchId as keyof typeof byId];
              if (!branch) return null;
              const point = branch.months[e.month - 1];
              return (
                <ReferenceDot
                  key={`be-${i}`}
                  x={e.month}
                  y={point.cashPosition}
                  r={5}
                  fill={BRANCH_COLORS[e.branchId]}
                  stroke="#fff"
                  strokeWidth={2}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {breakEvens.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          ● Dots mark where a branch breaks even vs. {output.baseline.label.toLowerCase()}.
          Estimated-tax due months show in the tooltip.
        </p>
      )}
    </div>
  );
}
