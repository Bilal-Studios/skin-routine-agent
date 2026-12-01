import { describe, expect, it } from "vitest";
import { checkExpectations, loadRawCatalogue } from "./expectations.ts";

const raw = loadRawCatalogue();
const spf = [...raw.values()].find((p) => /spf 50/i.test(p.name))?.id ?? "";

describe("hand-authored expectations catch bad routines on their own", () => {
  it("flags a retinoid and an AHA in one session, an excluded ID and too many actives", () => {
    const steps = {
      am: [{ productId: spf }],
      pm: [
        { productId: "obf-3282770037005", schedule: "night_a" },
        { productId: "obf-2000000152356", schedule: "daily" },
      ],
    };
    const problems = checkExpectations(
      steps,
      {
        excludedProductIds: ["obf-3282770037005"],
        notSameSession: ["retin", "glycolic|lactic acid|mandelic"],
        maxActiveProducts: 1,
        activesAlternateOnly: true,
      },
      raw,
    );
    expect(problems.some((p) => p.includes("should be excluded"))).toBe(true);
    expect(problems.some((p) => p.includes("mixes"))).toBe(true);
    expect(problems.some((p) => p.includes("strong-active products"))).toBe(true);
    expect(problems.some((p) => p.includes("single alternate night"))).toBe(true);
  });

  it("flags forbidden INCI and a morning without SPF 30+", () => {
    const steps = { am: [{ productId: "obf-3178040687790" }], pm: [] };
    const problems = checkExpectations(steps, { forbiddenInci: ["parfum"] }, raw);
    expect(problems.some((p) => p.includes("not SPF 30+"))).toBe(true);
    expect(problems.some((p) => p.includes("forbidden"))).toBe(true);
  });
});
