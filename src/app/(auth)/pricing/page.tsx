import Link from "next/link";
import { PLANS, PLAN_ORDER } from "@/lib/plans";

export const metadata = { title: "PRICING — SIGNAL" };

function cadence(min: number): string {
  if (min >= 1440) return `every ${Math.round(min / 1440)}d`;
  return `every ${Math.round(min / 60)}h`;
}

export default function PricingPage() {
  return (
    <>
      <header className="mb-10">
        <h1 className="display text-4xl leading-none">Pricing</h1>
        <div className="rule mt-3" />
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          Priced on how many competitors you watch and how fast you need to know. Every plan
          includes the full analysis pipeline — the cheaper tiers check less often, they are not a
          worse product.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id];
          const featured = id === "pro";
          return (
            <section key={id} className={featured ? "slab slab-hard p-6" : "slab p-6"}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="display text-xl leading-none">{plan.name}</h2>
                {featured && (
                  <span className="inline-flex items-center border-2 border-signal px-1.5 py-[1px] font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-signal">
                    Most teams
                  </span>
                )}
              </div>

              <div className="mt-5 flex items-baseline gap-2">
                <span className="display tabular text-4xl leading-none">
                  {plan.price === null ? "Talk" : `$${plan.price}`}
                </span>
                {plan.price !== null && plan.price > 0 && (
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                    / month
                  </span>
                )}
              </div>

              <p className="mt-3 min-h-[40px] text-sm leading-relaxed text-muted">{plan.tagline}</p>

              <div className="rule my-5" />

              <dl className="space-y-2 font-mono text-[11px] uppercase tracking-[0.08em]">
                {[
                  ["Competitors", String(plan.competitors)],
                  ["Sources each", String(plan.sourcesPerCompetitor)],
                  ["Check cadence", cadence(plan.minIntervalMin)],
                  ["Reports / month", String(plan.reportsPerMonth)],
                  ["Seats", String(plan.seats)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-muted">{k}</dt>
                    <dd className="tabular text-foreground">{v}</dd>
                  </div>
                ))}
              </dl>

              <ul className="mt-5 space-y-2.5">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-3 text-sm text-muted">
                    <span
                      className={`mt-[3px] inline-block h-3 w-3 shrink-0 ${
                        featured ? "bg-signal" : "bg-line"
                      }`}
                      aria-hidden
                    />
                    {f}
                  </li>
                ))}
              </ul>

              <Link
                href="/sign-up"
                className={`btn mt-6 w-full ${featured ? "btn-primary" : ""}`}
              >
                {plan.price === 0 ? "Start free" : `Start ${plan.name}`}
              </Link>
            </section>
          );
        })}
      </div>

      <section className="slab mt-10 p-6">
        <h2 className="display text-xl leading-none">Why this shape</h2>
        <div className="mt-5 grid gap-6 sm:grid-cols-3">
          {[
            [
              "Cost scales with checks",
              "Each monitored source is an HTTP fetch plus, when it actually changes, one model call. Competitor count × cadence is the real cost driver, so that is what the price is tied to.",
            ],
            [
              "Free tier is a real trial",
              "Three competitors is enough to see whether the insights are worth reading. A crippled free tier would only prove that the crippled version is useless.",
            ],
            [
              "Seats are not the meter",
              "Intelligence is worth more when the whole team reads it. Charging per seat would push teams to share one login and defeat the point.",
            ],
          ].map(([title, body]) => (
            <div key={title}>
              <h3 className="display text-sm leading-none">{title}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
