import Link from "next/link";
import { setInsightStatusAction } from "@/app/actions";
import { CATEGORY_LABELS, type InsightCategory } from "@/lib/kinds";
import { hostOf, pathOf, relativeTime, safeJsonArray } from "@/lib/format";
import { Badge, Severity } from "@/components/ui";
import { SubmitButton } from "@/components/forms";

export type InsightCardData = {
  id: string;
  category: string;
  headline: string;
  summary: string;
  impact: string;
  recommendation: string;
  significance: number;
  confidence: number;
  evidence: string;
  status: string;
  createdAt: Date;
  competitor: { id: string; name: string };
  change: { source: { kind: string; url: string; label: string } } | null;
};

export function InsightCard({
  insight,
  showCompetitor = true,
}: {
  insight: InsightCardData;
  showCompetitor?: boolean;
}) {
  const evidence = safeJsonArray(insight.evidence);
  const dimmed = insight.status === "dismissed";
  // Critical findings get the hard edge + offset shadow so they break the grid.
  const loud = insight.significance >= 4 && insight.status === "new";

  return (
    <article
      className={`${loud ? "slab slab-hard" : "slab"} ${dimmed ? "opacity-50" : ""}`}
      id={`insight-${insight.id}`}
    >
      <div className="flex flex-wrap items-center gap-2 border-b-2 border-line bg-surface-2 px-4 py-2.5">
        <Severity level={insight.significance} />
        <Badge>{CATEGORY_LABELS[insight.category as InsightCategory] ?? insight.category}</Badge>
        {showCompetitor && (
          <Link
            href={`/competitors/${insight.competitor.id}`}
            className="display text-xs leading-none text-foreground hover:text-signal"
          >
            {insight.competitor.name}
          </Link>
        )}
        {insight.change && (
          <a
            href={insight.change.source.url}
            target="_blank"
            rel="noreferrer noopener"
            className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted hover:text-foreground"
            title={insight.change.source.url}
          >
            {insight.change.source.kind}
            {" · "}
            {pathOf(insight.change.source.url) || hostOf(insight.change.source.url)}
          </a>
        )}
        <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
          {relativeTime(insight.createdAt)}
        </span>
      </div>

      <div className="p-4">
        <h3 className="display text-base leading-tight">{insight.headline}</h3>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">{insight.summary}</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="border-2 border-line bg-surface-2 px-3 py-2.5">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              Why it matters
            </div>
            <p className="text-[13px] leading-relaxed text-foreground">{insight.impact}</p>
          </div>
          <div className="border-2 border-signal bg-surface-2 px-3 py-2.5">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-signal">
              Do this
            </div>
            <p className="text-[13px] leading-relaxed text-foreground">{insight.recommendation}</p>
          </div>
        </div>

        {evidence.length > 0 && (
          <details className="group mt-4">
            <summary className="cursor-pointer list-none font-mono text-[10px] uppercase tracking-[0.12em] text-muted hover:text-foreground">
              <span className="group-open:hidden">[+] evidence ({evidence.length})</span>
              <span className="hidden group-open:inline">[−] evidence</span>
            </summary>
            <ul className="mt-2 space-y-1 border-l-2 border-line pl-3">
              {evidence.map((e, i) => (
                <li key={i} className="font-mono text-[11px] leading-relaxed text-muted">
                  {e}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t-2 border-line px-4 py-2">
        <span
          className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted"
          title="Model's self-reported confidence in this reading"
        >
          confidence {Math.round(insight.confidence * 100)}%
        </span>
        <span className="ml-auto flex gap-1.5">
          {insight.status === "new" ? (
            <>
              <form action={setInsightStatusAction.bind(null, insight.id, "acknowledged")}>
                <SubmitButton className="btn btn-sm" pendingLabel="…">
                  Ack
                </SubmitButton>
              </form>
              <form action={setInsightStatusAction.bind(null, insight.id, "dismissed")}>
                <SubmitButton className="btn btn-sm btn-ghost" pendingLabel="…">
                  Dismiss
                </SubmitButton>
              </form>
            </>
          ) : (
            <form action={setInsightStatusAction.bind(null, insight.id, "new")}>
              <SubmitButton className="btn btn-sm btn-ghost" pendingLabel="…">
                {insight.status === "dismissed" ? "Restore" : "Mark unread"}
              </SubmitButton>
            </form>
          )}
        </span>
      </div>
    </article>
  );
}
