"use client";

import { useEffect } from "react";
import { dispatch } from "@/components/cart/cart-store";

/** Empties the saved cart once an order has gone through. */
export function ClearCart() {
  useEffect(() => dispatch({ type: "clear" }), []);
  return null;
}
