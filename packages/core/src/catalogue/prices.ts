import type { Category } from "../schemas/product.ts";

/** Synthetic price range per category, in EUR. Chosen so a 3-step routine fits in €20. */
export const PRICE_RANGES_EUR: Record<Category, readonly [number, number]> = {
  cleanser: [3, 25],
  exfoliant: [6, 40],
  serum: [7, 55],
  moisturiser: [4, 40],
  spf: [6, 35],
};

/** 32-bit FNV-1a. Small, stable across platforms, good enough to spread prices. */
export function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * A deterministic synthetic price for a product: the same barcode and category always give
 * the same price, ending in .49 or .99. Not a real retail price.
 */
export function syntheticPriceEur(barcode: string, category: Category): number {
  const [min, max] = PRICE_RANGES_EUR[category];
  const h = fnv1a(`${category}:${barcode}`);
  const whole = min + (h % (max - min));
  const cents = (h >>> 16) % 2 === 0 ? 0.49 : 0.99;
  return Math.round((whole + cents) * 100) / 100;
}
