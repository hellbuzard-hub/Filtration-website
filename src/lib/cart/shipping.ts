// Shipping for cart orders. Shared by the cart, the checkout page and the
// server, which charges what this returns. Subscription shipments after the
// first are always free (Value plan), so they never come through here.

export const FREE_SHIPPING_MIN_CENTS = 4900;
export const FLAT_SHIPPING_CENTS = 699;

/** Free with a subscription in the order or from $49; otherwise a flat rate. */
export function shippingCents(subtotalCents: number, hasSubscription: boolean) {
  if (subtotalCents <= 0 || hasSubscription || subtotalCents >= FREE_SHIPPING_MIN_CENTS) return 0;
  return FLAT_SHIPPING_CENTS;
}

export const SHIPPING_TEXT = "Free with a subscription or on orders of $49 or more. Otherwise $6.99.";
