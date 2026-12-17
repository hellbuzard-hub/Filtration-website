// How a saved card is named to the customer. Client-safe: no Stripe import.

const BRANDS: Record<string, string> = {
  amex: "American Express",
  diners: "Diners Club",
  discover: "Discover",
  jcb: "JCB",
  mastercard: "Mastercard",
  unionpay: "UnionPay",
  visa: "Visa",
};

export type CardSummary = { brand: string; last4: string; expMonth: number; expYear: number };

/** "Visa ending in 4242" */
export const cardLabel = (c: Pick<CardSummary, "brand" | "last4">) =>
  `${BRANDS[c.brand] ?? "Card"} ending in ${c.last4}`;

/** "expires 12/2030" */
export const cardExpiry = (c: Pick<CardSummary, "expMonth" | "expYear">) =>
  `expires ${String(c.expMonth).padStart(2, "0")}/${c.expYear}`;
