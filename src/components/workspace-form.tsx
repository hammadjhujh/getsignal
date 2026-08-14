"use client";

import { saveWorkspaceAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";

export function WorkspaceForm({
  initial,
}: {
  initial: {
    name: string;
    ourCompany: string;
    ourProduct: string;
    industry: string;
    context: string;
  };
}) {
  return (
    <div className="card px-4 py-4">
      <ActionForm action={saveWorkspaceAction}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ourCompany">
              Your company
            </label>
            <input
              id="ourCompany"
              name="ourCompany"
              className="input"
              defaultValue={initial.ourCompany}
              placeholder="Acme Inc"
            />
          </div>
          <div>
            <label className="label" htmlFor="ourProduct">
              Your product
            </label>
            <input
              id="ourProduct"
              name="ourProduct"
              className="input"
              defaultValue={initial.ourProduct}
              placeholder="Identity verification API"
            />
          </div>
          <div>
            <label className="label" htmlFor="industry">
              Industry / market
            </label>
            <input
              id="industry"
              name="industry"
              className="input"
              defaultValue={initial.industry}
              placeholder="KYC & fraud prevention"
            />
          </div>
          <div>
            <label className="label" htmlFor="name">
              Workspace name
            </label>
            <input
              id="name"
              name="name"
              className="input"
              defaultValue={initial.name}
              placeholder="My Workspace"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="label" htmlFor="context">
            Strategic context
          </label>
          <textarea
            id="context"
            name="context"
            rows={6}
            className="input resize-y font-normal"
            defaultValue={initial.context}
            placeholder={
              "Who you sell to, how you're priced, what you're betting on this year, and where you think you're weak.\n\nThe more specific this is, the more useful the 'why it matters' section of each insight becomes."
            }
          />
          <p className="mt-1.5 text-xs text-muted">
            This text is sent to the model with every analysis. Don&apos;t put secrets here that you
            wouldn&apos;t send to your AI provider.
          </p>
        </div>

        <div className="mt-4">
          <SubmitButton className="btn btn-primary" pendingLabel="Saving…">
            Save context
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
