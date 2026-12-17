import "server-only";
import { randomBytes } from "node:crypto";
import type Stripe from "stripe";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { checkStripeKey, webhookSecretHash, type NotReadyReason } from "./readiness";
import { logError } from "@/lib/log";

// The test event that proves Stripe reaches the webhook before payments open.
//
// An admin asks for one. The site creates a Checkout session in setup mode
// (no amount, no customer, nothing to pay), tags it with a random nonce, and
// expires it at once. Stripe then sends "checkout.session.expired" to the
// webhook, signed with the endpoint's secret. The check is verified only when
// that signed event carries the nonce back, in the mode the site uses, while
// the same signing secret is set. Any other event, one from Stripe's other
// mode, or one from another Stripe account (which can't know the nonce) leaves
// it unverified.

const NONCE_KEY = "pureflowWebhookCheck";

export type WebhookCheckStart =
  { ok: true; sessionId: string } | { ok: false; reason: NotReadyReason | "stripe_error" };

export async function startWebhookCheck(): Promise<WebhookCheckStart> {
  const key = await checkStripeKey();
  if (!key.ready) return { ok: false, reason: key.reason };
  const nonce = randomBytes(24).toString("base64url");
  const check = await db().webhookCheck.create({
    data: { nonce, secretHash: webhookSecretHash(), livemode: key.livemode },
    select: { id: true },
  });
  const site = env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "");
  try {
    const session = await stripe().checkout.sessions.create(
      {
        mode: "setup",
        currency: "usd",
        allowed_payment_method_types: ["card"],
        metadata: { [NONCE_KEY]: nonce },
        success_url: `${site}/admin/payments`,
        cancel_url: `${site}/admin/payments`,
      },
      { idempotencyKey: `webhook-check:${check.id}` },
    );
    await db().webhookCheck.update({ where: { id: check.id }, data: { sessionId: session.id } });
    await stripe().checkout.sessions.expire(session.id, {}, { idempotencyKey: `webhook-check-expire:${check.id}` });
    return { ok: true, sessionId: session.id };
  } catch (err) {
    logError("[payments] couldn't send the webhook test event", err);
    return { ok: false, reason: "stripe_error" };
  }
}

/**
 * Called by the webhook, inside the event's transaction, for a signed
 * "checkout.session.expired" event already known to be in the site's mode.
 * Returns true when it verified a check.
 */
export async function recordWebhookCheck(
  tx: Prisma.TransactionClient,
  session: Stripe.Checkout.Session,
  eventId: string,
  livemode: boolean,
) {
  const nonce = session.metadata?.[NONCE_KEY];
  if (typeof nonce !== "string" || nonce.length < 20 || session.mode !== "setup") return false;
  const done = await tx.webhookCheck.updateMany({
    where: {
      nonce,
      livemode,
      secretHash: webhookSecretHash(),
      verifiedAt: null,
      // The session the site made for this check, when it was saved in time.
      OR: [{ sessionId: null }, { sessionId: session.id }],
    },
    data: { verifiedAt: new Date(), eventId },
  });
  if (done.count) console.info(`[payments] webhook verified by ${eventId}`);
  return done.count > 0;
}

export type WebhookCheckStatus = {
  verifiedAt: Date | null;
  pendingSince: Date | null;
};

/** The latest check for the current signing secret and mode, for the admin page. */
export async function webhookCheckStatus(livemode: boolean): Promise<WebhookCheckStatus> {
  const secretHash = webhookSecretHash();
  const [verified, pending] = await Promise.all([
    db().webhookCheck.findFirst({
      where: { secretHash, livemode, verifiedAt: { not: null } },
      orderBy: { verifiedAt: "desc" },
      select: { verifiedAt: true },
    }),
    db().webhookCheck.findFirst({
      where: { secretHash, livemode, verifiedAt: null },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  return { verifiedAt: verified?.verifiedAt ?? null, pendingSince: pending?.createdAt ?? null };
}
