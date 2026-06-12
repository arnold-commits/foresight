import Anthropic from "@anthropic-ai/sdk";

/**
 * Single env-driven model constant — swap the whole product to a more
 * powerful model by changing ANTHROPIC_MODEL, no code changes.
 */
export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});
