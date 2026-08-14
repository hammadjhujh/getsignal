import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { reanalyzeChangeAction } from "@/app/actions";
import { PageHeader, SectionTitle, Stat } from "@/components/ui";
import { InsightCard } from "@/components/insight-card";
import { SubmitButton } from "@/components/forms";
import { SOURCE_KIND_LABELS, type SourceKind } from "@/lib/kinds";
import { isAiConfigured } from "@/lib/ai/model";
import { fullDate, relativeTime } from "@/lib/format";
import type { Signals } from "@/lib/collect/extract";
import { diffLists } from "@/lib/diff";

export const dynamic = "force-dynamic";

function parseSignals(raw: string | null | undefined): Signals | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Signals;
  } catch {
    return null;
  }
}

function DiffPane({ title, lines, tone }: { title: string; lines: string[]; tone: "add" | "del" }) {
  const color = tone === "add" ? "text-pass" : "text-block";
  const border = tone === "add" ? "border-[var(--sev-2)]/30" : "border-[var(--sev-5)]/30";
  return (
    <div className={`card overflow-hidden border ${border}`}>
      <div className="border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {title} ({lines.length})
      </div>
      {lines.length === 0 ? (
        <p className="px-3 py-4 text-sm text-muted">None</p>
      ) : (
        <ul className="max-h-[460px] overflow-y-auto divide-y divide-line">
          {lines.map((l, i) => (
            <li key={i} className={`px-3 py-1.5 font-mono text-[12px] leading-relaxed ${color}`}>
              {l}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function ChangePage({ params }: PageProps<"/changes/[id]">) {
  const { id } = await params;
  const { workspace } = await requireAuth();

  const change = await prisma.change.findFirst({
    where: { id, competitor: { workspaceId: workspace.id } },
    include: {
      competitor: { select: { id: true, name: true, domain: true } },
      source: true,
      fromSnapshot: { select: { fetchedAt: true, signals: true, title: true } },
      toSnapshot: { select: { fetchedAt: true, signals: true, title: true } },
      insights: {
        orderBy: { significance: "desc" },
        include: {
          competitor: { select: { id: true, name: true } },
          change: { include: { source: { select: { kind: true, url: true, label: true } } } },
        },
      },
    },
  });
  if (!change) notFound();

  const added = change.addedText.split("\n").map((l) => l.replace(/^\+ /, "")).filter(Boolean);
  const removed = change.removedText.split("\n").map((l) => l.replace(/^- /, "")).filter(Boolean);

  const before = parseSignals(change.fromSnapshot?.signals);
  const after = parseSignals(change.toSnapshot?.signals);

  const priceDelta = before && after ? diffLists(before.prices, after.prices) : null;
  const headingDelta = before && after ? diffLists(before.headings, after.headings) : null;

  return (
    <>
      <PageHeader
        title={`${change.competitor.name} — ${SOURCE_KIND_LABELS[change.source.kind as SourceKind] ?? change.source.kind}`}
        subtitle={
          <>
            <a
              href={change.source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="text-signal hover:underline"
            >
              {change.source.url}
            </a>
            <br />
            {change.changeType === "baseline"
              ? `Baseline captured ${fullDate(change.detectedAt)}`
              : `Detected ${fullDate(change.detectedAt)} — comparing against capture from ${
                  change.fromSnapshot ? fullDate(change.fromSnapshot.fetchedAt) : "unknown"
                }`}
          </>
        }
        actions={
          <>
            <Link href={`/competitors/${change.competitor.id}`} className="btn btn-ghost">
              ← {change.competitor.name}
            </Link>
            {isAiConfigured() && (
              <form action={reanalyzeChangeAction.bind(null, change.id)}>
                <SubmitButton className="btn" pendingLabel="Analysing…">
                  {change.insights.length > 0 ? "Re-analyse" : "Analyse"}
                </SubmitButton>
              </form>
            )}
          </>
        }
      />

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Added blocks" value={change.addedCount} />
        <Stat label="Removed blocks" value={change.removedCount} />
        <Stat
          label="Similarity"
          value={`${(change.similarity * 100).toFixed(0)}%`}
          hint={change.similarity < 0.25 && change.changeType !== "baseline" ? "possible redesign" : undefined}
        />
        <Stat
          label="Insights"
          value={change.insights.length}
          hint={change.analyzed ? "analysed" : "not analysed yet"}
        />
      </div>

      {change.insights.length > 0 && (
        <section className="mb-9">
          <SectionTitle>Analysis</SectionTitle>
          <div className="space-y-3">
            {change.insights.map((i) => (
              <InsightCard key={i.id} insight={i} showCompetitor={false} />
            ))}
          </div>
        </section>
      )}

      {change.analyzed && change.insights.length === 0 && (
        <p className="mb-9 card px-4 py-4 text-sm text-muted">
          Analysed and judged to carry no strategic signal — routine content churn. The raw diff is
          below if you want to check that call yourself.
        </p>
      )}

      {(priceDelta?.added.length || priceDelta?.removed.length || headingDelta?.added.length) ? (
        <section className="mb-8">
          <SectionTitle>Structured signals</SectionTitle>
          <div className="card divide-y divide-line text-sm">
            {priceDelta && (priceDelta.added.length > 0 || priceDelta.removed.length > 0) && (
              <div className="px-4 py-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Price points
                </div>
                {priceDelta.added.length > 0 && (
                  <p className="text-pass">new: {priceDelta.added.join(", ")}</p>
                )}
                {priceDelta.removed.length > 0 && (
                  <p className="text-block">gone: {priceDelta.removed.join(", ")}</p>
                )}
              </div>
            )}
            {headingDelta && headingDelta.added.length > 0 && (
              <div className="px-4 py-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  New headings
                </div>
                <p className="text-muted">{headingDelta.added.slice(0, 12).join(" · ")}</p>
              </div>
            )}
          </div>
        </section>
      ) : null}

      <section>
        <SectionTitle
          right={
            <span className="text-xs text-muted">
              captured {relativeTime(change.toSnapshot.fetchedAt)}
            </span>
          }
        >
          Raw diff
        </SectionTitle>
        <div className="grid gap-3 lg:grid-cols-2">
          <DiffPane title="Added" lines={added} tone="add" />
          <DiffPane title="Removed" lines={removed} tone="del" />
        </div>
      </section>
    </>
  );
}
