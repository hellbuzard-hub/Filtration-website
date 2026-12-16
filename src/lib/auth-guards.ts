import "server-only";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/auth";

/**
 * Defence in depth: the proxy blocks /admin for non-admins, but every admin
 * page, server action and API route must ALSO call this — proxies can be
 * bypassed by misconfigured matchers, and server actions are POST endpoints
 * reachable from any page.
 */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/account/login?callbackUrl=/admin");
  if (session.user.role !== "ADMIN") forbidden();
  return session;
}

/** For route handlers: returns the session or null instead of throwing. */
export async function getAdminSession() {
  const session = await auth();
  return session?.user?.role === "ADMIN" ? session : null;
}

export async function requireUser(callbackUrl = "/account") {
  const session = await auth();
  if (!session?.user) redirect(`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return session;
}
