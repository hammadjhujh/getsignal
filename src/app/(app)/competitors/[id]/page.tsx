import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import {
  archiveCompetitorAction,
  checkSourceAction,
  deleteSourceAction,
  toggleSourceAction,
} from "@/app/actions";
import { Empty, PageHeader, SectionTitle, SeverityBar, Stat } from "@/components/ui";
import { InsightCard } from "@/components/insight-card";
import { RunCheck } from "@/components/run-check";
import { AddSourceForm } from "@/components/add-source-form";
import { GenerateReportForm } from "@/components/generate-report-form";
import { SubmitButton } from "@/components/forms";
import { SOURCE_KIND_LABELS, type SourceKind } from "@/lib/kinds";
import { fullDate, parseTags, pathOf, relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const WEEK = 7 * 86_400_000;

export default async function CompetitorPage({ params }: PageProps<"/competitors/[id]">) {
  const { id } = await params;
  const { workspace } = await requireAuth();

  const competitor = await prisma.competitor.findFirst({
    where: { id, workspaceId: workspace.id },
    include: {
      sources: { orderBy: [{ kind: "asc" }, { label: "asc" }] },
      _count: { select: { changes: true, insights: true, snapshots: true } },
    },
  });
  if (!competitor) notFound();

  const [insights, changes, reports, weekInsights] = await Promise.all([
    prisma.insight.findMany({
      where: { competitorId: id },
      orderBy: [{ status: "asc" }, { significance: "desc" }, { createdAt: "desc" }],
      take: 25,
      include: {
        competitor: { select: { id: true, name: true } },
        change: { include: { source: { select: { kind: true, url: true, label: true } } } },
      },
    }),
    prisma.change.findMany({
      where: { competitorId: id },
      orderBy: { detectedAt: "desc" },
      take: 20,
      include: {
        source: { select: { kind: true, url: true, label: true } },
        insights: { select: { significance: true } },
      },
    }),
    prisma.report.findMany({
      where: { competitorId: id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.insight.count({
      where: { competitorId: id, createdAt: { gte: new Date(Date.now() - WEEK) } },
    }),
  ]);

  const failing = competitor.sources.filter((s) => s.enabled && s.lastError);

  return (
    <>
      <PageHeader
        title={competitor.name}
        subtitle={
          <>
            <a
              href={`https://${competitor.domain}`}
              target="_blank"
              rel="noreferrer noopener"
              className="text-signal hover:underline"
            >
              {competitor.domain}
            </a>
            {competitor.description ? ` — ${competitor.description}` : ""}
          </>
        }
        actions={
          <>
            <RunCheck competitorId={competitor.id} force label="Check now" />
            <GenerateReportForm competitorId={competitor.id} compact label="Report" />
            {!competitor.archived && (
              <form action={archiveCompetitorAction.bind(null, competitor.id)}>
                <SubmitButton className="btn btn-ghost" pendingLabel="…">
                  Archive
                </SubmitButton>
              </form>
            )}
          </>
        }
      />

      {parseTags(competitor.tags).length > 0 && (
        <div className="mb-5 flex flex-wrap gap-1.5">
          {parseTags(competitor.tags).map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Sources" value={competitor.sources.filter((s) => s.enabled).length} hint={`${competitor._count.snapshots} snapshots stored`} />
        <Stat label="Changes" value={competitor._count.changes} hint="all time" />
        <Stat label="Insights" value={competitor._count.insights} hint={`${weekInsights} in last 7 days`} />
        <Stat
          label="Failing sources"
          value={failing.length}
          hint={failing.length ? "check the URLs below" : "all healthy"}
        />
      </div>

      <section className="mb-9">
        <SectionTitle right={<AddSourceForm competitorId={competitor.id} />}>
          Monitored sources
        </SectionTitle>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Type</th>
                <th className="th">URL</th>
                <th className="th">Every</th>
                <th className="th">Last checked</th>
                <th className="th">Status</th>
                <th className="th" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {competitor.sources.map((s) => (
                <tr key={s.id} className={`transition hover:bg-surface-2 ${s.enabled ? "" : "opacity-50"}`}>
                  <td className="td whitespace-nowrap font-medium">
                    {SOURCE_KIND_LABELS[s.kind as SourceKind] ?? s.kind}
                    <div className="text-xs font-normal text-muted">{s.label}</div>
                  </td>
                  <td className="td max-w-[300px]">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="block truncate text-muted hover:text-foreground hover:underline"
                      title={s.url}
                    >
                      {pathOf(s.url) || s.url}
                    </a>
                  </td>
                  <td className="td whitespace-nowrap text-muted">
                    {s.intervalMin >= 1440
                      ? `${Math.round(s.intervalMin / 1440)}d`
                      : `${Math.round(s.intervalMin / 60)}h`}
                  </td>
                  <td className="td whitespace-nowrap text-muted">{relativeTime(s.lastCheckedAt)}</td>
                  <td className="td">
                    {s.lastError ? (
                      <span className="text-block" title={s.lastError}>
                        {s.lastError.length > 34 ? `${s.lastError.slice(0, 34)}…` : s.lastError}
                      </span>
                    ) : (
                      <span className="text-muted">{s.lastStatus ?? "not checked"}</span>
                    )}
                  </td>
                  <td className="td">
                    <div className="flex justify-end gap-1">
                      <form action={checkSourceAction.bind(null, s.id)}>
                        <SubmitButton className="btn btn-sm btn-ghost" pendingLabel="…">
                          Check
                        </SubmitButton>
                      </form>
                      <form action={toggleSourceAction.bind(null, s.id)}>
                        <SubmitButton className="btn btn-sm btn-ghost" pendingLabel="…">
                          {s.enabled ? "Pause" : "Resume"}
                        </SubmitButton>
                      </form>
                      <form action={deleteSourceAction.bind(null, s.id)}>
                        <SubmitButton className="btn btn-sm btn-ghost" pendingLabel="…">
                          Remove
                        </SubmitButton>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {competitor.sources.length === 0 && (
                <tr>
                  <td className="td text-muted" colSpan={6}>
                    No sources yet — add one above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-9 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <SectionTitle>Insights</SectionTitle>
          {insights.length === 0 ? (
            <Empty
              title="No insights yet"
              body="Run a check to capture a baseline. Insights appear once a subsequent check finds a meaningful difference."
            />
          ) : (
            <div className="space-y-3">
              {insights.map((i) => (
                <InsightCard key={i.id} insight={i} showCompetitor={false} />
              ))}
            </div>
          )}
        </section>

        <div className="space-y-9">
          <section>
            <SectionTitle>Change timeline</SectionTitle>
            {changes.length === 0 ? (
              <p className="card px-4 py-6 text-center text-sm text-muted">Nothing captured yet.</p>
            ) : (
              <ol className="card divide-y divide-line">
                {changes.map((c) => {
                  const peak = c.insights.reduce((a, i) => Math.max(a, i.significance), 0);
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/changes/${c.id}`}
                        className="flex items-start gap-3 px-4 py-3 transition hover:bg-surface-2"
                      >
                        <span className="mt-1 shrink-0">
                          {peak > 0 ? <SeverityBar level={peak} /> : <span className="chip">—</span>}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">
                            {SOURCE_KIND_LABELS[c.source.kind as SourceKind] ?? c.source.kind}
                          </span>
                          <span className="block text-xs text-muted">
                            {c.changeType === "baseline"
                              ? "baseline captured"
                              : `+${c.addedCount} / −${c.removedCount} blocks`}
                            {" · "}
                            {relativeTime(c.detectedAt)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section>
            <SectionTitle right={<Link href="/reports" className="text-xs text-muted hover:text-foreground hover:underline">All →</Link>}>
              Reports
            </SectionTitle>
            {reports.length === 0 ? (
              <div className="card px-4 py-5 text-center">
                <p className="text-sm text-muted">No reports for {competitor.name} yet.</p>
                <div className="mt-3 flex justify-center">
                  <GenerateReportForm competitorId={competitor.id} label="Generate one" />
                </div>
              </div>
            ) : (
              <ul className="card divide-y divide-line">
                {reports.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/reports/${r.id}`}
                      className="block px-4 py-3 transition hover:bg-surface-2"
                    >
                      <span className="block text-sm font-medium">{r.title}</span>
                      <span className="block text-xs text-muted">{fullDate(r.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
