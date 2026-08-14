"use client";

import { useState } from "react";
import { addCompetitorAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";

export function AddCompetitorForm() {
  const [open, setOpen] = useState(false);

  return (
    <div className="card px-4 py-4">
      <ActionForm action={addCompetitorAction}>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="domain">
              Competitor domain
            </label>
            <input
              id="domain"
              name="domain"
              className="input"
              placeholder="stripe.com"
              autoComplete="off"
              required
            />
          </div>
          <SubmitButton className="btn btn-primary" pendingLabel="Discovering sources…">
            Add & discover
          </SubmitButton>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            {open ? "Fewer options" : "More options"}
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-muted">
          Signal reads the homepage and looks for pricing, product, blog, changelog, careers and
          social pages, honouring the site&apos;s robots.txt.
        </p>

        {open && (
          <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">
                Display name
              </label>
              <input id="name" name="name" className="input" placeholder="Auto-detected from title" />
            </div>
            <div>
              <label className="label" htmlFor="tags">
                Tags (comma separated)
              </label>
              <input id="tags" name="tags" className="input" placeholder="direct, enterprise" />
            </div>
            <div>
              <label className="label" htmlFor="priority">
                Priority
              </label>
              <select id="priority" name="priority" className="input" defaultValue="2">
                <option value="3">Key threat — watch closely</option>
                <option value="2">Normal</option>
                <option value="1">Watchlist only</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="description">
                Notes
              </label>
              <input
                id="description"
                name="description"
                className="input"
                placeholder="What they do, how they overlap with us"
              />
            </div>
          </div>
        )}
      </ActionForm>
    </div>
  );
}
