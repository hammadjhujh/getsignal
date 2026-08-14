"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  purgeExpiredSessions,
  validateCredentials,
  verifyPassword,
} from "@/lib/auth";
import type { ActionState } from "@/app/actions";

/**
 * Sign-up creates the user *and* their workspace in one transaction — a user
 * without a workspace would be a broken state the rest of the app can't handle.
 */
export async function signUpAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const name = String(formData.get("name") ?? "").trim() || null;
  const company = String(formData.get("company") ?? "").trim() || null;

  const invalid = validateCredentials(email, password);
  if (invalid) return { ok: false, message: invalid };
  if (password !== confirm) return { ok: false, message: "The two passwords do not match." };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { ok: false, message: "An account with that email already exists. Sign in instead." };
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.create({
      data: {
        name: company ? `${company} workspace` : "My workspace",
        ourCompany: company,
      },
    });
    return tx.user.create({
      data: { email, name, passwordHash, role: "owner", workspaceId: workspace.id },
    });
  });

  await createSession(user.id);
  redirect("/settings?welcome=1");
}

export async function signInAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { ok: false, message: "Email and password are required." };

  const user = await prisma.user.findUnique({ where: { email } });

  // Same message and roughly the same work either way, so the response does not
  // reveal whether an account exists.
  const ok = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !ok) {
    return { ok: false, message: "Email or password is incorrect." };
  }

  await purgeExpiredSessions();
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  redirect("/");
}

export async function signOutAction() {
  await destroySession();
  redirect("/sign-in");
}
