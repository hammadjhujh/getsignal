import { generateText, Output } from "ai";
import { z } from "zod";
import { INSIGHT_CATEGORIES } from "@/lib/kinds";
import { ANALYSIS_MODEL, isAiConfigured, resolveModel } from "./model";
import type { Signals } from "@/lib/collect/extract";
import { diffLists } from "@/lib/diff";

/**
 * The analysis step is where the platform earns its keep: it takes a mechanical
 * diff and decides whether it represents a strategic move, what it implies for
 * *this* user's business, and what they should consider doing.
 *
 * Design choices that matter:
 *  - the model must ground every claim in verbatim evidence from the diff,
 *    which makes hallucinated "competitor raised prices" claims checkable;
 *  - it is explicitly allowed to return zero insights, so routine copy edits
 *    don't become a notification;
 *  - the user's own business context is injected so "impact" is concrete.
 */

const insightSchema = z.object({
  category: z.enum(INSIGHT_CATEGORIES),
  headline: z
    .string()
    .describe("One specific sentence, max 90 chars, stating what the competitor did."),
  summary: z.string().describe("2-3 sentences on what changed, grounded in the diff."),
  impact: z
    .string()
    .describe("2-3 sentences on what this means for the user's business specifically."),
  recommendation: z
    .string()
    .describe("One concrete, actionable next step. No generic advice like 'monitor closely'."),
  significance: z
    .number()
    .int()
    .min(1)
    .max(5)
    .describe("1 = cosmetic noise, 3 = notable, 5 = urgent strategic move demanding a response."),
  confidence: z
    .number()
    .min(0)
    .max(1)
    .describe("How confident you are that this reading of the change is correct."),
  evidence: z
    .array(z.string())
    .min(1)
    .max(4)
    .describe("Verbatim lines copied from the diff that support the claim."),
});

const analysisSchema = z.object({
  insights: z
    .array(insightSchema)
    .max(3)
    .describe("Empty array if the change carries no strategic signal."),
});

export type AnalyzedInsight = z.infer<typeof insightSchema>;

export type AnalysisInput = {
  competitor: { name: string; domain: string; description?: string | null; tags?: string };
  source: { kind: string; label: string; url: string };
  workspace: {
    ourCompany?: string | null;
    ourProduct?: string | null;
    industry?: string | null;
    context?: string | null;
  };
  diff: { added: string[]; removed: string[]; similarity: number };
  beforeSignals?: Signals | null;
  afterSignals?: Signals | null;
  /** Headlines of recent insights, so the model can spot a pattern rather than a one-off. */
  history: { detectedAt: Date; category: string; headline: string }[];
  isBaseline: boolean;
};

export type AnalysisResult =
  | { ok: true; insights: AnalyzedInsight[]; model: string }
  | { ok: false; reason: string };

const MAX_DIFF_CHARS = 14_000;

function truncate(lines: string[], budget: number): { text: string; omitted: number } {
  const out: string[] = [];
  let used = 0;
  let omitted = 0;
  for (const line of lines) {
    if (used + line.length + 3 > budget) {
      omitted += 1;
      continue;
    }
    out.push(line);
    used += line.length + 3;
  }
  return { text: out.join("\n"), omitted };
}

function signalDelta(before?: Signals | null, after?: Signals | null): string {
  if (!before || !after) return "";
  const parts: string[] = [];

  const price = diffLists(before.prices, after.prices);
  if (price.added.length || price.removed.length) {
    parts.push(
      `PRICE POINTS — now present: [${price.added.join(", ") || "none new"}]; no longer present: [${
        price.removed.join(", ") || "none removed"
      }]`,
    );
  }

  const heads = diffLists(before.headings, after.headings);
  if (heads.added.length || heads.removed.length) {
    parts.push(
      `HEADINGS — added: [${heads.added.slice(0, 12).join(" | ")}]; removed: [${heads.removed
        .slice(0, 12)
        .join(" | ")}]`,
    );
  }

  const ctas = diffLists(before.ctas, after.ctas);
  if (ctas.added.length || ctas.removed.length) {
    parts.push(`CALLS TO ACTION — added: [${ctas.added.join(" | ")}]; removed: [${ctas.removed.join(" | ")}]`);
  }

  const entriesBefore = before.entries.map((e) => e.title);
  const entriesAfter = after.entries.map((e) => e.title);
  const entries = diffLists(entriesBefore, entriesAfter);
  if (entries.added.length) {
    parts.push(`NEW LISTED ITEMS (posts / roles / releases) — [${entries.added.slice(0, 20).join(" | ")}]`);
  }
  if (entries.removed.length) {
    parts.push(`ITEMS REMOVED — [${entries.removed.slice(0, 15).join(" | ")}]`);
  }

  const wordDelta = after.wordCount - before.wordCount;
  if (Math.abs(wordDelta) > 50) {
    parts.push(`PAGE LENGTH — ${wordDelta > 0 ? "+" : ""}${wordDelta} words (${before.wordCount} → ${after.wordCount})`);
  }

  return parts.join("\n");
}

function systemPrompt(): string {
  return [
    "You are a senior competitive intelligence analyst.",
    "You are given a machine-generated diff of a competitor's public web page and must decide what, if anything, it means strategically.",
    "",
    "Rules you must follow:",
    "1. Ground every claim in the diff. Every insight needs verbatim `evidence` lines copied from the diff.",
    "2. Do not speculate beyond the evidence. If the diff only shows a headline change, say the messaging changed — do not invent a funding round or a product launch.",
    "3. Return an EMPTY insights array for routine churn: blog post rotation with no thematic shift, typo fixes, legal boilerplate, cookie text, image swaps, nav reordering.",
    "4. Reserve significance 4-5 for changes that plausibly require a response: price moves, new pricing tiers, a new product line, repositioning to a new segment, an acquisition, hiring that reveals a new bet.",
    "5. `impact` must reference the user's business as described in their context. If no context is given, reason about a same-market competitor generically and say so.",
    "6. `recommendation` must be a specific action someone could put on a sprint board this week. Never 'continue monitoring'.",
    "7. Prefer one strong insight over three weak ones.",
  ].join("\n");
}

function userPrompt(input: AnalysisInput): string {
  const { competitor, source, workspace, diff, history, isBaseline } = input;

  const budget = MAX_DIFF_CHARS;
  const added = truncate(diff.added.map((l) => `+ ${l}`), Math.floor(budget * 0.65));
  const removed = truncate(diff.removed.map((l) => `- ${l}`), Math.floor(budget * 0.35));

  const ourContext = [
    workspace.ourCompany && `Company: ${workspace.ourCompany}`,
    workspace.ourProduct && `Product: ${workspace.ourProduct}`,
    workspace.industry && `Industry: ${workspace.industry}`,
    workspace.context && `Context: ${workspace.context}`,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    "## Our business (the reader of this analysis)",
    ourContext || "(not configured — reason generically about a same-market competitor)",
    "",
    "## Competitor",
    `Name: ${competitor.name}`,
    `Domain: ${competitor.domain}`,
    competitor.description ? `Notes: ${competitor.description}` : "",
    competitor.tags ? `Tags: ${competitor.tags}` : "",
    "",
    "## Monitored surface",
    `Type: ${source.kind} (${source.label})`,
    `URL: ${source.url}`,
    isBaseline
      ? "This is the FIRST capture of this page, so everything appears as an addition. Analyse it as a snapshot of current positioning, not as a change. Set significance to at most 3 unless the page itself reveals something genuinely notable."
      : `Overall page similarity to previous capture: ${(diff.similarity * 100).toFixed(1)}%`,
    "",
    "## Structured signal changes",
    signalDelta(input.beforeSignals, input.afterSignals) || "(none detected)",
    "",
    "## Diff",
    added.text || "(no additions)",
    removed.text || "(no removals)",
    added.omitted + removed.omitted > 0
      ? `\n(${added.omitted + removed.omitted} further diff lines omitted for length)`
      : "",
    "",
    "## Recent history for this competitor",
    history.length
      ? history
          .map((h) => `- ${h.detectedAt.toISOString().slice(0, 10)} [${h.category}] ${h.headline}`)
          .join("\n")
      : "(no prior insights)",
    "",
    "Analyse the change. If a prior insight makes this part of a pattern, say so explicitly in the summary.",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

export async function analyzeChange(input: AnalysisInput): Promise<AnalysisResult> {
  if (!isAiConfigured()) {
    return { ok: false, reason: "ai-not-configured" };
  }

  try {
    const { output } = await generateText({
      model: resolveModel(ANALYSIS_MODEL),
      system: systemPrompt(),
      prompt: userPrompt(input),
      temperature: 0.2,
      output: Output.object({ schema: analysisSchema }),
    });

    return { ok: true, insights: output.insights, model: ANALYSIS_MODEL };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
