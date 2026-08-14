/**
 * Billing tiers. The limits here are enforced in the product (see
 * `assertCanAddCompetitor`) so the pricing page and the code cannot drift.
 */

export type PlanId = "free" | "pro" | "business";

export type Plan = {
  id: PlanId;
  name: string;
  /** Monthly price in USD; null means "talk to us". */
  price: number | null;
  tagline: string;
  competitors: number;
  sourcesPerCompetitor: number;
  /** Fastest check cadence the plan allows, in minutes. */
  minIntervalMin: number;
  reportsPerMonth: number;
  seats: number;
  features: string[];
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Starter",
    price: 0,
    tagline: "Prove the loop on your three closest rivals.",
    competitors: 3,
    sourcesPerCompetitor: 5,
    minIntervalMin: 1440,
    reportsPerMonth: 2,
    seats: 1,
    features: [
      "Daily checks",
      "Automatic source discovery",
      "AI change analysis with evidence",
      "2 reports per month",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 79,
    tagline: "For a marketing or product team that owns the category.",
    competitors: 15,
    sourcesPerCompetitor: 15,
    minIntervalMin: 360,
    reportsPerMonth: 30,
    seats: 5,
    features: [
      "6-hourly checks",
      "Landscape + per-competitor reports",
      "Full change history and diffs",
      "5 seats",
      "Email digests",
    ],
  },
  business: {
    id: "business",
    name: "Business",
    price: 299,
    tagline: "Whole-market coverage with an audit trail.",
    competitors: 60,
    sourcesPerCompetitor: 40,
    minIntervalMin: 60,
    reportsPerMonth: 200,
    seats: 25,
    features: [
      "Hourly checks",
      "Unlimited reports in practice",
      "API access to changes and insights",
      "25 seats",
      "Priority support",
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ["free", "pro", "business"];

export function planOf(id: string): Plan {
  return PLANS[(id as PlanId) in PLANS ? (id as PlanId) : "free"];
}
