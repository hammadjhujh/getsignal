import { anthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";

/**
 * Model selection.
 *
 * Preferred path is the Vercel AI Gateway: a model is just a "provider/model"
 * string and one key covers every provider. If only a direct Anthropic key is
 * present we fall back to the Anthropic provider so the app still works.
 */

export const ANALYSIS_MODEL = process.env.ANALYSIS_MODEL ?? "anthropic/claude-sonnet-5";
export const REPORT_MODEL = process.env.REPORT_MODEL ?? "anthropic/claude-sonnet-5";

function usingGateway(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
}

/** Analysis is skipped (with a clear reason) when no key is configured. */
export function isAiConfigured(): boolean {
  return usingGateway() || Boolean(process.env.ANTHROPIC_API_KEY);
}

export function resolveModel(id: string): LanguageModel {
  if (usingGateway()) return id;
  // Direct Anthropic: strip the gateway-style provider prefix.
  const [provider, ...rest] = id.split("/");
  if (provider === "anthropic" && rest.length) return anthropic(rest.join("/"));
  return anthropic("claude-sonnet-5");
}

export const AI_SETUP_HINT =
  "Set AI_GATEWAY_API_KEY (or ANTHROPIC_API_KEY) in .env.local to enable AI analysis. Changes are still captured and diffed without it.";
