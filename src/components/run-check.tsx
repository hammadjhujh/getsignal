"use client";

import { runMonitorAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";

/**
 * Kicks off a monitoring sweep. `force` skips the per-source interval, which is
 * what you want when you have just added a competitor and don't want to wait.
 */
export function RunCheck({
  competitorId,
  force = false,
  label = "Run check",
  className = "btn btn-primary",
}: {
  competitorId?: string;
  force?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <ActionForm action={runMonitorAction} className="contents" messageClassName="basis-full">
      {competitorId && <input type="hidden" name="competitorId" value={competitorId} />}
      <input type="hidden" name="force" value={force ? "true" : "false"} />
      <SubmitButton className={className} pendingLabel="Checking sources…">
        {label}
      </SubmitButton>
    </ActionForm>
  );
}
