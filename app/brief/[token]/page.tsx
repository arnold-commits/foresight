import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { BranchTimeline } from "@/components/timeline/BranchTimeline";
import { HeadlineMetrics } from "@/components/results/HeadlineMetrics";
import { BranchCards } from "@/components/results/BranchCards";
import { FlagList } from "@/components/results/FlagList";
import { ParamsTable } from "@/components/results/ParamsTable";
import { Disclaimer } from "@/components/Disclaimer";
import { PrintButton } from "@/components/results/PrintButton";
import { TEMPLATES, isTemplateId } from "@/lib/agents/templates";
import type { EngineOutput } from "@/lib/engine/types";
import Link from "next/link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Decision Brief — Foresight",
  robots: { index: false },
};

interface BriefRow {
  id: string;
  template_id: string;
  title: string | null;
  parameters: Record<string, unknown>;
  engine_output: EngineOutput;
  narration: string | null;
  watermarked: boolean;
  firm_name: string | null;
  firm_logo_url: string | null;
  created_at: string;
}

async function fetchBrief(token: string): Promise<BriefRow | null> {
  // Public access goes through the security-definer RPC only — RLS stays
  // closed for direct table reads. The anon key is sufficient.
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data, error } = await supabase.rpc("get_foresight_brief", {
    p_share_token: token,
  });
  if (error || !data || data.length === 0) return null;
  return data[0] as BriefRow;
}

export default async function BriefPage({
  params,
}: {
  params: { token: string };
}) {
  if (!/^[0-9a-f-]{36}$/i.test(params.token)) notFound();
  const brief = await fetchBrief(params.token);
  if (!brief) notFound();

  const output = brief.engine_output;
  const templateLabel = isTemplateId(brief.template_id)
    ? TEMPLATES[brief.template_id].label
    : brief.template_id;

  return (
    <div className="min-h-screen bg-white">
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
              Decision Brief · {templateLabel}
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              {brief.title ?? templateLabel}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Prepared {new Date(brief.created_at).toLocaleDateString("en-US", { dateStyle: "long" })} · 36-month
              simulation · {output.taxYear} federal tax rules
            </p>
          </div>
          <div className="flex items-center gap-3">
            {brief.firm_logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brief.firm_logo_url}
                alt={brief.firm_name ?? "Firm logo"}
                className="h-10 w-auto"
              />
            )}
            <PrintButton />
          </div>
        </header>

        <HeadlineMetrics metrics={output.headline} />
        <BranchTimeline output={output} />

        {brief.narration && (
          <section className="rounded-2xl border border-brand-200 bg-brand-50/50 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
              The read
            </p>
            <div className="mt-2 space-y-3 text-sm leading-relaxed text-slate-700">
              {brief.narration.split(/\n{2,}/).map((p, i) => (
                <p key={i}>
                  {p.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
                    part.startsWith("**") && part.endsWith("**") ? (
                      <strong key={j} className="text-slate-900">
                        {part.slice(2, -2)}
                      </strong>
                    ) : (
                      part
                    )
                  )}
                </p>
              ))}
            </div>
          </section>
        )}

        <FlagList flags={output.flags} />
        <BranchCards branches={output.branches} />

        <section>
          <h2 className="font-semibold">Inputs & assumptions</h2>
          <p className="mb-3 mt-0.5 text-xs text-slate-400">
            Every number below was provided or confirmed by the brief&apos;s
            author. Change any of them and the picture changes.
          </p>
          <ParamsTable parameters={brief.parameters} />
        </section>

        <Disclaimer />

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400">
          {brief.firm_name ? (
            <p className="font-medium text-slate-600">
              Reviewed by {brief.firm_name}
            </p>
          ) : (
            <span />
          )}
          {brief.watermarked ? (
            <p>
              Made free with{" "}
              <Link href="/" className="font-semibold text-brand-700 hover:underline">
                Foresight
              </Link>{" "}
              — see your money decision before you make it
            </p>
          ) : (
            <p>
              Built with{" "}
              <Link href="/" className="text-slate-500 hover:underline">
                Foresight
              </Link>
            </p>
          )}
        </footer>
      </main>
    </div>
  );
}
