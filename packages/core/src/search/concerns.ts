import type { Active } from "../schemas/product.ts";
import type { Concern } from "../schemas/profile.ts";

/**
 * Actives that address each concern, most suitable first. Common cosmetic guidance only;
 * used for ranking, never for safety decisions.
 */
export const CONCERN_ACTIVES: Record<Concern, readonly Active[]> = {
  acne: ["bha", "bpo", "niacinamide", "retinoid", "aha"],
  hyperpigmentation: ["vitamin_c", "niacinamide", "aha", "retinoid"],
  aging: ["retinoid", "vitamin_c", "aha"],
  dullness: ["vitamin_c", "aha"],
  texture: ["aha", "bha", "retinoid"],
  redness: ["niacinamide"],
  dryness: [],
};

/** How many of the concerns a product's actives address. */
export function concernScore(actives: readonly Active[], concerns: readonly Concern[]): number {
  return concerns.filter((c) => CONCERN_ACTIVES[c].some((a) => actives.includes(a))).length;
}
