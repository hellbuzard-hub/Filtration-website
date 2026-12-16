// Guest cart kept in localStorage and exposed as an external store for
// useSyncExternalStore (server-safe, and in sync across tabs). Names and
// prices are display copies only: the server prices the cart from the
// database every time it opens, and checkout will do the same.
import { z } from "zod";
import { cartItemSchema, MAX_CART_LINES, MAX_LINE_QTY, type PricedLine, type PurchaseMode } from "@/lib/cart/pricing";

const STORAGE_KEY = "pureflow.cart.v1";

const lineSchema = cartItemSchema.extend({
  slug: z.string().max(80),
  productName: z.string().max(160),
  variantName: z.string().max(80),
  intervalDays: z.number().int().min(1).max(3650),
  listCents: z.number().int().nonnegative(),
  unitCents: z.number().int().nonnegative(),
});
const storedSchema = z.array(lineSchema).max(MAX_CART_LINES);

export type CartLine = z.infer<typeof lineSchema>;

export type CartAction =
  | { type: "add"; line: CartLine }
  | { type: "setQty"; sku: string; mode: PurchaseMode; quantity: number }
  | { type: "setMode"; sku: string; mode: PurchaseMode; to: PurchaseMode; unitCents: number }
  | { type: "remove"; sku: string; mode: PurchaseMode }
  | { type: "clear" }
  | { type: "sync"; priced: PricedLine[] };

const clamp = (n: number) => Math.max(1, Math.min(MAX_LINE_QTY, Math.floor(n)));
const same = (l: CartLine, sku: string, mode: PurchaseMode) => l.sku === sku && l.mode === mode;

export function cartReducer(state: CartLine[], action: CartAction): CartLine[] {
  switch (action.type) {
    case "add": {
      const { line } = action;
      if (state.some((l) => same(l, line.sku, line.mode))) {
        return state.map((l) =>
          same(l, line.sku, line.mode) ? { ...line, quantity: clamp(l.quantity + line.quantity) } : l,
        );
      }
      if (state.length >= MAX_CART_LINES) return state;
      return [...state, { ...line, quantity: clamp(line.quantity) }];
    }
    case "setQty":
      return state.map((l) => (same(l, action.sku, action.mode) ? { ...l, quantity: clamp(action.quantity) } : l));
    case "setMode": {
      const line = state.find((l) => same(l, action.sku, action.mode));
      if (!line || action.mode === action.to) return state;
      const rest = state.filter((l) => l !== line);
      const moved = { ...line, mode: action.to, unitCents: action.unitCents };
      // Switching into a mode the SKU already has merges the two lines.
      const target = rest.find((l) => same(l, action.sku, action.to));
      if (target) return rest.map((l) => (l === target ? { ...l, quantity: clamp(l.quantity + line.quantity) } : l));
      return state.map((l) => (l === line ? moved : l));
    }
    case "remove":
      return state.filter((l) => !same(l, action.sku, action.mode));
    case "clear":
      return [];
    case "sync": {
      // Server truth replaces the display copies; lines it no longer sells go.
      const key = (sku: string, mode: string) => `${sku}:${mode}`;
      const priced = new Map(action.priced.map((p) => [key(p.sku, p.mode), p]));
      return state.flatMap((l) => {
        const p = priced.get(key(l.sku, l.mode));
        if (!p) return [];
        return [
          {
            ...l,
            slug: p.slug,
            productName: p.productName,
            variantName: p.variantName,
            intervalDays: p.intervalDays,
            listCents: p.listCents,
            unitCents: p.unitCents,
            quantity: clamp(p.quantity),
          },
        ];
      });
    }
  }
}

// ─────────── external store ───────────

export const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; lines: CartLine[] } = { raw: null, lines: EMPTY };
let memory: CartLine[] | null = null; // when localStorage is unavailable

function parse(raw: string | null): CartLine[] {
  if (!raw) return EMPTY;
  try {
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // fall through
  }
  // Malformed, edited or old-format data is discarded.
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
  return EMPTY;
}

export function getSnapshot(): CartLine[] {
  if (memory) return memory;
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cache.raw) cache = { raw, lines: parse(raw) };
  return cache.lines;
}

export const getServerSnapshot = () => EMPTY;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function dispatch(action: CartAction) {
  const next = cartReducer(getSnapshot(), action);
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(STORAGE_KEY, raw);
    cache = { raw, lines: next };
  } catch {
    memory = next; // private browsing or storage full: keep the cart in memory
  }
  listeners.forEach((l) => l());
}
