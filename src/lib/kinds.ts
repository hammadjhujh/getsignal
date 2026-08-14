/** The kinds of competitor surface the platform knows how to watch. */
export const SOURCE_KINDS = [
  "homepage",
  "pricing",
  "product",
  "blog",
  "changelog",
  "careers",
  "news",
  "social",
  "docs",
  "other",
] as const;

export type SourceKind = (typeof SOURCE_KINDS)[number];

export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  homepage: "Homepage",
  pricing: "Pricing",
  product: "Product",
  blog: "Blog",
  changelog: "Changelog",
  careers: "Job postings",
  news: "News / press",
  social: "Social",
  docs: "Docs",
  other: "Other",
};

/** What a change is fundamentally *about* — drives grouping in the UI and reports. */
export const INSIGHT_CATEGORIES = [
  "positioning",
  "pricing",
  "product",
  "marketing",
  "hiring",
  "partnership",
  "funding",
  "customers",
  "technology",
  "noise",
] as const;

export type InsightCategory = (typeof INSIGHT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<InsightCategory, string> = {
  positioning: "Positioning & messaging",
  pricing: "Pricing & packaging",
  product: "Product & features",
  marketing: "Marketing & campaigns",
  hiring: "Hiring & headcount",
  partnership: "Partnerships",
  funding: "Funding & corporate",
  customers: "Customers & proof",
  technology: "Technology stack",
  noise: "No strategic signal",
};

export const SIGNIFICANCE_LABELS: Record<number, string> = {
  1: "Noise",
  2: "Low",
  3: "Notable",
  4: "High",
  5: "Critical",
};

export function isSourceKind(v: string): v is SourceKind {
  return (SOURCE_KINDS as readonly string[]).includes(v);
}

export function isInsightCategory(v: string): v is InsightCategory {
  return (INSIGHT_CATEGORIES as readonly string[]).includes(v);
}
