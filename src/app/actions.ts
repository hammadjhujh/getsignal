"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { addCompetitor, addSource } from "@/lib/competitors";
import { analyzeBacklog, analyzeChangeRecord, checkSource, runSweep } from "@/lib/monitor";
import { generateReport, type ReportInsight } from "@/lib/ai/report";
import { isAiConfigured } from "@/lib/ai/model";
import { planOf } from "@/lib/plans";

export type ActionState = { ok: boolean; message: string } | null;

function refresh() {
  revalidatePath("/", "layout");
}

/**
 * Every mutation re-derives the workspace from the session and scopes its query
 * by it, so a guessed id from another tenant simply finds nothing.
 */
async function ownedCompetitor(competitorId: string) {
  const { workspace } = await requireAuth();
  const competitor = await prisma.competitor.findFirst({
    where: { id: competitorId, workspaceId: workspace.id },
    select: { id: true },
  });
  return competitor ? workspace : null;
}

async function ownedSource(sourceId: string) {
  const { workspace } = await requireAuth();
  const source = await prisma.source.findFirst({
    where: { id: sourceId, competitor: { workspaceId: workspace.id } },
    select: { id: true },
  });
  return source ? workspace : null;
}

export async function addCompetitorAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { workspace } = await requireAuth();

  const domainOrUrl = String(formData.get("domain") ?? "").trim();
  if (!domainOrUrl) return { ok: false, message: "Enter a competitor domain." };

  const result = await addCompetitor({
    workspaceId: workspace.id,
    plan: workspace.plan,
    domainOrUrl,
    name: String(formData.get("name") ?? "") || undefined,
    description: String(formData.get("description") ?? "") || undefined,
    tags: String(formData.get("tags") ?? "") || undefined,
    priority: Number(formData.get("priority") ?? 2),
  });

  if (!result.ok) return { ok: false, message: result.error };

  refresh();
  return {
    ok: true,
    message:
      result.note ??
      `Tracking ${result.name} — found ${result.sourcesAdded} source${
        result.sourcesAdded === 1 ? "" : "s"
      } to monitor. Run a check to capture the baseline.`,
  };
}

export async function addSourceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { workspace } = await requireAuth();

  const competitorId = String(formData.get("competitorId") ?? "");
  const url = String(formData.get("url") ?? "").trim();
  if (!competitorId || !url) return { ok: false, message: "A URL is required." };

  const result = await addSource({
    workspaceId: workspace.id,
    plan: workspace.plan,
    competitorId,
    url,
    kind: String(formData.get("kind") ?? "other"),
    label: String(formData.get("label") ?? "") || undefined,
  });

  if (!result.ok) return { ok: false, message: result.error };
  refresh();
  return { ok: true, message: "Source added. It will be captured on the next check." };
}

export async function deleteSourceAction(sourceId: string) {
  if (!(await ownedSource(sourceId))) return;
  await prisma.source.delete({ where: { id: sourceId } });
  refresh();
}

export async function toggleSourceAction(sourceId: string) {
  if (!(await ownedSource(sourceId))) return;
  const source = await prisma.source.findUnique({ where: { id: sourceId } });
  if (!source) return;
  await prisma.source.update({
    where: { id: sourceId },
    data: { enabled: !source.enabled, ...(source.enabled ? {} : { lastError: null }) },
  });
  refresh();
}

export async function checkSourceAction(sourceId: string) {
  if (!(await ownedSource(sourceId))) return;
  await checkSource(sourceId);
  refresh();
}

export async function archiveCompetitorAction(competitorId: string) {
  if (!(await ownedCompetitor(competitorId))) return;
  await prisma.competitor.update({ where: { id: competitorId }, data: { archived: true } });
  refresh();
}

export async function restoreCompetitorAction(competitorId: string) {
  if (!(await ownedCompetitor(competitorId))) return;
  await prisma.competitor.update({ where: { id: competitorId }, data: { archived: false } });
  refresh();
}

export async function deleteCompetitorAction(competitorId: string) {
  if (!(await ownedCompetitor(competitorId))) return;
  await prisma.competitor.delete({ where: { id: competitorId } });
  refresh();
}

export async function runMonitorAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { workspace } = await requireAuth();

  const competitorId = String(formData.get("competitorId") ?? "") || undefined;
  if (competitorId && !(await ownedCompetitor(competitorId))) {
    return { ok: false, message: "Competitor not found." };
  }
  const force = formData.get("force") === "on" || formData.get("force") === "true";

  const result = await runSweep({
    trigger: "manual",
    workspaceId: workspace.id,
    competitorId,
    force,
  });
  refresh();

  if (result.checked === 0) {
    return {
      ok: true,
      message:
        result.considered === 0
          ? "No enabled sources to check yet. Add a competitor first."
          : `Nothing due yet — all ${result.considered} sources were checked recently. Use force to check anyway.`,
    };
  }

  const parts = [
    `Checked ${result.checked} source${result.checked === 1 ? "" : "s"}`,
    `${result.changesFound} change${result.changesFound === 1 ? "" : "s"}`,
    `${result.insightsCreated} insight${result.insightsCreated === 1 ? "" : "s"}`,
  ];
  if (result.errors) parts.push(`${result.errors} error${result.errors === 1 ? "" : "s"}`);
  if (!result.aiEnabled) parts.push("AI analysis skipped (no API key configured)");

  return { ok: true, message: parts.join(" · ") };
}

export async function analyzeBacklogAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const { workspace } = await requireAuth();
  if (!isAiConfigured()) {
    return { ok: false, message: "No AI key configured — set AI_GATEWAY_API_KEY in .env.local." };
  }
  const result = await analyzeBacklog(25, workspace.id);
  refresh();
  return {
    ok: true,
    message: `Analysed ${result.processed} pending change${
      result.processed === 1 ? "" : "s"
    } and produced ${result.insights} insight${result.insights === 1 ? "" : "s"}.`,
  };
}

export async function reanalyzeChangeAction(changeId: string) {
  const { workspace } = await requireAuth();
  if (!isAiConfigured()) return;

  const change = await prisma.change.findFirst({
    where: { id: changeId, competitor: { workspaceId: workspace.id } },
    select: { id: true },
  });
  if (!change) return;

  // Replace prior insights for this change so re-running doesn't duplicate them.
  await prisma.insight.deleteMany({ where: { changeId } });
  await analyzeChangeRecord(changeId);
  refresh();
}

export async function setInsightStatusAction(insightId: string, status: string) {
  const { workspace } = await requireAuth();
  const owned = await prisma.insight.findFirst({
    where: { id: insightId, competitor: { workspaceId: workspace.id } },
    select: { id: true },
  });
  if (!owned) return;

  await prisma.insight.update({ where: { id: insightId }, data: { status } });
  refresh();
}

export async function saveWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { workspace } = await requireAuth();

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: {
      name: String(formData.get("name") ?? "") || "My Workspace",
      ourCompany: String(formData.get("ourCompany") ?? "") || null,
      ourProduct: String(formData.get("ourProduct") ?? "") || null,
      industry: String(formData.get("industry") ?? "") || null,
      context: String(formData.get("context") ?? "") || null,
    },
  });
  refresh();
  return { ok: true, message: "Business context saved. Future analysis will use it." };
}

export async function changePlanAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { workspace, user } = await requireAuth();
  if (user.role !== "owner") {
    return { ok: false, message: "Only the workspace owner can change the plan." };
  }

  const requested = String(formData.get("plan") ?? "");
  const plan = planOf(requested);
  if (plan.id !== requested) return { ok: false, message: "Unknown plan." };

  // Downgrades must not leave the workspace over its new limits.
  const tracked = await prisma.competitor.count({
    where: { workspaceId: workspace.id, archived: false },
  });
  if (tracked > plan.competitors) {
    return {
      ok: false,
      message: `${plan.name} allows ${plan.competitors} competitors and you are tracking ${tracked}. Archive ${tracked - plan.competitors} first.`,
    };
  }

  await prisma.workspace.update({ where: { id: workspace.id }, data: { plan: plan.id } });
  refresh();
  return {
    ok: true,
    message: `Switched to ${plan.name}. (This build has no payment processor wired up — the plan is applied directly.)`,
  };
}

export async function generateReportAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { workspace } = await requireAuth();

  if (!isAiConfigured()) {
    return { ok: false, message: "No AI key configured — set AI_GATEWAY_API_KEY in .env.local." };
  }

  const competitorId = String(formData.get("competitorId") ?? "") || undefined;
  if (competitorId && !(await ownedCompetitor(competitorId))) {
    return { ok: false, message: "Competitor not found." };
  }

  const days = Math.max(1, Math.min(365, Number(formData.get("days") ?? 30)));
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - days * 86_400_000);

  const plan = planOf(workspace.plan);
  const monthStart = new Date(periodEnd.getFullYear(), periodEnd.getMonth(), 1);
  const usedThisMonth = await prisma.report.count({
    where: { workspaceId: workspace.id, createdAt: { gte: monthStart } },
  });
  if (usedThisMonth >= plan.reportsPerMonth) {
    return {
      ok: false,
      message: `${plan.name} includes ${plan.reportsPerMonth} reports per month and you have used ${usedThisMonth}. Upgrade to generate more.`,
    };
  }

  const competitors = await prisma.competitor.findMany({
    where: competitorId
      ? { id: competitorId, workspaceId: workspace.id }
      : { workspaceId: workspace.id, archived: false },
    orderBy: [{ priority: "desc" }, { name: "asc" }],
  });
  if (competitors.length === 0) return { ok: false, message: "No competitors to report on." };

  const insights = await prisma.insight.findMany({
    where: {
      competitorId: competitorId ? competitorId : { in: competitors.map((c) => c.id) },
      status: { not: "dismissed" },
      createdAt: { gte: periodStart, lte: periodEnd },
    },
    include: {
      competitor: { select: { name: true } },
      change: { include: { source: { select: { kind: true, url: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  const activity = await Promise.all(
    competitors.map(async (c) => ({
      name: c.name,
      changes: await prisma.change.count({
        where: { competitorId: c.id, detectedAt: { gte: periodStart, lte: periodEnd } },
      }),
      sources: await prisma.source.count({ where: { competitorId: c.id, enabled: true } }),
    })),
  );

  const reportInsights: ReportInsight[] = insights.map((i) => ({
    detectedAt: i.createdAt,
    competitorName: i.competitor.name,
    sourceKind: i.change?.source.kind ?? "unknown",
    sourceUrl: i.change?.source.url ?? "",
    category: i.category,
    headline: i.headline,
    summary: i.summary,
    impact: i.impact,
    recommendation: i.recommendation,
    significance: i.significance,
  }));

  const scope = competitorId ? "competitor" : "landscape";
  const result = await generateReport({
    scope,
    periodStart,
    periodEnd,
    workspace,
    competitors,
    insights: reportInsights,
    activity,
  });

  if (!result.ok) return { ok: false, message: `Report generation failed: ${result.reason}` };

  await prisma.report.create({
    data: {
      workspaceId: workspace.id,
      competitorId: competitorId ?? null,
      scope,
      title: result.title,
      markdown: result.markdown,
      periodStart,
      periodEnd,
      model: result.model,
    },
  });

  refresh();
  return { ok: true, message: `Report generated from ${reportInsights.length} insight(s).` };
}

export async function deleteReportAction(reportId: string) {
  const { workspace } = await requireAuth();
  const owned = await prisma.report.findFirst({
    where: { id: reportId, workspaceId: workspace.id },
    select: { id: true },
  });
  if (!owned) return;

  await prisma.report.delete({ where: { id: reportId } });
  refresh();
}
