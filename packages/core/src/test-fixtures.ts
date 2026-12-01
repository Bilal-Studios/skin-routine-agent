// Shared fixtures for unit tests. Not exported from the package.
import type { Category, Product } from "./schemas/product.ts";
import type { SkinProfile } from "./schemas/profile.ts";
import { parseInci } from "./tagging/normalize.ts";
import { detectSpf, tagIngredients } from "./tagging/tag.ts";

let next = 1000000;

export function makeProduct(
  category: Category,
  inciText: string,
  overrides: Partial<Product> = {},
): Product {
  const barcode = String(next++);
  const name = overrides.name ?? `${category} ${barcode}`;
  const inci = parseInci(inciText);
  return {
    id: `obf-${barcode}`,
    barcode,
    name,
    brand: "Test",
    category,
    inci,
    ...tagIngredients(inci),
    spf: detectSpf(name),
    priceEur: 10,
    priceSynthetic: true,
    sourceUrl: `https://world.openbeautyfacts.org/product/${barcode}`,
    ...overrides,
  };
}

export const P = {
  cleanser: makeProduct("cleanser", "Aqua, Glycerin, Coco-Glucoside", { priceEur: 8 }),
  bpoCleanser: makeProduct("cleanser", "Aqua, Benzoyl Peroxide, Glycerin", { priceEur: 9 }),
  bhaCleanser: makeProduct("cleanser", "Aqua, Salicylic Acid, Glycerin", { priceEur: 9 }),
  fragrancedCleanser: makeProduct("cleanser", "Aqua, Glycerin, Parfum", { priceEur: 5 }),
  moisturiser: makeProduct("moisturiser", "Aqua, Glycerin, Squalane, Ceramide NP", {
    priceEur: 12,
  }),
  niacinamideMoisturiser: makeProduct("moisturiser", "Aqua, Niacinamide, Glycerin", {
    priceEur: 14,
  }),
  lavenderMoisturiser: makeProduct("moisturiser", "Aqua, Lavandula Angustifolia Oil", {
    priceEur: 6,
  }),
  spf50: makeProduct("spf", "Aqua, Zinc Oxide, Glycerin", { name: "Fluid SPF 50", priceEur: 15 }),
  spf15: makeProduct("spf", "Aqua, Zinc Oxide", { name: "Day lotion SPF 15", priceEur: 7 }),
  retinolSerum: makeProduct("serum", "Aqua, Retinol, Squalane", { priceEur: 20 }),
  vitaminCSerum: makeProduct("serum", "Aqua, Ascorbic Acid, Ferulic Acid", { priceEur: 18 }),
  niacinamideSerum: makeProduct("serum", "Aqua, Niacinamide, Zinc PCA", { priceEur: 9 }),
  ahaExfoliant: makeProduct("exfoliant", "Aqua, Glycolic Acid", { priceEur: 11 }),
  bhaExfoliant: makeProduct("exfoliant", "Aqua, Salicylic Acid", { priceEur: 13 }),
  retinoidBhaExfoliant: makeProduct("exfoliant", "Aqua, Retinol, Salicylic Acid", { priceEur: 15 }),
} satisfies Record<string, Product>;

export const CATALOGUE: Product[] = Object.values(P);

export function makeProfile(overrides: Partial<SkinProfile> = {}): SkinProfile {
  return {
    skinType: "normal",
    sensitive: false,
    newToActives: false,
    pregnant: false,
    concerns: [],
    avoid: [],
    budgetEur: null,
    ...overrides,
  };
}
