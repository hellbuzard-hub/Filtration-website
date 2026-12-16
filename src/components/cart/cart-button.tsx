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
      className={`relative btn min-h-10 px-3 text-sm btn-outline ${className}`}
      aria-label={shown ? `Cart, ${shown} ${shown === 1 ? "filter" : "filters"}` : "Cart, empty"}
      data-testid="cart-button"
    >
      <ShoppingCart className="size-4" aria-hidden />
      <span className="hidden sm:inline">Cart</span>
      {shown > 0 && (
        <span className="min-w-5 rounded-full bg-clearwater px-1.5 text-xs leading-5 font-semibold text-white font-condensed tabular-nums">
          {shown > 99 ? "99+" : shown}
        </span>
      )}
    </button>
  );
}
