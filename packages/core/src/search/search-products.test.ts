import { describe, expect, it } from "vitest";
import { CATALOGUE, P } from "../test-fixtures.ts";
import { searchProducts } from "./search-products.ts";

const ids = (input: Parameters<typeof searchProducts>[0]) =>
  searchProducts(input, CATALOGUE).products.map((p) => p.id);

describe("searchProducts", () => {
  it("filters by category and returns catalogue IDs only", () => {
    const out = ids({ category: "spf" });
    expect(out.sort()).toEqual([P.spf15.id, P.spf50.id].sort());
  });

  it("ranks products that address the concerns first", () => {
    expect(ids({ category: "serum", concerns: ["aging"] }).slice(0, 2)).toEqual([
      P.vitaminCSerum.id, // same score as retinol, cheaper
      P.retinolSerum.id,
    ]);
    expect(ids({ category: "serum", concerns: ["redness"] })[0]).toBe(P.niacinamideSerum.id);
  });

  it("excludes avoided ingredients through aliases", () => {
    const out = ids({ category: "cleanser", exclude: ["perfume"] });
    expect(out).not.toContain(P.fragrancedCleanser.id);
    expect(out).toContain(P.cleanser.id);
  });

  it("excludes active classes and enforces max price and limit", () => {
    expect(ids({ category: "exfoliant", excludeActives: ["retinoid"] })).not.toContain(
      P.retinoidBhaExfoliant.id,
    );
    // Same score, so fewer flags first, then price.
    expect(ids({ maxPriceEur: 7 })).toEqual([
      P.spf15.id,
      P.fragrancedCleanser.id,
      P.lavenderMoisturiser.id,
    ]);
    expect(ids({ limit: 2 })).toHaveLength(2);
  });
});
