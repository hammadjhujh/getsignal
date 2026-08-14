import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { isAiConfigured, AI_SETUP_HINT } from "@/lib/ai/model";
import { Banner, Empty, PageHeader, SectionTitle, SeverityBar, Stat } from "@/components/ui";
import { InsightCard } from "@/components/insight-card";
import { RunCheck } from "@/components/run-check";
import { AnalyzeBacklog } from "@/components/analyze-backlog";
import { hostOf, pathOf, relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const WEEK = 7 * 86_400_000;

export default async function Dashboard() {
  const { workspace } = await requireAuth();
  const scope = { workspaceId: workspace.id };
  const since = new Date(Date.now() - WEEK);

  const [
    competitorCount,
    sourceCount,
    changesThisWeek,
    newInsights,
    urgentInsights,
    pendingAnalysis,
    lastRun,
    topInsights,
    recentChanges,
    competitors,
  ] = await Promise.all([
    prisma.competitor.count({ where: { ...scope, archived: false } }),
    prisma.source.count({ where: { enabled: true, competitor: { ...scope, archived: false } } }),
    prisma.change.count({ where: { competitor: scope, detectedAt: { gte: since } } }),
    prisma.insight.count({ where: { status: "new", competitor: scope } }),
    prisma.insight.count({ where: { status: "new", significance: { gte: 4 }, competitor: scope } }),
    prisma.change.count({ where: { analyzed: false, competitor: scope } }),
    prisma.monitorRun.findFirst({ where: { workspaceId: workspace.id }, orderBy: { startedAt: "desc" } }),
    prisma.insight.findMany({
      where: { status: "new", competitor: scope },
      orderBy: [{ significance: "desc" }, { createdAt: "desc" }],
      take: 5,
      include: {
        competitor: { select: { id: true, name: true } },
        change: { include: { source: { select: { kind: true, url: true, label: true } } } },
      },
    }),
    prisma.change.findMany({
      where: { competitor: scope },
      orderBy: { detectedAt: "desc" },
      take: 10,
      include: {
        competitor: { select: { id: true, name: true } },
        source: { select: { kind: true, url: true, label: true } },
        insights: { select: { significance: true } },
      },
    }),
    prisma.competitor.findMany({
      where: { ...scope, archived: false },
      orderBy: [{ priority: "desc" }, { name: "asc" }],
      take: 8,
      include: {
        _count: { select: { sources: true } },
        insights: {
          where: { createdAt: { gte: since } },
          select: { significance: true },
        },
      },
    }),
  ]);

  const aiEnabled = isAiConfigured();

  if (competitorCount === 0) {
    return (
      <>
        <PageHeader
          title="Dashboard"
          subtitle="Track competitors' public presence and turn their changes into decisions."
        />
        <Empty
          title="No competitors tracked yet"
          body="Add a competitor by domain. Signal finds their pricing, product, blog, changelog and careers pages automatically, captures a baseline, then reports what changes and what it means for you."
          action={
            <Link href="/competitors" className="btn btn-primary mt-1">
              Add your first competitor
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={
          lastRun
            ? `Last sweep ${relativeTime(lastRun.startedAt)} — ${lastRun.sourcesChecked} source(s) checked, ${lastRun.changesFound} change(s) found.`
            : "No monitoring sweep has run yet. Run one to capture baselines."
        }
        actions={<RunCheck force label="Run check now" />}
      />

      {!aiEnabled && <Banner tone="warn">{AI_SETUP_HINT}</Banner>}
      {aiEnabled && pendingAnalysis > 0 && (
        <Banner tone="info">
          <span className="inline-flex flex-wrap items-center gap-3">
            <span>
              {pendingAnalysis} captured change{pendingAnalysis === 1 ? "" : "s"} not yet analysed.
            </span>
            <AnalyzeBacklog />
          </span>
        </Banner>
      )}

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Competitors" value={competitorCount} hint={`${sourceCount} sources monitored`} />
        <Stat label="Changes / 7d" value={changesThisWeek} hint="detected across all sources" />
        <Stat label="New insights" value={newInsights} hint="awaiting triage" />
        <Stat
          label="Needs attention"
          value={urgentInsights}
          hint="significance 4 or 5"
        />
      </div>

      <section className="mb-9">
        <SectionTitle right={<Link href="/insights" className="text-xs text-muted hover:text-foreground hover:underline">View all →</Link>}>
          What needs your attention
        </SectionTitle>
        {topInsights.length === 0 ? (
          <Empty
            title="No open insights"
            body={
              aiEnabled
                ? "Either nothing significant has changed yet, or every insight has been triaged. Run a check to look again."
                : "Changes are being captured, but AI analysis is off so no insights are generated yet."
            }
          />
        ) : (
          <div className="space-y-3">
            {topInsights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        <section>
          <SectionTitle right={<Link href="/changes" className="text-xs text-muted hover:text-foreground hover:underline">Full log →</Link>}>
            Recent changes
          </SectionTitle>
          <div className="card divide-y divide-line">
            {recentChanges.map((change) => {
              const peak = change.insights.reduce((a, i) => Math.max(a, i.significance), 0);
              return (
                <Link
                  key={change.id}
                  href={`/changes/${change.id}`}
                  className="flex items-start gap-3 px-4 py-3 transition hover:bg-surface-2"
                >
                  <span className="mt-0.5">
                    {peak > 0 ? <SeverityBar level={peak} /> : <span className="chip">no signal</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {change.competitor.name}
                      <span className="ml-2 font-normal text-muted">
                        {change.source.kind} · {pathOf(change.source.url) || hostOf(change.source.url)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {change.changeType === "baseline"
                        ? "baseline captured"
                        : `+${change.addedCount} / −${change.removedCount} blocks · ${(change.similarity * 100).toFixed(0)}% similar`}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{relativeTime(change.detectedAt)}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <section>
          <SectionTitle right={<Link href="/competitors" className="text-xs text-muted hover:text-foreground hover:underline">Manage →</Link>}>
            Activity by competitor
          </SectionTitle>
          <div className="card divide-y divide-line">
            {competitors.map((c) => {
              const peak = c.insights.reduce((a, i) => Math.max(a, i.significance), 0);
              return (
                <Link
                  key={c.id}
                  href={`/competitors/${c.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted">{c.domain}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums">
                      {c.insights.length}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wide text-muted">
                      insights / 7d
                    </span>
                  </span>
                  <span className="w-8 shrink-0 text-right">
                    {peak > 0 ? <SeverityBar level={peak} /> : null}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
