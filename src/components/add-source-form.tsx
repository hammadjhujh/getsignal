"use client";

import { useState } from "react";
import { addSourceAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";
import { SOURCE_KINDS, SOURCE_KIND_LABELS } from "@/lib/kinds";

export function AddSourceForm({ competitorId }: { competitorId: string }) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
        + Add source
      </button>
    );
  }

  return (
    <div className="card mt-3 px-4 py-3.5">
      <ActionForm action={addSourceAction}>
        <input type="hidden" name="competitorId" value={competitorId} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[240px] flex-1">
            <label className="label" htmlFor="source-url">
              Page URL
            </label>
            <input
              id="source-url"
              name="url"
              className="input"
              placeholder="https://example.com/pricing"
              required
            />
          </div>
          <div className="w-40">
            <label className="label" htmlFor="source-kind">
              Type
            </label>
            <select id="source-kind" name="kind" className="input" defaultValue="other">
              {SOURCE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {SOURCE_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="w-40">
            <label className="label" htmlFor="source-label">
              Label
            </label>
            <input id="source-label" name="label" className="input" placeholder="Optional" />
          </div>
          <SubmitButton className="btn btn-primary" pendingLabel="Adding…">
            Add
          </SubmitButton>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </ActionForm>
    </div>
  );
}
