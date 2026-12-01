import { describe, expect, it } from "vitest";
import { makeProduct, makeProfile, P } from "../test-fixtures.ts";
import { alternatives, exclusionFor, usable } from "./eligibility.ts";

describe("alternatives", () => {
  it("never swaps in a product with a strong active the original doesn't have", () => {
    const retinolAndC = makeProduct("serum", "Aqua, Ascorbic Acid, Retinol", { priceEur: 5 });
    const plainC = makeProduct("serum", "Aqua, Sodium Ascorbyl Phosphate", { priceEur: 6 });
    const catalogue = [P.vitaminCSerum, retinolAndC, plainC];
    expect(alternatives(P.vitaminCSerum, catalogue, makeProfile()).map((p) => p.id)).toEqual([
      plainC.id,
    ]);
  });

  it("keeps base products base", () => {
    const catalogue = [P.cleanser, P.bhaCleanser, P.fragrancedCleanser];
    expect(alternatives(P.cleanser, catalogue, makeProfile()).map((p) => p.id)).toEqual([
      P.fragrancedCleanser.id,
    ]);
  });
});

describe("usable and exclusionFor", () => {
  it("rejects retinoid combos, weak SPF and excluded products", () => {
    expect(usable(P.retinoidBhaExfoliant, "exfoliant", makeProfile())).toBe(false);
    expect(usable(P.spf15, "spf", makeProfile())).toBe(false);
    expect(usable(P.fragrancedCleanser, "cleanser", makeProfile({ avoid: ["fragrance"] }))).toBe(
      false,
    );
    expect(exclusionFor(P.bhaCleanser, makeProfile({ pregnant: true }))).toBeNull();
    expect(exclusionFor(P.bhaExfoliant, makeProfile({ pregnant: true }))?.ruleId).toBe("R3");
  });
});
