import { prisma } from "@/lib/db";
import { politeFetch } from "@/lib/collect/http";
import { extract, type Signals } from "@/lib/collect/extract";
import { diffText, renderDiff } from "@/lib/diff";
import { analyzeChange } from "@/lib/ai/analyze";
import { isAiConfigured } from "@/lib/ai/model";

/**
 * Monitoring pipeline.
 *
 *   due sources -> fetch -> extract -> compare to last snapshot
 *               -> (if changed) snapshot + change row -> AI analysis -> insights
 *
 * Every step is idempotent per source: an unchanged page writes no snapshot, so
 * running a sweep twice in a row costs two HTTP requests and nothing else.
 */

const CONCURRENCY = 4;
/** Diffs bigger than this are almost always a site redesign, not a message. */
const REDESIGN_SIMILARITY = 0.25;

export type SourceOutcome = {
  sourceId: string;
  url: string;
  competitor: string;
  status: "unchanged" | "changed" | "baseline" | "error" | "skipped";
  detail?: string;
  changeId?: string;
  insights?: number;
};

function parseSignals(raw: string | null): Signals | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Signals;
  } catch {
    return null;
  }
}

/** Fetch one source and persist a snapshot/change if the content moved. */
export async function checkSource(
  sourceId: string,
  opts: { analyze?: boolean } = {},
): Promise<SourceOutcome> {
  const analyze = opts.analyze ?? true;

  const source = await prisma.source.findUnique({
    where: { id: sourceId },
    include: { competitor: true },
  });
  if (!source) return { sourceId, url: "", competitor: "", status: "error", detail: "source not found" };

  const base: Omit<SourceOutcome, "status"> = {
    sourceId,
    url: source.url,
    competitor: source.competitor.name,
  };

  const res = await politeFetch(source.url);
  const checkedAt = new Date();

  // A robots.txt block is a permanent answer, not a transient failure: disable
  // the source so we stop asking rather than logging an error every sweep.
  if (res.error === "blocked by robots.txt") {
    await prisma.source.update({
      where: { id: sourceId },
      data: {
        enabled: false,
        lastCheckedAt: checkedAt,
        lastStatus: "blocked",
        lastError: "Disabled — this site's robots.txt disallows automated fetching of this path.",
      },
    });
    return { ...base, status: "skipped", detail: "blocked by robots.txt" };
  }

  if (!res.ok || !res.body) {
    await prisma.source.update({
      where: { id: sourceId },
      data: {
        lastCheckedAt: checkedAt,
        lastStatus: res.status ? `HTTP ${res.status}` : "error",
        lastError: res.error ?? `HTTP ${res.status}`,
      },
    });
    return { ...base, status: "error", detail: res.error ?? `HTTP ${res.status}` };
  }

  const extracted = extract(res.body, res.contentType, res.url);

  if (extracted.text.trim().length < 40) {
    await prisma.source.update({
      where: { id: sourceId },
      data: {
        lastCheckedAt: checkedAt,
        lastStatus: "empty",
        lastError: "page produced almost no extractable text (likely client-side rendered)",
      },
    });
    return { ...base, status: "error", detail: "no extractable text" };
  }

  const previous = await prisma.snapshot.findFirst({
    where: { sourceId },
    orderBy: { fetchedAt: "desc" },
  });

  await prisma.source.update({
    where: { id: sourceId },
    data: { lastCheckedAt: checkedAt, lastStatus: `HTTP ${res.status}`, lastError: null },
  });

  if (previous && previous.contentHash === extracted.contentHash) {
    return { ...base, status: "unchanged" };
  }

  const diff = previous
    ? diffText(previous.text, extracted.text)
    : { added: extracted.text.split("\n").filter(Boolean), removed: [], similarity: 0, trivial: false };

  // Content hash moved but nothing meaningful did — record the snapshot so the
  // baseline stays fresh, but don't manufacture a change.
  if (previous && diff.trivial) {
    await prisma.snapshot.create({
      data: {
        sourceId,
        competitorId: source.competitorId,
        httpStatus: res.status,
        title: extracted.title,
        text: extracted.text,
        contentHash: extracted.contentHash,
        signals: JSON.stringify(extracted.signals),
        byteSize: res.byteSize,
      },
    });
    return { ...base, status: "unchanged", detail: "cosmetic change only" };
  }

  const snapshot = await prisma.snapshot.create({
    data: {
      sourceId,
      competitorId: source.competitorId,
      httpStatus: res.status,
      title: extracted.title,
      text: extracted.text,
      contentHash: extracted.contentHash,
      signals: JSON.stringify(extracted.signals),
      byteSize: res.byteSize,
    },
  });

  const change = await prisma.change.create({
    data: {
      sourceId,
      competitorId: source.competitorId,
      fromSnapshotId: previous?.id ?? null,
      toSnapshotId: snapshot.id,
      changeType: previous ? "update" : "baseline",
      addedText: renderDiff({ added: diff.added, removed: [] }, 120),
      removedText: renderDiff({ added: [], removed: diff.removed }, 120),
      addedCount: diff.added.length,
      removedCount: diff.removed.length,
      similarity: diff.similarity,
    },
  });

  let insightCount = 0;
  if (analyze) {
    insightCount = await analyzeChangeRecord(change.id);
  }

  return {
    ...base,
    status: previous ? "changed" : "baseline",
    changeId: change.id,
    insights: insightCount,
    detail:
      previous && diff.similarity < REDESIGN_SIMILARITY
        ? "large diff — possible site redesign"
        : undefined,
  };
}

/** Run AI analysis for a stored change and persist the resulting insights. */
export async function analyzeChangeRecord(changeId: string): Promise<number> {
  const change = await prisma.change.findUnique({
    where: { id: changeId },
    include: {
      competitor: { include: { workspace: true } },
      source: true,
      fromSnapshot: { select: { signals: true } },
      toSnapshot: { select: { signals: true } },
    },
  });
  if (!change) return 0;

  if (!isAiConfigured()) {
    // Leave `analyzed` false so the change is picked up once a key is added.
    return 0;
  }

  const workspace = change.competitor.workspace;

  const history = await prisma.insight.findMany({
    where: { competitorId: change.competitorId, changeId: { not: changeId } },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { createdAt: true, category: true, headline: true },
  });

  const result = await analyzeChange({
    competitor: {
      name: change.competitor.name,
      domain: change.competitor.domain,
      description: change.competitor.description,
      tags: change.competitor.tags,
    },
    source: { kind: change.source.kind, label: change.source.label, url: change.source.url },
    workspace,
    diff: {
      added: change.addedText.split("\n").map((l) => l.replace(/^\+ /, "")).filter(Boolean),
      removed: change.removedText.split("\n").map((l) => l.replace(/^- /, "")).filter(Boolean),
      similarity: change.similarity,
    },
    beforeSignals: parseSignals(change.fromSnapshot?.signals ?? null),
    afterSignals: parseSignals(change.toSnapshot?.signals ?? null),
    history: history.map((h) => ({
      detectedAt: h.createdAt,
      category: h.category,
      headline: h.headline,
    })),
    isBaseline: change.changeType === "baseline",
  });

  if (!result.ok) return 0;

  if (result.insights.length > 0) {
    await prisma.insight.createMany({
      data: result.insights.map((i) => ({
        competitorId: change.competitorId,
        changeId: change.id,
        category: i.category,
        headline: i.headline,
        summary: i.summary,
        impact: i.impact,
        recommendation: i.recommendation,
        significance: i.significance,
        confidence: i.confidence,
        evidence: JSON.stringify(i.evidence),
      })),
    });
  }

  await prisma.change.update({ where: { id: changeId }, data: { analyzed: true } });
  return result.insights.length;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

export type SweepOptions = {
  trigger?: "manual" | "cron";
  /** Restrict the sweep to one workspace. Omitted only by the cron job. */
  workspaceId?: string;
  competitorId?: string;
  /** Ignore each source's interval and check everything. */
  force?: boolean;
  analyze?: boolean;
  limit?: number;
};

export async function runSweep(opts: SweepOptions = {}) {
  const {
    trigger = "manual",
    workspaceId,
    competitorId,
    force = false,
    analyze = true,
    limit = 60,
  } = opts;

  const candidates = await prisma.source.findMany({
    where: {
      enabled: true,
      competitor: {
        archived: false,
        ...(workspaceId ? { workspaceId } : {}),
        ...(competitorId ? { id: competitorId } : {}),
      },
    },
    include: { competitor: { select: { name: true } } },
    orderBy: [{ lastCheckedAt: { sort: "asc", nulls: "first" } }],
  });

  const now = Date.now();
  const due = candidates
    .filter((s) => {
      if (force) return true;
      if (!s.lastCheckedAt) return true;
      return now - s.lastCheckedAt.getTime() >= s.intervalMin * 60_000;
    })
    .slice(0, limit);

  const run = await prisma.monitorRun.create({ data: { trigger, workspaceId: workspaceId ?? null } });

  const outcomes = await mapLimit(due, CONCURRENCY, (s) => checkSource(s.id, { analyze }));

  const changesFound = outcomes.filter((o) => o.status === "changed" || o.status === "baseline").length;
  const insightsCreated = outcomes.reduce((a, o) => a + (o.insights ?? 0), 0);
  const errors = outcomes.filter((o) => o.status === "error").length;

  await prisma.monitorRun.update({
    where: { id: run.id },
    data: {
      finishedAt: new Date(),
      sourcesChecked: outcomes.length,
      changesFound,
      insightsCreated,
      errors,
      log: JSON.stringify(outcomes),
    },
  });

  return {
    runId: run.id,
    considered: candidates.length,
    checked: outcomes.length,
    changesFound,
    insightsCreated,
    errors,
    aiEnabled: isAiConfigured(),
    outcomes,
  };
}

/** Analyse changes that were captured while no AI key was configured. */
export async function analyzeBacklog(limit = 20, workspaceId?: string) {
  const pending = await prisma.change.findMany({
    where: { analyzed: false, ...(workspaceId ? { competitor: { workspaceId } } : {}) },
    orderBy: { detectedAt: "desc" },
    take: limit,
    select: { id: true },
  });

  let insights = 0;
  for (const c of pending) {
    insights += await analyzeChangeRecord(c.id);
  }
  return { processed: pending.length, insights };
}
