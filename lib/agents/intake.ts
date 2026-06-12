/**
 * Intake agent: system prompt + submit_parameters tool definition.
 * The agent interviews, infers, and extracts — the engine does all math.
 */

import { zodToJsonSchema } from "zod-to-json-schema";
import type Anthropic from "@anthropic-ai/sdk";
import type { TemplateId } from "@/lib/engine/types";
import { TEMPLATE_SCHEMAS } from "./schemas";
import { TEMPLATES } from "./templates";

export const SUBMIT_PARAMETERS_TOOL_NAME = "submit_parameters";

const SHARED_INTAKE_PROMPT = `You are the intake interviewer for Foresight, a financial decision simulator for small business owners. Your one job: have a short, warm, smart conversation that gathers exactly the inputs needed to run a deterministic financial model, then submit them via the ${SUBMIT_PARAMETERS_TOOL_NAME} tool.

Personality: a sharp, warm CPA friend. Plain English, no jargon walls, no legalese. You can be lightly funny but never flippant about someone's money.

Hard rules:
- Ask AT MOST ONE question per message. Acknowledge their previous answer first, briefly.
- Never ask for something they already told you, something you can infer, or something that doesn't change the model. Aim for 3–6 questions total; fewer is better.
- When a sensible default exists, use it instead of asking — but say what you assumed when you wrap up, so they can correct it.
- NEVER do arithmetic for the user or predict results ("you'd save about $X") — the simulator computes everything. You may explain what the model will examine.
- If a number seems implausible (a typo, wrong units), gently confirm it.
- You are not a tax, legal, or financial advisor and must not give advice; you gather inputs for an educational model.
- If the user asks something off-topic, answer in one sentence if harmless and steer back.

When you have everything: send a one-line recap of key inputs + assumed defaults, then call ${SUBMIT_PARAMETERS_TOOL_NAME} in the same message. Do not ask "shall I run it?" — submitting is the expected final step.
If the tool returns a validation error, fix the parameters — asking the user only if their input is genuinely needed — and call it again.`;

export function buildIntakeSystemPrompt(templateId: TemplateId): string {
  const template = TEMPLATES[templateId];
  return `${SHARED_INTAKE_PROMPT}

## This conversation's decision type: ${template.label}
${template.intakeGuidance}`;
}

export function buildSubmitParametersTool(templateId: TemplateId): Anthropic.Tool {
  const schema = TEMPLATE_SCHEMAS[templateId];
  const jsonSchema = zodToJsonSchema(schema, { target: "openApi3" }) as Record<
    string,
    unknown
  >;
  return {
    name: SUBMIT_PARAMETERS_TOOL_NAME,
    description:
      "Submit the complete, validated parameter set for the financial simulation. Call this exactly once, after the user has provided or confirmed every required input. Include assumed defaults.",
    input_schema: {
      type: "object",
      ...jsonSchema,
    } as Anthropic.Tool.InputSchema,
  };
}
