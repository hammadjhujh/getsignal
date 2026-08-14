import Link from "next/link";

/** Minimal chrome — no nav, because there is nothing to navigate to yet. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b-2 border-edge bg-bg">
        <div className="mx-auto flex max-w-[1100px] items-center gap-3 px-6 py-3">
          <Link href="/sign-in" className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center border-2 border-edge bg-signal font-mono text-base font-bold text-[#0a0a0a]">
              ◎
            </span>
            <span className="display text-lg leading-none">Signal</span>
          </Link>
          <div className="hidden border-l-2 border-line pl-4 font-mono text-[10px] uppercase leading-tight tracking-[0.12em] text-muted sm:block">
            competitive intelligence
            <br />
            for teams that ship
          </div>
          <div className="flex-1" />
          <Link
            href="/pricing"
            className="display border-2 border-line px-3.5 py-2 text-xs leading-none text-muted transition-colors hover:border-edge hover:text-foreground"
          >
            Pricing
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1100px] flex-1 px-6 py-12">{children}</main>

      <footer className="mx-auto w-full max-w-[1100px] px-6 pb-10">
        <div className="rule mb-4" />
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
          Signal only reads publicly available pages and obeys robots.txt.
        </p>
      </footer>
    </div>
  );
}
