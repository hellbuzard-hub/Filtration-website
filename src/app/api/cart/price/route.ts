import { NextResponse } from "next/server";
import { priceCart } from "@/lib/cart/price-cart";
import { cartRequestSchema } from "@/lib/cart/pricing";
import { LIMITS } from "@/lib/rate-limit";
import { isSameOrigin, jsonError, limitByIp, readJson, tooManyRequests } from "@/lib/http";
import { logError } from "@/lib/log";

/**
 * Prices a cart from the database. The cart calls this when it opens, so the
 * prices shown always match what checkout will charge. Only SKUs, quantities
 * and purchase modes are accepted; any price the browser holds is ignored.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return jsonError(403, "Forbidden");
  const rl = await limitByIp(req, "cart-price", LIMITS.cartPrice);
  if (!rl.ok) return tooManyRequests(rl);

  const body = await readJson(req, cartRequestSchema);
  if (!body.ok) return body.response;

  try {
    const priced = await priceCart(body.data.items);
    return NextResponse.json(priced, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logError("[cart/price] failed", err);
    return jsonError(500, "We couldn't price your cart. Try again in a moment.");
  }
}
