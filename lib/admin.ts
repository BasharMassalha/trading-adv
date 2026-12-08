import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import {
  getSession,
  type SessionPayload,
} from "@/lib/auth";

/** Hardcoded primary admin — also overridable via ADMIN_EMAILS. */
const DEFAULT_ADMIN_EMAILS = ["masalhab8@gmail.com"];

function parseAdminEmails(): string[] {
  const fromEnv = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...DEFAULT_ADMIN_EMAILS, ...fromEnv])];
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return parseAdminEmails().includes(email.trim().toLowerCase());
}

export function isAdminSession(
  session: SessionPayload | null | undefined,
): boolean {
  if (!session || session.isGuest) return false;
  return isAdminEmail(session.email);
}

/** Page/API guard — throws if not the allowlisted admin. */
export async function requireAdmin(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new UnauthorizedError("Please sign in to continue.");
  }
  if (!isAdminSession(session)) {
    throw new ForbiddenError("Admin access required.");
  }
  return session;
}
