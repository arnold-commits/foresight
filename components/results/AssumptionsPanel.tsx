"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/format";

/**
 * Generic editor over a validated parameter set. Edits re-run the engine
 * instantly in the browser (pure TS — no LLM, no server). Complex array
 * parameters (free-form cost/revenue items) are shown read-only in v1.
 */

const ENUM_OPTIONS: Record<string, string[]> = {
  filingStatus: ["single", "married_joint"],
  hireType: ["employee", "contractor"],
  paymentMethod: ["cash", "finance"],
  expensing: ["section179", "straight_line"],
};

function humanize(key: string): string {
  const s = key.replace(/([A-Z])/g, " $1").toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function isBranchValues(v: unknown): v is Record<"conservative" | "expected" | "optimistic", number> {
  return (
    typeof v === "object" && v !== null &&
    "conservative" in v && "expected" in v && "optimistic" in v &&
    typeof (v as Record<string, unknown>).conservative === "number"
  );
}

export function AssumptionsPanel({
  parameters,
  onChange,
  dirty,
  onSave,
  saving,
}: {
  parameters: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  dirty: boolean;
  onSave: () => void;
  saving: boolean;
}) {
  const [open, setOpen] = useState(false);

  const set = (key: string, value: unknown) =>
    onChange({ ...parameters, [key]: value });

  return (
    <div className="no-print rounded-2xl border border-slate-200 bg-white">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-5 py-4 text-left"
      >
        <div>
          <p className="font-semibold">Assumptions</p>
          <p className="text-xs text-slate-400">
            Change anything — the timeline updates instantly, no AI involved
          </p>
        </div>
        <span className="text-slate-400">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-5 py-4">
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {Object.entries(parameters).map(([key, value]) => (
              <Field key={key} k={key} v={value} set={set} />
            ))}
          </div>
          <div className="mt-4 flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
            {dirty && (
              <p className="text-xs text-slate-400">
                Previewing edited assumptions — save to keep them (and refresh
                the narration).
              </p>
            )}
            <button
              onClick={onSave}
              disabled={!dirty || saving}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save & re-narrate"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  k,
  v,
  set,
}: {
  k: string;
  v: unknown;
  set: (key: string, value: unknown) => void;
}) {
  if (k === "decisionSummary") return null;

  if (typeof v === "number") {
    return (
      <label className="block text-sm">
        <span className="text-xs text-slate-500">{humanize(k)}</span>
        <input
          type="number"
          value={v}
          onChange={(e) => set(k, Number(e.target.value))}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-brand-500 focus:outline-none"
        />
      </label>
    );
  }

  if (typeof v === "string" && ENUM_OPTIONS[k]) {
    return (
      <label className="block text-sm">
        <span className="text-xs text-slate-500">{humanize(k)}</span>
        <select
          value={v}
          onChange={(e) => set(k, e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
        >
          {ENUM_OPTIONS[k].map((opt) => (
            <option key={opt} value={opt}>
              {opt.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (isBranchValues(v)) {
    return (
      <div className="text-sm sm:col-span-2">
        <span className="text-xs text-slate-500">
          {humanize(k)} (conservative / expected / optimistic)
        </span>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {(["conservative", "expected", "optimistic"] as const).map((branch) => (
            <input
              key={branch}
              type="number"
              value={v[branch]}
              onChange={(e) =>
                set(k, { ...v, [branch]: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-brand-500 focus:outline-none"
            />
          ))}
        </div>
      </div>
    );
  }

  if (Array.isArray(v)) {
    return (
      <div className="text-sm sm:col-span-2">
        <span className="text-xs text-slate-500">{humanize(k)} (edit via a new chat)</span>
        <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {v.length === 0
            ? "None"
            : v
                .map((item) =>
                  typeof item === "object" && item !== null && "label" in item
                    ? `${(item as { label: string }).label}${
                        "amount" in item
                          ? ` — ${formatCurrency((item as { amount: number }).amount)}`
                          : "monthlyAmount" in item
                            ? ` — ${formatCurrency((item as { monthlyAmount: number }).monthlyAmount)}/mo`
                            : ""
                      }`
                    : String(item)
                )
                .join(" · ")}
        </p>
      </div>
    );
  }

  return null;
}
