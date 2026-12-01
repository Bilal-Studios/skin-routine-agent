import { z } from "zod";

/** Step types a routine is built from. Also the catalogue's product categories. */
export const CATEGORIES = ["cleanser", "exfoliant", "serum", "moisturiser", "spf"] as const;
export const Category = z.enum(CATEGORIES);
export type Category = z.infer<typeof Category>;

/** Active ingredient classes the tagger detects in an INCI list. */
export const ACTIVES = ["retinoid", "aha", "bha", "bpo", "vitamin_c", "niacinamide"] as const;
export const Active = z.enum(ACTIVES);
export type Active = z.infer<typeof Active>;

/**
 * Actives that count towards R5 ("at most one active"). Niacinamide is left out on purpose:
 * it is a gentle, commonly tolerated ingredient and is not an exfoliant or retinoid.
 */
export const STRONG_ACTIVES: readonly Active[] = ["retinoid", "aha", "bha", "bpo", "vitamin_c"];

/** Ingredient flags that matter for sensitivities and allergies. */
export const FLAGS = ["fragrance", "alcohol_denat", "essential_oils"] as const;
export const Flag = z.enum(FLAGS);
export type Flag = z.infer<typeof Flag>;

export const Product = z.object({
  /** Stable catalogue ID, `obf-<barcode>`. */
  id: z.string().regex(/^obf-\d{6,14}$/),
  barcode: z.string().regex(/^\d{6,14}$/),
  name: z.string().min(1),
  brand: z.string(),
  category: Category,
  /** Normalised INCI list, lowercase, in label order. */
  inci: z.array(z.string().min(1)).min(1),
  actives: z.array(Active),
  flags: z.array(Flag),
  /** Actives the product name advertises (principal ingredients, not traces). */
  declaredActives: z.array(Active),
  /** Highest stated percentage per active, from the name or label. Usually empty. */
  strengths: z.array(z.object({ active: Active, percent: z.number().positive().max(100) })),
  /** SPF parsed from the product name; null when the product states none. */
  spf: z.number().int().positive().nullable(),
  /** Deterministic synthetic price. Not a real retail price. */
  priceEur: z.number().positive(),
  priceSynthetic: z.literal(true),
  /** Open Beauty Facts product page, for attribution. */
  sourceUrl: z.url(),
});
export type Product = z.infer<typeof Product>;

export const Catalogue = z.object({
  source: z.literal("Open Beauty Facts"),
  license: z.literal("ODbL-1.0"),
  snapshotDate: z.iso.date(),
  products: z.array(Product).min(1),
});
export type Catalogue = z.infer<typeof Catalogue>;

/** Rinse-off products stay on the skin briefly; everything else is leave-on. */
export function isLeaveOn(category: Category): boolean {
  return category !== "cleanser";
}

export function hasStrongActive(product: Pick<Product, "actives">): boolean {
  return product.actives.some((a) => STRONG_ACTIVES.includes(a));
}
