import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { SignUpForm } from "@/components/auth-forms";
import { PLANS } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  if (await getAuth()) redirect("/");
  const free = PLANS.free;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,460px)_1fr] lg:gap-16">
      <section>
        <h1 className="display text-4xl leading-none">Create account</h1>
        <div className="rule mt-3" />
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Starts on {free.name} — {free.competitors} competitors, daily checks, no card.
        </p>

        <div className="slab mt-6 p-5">
          <SignUpForm />
        </div>

        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
          Already have one?{" "}
          <Link href="/sign-in" className="text-signal underline">
            Sign in
          </Link>
        </p>
      </section>

      <section className="hidden lg:block">
        <div className="slab p-6">
          <h2 className="display text-xl leading-none">What you get on {free.name}</h2>
          <ul className="mt-5 space-y-3">
            {free.features.map((f) => (
              <li key={f} className="flex gap-3 text-sm text-muted">
                <span className="mt-[3px] inline-block h-3 w-3 shrink-0 bg-signal" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
          <div className="rule my-6" />
          <p className="text-sm leading-relaxed text-muted">
            The first thing to do after signing up is fill in your own business context in Settings.
            It is what turns &ldquo;they changed their pricing page&rdquo; into &ldquo;they just
            undercut your Pro tier by 20%&rdquo;.
          </p>
          <Link href="/pricing" className="btn mt-5">
            Compare plans
          </Link>
        </div>
      </section>
    </div>
  );
}
