"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";

export function SubmitButton({
  children,
  pendingLabel,
  className = "btn",
  title,
}: {
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className} title={title}>
      {pending ? (
        <>
          <Spinner />
          {pendingLabel ?? "Working…"}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Square spinner — a circle would be the only round thing in the design. */
export function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block size-2.5 animate-spin border-2 border-current border-t-transparent"
    />
  );
}

/**
 * Wraps a server action with useActionState so every form in the app reports
 * success or failure inline instead of silently reloading.
 */
export function ActionForm({
  action,
  children,
  className,
  messageClassName,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  messageClassName?: string;
}) {
  const [state, formAction] = useActionState(action, null);

  return (
    <form action={formAction} className={className}>
      {children}
      {state && (
        <p
          className={`mt-3 border-2 bg-surface px-3 py-2 font-mono text-[11px] uppercase leading-relaxed tracking-[0.06em] ${
            state.ok ? "border-pass text-pass" : "border-block text-block"
          } ${messageClassName ?? ""}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
