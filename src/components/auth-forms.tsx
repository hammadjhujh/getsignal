"use client";

import { signInAction, signUpAction } from "@/app/auth-actions";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PASSWORD_MIN } from "@/lib/auth-constants";

export function SignInForm() {
  return (
    <ActionForm action={signInAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          className="input"
          autoComplete="email"
          placeholder="you@company.com"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          autoComplete="current-password"
          required
        />
      </div>
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </ActionForm>
  );
}

export function SignUpForm() {
  return (
    <ActionForm action={signUpAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">
            Your name
          </label>
          <input id="name" name="name" className="input" autoComplete="name" placeholder="Optional" />
        </div>
        <div>
          <label className="label" htmlFor="company">
            Company
          </label>
          <input
            id="company"
            name="company"
            className="input"
            autoComplete="organization"
            placeholder="Optional"
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="email">
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          className="input"
          autoComplete="email"
          placeholder="you@company.com"
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            className="input"
            autoComplete="new-password"
            minLength={PASSWORD_MIN}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="confirm">
            Confirm
          </label>
          <input
            id="confirm"
            name="confirm"
            type="password"
            className="input"
            autoComplete="new-password"
            minLength={PASSWORD_MIN}
            required
          />
        </div>
      </div>

      <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-muted">
        Minimum {PASSWORD_MIN} characters.
      </p>

      <SubmitButton className="btn btn-primary w-full" pendingLabel="Creating account…">
        Create account
      </SubmitButton>
    </ActionForm>
  );
}
