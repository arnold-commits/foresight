import { formatCurrency } from "@/lib/format";

/**
 * Generic, template-agnostic rendering of a validated parameter set —
 * the "inputs" section of a Decision Brief.
 */
export function ParamsTable({ parameters }: { parameters: Record<string, unknown> }) {
  const entries = Object.entries(parameters).filter(
    ([key]) => key !== "decisionSummary"
  );
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
      {entries.map(([key, value]) => (
        <div key={key} className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1">
          <dt className="text-slate-500">{humanize(key)}</dt>
          <dd className="text-right font-medium text-slate-800">
            {renderValue(key, value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function humanize(key: string): string {
  const withSpaces = key
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .toLowerCase()
    .trim();
  return withSpaces.charAt(0).toUpperCase() + withSpaces.slice(1);
}

const MONEY_HINTS = ["cost", "cash", "price", "pay", "income", "profit", "salary", "amount", "benefit", "lift"];
const PCT_HINTS = ["pct"];

function isBranchValues(v: unknown): v is Record<string, number> {
  return (
    typeof v === "object" &&
    v !== null &&
    "conservative" in v &&
    "expected" in v &&
    "optimistic" in v
  );
}

function renderValue(key: string, value: unknown): string {
  const lower = key.toLowerCase();
  const pct = PCT_HINTS.some((h) => lower.includes(h));
  const money = !pct && MONEY_HINTS.some((h) => lower.includes(h));

  const one = (v: unknown): string => {
    if (typeof v === "number") {
      if (pct) return `${v}%`;
      if (money) return formatCurrency(v);
      return String(v);
    }
    if (typeof v === "string") return v.replace(/_/g, " ");
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (v === null || v === undefined) return "—";
    return "";
  };

  if (isBranchValues(value)) {
    return `${one(value.conservative)} / ${one(value.expected)} / ${one(value.optimistic)}`;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "None";
    return value
      .map((item) =>
        typeof item === "object" && item !== null && "label" in item
          ? `${(item as { label: string }).label}${
              "amount" in item
                ? ` (${formatCurrency((item as { amount: number }).amount)})`
                : "monthlyAmount" in item
                  ? ` (${formatCurrency((item as { monthlyAmount: number }).monthlyAmount)}/mo)`
                  : ""
            }`
          : String(item)
      )
      .join("; ");
  }
  if (typeof value === "object" && value !== null) {
    // branchAdjustments and similar nested objects
    return Object.entries(value)
      .map(([k, v]) =>
        typeof v === "object" && v !== null
          ? `${k}: ${Object.values(v as Record<string, number>).join("×/")}×`
          : `${k}: ${one(v)}`
      )
      .join(" · ");
  }
  return one(value);
}
