"use client";

import { generateReportAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";

/**
 * Omitting competitorId produces a cross-competitor landscape report;
 * passing one produces a deep read on that competitor.
 */
export function GenerateReportForm({
  competitorId,
  label = "Generate report",
  defaultDays = 30,
  compact = false,
}: {
  competitorId?: string;
  label?: string;
  defaultDays?: number;
  compact?: boolean;
}) {
  return (
    <ActionForm action={generateReportAction} className={compact ? "contents" : undefined}>
      {competitorId && <input type="hidden" name="competitorId" value={competitorId} />}
      <div className={compact ? "contents" : "flex flex-wrap items-end gap-2"}>
        {!compact && (
          <div className="w-44">
            <label className="label" htmlFor="days">
              Period
            </label>
            <select id="days" name="days" className="input" defaultValue={String(defaultDays)}>
              <option value="7">Last 7 days</option>
              <option value="14">Last 14 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last quarter</option>
            </select>
          </div>
        )}
        {compact && <input type="hidden" name="days" value={String(defaultDays)} />}
        <SubmitButton className="btn" pendingLabel="Writing report…">
          {label}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
