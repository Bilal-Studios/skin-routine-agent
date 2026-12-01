import { describe, expect, it } from "vitest";
import { CATEGORIES } from "../schemas/product.ts";
import { avoidHits, resolveAvoid, SYNONYM_GROUPS } from "../tagging/avoid.ts";
import { classifyProduct, isFacialSkincare } from "./classify.ts";
import { loadCatalogue } from "./load.ts";
import { PRICE_RANGES_EUR, syntheticPriceEur } from "./prices.ts";

const base = { categoriesTags: [] as string[], spf: null, actives: [] };

describe("classifyProduct", () => {
  it.each([
    ["Hydrating Facial Cleanser", "cleanser"],
    ["Eau micellaire", "cleanser"],
    ["Savon au lait de chèvre, crème", "cleanser"],
    ["Glycolic Acid 7% Exfoliating Toning Solution", "exfoliant"],
    ["Niacinamide 10% + Zinc 1% serum", "serum"],
    ["Crème hydratante visage", "moisturiser"],
  ] as const)("%s -> %s", (name, category) => {
    expect(classifyProduct({ ...base, name })).toBe(category);
  });

  it("puts any product with a stated SPF in the spf step", () => {
    expect(classifyProduct({ ...base, name: "Day cream", spf: 30 })).toBe("spf");
  });

  it("only treats a toner as an exfoliant when it contains an acid", () => {
    expect(classifyProduct({ ...base, name: "Rose toner" })).toBeNull();
    expect(classifyProduct({ ...base, name: "Rose toner", actives: ["aha"] })).toBe("exfoliant");
  });

  it("falls back to OBF category tags", () => {
    expect(classifyProduct({ ...base, name: "Gel", categoriesTags: ["en:cleansers"] })).toBe(
      "cleanser",
    );
  });

  it("drops sun products that state no SPF", () => {
    expect(
      classifyProduct({ ...base, name: "Sun cream", categoriesTags: ["en:sunscreen"] }),
    ).toBeNull();
  });
});

describe("isFacialSkincare", () => {
  it("rejects body, eye, baby and make-up products", () => {
    expect(isFacialSkincare("Body lotion", [])).toBe(false);
    expect(isFacialSkincare("Eye cream", ["en:face"])).toBe(false);
    expect(isFacialSkincare("Bébé crème", [])).toBe(false);
    expect(isFacialSkincare("Gel", ["en:body"])).toBe(false);
    expect(isFacialSkincare("Gel", ["en:body", "en:face"])).toBe(true);
    expect(isFacialSkincare("Face cream", ["en:facial-creams"])).toBe(true);
  });

  it("rejects nail, hair, lash, tooth and shaving products that slip into face categories", () => {
    expect(isFacialSkincare("Dissolvant pour les ongles", [])).toBe(false);
    expect(isFacialSkincare("Elvital Glycolic Gloss", [])).toBe(false);
    expect(isFacialSkincare("Lash Serum Transparent", [])).toBe(false);
    expect(isFacialSkincare("Soin Sérum Sensibilité Email", [])).toBe(false);
    expect(isFacialSkincare("Pre-Shave Creme", [])).toBe(false);
  });
});

describe("syntheticPriceEur", () => {
  it("is deterministic and stays inside the category range", () => {
    for (const category of CATEGORIES) {
      const [min, max] = PRICE_RANGES_EUR[category];
      for (const barcode of ["3606000534872", "0390205025008", "8938532425218"]) {
        const price = syntheticPriceEur(barcode, category);
        expect(price).toBe(syntheticPriceEur(barcode, category));
        expect(price).toBeGreaterThanOrEqual(min);
        expect(price).toBeLessThan(max);
        expect([49, 99]).toContain(Math.round((price % 1) * 100));
      }
    }
  });
});

describe("synonym groups against the snapshot", () => {
  it("each group has a spelling that occurs in the catalogue", () => {
    const products = loadCatalogue().products;
    for (const group of SYNONYM_GROUPS) {
      const term = group[0] ?? "";
      const hit = products.some((p) => avoidHits(p, resolveAvoid(term)).length > 0);
      expect(hit, group.join(" / ")).toBe(true);
    }
  });
});
