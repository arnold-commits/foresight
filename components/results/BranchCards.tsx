import type { BranchResult } from "@/lib/engine/types";
import { formatCurrency, monthLabel } from "@/lib/format";

const ACCENTS: Record<string, string> = {
  conservative: "border-t-slate-400",
  expected: "border-t-brand-600",
  optimistic: "border-t-amber-500",
};

export function BranchCards({ branches }: { branches: BranchResult[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {branches.map((b) => (
        <div
          key={b.id}
          className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-4 ${ACCENTS[b.id]}`}
        >
          <p className="font-semibold">{b.label}</p>
          <dl className="mt-3 space-y-1.5 text-sm">
            <Row
              label="36-mo impact"
              value={formatCurrency(b.summary.netBenefit)}
              negative={b.summary.netBenefit < 0}
            />
            <Row label="Ending cash" value={formatCurrency(b.summary.endingCash)} negative={b.summary.endingCash < 0} />
            <Row
              label="Breaks even"
              value={
                b.summary.breakEvenMonth === null
                  ? "Not in 36 mo"
                  : b.summary.breakEvenMonth === 1
                    ? "Immediately"
                    : monthLabel(b.summary.breakEvenMonth)
              }
            />
            <Row
              label="Lowest cash"
              value={formatCurrency(b.summary.lowestCash.amount)}
              negative={b.summary.lowestCash.amount < 0}
            />
          </dl>
          <div className="mt-3 border-t border-slate-100 pt-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Assumes
            </p>
            <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
              {b.assumptions.map((a, i) => (
                <li key={i}>• {a}</li>
              ))}
            </ul>
          </div>
        </div>
      ))}
    </div>
  );
}

function Row({
  label,
  value,
  negative,
}: {
  label: string;
  value: string;
  negative?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`font-medium tabular-nums ${negative ? "text-red-600" : ""}`}>
        {value}
      </dd>
    </div>
  );
}
