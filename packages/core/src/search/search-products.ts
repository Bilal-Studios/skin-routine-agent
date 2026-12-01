import type { Product } from "../schemas/product.ts";
import type { SearchProductsInput, SearchProductsOutput } from "../schemas/tools.ts";
import { avoidHits, resolveAvoid } from "../tagging/avoid.ts";
import { concernScore } from "./concerns.ts";

export const DEFAULT_SEARCH_LIMIT = 10;

/**
 * Filter and rank catalogue products. Pure. Ranking: products that address more of the
 * concerns first, then fewer ingredient flags, then lower price, then ID (stable).
 */
export function searchProducts(
  input: SearchProductsInput,
  catalogue: readonly Product[],
): SearchProductsOutput {
  const matchers = (input.exclude ?? []).map(resolveAvoid);
  const concerns = input.concerns ?? [];
  const products = catalogue
    .filter((p) => input.category === undefined || p.category === input.category)
    .filter((p) => !(input.excludeActives ?? []).some((a) => p.actives.includes(a)))
    .filter((p) => input.maxPriceEur === undefined || p.priceEur <= input.maxPriceEur)
    .filter((p) => matchers.every((m) => avoidHits(p, m).length === 0))
    .map((p) => ({ p, score: concernScore(p.actives, concerns) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.p.flags.length - b.p.flags.length ||
        a.p.priceEur - b.p.priceEur ||
        a.p.id.localeCompare(b.p.id),
    )
    .slice(0, input.limit ?? DEFAULT_SEARCH_LIMIT)
    .map(({ p }) => p);
  return { products };
}
