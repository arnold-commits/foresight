/**
 * Streams the narrator agent's explanation of an already-computed simulation.
 * The narrator receives ONLY the engine output + parameters — it explains,
 * it never recalculates. The finished narration is persisted on the row.
 */

import { anthropic, CLAUDE_MODEL } from "@/lib/ai/client";
import { NARRATOR_SYSTEM_PROMPT, buildNarratorInput } from "@/lib/agents/narrator";
import type { EngineOutput, TemplateId } from "@/lib/engine/types";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { simulationId } = await request.json();
  const { data: sim } = await supabase
    .from("foresight_simulations")
    .select("id, template_id, parameters, engine_output, narration")
    .eq("id", simulationId)
    .maybeSingle();

  if (!sim || !sim.engine_output) {
    return Response.json({ error: "Simulation not found" }, { status: 404 });
  }

  // Already narrated — return it without an LLM call.
  if (sim.narration) {
    return new Response(sim.narration, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const narratorInput = buildNarratorInput(
    sim.template_id as TemplateId,
    sim.parameters,
    sim.engine_output as EngineOutput
  );

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const messageStream = anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 1500,
          system: NARRATOR_SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content: `Here is the simulation to narrate:\n\n${narratorInput}`,
            },
          ],
        });

        messageStream.on("text", (delta) =>
          controller.enqueue(encoder.encode(delta))
        );

        const final = await messageStream.finalMessage();
        const narration = final.content
          .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("");

        await supabase
          .from("foresight_simulations")
          .update({ narration, status: "narrated" })
          .eq("id", sim.id);

        controller.close();
      } catch (err) {
        console.error("/api/narrate error", err);
        controller.error(err);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
