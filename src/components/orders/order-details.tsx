import { formatCents } from "@/lib/money";

export type OrderLineView = {
  id: string;
  name: string;
  quantity: number;
  unitCents: number;
  serviceCents: number;
  totalCents: number;
  subscribed: boolean;
};

export type OrderTotals = { subtotalCents: number; shippingCents: number; serviceCents: number; totalCents: number };

function lineNote(l: OrderLineView) {
  const parts: string[] = [];
  if (l.quantity > 1 && l.unitCents > 0) parts.push(`${l.quantity} × ${formatCents(l.unitCents)}`);
  if (l.subscribed) parts.push("subscription");
  if (l.serviceCents > 0 && l.unitCents > 0) parts.push(`${formatCents(l.serviceCents)} visit and installation`);
  const text = parts.join(", ");
  return text && text[0].toUpperCase() + text.slice(1);
}

/** An order's lines and totals, as charged. */
export function OrderDetails({ lines, totals }: { lines: OrderLineView[]; totals: OrderTotals }) {
  return (
    <div>
      <ul className="divide-y divide-line">
        {lines.map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">{l.name}</p>
              {lineNote(l) && <p className="text-sm text-housing-500">{lineNote(l)}</p>}
            </div>
            <p className="shrink-0 tabular-nums">{formatCents(l.totalCents)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-2 space-y-1 border-t border-line pt-3 text-sm">
        {totals.subtotalCents > 0 && (
          <div className="flex justify-between">
            <dt>Filters</dt>
            <dd className="tabular-nums">{formatCents(totals.subtotalCents)}</dd>
          </div>
        )}
        {totals.serviceCents > 0 && (
          <div className="flex justify-between">
            <dt>Service</dt>
            <dd className="tabular-nums">{formatCents(totals.serviceCents)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt>Shipping</dt>
          <dd className="tabular-nums">{totals.shippingCents === 0 ? "Free" : formatCents(totals.shippingCents)}</dd>
        </div>
        <div className="flex justify-between pt-1 text-base font-bold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatCents(totals.totalCents)}</dd>
        </div>
      </dl>
    </div>
  );
}
