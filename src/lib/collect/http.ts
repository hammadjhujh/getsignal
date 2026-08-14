/**
 * Polite HTTP layer for collecting publicly available pages.
 *
 * Three guardrails, because we are fetching other people's sites on a schedule:
 *  - an honest, identifiable User-Agent
 *  - robots.txt is consulted and respected (cached per host)
 *  - at most one in-flight request per host, spaced by MIN_HOST_GAP_MS
 */

export const USER_AGENT =
  "CompetitiveIntelBot/1.0 (+monitoring publicly available pages; contact: admin@localhost)";

const REQUEST_TIMEOUT_MS = 20_000;
const MIN_HOST_GAP_MS = 1_500;
const MAX_BYTES = 4_000_000;
const ROBOTS_TTL_MS = 6 * 60 * 60 * 1000;

export type FetchResult = {
  ok: boolean;
  status: number;
  url: string;
  contentType: string;
  body: string;
  byteSize: number;
  error?: string;
};

const lastHostHit = new Map<string, number>();
const hostQueue = new Map<string, Promise<unknown>>();

/** Serialize and space out requests per host. */
function throttle<T>(host: string, task: () => Promise<T>): Promise<T> {
  const prior = hostQueue.get(host) ?? Promise.resolve();
  const run = prior.then(async () => {
    const since = Date.now() - (lastHostHit.get(host) ?? 0);
    if (since < MIN_HOST_GAP_MS) {
      await new Promise((r) => setTimeout(r, MIN_HOST_GAP_MS - since));
    }
    lastHostHit.set(host, Date.now());
    return task();
  });
  // Keep the chain alive even when a task rejects.
  hostQueue.set(
    host,
    run.catch(() => undefined),
  );
  return run;
}

async function rawFetch(url: string, accept: string): Promise<FetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: accept,
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    const contentType = res.headers.get("content-type") ?? "";
    const buf = await res.arrayBuffer();
    const sliced = buf.byteLength > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf;
    const body = new TextDecoder("utf-8", { fatal: false }).decode(sliced);

    return {
      ok: res.ok,
      status: res.status,
      url: res.url || url,
      contentType,
      body,
      byteSize: buf.byteLength,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: 0,
      url,
      contentType: "",
      body: "",
      byteSize: 0,
      error: message === "The operation was aborted." ? "timeout" : message,
    };
  } finally {
    clearTimeout(timer);
  }
}

type RobotsRules = { disallow: string[]; allow: string[]; fetchedAt: number };
const robotsCache = new Map<string, RobotsRules>();

function parseRobots(txt: string): RobotsRules {
  const rules: RobotsRules = { disallow: [], allow: [], fetchedAt: Date.now() };
  let applies = false;
  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const [rawKey, ...rest] = line.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();

    if (key === "user-agent") {
      const ua = value.toLowerCase();
      applies = ua === "*" || USER_AGENT.toLowerCase().includes(ua);
      continue;
    }
    if (!applies) continue;
    if (key === "disallow" && value) rules.disallow.push(value);
    if (key === "allow" && value) rules.allow.push(value);
  }
  return rules;
}

function pathMatches(pattern: string, path: string): boolean {
  // robots.txt wildcards: * matches any run, $ anchors the end.
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\\\$$/, "$");
  return new RegExp("^" + escaped).test(path);
}

async function getRobots(origin: string): Promise<RobotsRules> {
  const cached = robotsCache.get(origin);
  if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL_MS) return cached;

  const res = await rawFetch(`${origin}/robots.txt`, "text/plain,*/*");
  // Missing or broken robots.txt means "no restrictions expressed".
  const rules =
    res.ok && res.body ? parseRobots(res.body) : { disallow: [], allow: [], fetchedAt: Date.now() };
  robotsCache.set(origin, rules);
  return rules;
}

export async function isAllowedByRobots(url: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (process.env.RESPECT_ROBOTS === "false") return true;

  const rules = await getRobots(parsed.origin);
  const path = parsed.pathname + parsed.search;

  const longest = (patterns: string[]) =>
    patterns.filter((p) => pathMatches(p, path)).reduce((a, b) => (b.length > a.length ? b : a), "");

  const allow = longest(rules.allow);
  const disallow = longest(rules.disallow);
  if (!disallow) return true;
  // Most specific rule wins; ties go to allow.
  return allow.length >= disallow.length;
}

/** Fetch a page, throttled per host and gated on robots.txt. */
export async function politeFetch(url: string): Promise<FetchResult> {
  let host: string;
  try {
    host = new URL(url).host;
  } catch {
    return { ok: false, status: 0, url, contentType: "", body: "", byteSize: 0, error: "invalid url" };
  }

  const allowed = await isAllowedByRobots(url);
  if (!allowed) {
    return {
      ok: false,
      status: 0,
      url,
      contentType: "",
      body: "",
      byteSize: 0,
      error: "blocked by robots.txt",
    };
  }

  return throttle(host, () =>
    rawFetch(url, "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"),
  );
}

export function normalizeUrl(input: string): string {
  const withScheme = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  const u = new URL(withScheme);
  u.hash = "";
  return u.toString();
}

export function domainFromInput(input: string): string {
  const u = new URL(normalizeUrl(input.trim()));
  return u.host.replace(/^www\./, "");
}
