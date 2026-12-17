// Re-prices the saved cart on the server and applies the result, returning
// notices for anything that changed. Used by the cart drawer and checkout.
import { formatCents } from "@/lib/money";
import type { PricedCart } from "@/lib/cart/pricing";
import { dispatch, getSnapshot } from "./cart-store";

/** Applies server prices to the saved cart. Returns what changed, in words. */
export function applyPriced(priced: Pick<PricedCart, "lines" | "removed">): string[] {
  const before = new Map(getSnapshot().map((l) => [`${l.sku}:${l.mode}`, l]));
  const notices: string[] = [];
  for (const sku of priced.removed) {
    const name = [...before.values()].find((l) => l.sku === sku)?.productName ?? sku;
    notices.push(`${name} is no longer sold, so we took it out of your cart.`);
  }
  for (const p of priced.lines) {
    const old = before.get(`${p.sku}:${p.mode}`);
    if (old && old.unitCents !== p.unitCents) {
      notices.push(`${p.productName} is now ${formatCents(p.unitCents)} (was ${formatCents(old.unitCents)}).`);
    }
  }
  dispatch({ type: "sync", priced: priced.lines });
  return notices;
}

/** Prices the cart as saved now. Null when the server couldn't be reached. */
export async function syncPrices(signal?: AbortSignal): Promise<string[] | null> {
  const current = getSnapshot();
  if (current.length === 0) return [];
  const res = await fetch("/api/cart/price", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: current.map(({ sku, quantity, mode }) => ({ sku, quantity, mode })) }),
    signal,
  });
  if (!res.ok) return null;
  return applyPriced((await res.json()) as PricedCart);
}
