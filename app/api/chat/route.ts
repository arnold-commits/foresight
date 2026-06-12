/**
 * Streaming intake chat. Claude interviews the user; when it has every input
 * it calls the submit_parameters tool. The tool output is Zod-validated here —
 * on failure the error is fed back and the agent asks again. No free-text
 * parsing, no LLM math.
 *
 * Response: newline-delimited JSON events:
 *   {type:"text", text}        — assistant text delta
 *   {type:"parameters", parameters} — validated parameter set (terminal)
 *   {type:"done"} | {type:"error", message}
 */

import type Anthropic from "@anthropic-ai/sdk";
import { anthropic, CLAUDE_MODEL } from "@/lib/ai/client";
import {
  SUBMIT_PARAMETERS_TOOL_NAME,
  buildIntakeSystemPrompt,
  buildSubmitParametersTool,
} from "@/lib/agents/intake";
import { TEMPLATE_SCHEMAS } from "@/lib/agents/schemas";
import { isTemplateId } from "@/lib/agents/templates";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const MAX_VALIDATION_RETRIES = 2;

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
  const turns: ChatTurn[] = body.messages;
  if (!isTemplateId(templateId) || !Array.isArray(turns) || turns.length === 0) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const system = buildIntakeSystemPrompt(templateId);
  const tool = buildSubmitParametersTool(templateId);
  const schema = TEMPLATE_SCHEMAS[templateId];

  const messages: Anthropic.MessageParam[] = turns.map((t) => ({
    role: t.role,
    content: t.content,
  }));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: object) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));

      try {
        for (let attempt = 0; attempt <= MAX_VALIDATION_RETRIES; attempt++) {
          const messageStream = anthropic.messages.stream({
            model: CLAUDE_MODEL,
            max_tokens: 2048,
            system,
            tools: [tool],
            messages,
          });

          messageStream.on("text", (delta) => emit({ type: "text", text: delta }));

          const finalMessage = await messageStream.finalMessage();

          const toolUse = finalMessage.content.find(
            (b): b is Anthropic.ToolUseBlock =>
              b.type === "tool_use" && b.name === SUBMIT_PARAMETERS_TOOL_NAME
          );

          if (!toolUse) {
            // Plain conversational turn — wait for the user's next message.
            emit({ type: "done" });
            controller.close();
            return;
          }

          const parsed = schema.safeParse(toolUse.input);
          if (parsed.success) {
            emit({ type: "parameters", parameters: parsed.data });
            emit({ type: "done" });
            controller.close();
            return;
          }

          // Feed validation errors back; the agent corrects or asks again.
          messages.push({ role: "assistant", content: finalMessage.content });
          messages.push({
            role: "user",
            content: [
              {
                type: "tool_result",
                tool_use_id: toolUse.id,
                is_error: true,
                content: `Parameter validation failed:\n${parsed.error.issues
                  .map((i) => `- ${i.path.join(".")}: ${i.message}`)
                  .join("\n")}\nCorrect these and call ${SUBMIT_PARAMETERS_TOOL_NAME} again. If you need information from the user, ask instead.`,
              },
            ],
          });
        }

        emit({
          type: "error",
          message: "Couldn't finalize the inputs — please rephrase your last answer.",
        });
        controller.close();
      } catch (err) {
        emit({
          type: "error",
          message: "Something went wrong talking to the model. Please try again.",
        });
        controller.close();
        console.error("/api/chat error", err);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
