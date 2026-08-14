import Link from "next/link";
import { NavLinks } from "@/components/nav-links";
import { AccountMenu } from "@/components/account-menu";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/model";
import { planOf } from "@/lib/plans";

/** Everything under this layout requires a session. */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, workspace } = await requireAuth();

  const [competitors, newInsights] = await Promise.all([
    prisma.competitor.count({ where: { workspaceId: workspace.id, archived: false } }),
    prisma.insight.count({
      where: { status: "new", competitor: { workspaceId: workspace.id } },
    }),
  ]);

  const aiEnabled = isAiConfigured();
  const plan = planOf(workspace.plan);

  return (
    <>
      <header className="sticky top-0 z-20 border-b-2 border-edge bg-bg">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center border-2 border-edge bg-signal font-mono text-base font-bold text-[#0a0a0a]">
              ◎
            </span>
            <span className="display text-lg leading-none">Signal</span>
          </Link>

          <div className="hidden border-l-2 border-line pl-4 font-mono text-[10px] uppercase leading-tight tracking-[0.12em] text-muted lg:block">
            {competitors} / {plan.competitors} tracked
            <br />
            {newInsights} open signals
          </div>

          <div className="flex-1" />
          <NavLinks />

          <div className="flex items-center gap-2 border-2 border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]">
            <span className={`h-2.5 w-2.5 ${aiEnabled ? "bg-pass" : "bg-skip"}`} aria-hidden />
            <span className={aiEnabled ? "text-pass" : "text-skip"}>
              {aiEnabled ? "analyst live" : "analyst off"}
            </span>
          </div>

          <AccountMenu
            email={user.email}
            name={user.name}
            workspaceName={workspace.name}
            planName={plan.name}
          />
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-6 py-10">{children}</main>

      <footer className="mx-auto max-w-[1500px] px-6 pb-12">
        <div className="rule mb-4" />
        <p className="max-w-3xl font-mono text-[11px] uppercase leading-relaxed tracking-[0.08em] text-muted">
          Collection is limited to publicly reachable pages and obeys each site&apos;s robots.txt.
          Every insight carries the verbatim diff lines it was inferred from — open them before you
          act.
        </p>
      </footer>
    </>
  );
}
