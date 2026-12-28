import Link from "next/link";
import { isEquipmentFilter } from "@/lib/catalog/divisions";
import { formatCents } from "@/lib/money";
import { intervalText } from "@/lib/subscriptions/schedule";
import type { ProductSummary } from "@/lib/data/catalog";

export function ProductCard({
  product,
  sku,
  detail,
  priceCents,
}: {
  product: ProductSummary;
  /** Open the product on this option. */
  sku?: string;
  detail?: string;
  /** The option's own installed price, when the card stands for one option. */
  priceCents?: number;
}) {
  const href = `/products/${product.slug}${sku ? `?sku=${encodeURIComponent(sku)}` : ""}`;
  const price = priceCents ?? product.fromCents;
  const from = priceCents === undefined && product.variantCount > 1 ? "From " : "";
  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-panel border border-line bg-white p-5 transition-shadow hover:shadow-lift focus-visible:shadow-lift"
      data-testid="product-card"
    >
      <span className="text-sm text-housing-500 font-condensed">{detail ?? product.spec}</span>
      <span className="mt-1 leading-snug font-semibold group-hover:underline">{product.name}</span>
      <span className="mt-1 mb-5 text-sm text-housing-500">
        {product.slug === "hood-baffle-grease-filter"
          ? "Replace when bent or worn"
          : `Replace ${intervalText(product.ratedDays)}`}
      </span>
      <span className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
        <span className="text-sm text-housing-500">
          {from}
          <span className="text-base font-semibold text-housing tabular-nums">{formatCents(price)}</span>
        </span>
        <span className="text-right text-sm text-clearwater-600">
          {product.category === "AIR"
            ? "a visit, installed"
            : isEquipmentFilter(product.category)
              ? "for the filter, on request"
              : "added to a visit"}
        </span>
      </span>
    </Link>
  );
}
