import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { PLANS, type Plan, canCreateSimulation } from "@/lib/plans";

export const dynamic = "force-dynamic";

interface SimulationRow {
  id: string;
  template_id: string;
  title: string | null;
  status: string;
  created_at: string;
}

export default async function DashboardPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: simulations }] = await Promise.all([
    supabase
      .from("foresight_profiles")
      .select("plan, simulations_used")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("foresight_simulations")
      .select("id, template_id, title, status, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const plan = (profile?.plan ?? "free") as Plan;
  const used = profile?.simulations_used ?? 0;
  const allowed = canCreateSimulation(plan, used);
  const limit = PLANS[plan].simulationLimit;

  return (
    <div className="min-h-screen">
      <AppHeader email={user.email} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Your decisions</h1>
            <p className="mt-1 text-sm text-slate-500">
              {PLANS[plan].label} plan
              {limit !== null && ` · ${used} of ${limit} simulations used`}
            </p>
          </div>
          {allowed ? (
            <Link
              href="/new"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              New decision
            </Link>
          ) : (
            <Link
              href="/upgrade"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Upgrade to run more
            </Link>
          )}
        </div>

        <div className="mt-6">
          {!simulations || simulations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="font-medium text-slate-700">
                No decisions modeled yet
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                Describe a decision you&apos;re weighing — an S-corp election, a
                hire, a big purchase — and watch the scenarios unfold.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {(simulations as SimulationRow[]).map((sim) => (
                <li key={sim.id}>
                  <Link
                    href={`/simulations/${sim.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-brand-300"
                  >
                    <div>
                      <p className="font-medium">
                        {sim.title ?? "Untitled decision"}
                      </p>
                      <p className="text-xs text-slate-400">
                        {new Date(sim.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs capitalize text-slate-600">
                      {sim.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
