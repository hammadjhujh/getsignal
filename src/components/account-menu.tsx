"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOutAction } from "@/app/auth-actions";
import { SubmitButton } from "@/components/forms";

export function AccountMenu({
  email,
  name,
  workspaceName,
  planName,
}: {
  email: string;
  name: string | null;
  workspaceName: string;
  planName: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = (name?.trim() || email).charAt(0).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="grid h-9 w-9 place-items-center border-2 border-line bg-surface-2 font-mono text-sm font-bold text-foreground transition-colors hover:border-edge"
        title={email}
      >
        {initial}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-2 w-64 border-2 border-edge bg-surface"
          style={{ boxShadow: "8px 8px 0 var(--line)" }}
        >
          <div className="border-b-2 border-line bg-surface-2 px-3 py-2.5">
            <div className="display text-xs leading-none">{name || "Account"}</div>
            <div className="mt-1.5 break-all font-mono text-[10px] text-muted">{email}</div>
          </div>

          <div className="border-b-2 border-line px-3 py-2.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              Workspace
            </div>
            <div className="mt-1 text-sm text-foreground">{workspaceName}</div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="inline-flex items-center border-2 border-signal px-1.5 py-[1px] font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-signal">
                {planName}
              </span>
              <Link
                href="/pricing"
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted underline hover:text-foreground"
              >
                Change plan
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 p-2">
            <Link href="/settings" className="btn btn-sm w-full">
              Settings
            </Link>
            <form action={signOutAction}>
              <SubmitButton className="btn btn-sm w-full" pendingLabel="…">
                Sign out
              </SubmitButton>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
