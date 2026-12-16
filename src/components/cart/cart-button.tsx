"use client";

import { ShoppingCart } from "lucide-react";
import { useCart } from "./cart-provider";

export function CartButton({ className = "" }: { className?: string }) {
  const { count, hydrated, open } = useCart();
  const shown = hydrated ? count : 0;
  return (
    <button
      type="button"
      onClick={open}
      className={`btn btn-outline relative min-h-10 px-3 text-sm ${className}`}
      aria-label={shown ? `Cart, ${shown} ${shown === 1 ? "filter" : "filters"}` : "Cart, empty"}
      data-testid="cart-button"
    >
      <ShoppingCart className="size-4" aria-hidden />
      <span className="hidden sm:inline">Cart</span>
      {shown > 0 && (
        <span className="font-condensed min-w-5 rounded-full bg-clearwater px-1.5 text-xs leading-5 font-semibold text-white tabular-nums">
          {shown > 99 ? "99+" : shown}
        </span>
      )}
    </button>
  );
}
