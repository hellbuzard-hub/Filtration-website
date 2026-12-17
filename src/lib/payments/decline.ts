import "server-only";

/**
 * What the customer is told when a saved card is declined. Stripe's messages
 * for card errors are written for customers; anything else gets a general line
 * so internal error text never reaches the page.
 */
export function declineMessage(
  error: { type?: string; code?: string | null; message?: string | null } | null | undefined,
): string {
  if (!error) return "Your card was declined. Update your card and we'll try again.";
  if (error.code === "authentication_required") {
    return "Your bank asked to confirm this payment. Update your card and we'll try again.";
  }
  if (error.code === "expired_card") return "Your card has expired. Add a new card and we'll try again.";
  if (error.type === "card_error" && error.message) return `${error.message} Update your card and we'll try again.`;
  return "We couldn't charge your card. Update your card and we'll try again.";
}
