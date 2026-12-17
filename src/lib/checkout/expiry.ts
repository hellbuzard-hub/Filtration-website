// When a Checkout session expires. Stripe accepts expires_at from 30 minutes
// to 24 hours after it creates the session, measured on Stripe's clock when
// the request arrives. Asking for exactly 30 minutes by this server's clock
// would be refused whenever the request takes time or the clocks drift apart,
// so a margin is added.

/** Stripe's shortest allowed session, in seconds. */
export const STRIPE_MIN_EXPIRY_SECONDS = 30 * 60;
/** Stripe's longest allowed session, in seconds. */
export const STRIPE_MAX_EXPIRY_SECONDS = 24 * 60 * 60;
/** Room for request time and clock drift. */
export const EXPIRY_MARGIN_SECONDS = 5 * 60;

/** expires_at for a session created now: 35 minutes ahead, in Unix seconds. */
export const checkoutExpiresAt = (nowMs: number) =>
  Math.floor(nowMs / 1000) + STRIPE_MIN_EXPIRY_SECONDS + EXPIRY_MARGIN_SECONDS;
