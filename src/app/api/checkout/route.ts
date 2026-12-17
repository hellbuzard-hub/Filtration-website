import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkoutRequestSchema } from "@/lib/cart/pricing";
import { startCheckout } from "@/lib/checkout/start";
import { isSameOrigin, jsonError, limitByIp, readJson, tooManyRequests } from "@/lib/http";
import { notReadyMessage, paymentReadiness } from "@/lib/payments/readiness";
import { LIMITS } from "@/lib/rate-limit";
import { logError } from "@/lib/log";

/**
 * Opens a Stripe Checkout session for the cart. The browser sends SKUs,
 * quantities, purchase modes, an address id and the total it showed; every
 * price is read again from the database, and the response is the Stripe page
 * to go to.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return jsonError(403, "Forbidden");
  const rl = await limitByIp(req, "checkout", LIMITS.checkout);
  if (!rl.ok) return tooManyRequests(rl);
  // Both Stripe secrets set and the key accepted by Stripe, or no checkout.
  const payments = await paymentReadiness();
  if (!payments.ready) {
    return jsonError(503, `${notReadyMessage(payments.reason)} Your cart is saved on this device.`);
  }

  const body = await readJson(req, checkoutRequestSchema);
  if (!body.ok) return body.response;

  const session = await auth();
  try {
    const result = await startCheckout(body.data, session?.user?.id ?? null, payments.livemode);
    if (!result.ok) return jsonError(result.status, result.error, result.cart ? { cart: result.cart } : undefined);
    return NextResponse.json(
      { url: result.url, orderId: result.orderId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    logError("[checkout] failed", err);
    return jsonError(500, "We couldn't start checkout. Try again in a moment.");
  }
}
