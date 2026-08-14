import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { SignInForm } from "@/components/auth-forms";

export const dynamic = "force-dynamic";

export default async function SignInPage() {
  if (await getAuth()) redirect("/");

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,420px)_1fr] lg:gap-16">
      <section>
        <h1 className="display text-4xl leading-none">Sign in</h1>
        <div className="rule mt-3" />
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Pick up where your competitors left off.
        </p>

        <div className="slab mt-6 p-5">
          <SignInForm />
        </div>

        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
          No account?{" "}
          <Link href="/sign-up" className="text-signal underline">
            Create one
          </Link>
        </p>
      </section>

      <section className="hidden lg:block">
        <div className="slab slab-hard p-6">
          <h2 className="display text-xl leading-none">What runs while you are away</h2>
          <ol className="mt-5 space-y-4">
            {[
              ["01", "Collect", "Pricing, product, blog, changelog and careers pages are fetched on a schedule."],
              ["02", "Diff", "Each capture is normalized and compared to the last, so churn is not noise."],
              ["03", "Analyse", "Real differences go to a model that says what changed and why it matters."],
              ["04", "Brief", "Insights roll up into a report you can take into a Monday meeting."],
            ].map(([n, title, body]) => (
              <li key={n} className="flex gap-4">
                <span className="display tabular text-2xl leading-none text-signal">{n}</span>
                <span>
                  <span className="display block text-sm leading-none">{title}</span>
                  <span className="mt-1.5 block text-sm leading-relaxed text-muted">{body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
