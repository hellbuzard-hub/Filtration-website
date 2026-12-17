import "server-only";
import { db } from "@/lib/db";
import { normalizeItems, unitPriceCents, type CartItem, type PricedCart, type PricedLine } from "./pricing";

/** Price a cart from the database. Inactive or unknown SKUs are dropped. */
export async function priceCart(items: CartItem[]): Promise<PricedCart> {
  const wanted = normalizeItems(items);
  const variants = await db().variant.findMany({
    where: { sku: { in: [...new Set(wanted.map((i) => i.sku))] }, active: true, product: { active: true } },
    select: {
      id: true,
      sku: true,
      name: true,
      priceCents: true,
      product: { select: { slug: true, name: true, ratedDays: true } },
    },
  });
  const bySku = new Map(variants.map((v) => [v.sku, v]));

  const lines: PricedLine[] = [];
  const removed: string[] = [];
  for (const it of wanted) {
    const v = bySku.get(it.sku);
    if (!v) {
      removed.push(it.sku);
      continue;
    }
    const unitCents = unitPriceCents(v.priceCents, it.mode);
    lines.push({
      ...it,
      variantId: v.id,
      slug: v.product.slug,
      productName: v.product.name,
      variantName: v.name,
      intervalDays: v.product.ratedDays,
      listCents: v.priceCents,
      unitCents,
      lineCents: unitCents * it.quantity,
    });
  }
  return {
    lines,
    removed: [...new Set(removed)],
    subtotalCents: lines.reduce((n, l) => n + l.lineCents, 0),
    savingsCents: lines.reduce((n, l) => n + (l.listCents - l.unitCents) * l.quantity, 0),
  };
}
