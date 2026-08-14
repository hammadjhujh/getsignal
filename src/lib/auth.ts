import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { prisma } from "@/lib/db";

/**
 * Email + password auth with server-side sessions.
 *
 * Deliberately dependency-free: scrypt from node:crypto for hashing, a random
 * 32-byte token in an httpOnly cookie for the session. The token is stored
 * hashed, so a database leak does not hand over live sessions.
 */

const scryptAsync = promisify(scrypt);

const SESSION_COOKIE = "signal_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SCRYPT_KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  const expected = Buffer.from(key, "hex");
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: { id: hashToken(token), userId, expiresAt },
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  }
  jar.delete(SESSION_COOKIE);
}

export type AuthContext = {
  user: { id: string; email: string; name: string | null; role: string };
  workspace: {
    id: string;
    name: string;
    plan: string;
    ourCompany: string | null;
    ourProduct: string | null;
    industry: string | null;
    context: string | null;
  };
};

/**
 * Resolves the current session. `cache` dedupes the lookup across every
 * component in a single render, so a page with five guarded sections still
 * makes one query.
 */
export const getAuth = cache(async (): Promise<AuthContext | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { include: { workspace: true } } },
  });
  if (!session) return null;

  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  const { user } = session;
  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    workspace: {
      id: user.workspace.id,
      name: user.workspace.name,
      plan: user.workspace.plan,
      ourCompany: user.workspace.ourCompany,
      ourProduct: user.workspace.ourProduct,
      industry: user.workspace.industry,
      context: user.workspace.context,
    },
  };
});

/** Guard for pages and server actions. Redirects to sign-in when signed out. */
export async function requireAuth(): Promise<AuthContext> {
  const auth = await getAuth();
  if (!auth) redirect("/sign-in");
  return auth;
}

/** Housekeeping — called opportunistically on sign-in. */
export async function purgeExpiredSessions(): Promise<void> {
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}

export { PASSWORD_MIN, validateCredentials } from "@/lib/auth-constants";
