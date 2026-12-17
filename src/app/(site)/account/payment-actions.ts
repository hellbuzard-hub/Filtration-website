"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { ensureCustomer } from "@/lib/payments/card";
import { notReadyMessage, paymentReadiness } from "@/lib/payments/readiness";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { stripe } from "@/lib/stripe";
import { logError } from "@/lib/log";

export type CardSetupState = { error?: string };

/**
 * Sends the customer to Stripe's page to save a card for subscriptions and
 * Industrial service. The card number is entered there, never here; the
 * webhook (or the account page on return) stores Stripe's id and the last 4 digits.
 */
export async function startCardSetup(): Promise<CardSetupState> {
  const session = await requireUser("/account");
  if (!(await rateLimit(`card-setup:${session.user.id}`, LIMITS.checkout)).ok) {
    return { error: "Too many tries at once. Wait a minute and try again." };
  }
  const payments = await paymentReadiness();
  if (!payments.ready) return { error: notReadyMessage(payments.reason) };

  const user = await db().user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, stripeCustomerId: true, stripeLivemode: true },
  });
  if (!user) return { error: "Your session ended. Sign in again." };

  const site = env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "");
  let url: string | null;
  try {
    const customer = await ensureCustomer(user, payments.livemode);
    const checkout = await stripe().checkout.sessions.create({
      mode: "setup",
      currency: "usd",
      customer,
      allowed_payment_method_types: ["card"],
      metadata: { userId: user.id },
      setup_intent_data: { metadata: { userId: user.id } },
      success_url: `${site}/account?setup_session={CHECKOUT_SESSION_ID}#payment`,
      cancel_url: `${site}/account#payment`,
    });
    url = checkout.url;
  } catch (err) {
    logError("[account] card setup failed", err);
    url = null;
  }
  if (!url) return { error: "We couldn't open the card page. Try again in a moment." };
  redirect(url);
}
