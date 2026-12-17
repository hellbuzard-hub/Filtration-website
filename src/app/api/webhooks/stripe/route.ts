import type Stripe from "stripe";
import { deploymentStage } from "@/lib/deployment";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { paymentConfig } from "@/lib/payments/readiness";
import { handleStripeEvent } from "@/lib/payments/webhooks";
import { stripe } from "@/lib/stripe";
import { logError } from "@/lib/log";

const MAX_BODY_BYTES = 1_000_000;

/**
 * Stripe webhook. The signature is checked against the raw body before
 * anything is parsed or trusted; events without a valid signature get a 400.
 * A 5xx makes Stripe retry, which is safe because events are applied once.
 *
 * Unlike checkout, this only needs both secrets to be well formed, not a
 * fresh check with Stripe: payments already made must still be recorded while
 * Stripe's API is slow or the key is being replaced. A live key outside
 * production (on staging, say) fails that check, so the webhook answers 503.
 */
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return jsonError(400, "Missing signature");
  const config = paymentConfig();
  if (!config.ready) return jsonError(503, "Payments aren't configured");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return jsonError(413, "Too large");

  const payload = await req.text();
  if (payload.length > MAX_BODY_BYTES) return jsonError(413, "Too large");

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(payload, signature, env("STRIPE_WEBHOOK_SECRET"));
  } catch {
    return jsonError(400, "Invalid signature");
  }

  // Outside production, a live event is refused, not acknowledged: a live
  // endpoint aimed at staging is a mistake Stripe should keep reporting.
  if (event.livemode && deploymentStage() !== "production") {
    console.warn(`[webhook] refused live-mode ${event.type} ${event.id}: live events are accepted only in production`);
    return jsonError(403, "Live events aren't accepted here");
  }

  // A sandbox event on a live site is acknowledged and dropped.
  if (event.livemode !== config.livemode) {
    console.warn(
      `[webhook] ${event.type} ${event.id} is from Stripe's ${event.livemode ? "live" : "test"} mode; this site uses ${config.livemode ? "live" : "test"} mode, so it was ignored`,
    );
    return Response.json({ received: true, result: "ignored" });
  }

  try {
    const result = await handleStripeEvent(event);
    // Deferred: it depends on an event that hasn't arrived yet, so ask Stripe to send it again.
    if (result === "deferred") return jsonError(409, "Not ready for this event yet");
    return Response.json({ received: true, result });
  } catch (err) {
    logError(`[webhook] ${event.type} ${event.id} failed`, err);
    return jsonError(500, "Processing failed");
  }
}
