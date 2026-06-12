import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { BranchTimeline } from "@/components/timeline/BranchTimeline";
import { HeadlineMetrics } from "@/components/results/HeadlineMetrics";
import { BranchCards } from "@/components/results/BranchCards";
import { FlagList } from "@/components/results/FlagList";
import { Narration } from "@/components/results/Narration";
import { ShareButton } from "@/components/results/ShareButton";
import { Disclaimer } from "@/components/Disclaimer";
import { TEMPLATES, isTemplateId } from "@/lib/agents/templates";
import type { EngineOutput } from "@/lib/engine/types";

export const dynamic = "force-dynamic";

export default async function SimulationPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: sim } = await supabase
    .from("foresight_simulations")
    .select(
      "id, template_id, title, parameters, engine_output, narration, share_token, created_at"
    )
    .eq("id", params.id)
    .maybeSingle();

  if (!sim || !sim.engine_output) notFound();

  const output = sim.engine_output as EngineOutput;
  const templateLabel = isTemplateId(sim.template_id)
    ? TEMPLATES[sim.template_id].label
    : sim.template_id;

  return (
    <div className="min-h-screen">
      <AppHeader email={user.email} />
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">
              <Link href="/dashboard" className="hover:text-slate-600">
                Decisions
              </Link>{" "}
              / {templateLabel} ·{" "}
              {new Date(sim.created_at).toLocaleDateString()}
            </p>
            <h1 className="mt-1 text-xl font-semibold">
              {sim.title ?? templateLabel}
            </h1>
          </div>
          <div className="no-print flex gap-2">
            <ShareButton shareToken={sim.share_token} />
          </div>
        </div>

        <HeadlineMetrics metrics={output.headline} />
        <BranchTimeline output={output} />
        <Narration simulationId={sim.id} initial={sim.narration} />
        <FlagList flags={output.flags} />
        <BranchCards branches={output.branches} />
        <Disclaimer />
      </main>
    </div>
  );
}
