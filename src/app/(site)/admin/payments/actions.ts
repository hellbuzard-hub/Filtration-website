"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-guards";
import { startWebhookCheck } from "@/lib/payments/webhook-check";
import { LIMITS, rateLimit } from "@/lib/rate-limit";

/**
 * Sends Stripe's test event: a Checkout session in setup mode, tagged with a
 * nonce and expired at once. Nothing is charged. Admins only.
 */
export async function sendTestEvent() {
  const session = await requireAdmin();
  if (!(await rateLimit(`webhook-check:${session.user.id}`, LIMITS.auth)).ok) {
    redirect("/admin/payments?sent=busy");
  }
  const result = await startWebhookCheck();
  redirect(`/admin/payments?sent=${result.ok ? "1" : result.reason}`);
}
