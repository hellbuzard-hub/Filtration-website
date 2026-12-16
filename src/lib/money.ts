const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Format integer cents as a USD string. */
export const formatCents = (cents: number) => usd.format(cents / 100);
