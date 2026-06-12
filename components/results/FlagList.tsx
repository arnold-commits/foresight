import type { EngineFlag } from "@/lib/engine/types";

export function FlagList({ flags }: { flags: EngineFlag[] }) {
  if (flags.length === 0) return null;
  const warnings = flags.filter((f) => f.severity === "warning");
  const infos = flags.filter((f) => f.severity === "info");
  return (
    <div className="space-y-2">
      {warnings.map((f) => (
        <div
          key={f.id}
          className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <span aria-hidden>⚠️</span>
          <p>{f.message}</p>
        </div>
      ))}
      {infos.map((f) => (
        <div
          key={f.id}
          className="flex gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600"
        >
          <span aria-hidden>ℹ️</span>
          <p>{f.message}</p>
        </div>
      ))}
    </div>
  );
}
