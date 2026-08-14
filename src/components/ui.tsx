/** Shared primitives. One file so the visual language stays consistent. */

import type { ReactNode } from "react";
import { SIGNIFICANCE_LABELS } from "@/lib/kinds";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="display max-w-3xl text-3xl leading-none">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="rule mt-3" />
      {subtitle && (
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">{subtitle}</p>
      )}
    </header>
  );
}

/** Section heading with a heavy rule — the main structural device between panels. */
export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-4 pb-2">
      <h2 className="display text-2xl leading-none">{children}</h2>
      {right}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
  flush = false,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`slab ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-line bg-surface-2 px-5 py-3">
          <div>
            {title && <h2 className="display text-sm leading-none">{title}</h2>}
            {subtitle && (
              <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted">{subtitle}</p>
            )}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
  big = false,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "neutral" | "pass" | "block" | "skip" | "signal";
  big?: boolean;
}) {
  const toneClass = {
    neutral: "text-foreground",
    pass: "text-pass",
    block: "text-block",
    skip: "text-skip",
    signal: "text-signal",
  }[tone];

  return (
    <div className="slab flex flex-col justify-between px-4 py-3.5">
      <div
        className={`display tabular ${big ? "text-4xl" : "text-2xl"} leading-none ${toneClass}`}
      >
        {value}
      </div>
      <div className="mt-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{label}</div>
        {hint && <div className="mt-0.5 text-[11px] text-muted">{hint}</div>}
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "pass" | "block" | "skip" | "fill" | "signal" | "solid";
}) {
  const map = {
    neutral: "border-line text-muted",
    pass: "border-pass text-pass",
    block: "border-block text-block",
    skip: "border-skip text-skip",
    fill: "border-fill text-fill",
    signal: "border-signal text-signal",
    solid: "border-edge bg-edge text-[#0a0a0a]",
  }[tone];

  return (
    <span
      className={`inline-flex items-center border-2 px-1.5 py-[1px] font-mono text-[10px] font-bold uppercase leading-[1.4] tracking-[0.08em] ${map}`}
    >
      {children}
    </span>
  );
}

const SEV_TONE: Record<number, string> = {
  1: "border-[var(--sev-1)] text-[var(--sev-1)]",
  2: "border-[var(--sev-2)] text-[var(--sev-2)]",
  3: "border-[var(--sev-3)] text-[var(--sev-3)]",
  4: "border-[var(--sev-4)] text-[var(--sev-4)]",
  5: "border-[var(--sev-5)] bg-[var(--sev-5)] text-[#0a0a0a]",
};

/** Significance badge. Level 5 inverts — a critical move should not be scannable past. */
export function Severity({ level, showLabel = true }: { level: number; showLabel?: boolean }) {
  const n = Math.min(5, Math.max(1, level));
  return (
    <span
      className={`inline-flex items-center gap-1.5 border-2 px-1.5 py-[1px] font-mono text-[10px] font-bold uppercase leading-[1.4] tracking-[0.08em] ${SEV_TONE[n]}`}
      title={`Significance ${n} of 5`}
    >
      <span>{n}</span>
      {showLabel && <span>{SIGNIFICANCE_LABELS[n]}</span>}
    </span>
  );
}

/** Compact five-notch meter for table rows. */
export function SeverityBar({ level }: { level: number }) {
  const n = Math.min(5, Math.max(1, level));
  return (
    <span className="inline-flex gap-[2px]" aria-label={`Significance ${n} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="h-3.5 w-[3px]"
          style={{ background: i <= n ? `var(--sev-${n})` : "var(--line)" }}
        />
      ))}
    </span>
  );
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 border-2 border-dashed border-line px-6 py-14 text-center">
      <div className="display text-lg leading-none">{title}</div>
      {body && <p className="max-w-xl text-sm leading-relaxed text-muted">{body}</p>}
      {action}
    </div>
  );
}

export function Banner({
  tone = "info",
  children,
}: {
  tone?: "info" | "warn" | "error" | "success";
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    info: "border-line text-muted",
    warn: "border-skip text-skip",
    error: "border-block text-block",
    success: "border-pass text-pass",
  };
  return (
    <div className={`mb-6 border-2 bg-surface px-4 py-3 text-sm ${styles[tone]}`}>{children}</div>
  );
}
