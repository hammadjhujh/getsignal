"use client";

import { changePlanAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PLANS, PLAN_ORDER, planOf } from "@/lib/plans";

/** Usage meter — a bar that fills as you approach the plan's ceiling. */
function Meter({ label, used, cap }: { label: string; used: number; cap: number }) {
  const pct = Math.min(100, Math.round((used / cap) * 100));
  const tone = pct >= 100 ? "var(--block)" : pct >= 80 ? "var(--skip)" : "var(--signal)";

  return (
    <div>
      <div className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.12em]">
        <span className="text-muted">{label}</span>
        <span className="tabular text-foreground">
          {used} / {cap}
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full border-2 border-line">
        <div className="h-full" style={{ width: `${pct}%`, background: tone }} />
      </div>
    </div>
  );
}

export function PlanPicker({
  current,
  usage,
  canChange,
}: {
  current: string;
  usage: { competitors: number; reportsThisMonth: number; seats: number };
  canChange: boolean;
}) {
  const plan = planOf(current);

  return (
    <div className="slab p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center border-2 border-signal px-2 py-[2px] font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-signal">
          {plan.name}
        </span>
        <span className="text-sm text-muted">
          {plan.price === 0 ? "Free" : `$${plan.price} / month`} — {plan.tagline}
        </span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Meter label="Competitors" used={usage.competitors} cap={plan.competitors} />
        <Meter label="Reports this month" used={usage.reportsThisMonth} cap={plan.reportsPerMonth} />
        <Meter label="Seats" used={usage.seats} cap={plan.seats} />
      </div>

      <div className="rule my-5" />

      {canChange ? (
        <ActionForm action={changePlanAction}>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <label className="label" htmlFor="plan">
                Switch plan
              </label>
              <select id="plan" name="plan" className="input" defaultValue={plan.id}>
                {PLAN_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {PLANS[id].name} — {PLANS[id].price === 0 ? "free" : `$${PLANS[id].price}/mo`}
                  </option>
                ))}
              </select>
            </div>
            <SubmitButton className="btn" pendingLabel="Applying…">
              Apply
            </SubmitButton>
          </div>
          <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-muted">
            No payment processor is wired up in this build — the switch applies immediately so the
            limits can be exercised.
          </p>
        </ActionForm>
      ) : (
        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
          Only the workspace owner can change the plan.
        </p>
      )}
    </div>
  );
}
