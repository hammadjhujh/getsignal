import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { InsightCard } from "@/components/insight-card";
import { RunCheck } from "@/components/run-check";
import { CATEGORY_LABELS, INSIGHT_CATEGORIES, isInsightCategory } from "@/lib/kinds";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

const STATUS_TABS = [
  { key: "new", label: "New" },
  { key: "acknowledged", label: "Acknowledged" },
  { key: "dismissed", label: "Dismissed" },
  { key: "all", label: "All" },
] as const;

const MIN_OPTIONS = [
  { key: "1", label: "All significance" },
  { key: "3", label: "Notable and above" },
  { key: "4", label: "High and above" },
] as const;

function buildHref(
  current: Record<string, string | undefined>,
  patch: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...patch })) {
    if (v && v !== "") params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `/insights?${qs}` : "/insights";
}

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  const { workspace } = await requireAuth();
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "new";
  const category = typeof sp.category === "string" && isInsightCategory(sp.category) ? sp.category : "";
  const min = typeof sp.min === "string" && ["1", "3", "4"].includes(sp.min) ? sp.min : "1";
  const competitorId = typeof sp.competitor === "string" ? sp.competitor : "";

  const current = { status, category, min, competitor: competitorId };

  const where: Prisma.InsightWhereInput = {
    competitor: { workspaceId: workspace.id },
    ...(status === "all" ? {} : { status }),
    ...(category ? { category } : {}),
    ...(competitorId ? { competitorId } : {}),
    significance: { gte: Number(min) },
  };

  const [insights, competitors, counts] = await Promise.all([
    prisma.insight.findMany({
      where,
      orderBy: [{ significance: "desc" }, { createdAt: "desc" }],
      take: 60,
      include: {
        competitor: { select: { id: true, name: true } },
        change: { include: { source: { select: { kind: true, url: true, label: true } } } },
      },
    }),
    prisma.competitor.findMany({
      where: { workspaceId: workspace.id, archived: false },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.insight.groupBy({
      by: ["status"],
      where: { competitor: { workspaceId: workspace.id } },
      _count: { _all: true },
    }),
  ]);

  const countFor = (key: string) =>
    key === "all"
      ? counts.reduce((a, c) => a + c._count._all, 0)
      : (counts.find((c) => c.status === key)?._count._all ?? 0);

  return (
    <>
      <PageHeader
        title="Insights"
        subtitle="Every insight is an AI reading of one detected change, grounded in evidence you can open and check."
        actions={<RunCheck force label="Run check" />}
      />

      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap items-center gap-1">
          {STATUS_TABS.map((t) => (
            <Link
              key={t.key}
              href={buildHref(current, { status: t.key })}
              className={` px-2.5 py-1.5 text-sm transition ${
                status === t.key ? "bg-surface-2 font-medium text-foreground" : "text-muted hover:text-foreground"
              }`}
            >
              {t.label}
              <span className="ml-1.5 text-xs text-muted tabular-nums">{countFor(t.key)}</span>
            </Link>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {MIN_OPTIONS.map((o) => (
            <Link
              key={o.key}
              href={buildHref(current, { min: o.key })}
              className={`chip transition ${min === o.key ? "border-signal/50 text-foreground" : "hover:text-foreground"}`}
            >
              {o.label}
            </Link>
          ))}
          <span className="mx-1 text-border">|</span>
          <Link
            href={buildHref(current, { category: "" })}
            className={`chip transition ${!category ? "border-signal/50 text-foreground" : "hover:text-foreground"}`}
          >
            All categories
          </Link>
          {INSIGHT_CATEGORIES.filter((c) => c !== "noise").map((c) => (
            <Link
              key={c}
              href={buildHref(current, { category: c })}
              className={`chip transition ${category === c ? "border-signal/50 text-foreground" : "hover:text-foreground"}`}
            >
              {CATEGORY_LABELS[c]}
            </Link>
          ))}
        </div>

        {competitors.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Link
              href={buildHref(current, { competitor: "" })}
              className={`chip transition ${!competitorId ? "border-signal/50 text-foreground" : "hover:text-foreground"}`}
            >
              All competitors
            </Link>
            {competitors.map((c) => (
              <Link
                key={c.id}
                href={buildHref(current, { competitor: c.id })}
                className={`chip transition ${competitorId === c.id ? "border-signal/50 text-foreground" : "hover:text-foreground"}`}
              >
                {c.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {insights.length === 0 ? (
        <Empty
          title="Nothing matches these filters"
          body="Try widening the significance threshold or switching to the All tab."
          action={
            <Link href="/insights" className="btn btn-sm mt-1">
              Reset filters
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {insights.map((i) => (
            <InsightCard key={i.id} insight={i} />
          ))}
        </div>
      )}
    </>
  );
}
