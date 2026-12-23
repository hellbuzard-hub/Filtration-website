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

/** Sends someone who is already signed in past the sign-in and sign-up forms. */
export async function skipIfSignedIn(to: string) {
  const session = await auth();
  // The proxy sends customers here from /admin, so sending them back would loop.
  if (session?.user && (session.user.role === "ADMIN" || !to.startsWith("/admin"))) redirect(to);
}

export async function requireUser(callbackUrl = "/account") {
  const session = await auth();
  if (!session?.user) redirect(`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return session;
}
