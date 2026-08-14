/**
 * Auth values shared with client components. Kept out of `auth.ts` because that
 * module is `server-only` — importing it from a form would break the build.
 */

export const PASSWORD_MIN = 10;

export function validateCredentials(email: string, password: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  if (password.length < PASSWORD_MIN) {
    return `Password must be at least ${PASSWORD_MIN} characters.`;
  }
  return null;
}
