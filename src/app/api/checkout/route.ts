import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkoutRequestSchema } from "@/lib/cart/pricing";
import { startCheckout } from "@/lib/checkout/start";
import { isSameOrigin, jsonError, limitByIp, readJson, tooManyRequests } from "@/lib/http";
import { LIMITS } from "@/lib/rate-limit";
import { stripeConfigured } from "@/lib/stripe";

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
  if (!stripeConfigured()) {
    return jsonError(503, "Online payment isn't switched on yet. Your cart is saved on this device.");
  }

  const body = await readJson(req, checkoutRequestSchema);
  if (!body.ok) return body.response;

  const session = await auth();
  try {
    const result = await startCheckout(body.data, session?.user?.id ?? null);
    if (!result.ok) return jsonError(result.status, result.error, result.cart ? { cart: result.cart } : undefined);
    return NextResponse.json(
      { url: result.url, orderId: result.orderId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[checkout] failed", err);
    return jsonError(500, "We couldn't start checkout. Try again in a moment.");
  }
}
