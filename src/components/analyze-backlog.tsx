"use client";

import { analyzeBacklogAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";

export function AnalyzeBacklog() {
  return (
    <ActionForm action={analyzeBacklogAction} className="contents" messageClassName="basis-full">
      <SubmitButton className="btn btn-sm" pendingLabel="Analysing…">
        Analyse now
      </SubmitButton>
    </ActionForm>
  );
}
