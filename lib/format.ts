import type { HeadlineMetric } from "@/lib/engine/types";

export function formatCurrency(n: number, compact = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    notation: compact ? "compact" : "standard",
  }).format(n);
}

export function formatMetricValue(metric: HeadlineMetric): string {
  switch (metric.format) {
    case "currency":
      return formatCurrency(metric.value);
    case "percent":
      return `${metric.value}%`;
    case "months":
      return metric.value < 0 ? "Beyond 36 mo" : `Month ${metric.value}`;
    default:
      return String(metric.value);
  }
}

/** Simulation month (1-based, month 1 = Jan year 1) → "Y1 Apr" style label. */
export function monthLabel(month: number): string {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const year = Math.floor((month - 1) / 12) + 1;
  return `Y${year} ${names[(month - 1) % 12]}`;
}
