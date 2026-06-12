/**
 * Runs the deterministic engine and persists the simulation.
 * - New simulation: enforces plan credits, inserts the full provenance row.
 * - Re-run (simulationId provided): updates parameters + output in place,
 *   clears stale narration, consumes no credit.
 * The LLM is never involved here.
 */

import { runEngine } from "@/lib/engine";
import type { TemplateId } from "@/lib/engine/types";
import { TEMPLATE_SCHEMAS } from "@/lib/agents/schemas";
import { TEMPLATES, isTemplateId } from "@/lib/agents/templates";
import { canCreateSimulation, type Plan } from "@/lib/plans";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await request.json();
  const templateId: string = body.templateId;
  if (!isTemplateId(templateId)) {
    return Response.json({ error: "Unknown template" }, { status: 400 });
  }

  const parsed = TEMPLATE_SCHEMAS[templateId].safeParse(body.parameters);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid parameters", issues: parsed.error.issues },
      { status: 400 }
    );
  }
  const parameters = parsed.data;

  let engineOutput;
  try {
    engineOutput = runEngine(templateId as TemplateId, parameters);
  } catch (err) {
    console.error("engine error", err);
    return Response.json({ error: "Engine error" }, { status: 500 });
  }

  // Re-run with edited assumptions: update in place, no credit consumed.
  if (body.simulationId) {
    const { data: updated, error } = await supabase
      .from("foresight_simulations")
      .update({
        parameters,
        engine_output: engineOutput,
        narration: null, // stale once inputs change
        status: "simulated",
      })
      .eq("id", body.simulationId)
      .select("id")
      .maybeSingle();
    if (error || !updated) {
      return Response.json({ error: "Simulation not found" }, { status: 404 });
    }
    return Response.json({ id: updated.id, engineOutput });
  }

  // New simulation: enforce plan limits.
  const { data: profile } = await supabase
    .from("foresight_profiles")
    .select("plan, simulations_used")
    .eq("id", user.id)
    .maybeSingle();
  const plan = (profile?.plan ?? "free") as Plan;
  const used = profile?.simulations_used ?? 0;
  if (!canCreateSimulation(plan, used)) {
    return Response.json(
      { error: "Simulation limit reached", code: "limit_reached" },
      { status: 402 }
    );
  }

  const title: string =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : templateId === "free_form" &&
          typeof (parameters as { decisionSummary?: string }).decisionSummary ===
            "string"
        ? (parameters as { decisionSummary: string }).decisionSummary
        : TEMPLATES[templateId].label;

  const { data: inserted, error: insertError } = await supabase
    .from("foresight_simulations")
    .insert({
      user_id: user.id,
      template_id: templateId,
      title,
      status: "simulated",
      transcript: Array.isArray(body.transcript) ? body.transcript : [],
      parameters,
      engine_output: engineOutput,
      watermarked: plan === "free",
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    console.error("insert error", insertError);
    return Response.json({ error: "Failed to save simulation" }, { status: 500 });
  }

  // Credit consumption is server-authoritative (column is service-role-only).
  const service = createServiceClient();
  await service
    .from("foresight_profiles")
    .update({ simulations_used: used + 1 })
    .eq("id", user.id);

  return Response.json({ id: inserted.id, engineOutput });
}
