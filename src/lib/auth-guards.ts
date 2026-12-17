import "server-only";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";

/**
 * The signed-in session, or null. Waits for the request first: Auth.js makes
 * random values when there's no session cookie, which can't be part of a
 * prerendered page.
 */
export async function currentSession() {
  await connection();
  return auth();
}

/**
 * Defence in depth: the proxy blocks /admin for non-admins, but every admin
 * page, server action and API route must ALSO call this — proxies can be
 * bypassed by misconfigured matchers, and server actions are POST endpoints
 * reachable from any page.
 */
export async function requireAdmin(callbackUrl = "/admin/payments") {
  const session = await currentSession();
  if (!session?.user) redirect(`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  if (session.user.role !== "ADMIN") forbidden();
  return session;
}

export async function requireUser(callbackUrl = "/account") {
  const session = await currentSession();
  if (!session?.user) redirect(`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return session;
}
