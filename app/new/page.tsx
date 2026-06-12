import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { TEMPLATES, TEMPLATE_IDS } from "@/lib/agents/templates";
import { canCreateSimulation, type Plan } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function NewDecisionPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("foresight_profiles")
    .select("plan, simulations_used")
    .eq("id", user.id)
    .maybeSingle();
  if (
    !canCreateSimulation(
      (profile?.plan ?? "free") as Plan,
      profile?.simulations_used ?? 0
    )
  ) {
    redirect("/upgrade");
  }

  // Free-form last — it's the catch-all.
  const ordered = [...TEMPLATE_IDS.filter((t) => t !== "free_form"), "free_form" as const];

  return (
    <div className="min-h-screen">
      <AppHeader email={user.email} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-xl font-semibold">What are you deciding?</h1>
        <p className="mt-1 text-sm text-slate-500">
          Pick the closest match — or just describe anything.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {ordered.map((id) => {
            const t = TEMPLATES[id];
            return (
              <Link
                key={id}
                href={`/new/${id}`}
                className={`rounded-2xl border bg-white p-5 transition hover:border-brand-400 hover:shadow-sm ${
                  id === "free_form"
                    ? "border-brand-300 sm:col-span-2"
                    : "border-slate-200"
                }`}
              >
                <p className="font-semibold">{t.label}</p>
                <p className="mt-1 text-sm text-slate-500">{t.tagline}</p>
                <p className="mt-3 text-xs italic text-slate-400">
                  &ldquo;{t.examplePrompt}&rdquo;
                </p>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
