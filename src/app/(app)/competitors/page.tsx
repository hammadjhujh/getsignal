import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { PageHeader, SectionTitle, SeverityBar } from "@/components/ui";
import { AddCompetitorForm } from "@/components/add-competitor-form";
import { RunCheck } from "@/components/run-check";
import { parseTags, relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const PRIORITY_LABEL: Record<number, string> = {
  3: "Key threat",
  2: "Normal",
  1: "Watchlist",
};

export default async function CompetitorsPage() {
  const { workspace } = await requireAuth();

  const competitors = await prisma.competitor.findMany({
    where: { workspaceId: workspace.id },
    orderBy: [{ archived: "asc" }, { priority: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { sources: true, changes: true, insights: true } },
      sources: { select: { lastCheckedAt: true, enabled: true, lastError: true } },
      insights: { where: { status: "new" }, select: { significance: true } },
    },
  });

  const active = competitors.filter((c) => !c.archived);
  const archived = competitors.filter((c) => c.archived);

  return (
    <>
      <PageHeader
        title="Competitors"
        subtitle="Each competitor is a set of monitored public pages. Signal captures a baseline, then diffs every check against it."
        actions={active.length > 0 ? <RunCheck force label="Check all" /> : undefined}
      />

      <div className="mb-8">
        <AddCompetitorForm />
      </div>

      <SectionTitle>Tracked ({active.length})</SectionTitle>
      {active.length === 0 ? (
        <p className="card px-4 py-8 text-center text-sm text-muted">
          Nothing tracked yet — add a domain above.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Competitor</th>
                <th className="th">Priority</th>
                <th className="th">Sources</th>
                <th className="th">Changes</th>
                <th className="th">Open</th>
                <th className="th">Last checked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {active.map((c) => {
                const checked = c.sources
                  .map((s) => s.lastCheckedAt)
                  .filter((d): d is Date => Boolean(d))
                  .sort((a, b) => b.getTime() - a.getTime())[0];
                const errors = c.sources.filter((s) => s.enabled && s.lastError).length;
                const peak = c.insights.reduce((a, i) => Math.max(a, i.significance), 0);

                return (
                  <tr key={c.id} className="transition hover:bg-surface-2">
                    <td className="td">
                      <Link href={`/competitors/${c.id}`} className="font-medium hover:underline">
                        {c.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <a
                          href={`https://${c.domain}`}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="text-xs text-muted hover:text-muted hover:underline"
                        >
                          {c.domain}
                        </a>
                        {parseTags(c.tags).map((t) => (
                          <span key={t} className="chip">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="td text-muted">{PRIORITY_LABEL[c.priority] ?? "Normal"}</td>
                    <td className="td tabular-nums text-muted">
                      {c.sources.filter((s) => s.enabled).length}
                      {errors > 0 && (
                        <span className="ml-1.5 text-skip" title={`${errors} source(s) failing`}>
                          ⚠ {errors}
                        </span>
                      )}
                    </td>
                    <td className="td tabular-nums text-muted">{c._count.changes}</td>
                    <td className="td">
                      <span className="inline-flex items-center gap-2">
                        <span className="tabular-nums text-muted">{c.insights.length}</span>
                        {peak > 0 && <SeverityBar level={peak} />}
                      </span>
                    </td>
                    <td className="td whitespace-nowrap text-muted">{relativeTime(checked)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {archived.length > 0 && (
        <section className="mt-8">
          <SectionTitle>Archived ({archived.length})</SectionTitle>
          <div className="card divide-y divide-line">
            {archived.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <Link href={`/competitors/${c.id}`} className="flex-1 text-muted hover:text-foreground hover:underline">
                  {c.name} <span className="text-muted">— {c.domain}</span>
                </Link>
                <span className="text-xs text-muted">{c._count.insights} insight(s) retained</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
