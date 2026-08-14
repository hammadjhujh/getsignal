import * as cheerio from "cheerio";
import { politeFetch } from "./http";
import type { SourceKind } from "@/lib/kinds";

/**
 * Given only a domain, work out which surfaces are worth watching.
 *
 * Strategy: read the homepage once, mine its links against per-kind patterns,
 * pick up any declared RSS/Atom feeds, and fall back to probing a short list of
 * conventional paths for the kinds we didn't find.
 */

export type DiscoveredSource = {
  kind: SourceKind;
  label: string;
  url: string;
  /** How we found it — useful in the UI so the user can sanity-check. */
  via: "homepage-link" | "feed" | "probe" | "default";
};

type Pattern = { kind: SourceKind; label: string; re: RegExp; probes: string[] };

const PATTERNS: Pattern[] = [
  {
    kind: "pricing",
    label: "Pricing",
    re: /\/(?:pricing|plans|price|pricing-plans|subscribe|packages)\/?$/i,
    probes: ["/pricing", "/plans", "/pricing/"],
  },
  {
    kind: "product",
    label: "Product",
    re: /\/(?:product|products|features|platform|solutions|how-it-works)\/?$/i,
    probes: ["/product", "/features", "/platform"],
  },
  {
    kind: "blog",
    label: "Blog",
    re: /\/(?:blog|insights|resources\/blog|articles|posts)\/?$/i,
    probes: ["/blog", "/blog/", "/insights"],
  },
  {
    kind: "changelog",
    label: "Changelog",
    re: /\/(?:changelog|releases|release-notes|whats-new|updates)\/?$/i,
    probes: ["/changelog", "/releases", "/whats-new"],
  },
  {
    kind: "careers",
    label: "Job postings",
    re: /\/(?:careers|jobs|join-us|work-with-us|open-positions|hiring)\/?$/i,
    probes: ["/careers", "/jobs", "/careers/"],
  },
  {
    kind: "news",
    label: "News / press",
    re: /\/(?:news|press|newsroom|press-releases|media)\/?$/i,
    probes: ["/news", "/press", "/newsroom"],
  },
  {
    kind: "docs",
    label: "Docs",
    re: /\/(?:docs|documentation|developers|api)\/?$/i,
    probes: ["/docs", "/documentation"],
  },
];

const SOCIAL_HOSTS: { re: RegExp; label: string }[] = [
  { re: /(?:^|\.)linkedin\.com$/i, label: "LinkedIn" },
  { re: /(?:^|\.)(?:twitter|x)\.com$/i, label: "X / Twitter" },
  { re: /(?:^|\.)youtube\.com$/i, label: "YouTube" },
  { re: /(?:^|\.)github\.com$/i, label: "GitHub" },
  { re: /(?:^|\.)facebook\.com$/i, label: "Facebook" },
  { re: /(?:^|\.)instagram\.com$/i, label: "Instagram" },
];

function tidy(u: string): string {
  const url = new URL(u);
  url.hash = "";
  url.search = "";
  // Trailing slash normalization keeps /pricing and /pricing/ from both being added.
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

export async function discoverSources(domain: string): Promise<{
  sources: DiscoveredSource[];
  siteTitle: string | null;
  siteDescription: string | null;
  reachable: boolean;
  note?: string;
}> {
  const origin = `https://${domain}`;
  const found = new Map<string, DiscoveredSource>();

  const add = (s: DiscoveredSource) => {
    const url = tidy(s.url);
    if (!found.has(url)) found.set(url, { ...s, url });
  };

  add({ kind: "homepage", label: "Homepage", url: origin, via: "default" });

  const home = await politeFetch(origin);
  if (!home.ok || !home.body) {
    return {
      sources: [...found.values()],
      siteTitle: null,
      siteDescription: null,
      reachable: false,
      note: home.error ?? `homepage returned HTTP ${home.status}`,
    };
  }

  const $ = cheerio.load(home.body);
  const siteTitle = $("title").first().text().trim() || null;
  const siteDescription =
    ($("meta[name='description']").attr("content") ??
      $("meta[property='og:description']").attr("content") ??
      "").trim() || null;

  // 1. Declared feeds — the most reliable signal a site gives us.
  $("link[rel='alternate']").each((_, el) => {
    const type = ($(el).attr("type") ?? "").toLowerCase();
    const href = $(el).attr("href");
    if (!href || !/rss|atom|xml/.test(type)) return;
    try {
      const url = new URL(href, home.url).toString();
      add({
        kind: "blog",
        label: $(el).attr("title")?.trim() || "Feed",
        url,
        via: "feed",
      });
    } catch {
      /* ignore malformed hrefs */
    }
  });

  // 2. Homepage links matched against known surface patterns.
  const seenKinds = new Set<SourceKind>(["homepage"]);
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || /^(?:#|mailto:|tel:|javascript:)/i.test(href)) return;
    let url: URL;
    try {
      url = new URL(href, home.url);
    } catch {
      return;
    }
    if (!/^https?:$/.test(url.protocol)) return;

    const sameSite =
      url.host === new URL(origin).host ||
      url.host.replace(/^www\./, "") === domain ||
      url.host.endsWith(`.${domain}`);

    if (sameSite) {
      for (const p of PATTERNS) {
        if (p.re.test(url.pathname)) {
          add({ kind: p.kind, label: p.label, url: url.toString(), via: "homepage-link" });
          seenKinds.add(p.kind);
        }
      }
      return;
    }

    // Off-site: social profiles and hosted job boards.
    for (const s of SOCIAL_HOSTS) {
      if (s.re.test(url.host)) {
        // Only profile-level links, not deep share URLs.
        const depth = url.pathname.split("/").filter(Boolean).length;
        if (depth <= 2) {
          add({ kind: "social", label: s.label, url: url.toString(), via: "homepage-link" });
        }
      }
    }
    if (/greenhouse\.io|lever\.co|workable\.com|ashbyhq\.com|bamboohr\.com|jobs\.|recruitee\.com/i.test(url.host)) {
      add({ kind: "careers", label: "Job board", url: url.toString(), via: "homepage-link" });
      seenKinds.add("careers");
    }
  });

  // 3. Probe conventional paths for kinds the homepage didn't link.
  const missing = PATTERNS.filter(
    (p) => !seenKinds.has(p.kind) && ["pricing", "careers", "blog", "changelog"].includes(p.kind),
  );
  for (const p of missing) {
    for (const path of p.probes) {
      const candidate = `${origin}${path}`;
      const res = await politeFetch(candidate);
      if (res.ok && res.body.length > 500) {
        add({ kind: p.kind, label: p.label, url: res.url, via: "probe" });
        break;
      }
    }
  }

  return {
    sources: [...found.values()],
    siteTitle,
    siteDescription,
    reachable: true,
  };
}
