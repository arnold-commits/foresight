import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { PLANS, type Plan } from "@/lib/plans";
import { UpgradeButton } from "@/components/UpgradeButton";

export const dynamic = "force-dynamic";

const FEATURES: Record<Plan, string[]> = {
  free: ["2 simulations", "Interactive timeline", "Watermarked briefs"],
  pro: [
    "Unlimited simulations",
    "Saved scenarios & re-runs with edited assumptions",
    "Clean, unwatermarked briefs",
  ],
  practice: [
    "Everything in Pro",
    "White-label briefs with your firm's logo",
    "“Reviewed by [Your Firm]” signature line",
    "Client folders (coming soon)",
  ],
};

export default async function UpgradePage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("foresight_profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();
  const currentPlan = (profile?.plan ?? "free") as Plan;

  return (
    <div className="min-h-screen">
      <AppHeader email={user.email} />
      <main className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-center text-2xl font-bold">
          Model every decision, not just two
        </h1>
        <p className="mx-auto mt-2 max-w-md text-center text-sm text-slate-500">
          Pick the plan that fits how you work.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {(Object.keys(PLANS) as Plan[]).map((plan) => {
            const p = PLANS[plan];
            const highlighted = plan === "pro";
            return (
              <div
                key={plan}
                className={`flex flex-col rounded-2xl border bg-white p-6 ${
                  highlighted
                    ? "border-brand-500 shadow-md ring-1 ring-brand-500"
                    : "border-slate-200"
                }`}
              >
                <p className="font-semibold">{p.label}</p>
                <p className="mt-2 text-3xl font-bold">
                  ${p.priceMonthlyUsd}
                  <span className="text-sm font-normal text-slate-400">/mo</span>
                </p>
                {plan === "practice" && (
                  <p className="mt-1 text-xs text-brand-700">
                    For bookkeepers & tax pros
                  </p>
                )}
                <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
                  {FEATURES[plan].map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="text-brand-600">✓</span> {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  <UpgradeButton plan={plan} currentPlan={currentPlan} />
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          Questions? Reply to any Foresight email and a human answers.
        </p>
      </main>
    </div>
  );
}
