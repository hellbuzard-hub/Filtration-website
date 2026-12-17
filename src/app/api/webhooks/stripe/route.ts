import type Stripe from "stripe";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { handleStripeEvent } from "@/lib/payments/webhooks";
import { stripe, stripeConfigured } from "@/lib/stripe";

const MAX_BODY_BYTES = 1_000_000;

/**
 * Stripe webhook. The signature is checked against the raw body before
 * anything is parsed or trusted; events without a valid signature get a 400.
 * A 500 makes Stripe retry, which is safe because events are applied once.
 */
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return jsonError(400, "Missing signature");
  if (!stripeConfigured() || !process.env.STRIPE_WEBHOOK_SECRET) return jsonError(503, "Payments aren't configured");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return jsonError(413, "Too large");

  const payload = await req.text();
  if (payload.length > MAX_BODY_BYTES) return jsonError(413, "Too large");

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(payload, signature, env("STRIPE_WEBHOOK_SECRET"));
  } catch {
    return jsonError(400, "Invalid signature");
  }

  try {
    const result = await handleStripeEvent(event);
    return Response.json({ received: true, result });
  } catch (err) {
    console.error(`[webhook] ${event.type} ${event.id} failed`, err);
    return jsonError(500, "Processing failed");
  }
}
