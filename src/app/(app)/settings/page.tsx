import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { ANALYSIS_MODEL, REPORT_MODEL, isAiConfigured } from "@/lib/ai/model";
import { Banner, PageHeader, SectionTitle, Stat } from "@/components/ui";
import { WorkspaceForm } from "@/components/workspace-form";
import { PlanPicker } from "@/components/plan-picker";
import { planOf } from "@/lib/plans";
import { fullDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { user, workspace } = await requireAuth();
  const sp = await searchParams;
  const welcome = sp.welcome === "1";

  const scope = { workspaceId: workspace.id };
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [counts, lastRun, reportsThisMonth, seatCount] = await Promise.all([
    Promise.all([
      prisma.competitor.count({ where: scope }),
      prisma.source.count({ where: { competitor: scope } }),
      prisma.snapshot.count({ where: { competitor: scope } }),
      prisma.change.count({ where: { competitor: scope } }),
      prisma.insight.count({ where: { competitor: scope } }),
      prisma.report.count({ where: scope }),
    ]),
    prisma.monitorRun.findFirst({
      where: { workspaceId: workspace.id },
      orderBy: { startedAt: "desc" },
    }),
    prisma.report.count({ where: { ...scope, createdAt: { gte: monthStart } } }),
    prisma.user.count({ where: { workspaceId: workspace.id } }),
  ]);

  const [competitors, sources, snapshots, changes, insights, reports] = counts;
  const aiEnabled = isAiConfigured();
  const plan = planOf(workspace.plan);

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Your business context is injected into every analysis prompt — it is the difference between “they changed their pricing” and “they undercut your Pro tier by 20%”."
      />

      {welcome && (
        <Banner tone="success">
          Account created. Fill in the context below first — it is what makes the analysis about
          you rather than about them.
        </Banner>
      )}

      <section className="mb-10">
        <SectionTitle>Your business</SectionTitle>
        <WorkspaceForm
          initial={{
            name: workspace.name,
            ourCompany: workspace.ourCompany ?? "",
            ourProduct: workspace.ourProduct ?? "",
            industry: workspace.industry ?? "",
            context: workspace.context ?? "",
          }}
        />
      </section>

      <section className="mb-10">
        <SectionTitle
          right={
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              signed in as {user.email}
            </span>
          }
        >
          Plan
        </SectionTitle>
        <PlanPicker
          current={workspace.plan}
          usage={{
            competitors,
            reportsThisMonth,
            seats: seatCount,
          }}
          canChange={user.role === "owner"}
        />
      </section>

      <section className="mb-10">
        <SectionTitle>AI configuration</SectionTitle>
        <div className="slab divide-y-2 divide-line text-sm">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className={`h-2.5 w-2.5 ${aiEnabled ? "bg-pass" : "bg-skip"}`} aria-hidden />
            <span className="flex-1">
              {aiEnabled ? "Analysis and reports enabled" : "Analysis disabled — no API key found"}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {process.env.AI_GATEWAY_API_KEY
                ? "via AI Gateway"
                : process.env.ANTHROPIC_API_KEY
                  ? "via Anthropic direct"
                  : "no provider"}
            </span>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 text-muted">Analysis model</span>
            <code className="font-mono text-xs">{ANALYSIS_MODEL}</code>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 text-muted">Report model</span>
            <code className="font-mono text-xs">{REPORT_MODEL}</code>
          </div>
          {!aiEnabled && (
            <div className="px-4 py-3 text-muted">
              <p>
                Add one of the following to <code className="font-mono text-xs">.env.local</code>{" "}
                and restart the dev server:
              </p>
              <pre className="mt-2 overflow-x-auto border-2 border-line bg-surface-2 p-3 font-mono text-xs text-muted">
                AI_GATEWAY_API_KEY=...{"\n"}# or{"\n"}ANTHROPIC_API_KEY=...
              </pre>
              <p className="mt-2 text-xs">
                Override the models with <code className="font-mono">ANALYSIS_MODEL</code> and{" "}
                <code className="font-mono">REPORT_MODEL</code>.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="mb-10">
        <SectionTitle>Monitoring</SectionTitle>
        <div className="slab divide-y-2 divide-line text-sm">
          {[
            ["Scheduled sweeps", "GET /api/cron/monitor"],
            ["Manual trigger", "POST /api/monitor"],
            [
              "robots.txt",
              process.env.RESPECT_ROBOTS === "false"
                ? "ignored (RESPECT_ROBOTS=false)"
                : "respected",
            ],
            [
              "Last sweep",
              lastRun
                ? `${fullDate(lastRun.startedAt)} — ${lastRun.sourcesChecked} source(s), ${lastRun.changesFound} change(s), ${lastRun.errors} error(s)`
                : "never",
            ],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex-1 text-muted">{label}</span>
              <code className="font-mono text-[11px] text-foreground">{value}</code>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>Stored data</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ["Competitors", competitors],
              ["Sources", sources],
              ["Snapshots", snapshots],
              ["Changes", changes],
              ["Insights", insights],
              ["Reports", reports],
            ] as const
          ).map(([label, value]) => (
            <Stat key={label} label={label} value={value} />
          ))}
        </div>
      </section>
    </>
  );
}
