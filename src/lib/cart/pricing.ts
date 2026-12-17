// Cart rules shared by the browser and the server. The browser uses them to
// show prices; the server re-reads every price from the database and applies
// the same arithmetic, so what the browser sends is never trusted.
import { z } from "zod";
import { PLANS } from "@/lib/subscriptions/plans";
import { idSchema } from "@/lib/validation";

export const MAX_CART_LINES = 50;
export const MAX_LINE_QTY = 100;

export const PURCHASE_MODES = ["once", "subscribe"] as const;
export type PurchaseMode = (typeof PURCHASE_MODES)[number];

/** Subscriptions start on Value (shipped); hand plans are chosen per address later. */
export const SUBSCRIBE_DISCOUNT = PLANS[0].discount;

export function unitPriceCents(priceCents: number, mode: PurchaseMode) {
  return mode === "subscribe" ? Math.round(priceCents * (1 - SUBSCRIBE_DISCOUNT)) : priceCents;
}

const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(3)
  .max(40)
  .regex(/^[A-Z0-9-]+$/, "Invalid SKU");

export const cartItemSchema = z.object({
  sku: skuSchema,
  quantity: z.number().int().min(1).max(MAX_LINE_QTY),
  mode: z.enum(PURCHASE_MODES),
});

export const cartRequestSchema = z.object({
  items: z.array(cartItemSchema).max(MAX_CART_LINES),
});
export type CartItem = z.infer<typeof cartItemSchema>;

export const checkoutRequestSchema = cartRequestSchema.extend({
  /** One of the customer's saved addresses. Required for subscriptions. */
  locationId: idSchema.optional(),
  /** The total the customer was shown. If ours differs, they see the new total before paying. */
  expectedTotalCents: z.number().int().min(0).max(100_000_000),
});
export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>;

/** A cart line as priced by the server. */
export type PricedLine = CartItem & {
  variantId: string;
  slug: string;
  productName: string;
  variantName: string;
  /** Interval a subscription starts on, from the product's rated life. */
  intervalDays: number;
  listCents: number;
  unitCents: number;
  lineCents: number;
};

export type PricedCart = {
  lines: PricedLine[];
  /** SKUs that are no longer sold and were dropped. */
  removed: string[];
  subtotalCents: number;
  savingsCents: number;
};

/** Merge duplicate SKU + mode lines and cap quantities. */
export function normalizeItems(items: CartItem[]): CartItem[] {
  const merged = new Map<string, CartItem>();
  for (const it of items) {
    const key = `${it.sku}:${it.mode}`;
    const prev = merged.get(key);
    merged.set(key, { ...it, quantity: Math.min(MAX_LINE_QTY, (prev?.quantity ?? 0) + it.quantity) });
  }
  return [...merged.values()].slice(0, MAX_CART_LINES);
}
