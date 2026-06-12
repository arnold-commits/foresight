"use client";

import { useState } from "react";
import { STRIPE_ENABLED, type Plan } from "@/lib/plans";

/**
 * Stripe checkout is stubbed behind NEXT_PUBLIC_STRIPE_ENABLED until payments
 * ship. The entitlement plumbing (plan column, credit checks) is already live.
 */
export function UpgradeButton({
  plan,
  currentPlan,
}: {
  plan: Plan;
  currentPlan: Plan;
}) {
  const [clicked, setClicked] = useState(false);

  if (plan === currentPlan) {
    return (
      <button
        disabled
        className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-400"
      >
        Current plan
      </button>
    );
  }
  if (plan === "free") {
    return (
      <button
        disabled
        className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-400"
      >
        Included
      </button>
    );
  }

  async function checkout() {
    if (!STRIPE_ENABLED) {
      setClicked(true);
      return;
    }
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    const { url } = await res.json();
    if (url) window.location.href = url;
  }

  return (
    <div>
      <button
        onClick={checkout}
        className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        Upgrade to {plan === "pro" ? "Pro" : "Practice"}
      </button>
      {clicked && !STRIPE_ENABLED && (
        <p className="mt-2 text-center text-xs text-slate-400">
          Payments open soon — we&apos;ll email you the moment they do.
        </p>
      )}
    </div>
  );
}
