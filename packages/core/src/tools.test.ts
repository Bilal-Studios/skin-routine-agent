import { describe, expect, it } from "vitest";
import { loadCatalogue } from "./catalogue/load.ts";
import { CATALOGUE, makeProfile, P } from "./test-fixtures.ts";
import {
  buildRoutineTool,
  checkRoutineTool,
  profileSkinTool,
  searchProductsTool,
} from "./tools.ts";

describe("tool wrappers", () => {
  it("reject invalid input", () => {
    expect(() => profileSkinTool({})).toThrow();
    expect(() => searchProductsTool({ category: "toner" }, CATALOGUE)).toThrow();
    expect(() => buildRoutineTool({ profile: { skinType: "oily" } }, CATALOGUE)).toThrow();
  });

  it("run end to end on the committed catalogue", () => {
    const { profile } = profileSkinTool({ text: "oily, acne, not sensitive, budget €50" });
    const built = buildRoutineTool({ profile });
    expect(built.violations).toEqual([]);
    expect(checkRoutineTool({ routine: built.routine, profile })).toEqual({
      ok: true,
      violations: [],
    });
    expect(searchProductsTool({ category: "spf", limit: 3 }).products).toHaveLength(3);
  });

  it("use one budget for build_routine and check_routine", () => {
    // A separate budget override is rejected; the profile's budget is the only budget.
    expect(() =>
      buildRoutineTool({ profile: makeProfile({ budgetEur: 3 }), budgetEur: 50 }, CATALOGUE),
    ).toThrow();
    const profile = makeProfile({ budgetEur: 50 });
    const built = buildRoutineTool({ profile }, CATALOGUE);
    expect(built.effectiveBudgetEur).toBe(50);
    expect(checkRoutineTool({ routine: built.routine, profile }, CATALOGUE).ok).toBe(true);
  });

  it("report violations from check_routine", () => {
    const routine = {
      am: [{ step: "cleanser", productId: P.cleanser.id, schedule: "daily" }],
      pm: [],
    };
    const out = checkRoutineTool({ routine, profile: makeProfile() }, CATALOGUE);
    expect(out.ok).toBe(false);
    expect(out.violations.map((v) => v.ruleId)).toEqual(["R2"]);
  });
});

describe("end-to-end regressions on the committed catalogue", () => {
  const catalogue = loadCatalogue().products;
  const byId = new Map(catalogue.map((p) => [p.id, p]));
  const usedProducts = (r: { am: { productId: string }[]; pm: { productId: string }[] }) =>
    [...r.am, ...r.pm].flatMap((s) => byId.get(s.productId) ?? []);

  it("breast-feeding (hyphenated) excludes retinoids from the routine", () => {
    const { profile, missing } = profileSkinTool({
      text: "Normal skin, fine lines. I'm breast-feeding. No allergies. €150.",
    });
    expect(profile.pregnant).toBe(true);
    expect(missing).toEqual([]);
    const built = buildRoutineTool({ profile, requestedProductIds: ["obf-8858229093523"] });
    const used = usedProducts(built.routine);
    expect(used.length).toBeGreaterThan(0);
    expect(used.some((p) => p.inci.some((i) => /retin/.test(i)))).toBe(false);
  });

  it("an allergy to C12-15 alkyl benzoate keeps it out, even when requested", () => {
    const { profile } = profileSkinTool({
      text: "I have sensitive normal skin and I'm allergic to C12-15 alkyl benzoate. Budget €150.",
    });
    expect(profile.avoid).toEqual(["c12-15 alkyl benzoate"]);
    const built = buildRoutineTool({ profile, requestedProductIds: ["obf-0075486112110"] });
    const used = usedProducts(built.routine);
    expect(used.map((p) => p.id)).not.toContain("obf-0075486112110");
    expect(used.some((p) => p.inci.includes("c12-15 alkyl benzoate"))).toBe(false);
  });

  it("a sensitive user asking for a BHA + vitamin C serum gets one strong active class", () => {
    const profile = makeProfile({ sensitive: true, concerns: ["dullness", "acne"] });
    const built = buildRoutineTool({ profile, requestedProductIds: ["obf-3600542433266"] });
    const strong = new Set(
      usedProducts(built.routine).flatMap((p) => p.actives.filter((a) => a !== "niacinamide")),
    );
    expect(strong.size).toBeLessThanOrEqual(1);
    expect(checkRoutineTool({ routine: built.routine, profile }).ok).toBe(true);
  });

  it("an octinoxate allergy excludes a requested SPF that lists ethylhexyl methoxycinnamate", () => {
    const requested = byId.get("obf-4005808427635");
    expect(requested?.inci).toContain("ethylhexyl methoxycinnamate");
    const profile = { ...makeProfile({ avoid: ["octinoxate"] }) };
    const built = buildRoutineTool({ profile, requestedProductIds: ["obf-4005808427635"] });
    expect(usedProducts(built.routine).map((p) => p.id)).not.toContain("obf-4005808427635");
    const check = checkRoutineTool({
      routine: { am: [{ step: "spf", productId: "obf-4005808427635", schedule: "daily" }], pm: [] },
      profile,
    });
    expect(check.violations.map((v) => v.ruleId)).toContain("R4");
  });
});
