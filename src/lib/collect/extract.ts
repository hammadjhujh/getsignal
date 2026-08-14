import * as cheerio from "cheerio";
import { createHash } from "node:crypto";

/**
 * Turns a fetched document into (a) a normalized text body suitable for
 * diffing across time, and (b) structured signals we can compare numerically.
 *
 * The normalization matters more than it looks: raw HTML churns constantly
 * (build hashes, CSRF tokens, carousel order), which would otherwise produce a
 * "change" on every single check.
 */

export type Signals = {
  title?: string;
  description?: string;
  headings: string[];
  prices: string[];
  ctas: string[];
  listItems: string[];
  /** Feed/blog/careers entries, when the page is a list of things. */
  entries: { title: string; url?: string; date?: string }[];
  ogImage?: string;
  wordCount: number;
};

export type Extracted = {
  title: string | null;
  text: string;
  contentHash: string;
  signals: Signals;
};

const DROP_SELECTORS = [
  "script",
  "style",
  "noscript",
  "svg",
  "iframe",
  "template",
  "link",
  "meta",
  "nav",
  "header nav",
  "footer",
  "[aria-hidden='true']",
  "[role='navigation']",
  ".cookie",
  "#cookie",
  ".cookie-banner",
  "[class*='cookie-consent']",
].join(",");

const PRICE_RE =
  /(?:[$€£¥]\s?\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:USD|EUR|GBP|PKR|AED|INR)\b)(?:\s?\/\s?(?:mo|month|yr|year|user|seat|maand))?/gi;

const NOISE_LINE_RE =
  /^(?:cookie|we use cookies|accept all|manage preferences|skip to (?:main )?content|© ?\d{4}|all rights reserved|loading\.{0,3})/i;

/** Collapse whitespace, strip zero-width chars, normalize quotes. */
function clean(s: string): string {
  return s
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** Remove volatile substrings so identical content hashes identically. */
function stabilize(s: string): string {
  return s
    // ISO timestamps and clock times
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, "<ts>")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s?(?:am|pm)?\b/gi, "<time>")
    // cache-busting hashes and build ids
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hash>")
    // relative freshness counters
    .replace(/\b\d+\s+(?:seconds?|minutes?|hours?|days?)\s+ago\b/gi, "<ago>")
    .replace(/\b(?:read|reading) time:?\s*\d+\s*min\b/gi, "<readtime>");
}

function uniq(items: string[], limit: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const v = clean(raw);
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

function extractFeed($: cheerio.CheerioAPI): Extracted["signals"]["entries"] {
  const entries: Extracted["signals"]["entries"] = [];
  $("item, entry").each((_, el) => {
    const node = $(el);
    const title = clean(node.find("title").first().text());
    if (!title) return;
    const link =
      node.find("link").first().attr("href") || clean(node.find("link").first().text()) || undefined;
    const date =
      clean(node.find("pubDate, published, updated").first().text()) || undefined;
    entries.push({ title, url: link, date });
  });
  return entries.slice(0, 60);
}

function isFeed(contentType: string, body: string): boolean {
  if (/xml|rss|atom/i.test(contentType)) return true;
  return /^\s*<\?xml|<rss[\s>]|<feed[\s>]/i.test(body.slice(0, 400));
}

export function extract(
  body: string,
  contentType: string,
  pageUrl: string,
): Extracted {
  if (isFeed(contentType, body)) return extractFromFeed(body);
  return extractFromHtml(body, pageUrl);
}

function extractFromFeed(body: string): Extracted {
  const $ = cheerio.load(body, { xml: { xmlMode: true } });
  const entries = extractFeed($);
  const title =
    clean($("channel > title, feed > title").first().text()) || null;

  const lines = entries.map((e) =>
    [e.title, e.url ? `(${e.url})` : ""].filter(Boolean).join(" "),
  );
  const text = stabilize(lines.join("\n"));

  return {
    title,
    text,
    contentHash: hash(text),
    signals: {
      title: title ?? undefined,
      headings: entries.slice(0, 40).map((e) => e.title),
      prices: [],
      ctas: [],
      listItems: [],
      entries,
      wordCount: text.split(/\s+/).filter(Boolean).length,
    },
  };
}

function extractFromHtml(body: string, pageUrl: string): Extracted {
  const $ = cheerio.load(body);

  const title = clean($("title").first().text()) || null;
  const description =
    clean(
      $("meta[name='description']").attr("content") ??
        $("meta[property='og:description']").attr("content") ??
        "",
    ) || undefined;
  const ogImage = $("meta[property='og:image']").attr("content") || undefined;

  // Collect signals before pruning, so we don't lose nav-level CTAs entirely.
  const ctas = uniq(
    $("a.button, a.btn, button, [role='button'], a[class*='cta']")
      .map((_, el) => $(el).text())
      .get(),
    30,
  ).filter((t) => t.length > 1 && t.length < 60);

  $(DROP_SELECTORS).remove();

  const scope = $("main").length ? $("main") : $("body");

  const headings = uniq(
    scope
      .find("h1, h2, h3")
      .map((_, el) => $(el).text())
      .get(),
    60,
  );

  const listItems = uniq(
    scope
      .find("li")
      .map((_, el) => $(el).text())
      .get()
      .filter((t) => {
        const c = clean(t);
        return c.length > 3 && c.length < 200;
      }),
    120,
  );

  // Job-posting style pages: links that look like individual roles.
  const entries: Signals["entries"] = [];
  scope.find("a[href]").each((_, el) => {
    const node = $(el);
    const label = clean(node.text());
    if (label.length < 4 || label.length > 120) return;
    const href = node.attr("href");
    if (!href || /^(?:#|mailto:|tel:|javascript:)/i.test(href)) return;
    let abs: string | undefined;
    try {
      abs = new URL(href, pageUrl).toString();
    } catch {
      return;
    }
    entries.push({ title: label, url: abs });
  });

  const blocks: string[] = [];
  const seen = new Set<string>();
  scope
    .find("h1, h2, h3, h4, p, li, td, th, blockquote, figcaption, dt, dd, summary")
    .each((_, el) => {
      const tag = (el as { tagName?: string }).tagName ?? "";
      const raw = clean($(el).text());
      if (!raw || raw.length < 2) return;
      if (NOISE_LINE_RE.test(raw)) return;
      const prefix = /^h[1-4]$/.test(tag) ? "#".repeat(Number(tag[1])) + " " : "";
      const line = prefix + raw;
      const key = line.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      blocks.push(line);
    });

  // Some sites render everything into divs; fall back to the flattened body.
  if (blocks.length < 5) {
    const fallback = clean(scope.text());
    for (const chunk of fallback.split(/(?<=[.!?])\s+/)) {
      const line = clean(chunk);
      if (line.length > 20) blocks.push(line);
    }
  }

  const text = stabilize(blocks.join("\n"));
  const prices = uniq(text.match(PRICE_RE) ?? [], 40);

  return {
    title,
    text,
    contentHash: hash(text),
    signals: {
      title: title ?? undefined,
      description,
      headings,
      prices,
      ctas,
      listItems,
      entries: entries.slice(0, 80),
      ogImage,
      wordCount: text.split(/\s+/).filter(Boolean).length,
    },
  };
}

export function hash(s: string): string {
  return createHash("sha256").update(s).digest("hex").slice(0, 32);
}
