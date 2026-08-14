import { generateText } from "ai";
import { REPORT_MODEL, isAiConfigured, resolveModel } from "./model";

/**
 * Report generation synthesises many insights into a narrative a human can act
 * on. Two scopes:
 *  - "competitor": a deep read on one company over a window
 *  - "landscape":  a cross-competitor comparison, which is where patterns that
 *                  no single change reveals tend to show up
 */

export type ReportInsight = {
  detectedAt: Date;
  competitorName: string;
  sourceKind: string;
  sourceUrl: string;
  category: string;
  headline: string;
  summary: string;
  impact: string;
  recommendation: string;
  significance: number;
};

export type ReportInput = {
  scope: "competitor" | "landscape";
  periodStart: Date;
  periodEnd: Date;
  workspace: {
    ourCompany?: string | null;
    ourProduct?: string | null;
    industry?: string | null;
    context?: string | null;
  };
  competitors: { name: string; domain: string; description?: string | null; tags?: string; priority: number }[];
  insights: ReportInsight[];
  /** Change counts per competitor, so quiet periods are visible as such. */
  activity: { name: string; changes: number; sources: number }[];
};

export type ReportResult =
  | { ok: true; title: string; markdown: string; model: string }
  | { ok: false; reason: string };

const MAX_INSIGHTS = 120;

function systemPrompt(scope: ReportInput["scope"]): string {
  return [
    "You are a senior competitive intelligence analyst writing a briefing for a decision-maker who has ten minutes.",
    "",
    "Output format: GitHub-flavored Markdown. Start with a level-2 heading. No preamble, no 'here is your report'.",
    "",
    "Required structure:",
    "1. `## Bottom line` — 3-5 bullets, each a claim with a consequence. This is the only part some readers will get to.",
    scope === "landscape"
      ? "2. `## What moved` — group by competitor. Note who was quiet as well as who was active; silence is information."
      : "2. `## What moved` — chronological narrative of the period.",
    "3. `## Patterns` — what the changes add up to across the window. Say explicitly if there is no discernible pattern.",
    scope === "landscape" ? "4. `## Head to head` — a Markdown table comparing the competitors on the dimensions that actually moved this period." : "4. `## Where they are heading` — an evidence-based read on strategy, clearly separated from fact.",
    "5. `## Recommended actions` — a numbered list, most urgent first. Each item: the action, the reason, and a rough effort estimate.",
    "6. `## Watch list` — specific things to check next period, with what would confirm or kill each hypothesis.",
    "",
    "Rules:",
    "- Use only the supplied insights as evidence. Do not introduce outside facts about these companies.",
    "- Attribute claims: `(pricing page, 12 Mar)`.",
    "- Distinguish observation from inference. Hedge inferences with 'suggests' / 'may indicate'; state observations flatly.",
    "- If the evidence is thin, say the evidence is thin. A short honest report beats a padded one.",
    "- No filler adjectives, no 'in today's fast-moving market'.",
  ].join("\n");
}

function userPrompt(input: ReportInput): string {
  const { periodStart, periodEnd, workspace, competitors, insights, activity, scope } = input;

  const ourContext = [
    workspace.ourCompany && `Company: ${workspace.ourCompany}`,
    workspace.ourProduct && `Product: ${workspace.ourProduct}`,
    workspace.industry && `Industry: ${workspace.industry}`,
    workspace.context && `Context: ${workspace.context}`,
  ]
    .filter(Boolean)
    .join("\n");

  const ranked = [...insights]
    .sort((a, b) => b.significance - a.significance || b.detectedAt.getTime() - a.detectedAt.getTime())
    .slice(0, MAX_INSIGHTS);

  const body = ranked
    .map(
      (i) =>
        [
          `### ${i.competitorName} — ${i.headline}`,
          `date: ${i.detectedAt.toISOString().slice(0, 10)} | category: ${i.category} | significance: ${i.significance}/5 | source: ${i.sourceKind} (${i.sourceUrl})`,
          `what: ${i.summary}`,
          `impact: ${i.impact}`,
          `suggested: ${i.recommendation}`,
        ].join("\n"),
    )
    .join("\n\n");

  return [
    `## Reporting period`,
    `${periodStart.toISOString().slice(0, 10)} to ${periodEnd.toISOString().slice(0, 10)}`,
    "",
    "## Our business (the reader)",
    ourContext || "(not configured — keep recommendations generic and say so)",
    "",
    `## Competitors in scope (${competitors.length})`,
    competitors
      .map(
        (c) =>
          `- ${c.name} (${c.domain})${c.tags ? ` [${c.tags}]` : ""}${
            c.description ? ` — ${c.description}` : ""
          }`,
      )
      .join("\n"),
    "",
    "## Monitoring activity in the period",
    activity.length
      ? activity.map((a) => `- ${a.name}: ${a.changes} change(s) across ${a.sources} monitored source(s)`).join("\n")
      : "(no activity recorded)",
    "",
    `## Insights (${ranked.length}${insights.length > ranked.length ? ` of ${insights.length}, highest significance first` : ""})`,
    body || "(no insights were generated in this period)",
    "",
    scope === "landscape"
      ? "Write the landscape briefing."
      : "Write the competitor briefing.",
  ].join("\n");
}

export async function generateReport(input: ReportInput): Promise<ReportResult> {
  if (!isAiConfigured()) return { ok: false, reason: "ai-not-configured" };

  const title =
    input.scope === "competitor"
      ? `${input.competitors[0]?.name ?? "Competitor"} briefing — ${input.periodStart
          .toISOString()
          .slice(0, 10)} to ${input.periodEnd.toISOString().slice(0, 10)}`
      : `Competitive landscape — ${input.periodStart.toISOString().slice(0, 10)} to ${input.periodEnd
          .toISOString()
          .slice(0, 10)}`;

  try {
    const { text } = await generateText({
      model: resolveModel(REPORT_MODEL),
      system: systemPrompt(input.scope),
      prompt: userPrompt(input),
      temperature: 0.3,
    });

    return { ok: true, title, markdown: text.trim(), model: REPORT_MODEL };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
