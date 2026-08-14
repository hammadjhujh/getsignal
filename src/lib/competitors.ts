import { prisma } from "@/lib/db";
import { discoverSources } from "@/lib/collect/discover";
import { domainFromInput, normalizeUrl } from "@/lib/collect/http";
import { isSourceKind, type SourceKind } from "@/lib/kinds";
import { planOf } from "@/lib/plans";

/** Sensible default check cadence per surface, in minutes. */
const INTERVALS: Record<SourceKind, number> = {
  homepage: 1440,
  pricing: 720, // pricing moves matter most, check twice a day
  product: 1440,
  blog: 720,
  changelog: 720,
  careers: 1440,
  news: 720,
  social: 1440,
  docs: 2880,
  other: 1440,
};

export type AddCompetitorResult =
  | {
      ok: true;
      competitorId: string;
      name: string;
      domain: string;
      sourcesAdded: number;
      reachable: boolean;
      note?: string;
    }
  | { ok: false; error: string };

export async function addCompetitor(input: {
  workspaceId: string;
  plan: string;
  domainOrUrl: string;
  name?: string;
  description?: string;
  tags?: string;
  priority?: number;
}): Promise<AddCompetitorResult> {
  const plan = planOf(input.plan);
  const tracked = await prisma.competitor.count({
    where: { workspaceId: input.workspaceId, archived: false },
  });
  if (tracked >= plan.competitors) {
    return {
      ok: false,
      error: `${plan.name} tracks up to ${plan.competitors} competitors and you have ${tracked}. Archive one or upgrade your plan.`,
    };
  }

  let domain: string;
  try {
    domain = domainFromInput(input.domainOrUrl);
  } catch {
    return { ok: false, error: "That does not look like a valid domain or URL." };
  }
  if (!domain.includes(".")) return { ok: false, error: "Enter a full domain, e.g. stripe.com" };

  const existing = await prisma.competitor.findUnique({
    where: { workspaceId_domain: { workspaceId: input.workspaceId, domain } },
  });
  if (existing) {
    if (existing.archived) {
      await prisma.competitor.update({ where: { id: existing.id }, data: { archived: false } });
      return {
        ok: true,
        competitorId: existing.id,
        name: existing.name,
        domain,
        sourcesAdded: 0,
        reachable: true,
        note: "Restored a previously archived competitor.",
      };
    }
    return { ok: false, error: `${domain} is already being tracked.` };
  }

  const discovery = await discoverSources(domain);

  const fallbackName = domain.replace(/\.[a-z.]+$/i, "");
  const name =
    input.name?.trim() ||
    discovery.siteTitle?.split(/[|\-–—:·]/)[0].trim() ||
    fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1);

  const competitor = await prisma.competitor.create({
    data: {
      workspaceId: input.workspaceId,
      name,
      domain,
      description: input.description?.trim() || discovery.siteDescription || null,
      tags: input.tags?.trim() ?? "",
      priority: input.priority ?? 2,
      sources: {
        // Discovery is generous; the plan decides how many of those we keep and
        // how often they may be checked.
        create: discovery.sources.slice(0, plan.sourcesPerCompetitor).map((s) => ({
          kind: s.kind,
          label: s.label,
          url: s.url,
          intervalMin: Math.max(INTERVALS[s.kind] ?? 1440, plan.minIntervalMin),
          // Social profiles are almost entirely client-rendered, so a plain
          // fetch captures navigation chrome instead of posts. Surface them so
          // the user knows they exist, but don't monitor them by default.
          enabled: s.kind !== "social",
          ...(s.kind === "social"
            ? {
                lastStatus: "paused",
                lastError:
                  "Paused on add — social profiles usually need JavaScript to render. Enable only if this one serves static HTML.",
              }
            : {}),
        })),
      },
    },
    include: { sources: true },
  });

  return {
    ok: true,
    competitorId: competitor.id,
    name: competitor.name,
    domain,
    sourcesAdded: competitor.sources.length,
    reachable: discovery.reachable,
    note: discovery.reachable
      ? undefined
      : `Could not reach https://${domain} (${discovery.note}). The competitor was added — check the URL or add sources manually.`,
  };
}

export async function addSource(input: {
  workspaceId: string;
  plan: string;
  competitorId: string;
  url: string;
  kind: string;
  label?: string;
  intervalMin?: number;
}): Promise<{ ok: true; sourceId: string } | { ok: false; error: string }> {
  const plan = planOf(input.plan);

  const competitor = await prisma.competitor.findFirst({
    where: { id: input.competitorId, workspaceId: input.workspaceId },
    select: { id: true, _count: { select: { sources: true } } },
  });
  if (!competitor) return { ok: false, error: "Competitor not found in this workspace." };

  if (competitor._count.sources >= plan.sourcesPerCompetitor) {
    return {
      ok: false,
      error: `${plan.name} allows ${plan.sourcesPerCompetitor} sources per competitor. Remove one or upgrade.`,
    };
  }

  let url: string;
  try {
    url = normalizeUrl(input.url.trim());
  } catch {
    return { ok: false, error: "Invalid URL." };
  }

  const kind: SourceKind = isSourceKind(input.kind) ? input.kind : "other";

  const duplicate = await prisma.source.findFirst({
    where: { competitorId: input.competitorId, url },
  });
  if (duplicate) return { ok: false, error: "That URL is already monitored for this competitor." };

  const source = await prisma.source.create({
    data: {
      competitorId: input.competitorId,
      url,
      kind,
      label: input.label?.trim() || new URL(url).pathname.replace(/^\/|\/$/g, "") || "Page",
      intervalMin: Math.max(input.intervalMin ?? INTERVALS[kind] ?? 1440, plan.minIntervalMin),
    },
  });

  return { ok: true, sourceId: source.id };
}
