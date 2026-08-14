import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { isAiConfigured, AI_SETUP_HINT } from "@/lib/ai/model";
import { Banner, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { GenerateReportForm } from "@/components/generate-report-form";
import { fullDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const { workspace } = await requireAuth();

  const [reports, competitors] = await Promise.all([
    prisma.report.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { competitor: { select: { id: true, name: true } } },
    }),
    prisma.competitor.findMany({
      where: { workspaceId: workspace.id, archived: false },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="A report synthesises a window of insights into a briefing: what moved, what it adds up to, and what to do."
      />

      {!isAiConfigured() && <Banner tone="warn">{AI_SETUP_HINT}</Banner>}

      <section className="mb-9 card px-4 py-4">
        <SectionTitle>New report</SectionTitle>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="mb-3 text-sm text-muted">
              <strong className="font-medium text-foreground">Landscape</strong> — compares every tracked
              competitor over the period and calls out patterns no single change shows.
            </p>
            <GenerateReportForm label="Generate landscape report" />
          </div>
          <div>
            <p className="mb-3 text-sm text-muted">
              <strong className="font-medium text-foreground">Single competitor</strong> — a deep read on
              one company. Generate these from the competitor&apos;s own page.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {competitors.length === 0 ? (
                <span className="text-sm text-muted">No competitors tracked yet.</span>
              ) : (
                competitors.map((c) => (
                  <Link key={c.id} href={`/competitors/${c.id}`} className="chip hover:text-foreground">
                    {c.name} →
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      <SectionTitle>Generated ({reports.length})</SectionTitle>
      {reports.length === 0 ? (
        <Empty
          title="No reports yet"
          body="Generate one once you have a few insights. Reports read best over a period with at least a handful of detected changes."
        />
      ) : (
        <div className="card divide-y divide-line">
          {reports.map((r) => (
            <Link
              key={r.id}
              href={`/reports/${r.id}`}
              className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-surface-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block text-xs text-muted">
                  {r.scope === "landscape" ? "Landscape" : (r.competitor?.name ?? "Competitor")} ·{" "}
                  {fullDate(r.createdAt)}
                  {r.model ? ` · ${r.model}` : ""}
                </span>
              </span>
              <span className="chip shrink-0">{r.scope}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
