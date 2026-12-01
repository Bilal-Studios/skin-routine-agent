import { readFileSync } from "node:fs";
import { Catalogue, type Product } from "../schemas/product.ts";

/** Default snapshot committed at the repo root. */
export const DEFAULT_CATALOGUE_URL = new URL("../../../../data/catalogue.json", import.meta.url);

/** Validate catalogue JSON. Throws a zod error if the snapshot is malformed. */
export function parseCatalogue(json: unknown): Catalogue {
  const catalogue = Catalogue.parse(json);
  const seen = new Set<string>();
  for (const p of catalogue.products) {
    if (seen.has(p.id)) throw new Error(`Duplicate product ID in catalogue: ${p.id}`);
    seen.add(p.id);
  }
  return catalogue;
}

let cached: Catalogue | undefined;

/** Read and validate the committed snapshot once per process. */
export function loadCatalogue(url: URL = DEFAULT_CATALOGUE_URL): Catalogue {
  if (url === DEFAULT_CATALOGUE_URL && cached) return cached;
  const catalogue = parseCatalogue(JSON.parse(readFileSync(/*turbopackIgnore: true*/ url, "utf8")));
  if (url === DEFAULT_CATALOGUE_URL) cached = catalogue;
  return catalogue;
}

/** Index products by ID for O(1) lookups in rules and the builder. */
export function indexCatalogue(products: readonly Product[]): ReadonlyMap<string, Product> {
  return new Map(products.map((p) => [p.id, p]));
}
