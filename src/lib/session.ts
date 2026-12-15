import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signSession, verifySession, SessionUser, UserRole } from "./auth";
import { db } from "./db";

const AUTH_COOKIE_NAME = "bmu2_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

/**
 * Get current session user from incoming Next.js cookies and verify live DB status/tokenVersion.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = verifySession(token);
  if (!session) return null;

  const dbUser = await db.user.findUnique({
    where: { id: session.id },
    select: { status: true, lockedUntil: true, tokenVersion: true },
  });

  if (!dbUser || dbUser.status !== "ACTIVE") {
    return null;
  }
  if (dbUser.lockedUntil && dbUser.lockedUntil > new Date()) {
    return null;
  }
  if (
    session.tokenVersion !== undefined &&
    dbUser.tokenVersion !== session.tokenVersion
  ) {
    return null;
  }

  return session;
}

/**
 * Set session cookie in Next.js Server Action / Route
 */
export async function setSessionCookie(user: SessionUser) {
  const token = signSession(user);
  const cookieStore = cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/**
 * Clear session cookie (Logout)
 */
export async function clearSessionCookie() {
  const cookieStore = cookies();
  cookieStore.delete(AUTH_COOKIE_NAME);
}

/**
 * Enforce role on the server-side. Redirects to /login if unauthenticated,
 * or to /erisim-yok (403 page) if role is forbidden.
 */
export async function requireUserWithRole(allowedRoles: UserRole[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (!allowedRoles.includes(user.role)) {
    redirect("/erisim-yok");
  }
  return user;
}

