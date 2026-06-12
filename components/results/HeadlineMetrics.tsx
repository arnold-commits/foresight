import type { HeadlineMetric } from "@/lib/engine/types";
import { formatMetricValue } from "@/lib/format";

export function HeadlineMetrics({ metrics }: { metrics: HeadlineMetric[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.slice(0, 4).map((m) => (
        <div
          key={m.id}
          className="rounded-2xl border border-slate-200 bg-white p-4"
        >
          <p className="text-xs text-slate-500">{m.label}</p>
          <p
            className={`mt-1 text-xl font-semibold tabular-nums ${
              m.format === "currency" && m.value < 0
                ? "text-red-600"
                : "text-slate-900"
            }`}
          >
            {formatMetricValue(m)}
          </p>
          {(m.branchId || m.description) && (
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              {m.description ?? `${m.branchId} case`}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
