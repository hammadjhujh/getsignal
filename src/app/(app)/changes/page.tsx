import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { Empty, PageHeader, SeverityBar } from "@/components/ui";
import { SOURCE_KIND_LABELS, type SourceKind } from "@/lib/kinds";
import { fullDate, pathOf, relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ChangesPage() {
  const { workspace } = await requireAuth();

  const [changes, runs] = await Promise.all([
    prisma.change.findMany({
      where: { competitor: { workspaceId: workspace.id } },
      orderBy: { detectedAt: "desc" },
      take: 100,
      include: {
        competitor: { select: { id: true, name: true } },
        source: { select: { kind: true, url: true, label: true } },
        insights: { select: { significance: true } },
      },
    }),
    prisma.monitorRun.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { startedAt: "desc" },
      take: 6,
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Change log"
        subtitle="Every captured difference, analysed or not. This is the raw record behind the insights."
      />

      {runs.length > 0 && (
        <div className="mb-6 card overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Sweep</th>
                <th className="th">Trigger</th>
                <th className="th">Sources</th>
                <th className="th">Changes</th>
                <th className="th">Insights</th>
                <th className="th">Errors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="td whitespace-nowrap text-muted">{relativeTime(r.startedAt)}</td>
                  <td className="td text-muted">{r.trigger}</td>
                  <td className="td tabular-nums text-muted">{r.sourcesChecked}</td>
                  <td className="td tabular-nums text-muted">{r.changesFound}</td>
                  <td className="td tabular-nums text-muted">{r.insightsCreated}</td>
                  <td className={`td tabular-nums ${r.errors ? "text-skip" : "text-muted"}`}>
                    {r.errors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {changes.length === 0 ? (
        <Empty
          title="No changes captured yet"
          body="Add a competitor and run a check to capture baselines. The second check onwards is where changes start appearing."
        />
      ) : (
        <div className="card divide-y divide-line">
          {changes.map((c) => {
            const peak = c.insights.reduce((a, i) => Math.max(a, i.significance), 0);
            return (
              <Link
                key={c.id}
                href={`/changes/${c.id}`}
                className="flex items-start gap-4 px-4 py-3 transition hover:bg-surface-2"
              >
                <span className="mt-0.5 w-8 shrink-0">
                  {peak > 0 ? <SeverityBar level={peak} /> : <span className="text-xs text-muted">—</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {c.competitor.name}
                    <span className="ml-2 font-normal text-muted">
                      {SOURCE_KIND_LABELS[c.source.kind as SourceKind] ?? c.source.kind} ·{" "}
                      {pathOf(c.source.url)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {c.changeType === "baseline"
                      ? "baseline captured"
                      : `+${c.addedCount} added / −${c.removedCount} removed · ${(c.similarity * 100).toFixed(0)}% similar`}
                    {c.insights.length > 0
                      ? ` · ${c.insights.length} insight${c.insights.length === 1 ? "" : "s"}`
                      : c.analyzed
                        ? " · analysed, no signal"
                        : " · not yet analysed"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-muted">
                  <span className="block">{relativeTime(c.detectedAt)}</span>
                  <span className="block">{fullDate(c.detectedAt)}</span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
