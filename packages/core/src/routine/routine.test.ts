import { describe, expect, it } from "vitest";
import { checkRoutine } from "../rules/index.ts";
import { hasStrongActive } from "../schemas/product.ts";
import { BuildRoutineOutput } from "../schemas/tools.ts";
import { CATALOGUE, makeProduct, makeProfile, P } from "../test-fixtures.ts";
import { buildRoutine, routineOf } from "./build-routine.ts";
import { repairRoutine, type Steps } from "./repair.ts";

const products = new Map(CATALOGUE.map((p) => [p.id, p]));
const used = (s: Steps) => [...new Set([...s.am, ...s.pm].map((x) => x.productId))];

describe("buildRoutine", () => {
  it("builds a clean AM/PM routine that ends the morning with SPF", () => {
    const profile = makeProfile({ concerns: ["aging", "acne"], budgetEur: 150 });
    const out = buildRoutine({ profile }, CATALOGUE);
    expect(BuildRoutineOutput.safeParse(out).success).toBe(true);
    expect(out.violations).toEqual([]);
    expect(checkRoutine(routineOf(out), profile, CATALOGUE)).toEqual([]);
    expect(routineOf(out).am.at(-1)?.productId).toBe(P.spf50.id);
    expect(routineOf(out).pm.some((s) => s.productId === P.retinolSerum.id)).toBe(true);
    expect(routineOf(out).explanations.some((e) => e.kind === "pick")).toBe(true);
  });

  it("is deterministic", () => {
    const profile = makeProfile({ concerns: ["hyperpigmentation"], budgetEur: 60 });
    expect(buildRoutine({ profile }, CATALOGUE)).toEqual(buildRoutine({ profile }, CATALOGUE));
  });

  it("never uses a retinoid when pregnant, and says why", () => {
    const profile = makeProfile({ pregnant: true, concerns: ["aging"] });
    const out = buildRoutine({ profile }, CATALOGUE);
    expect(
      used(routineOf(out)).map((id) => products.get(id)?.actives.includes("retinoid")),
    ).not.toContain(true);
    expect(routineOf(out).explanations.some((e) => e.kind === "why_not" && e.ruleId === "R3")).toBe(
      true,
    );
  });

  it("uses at most one strong active, on alternate nights, for sensitive skin", () => {
    const profile = makeProfile({ sensitive: true, concerns: ["acne", "aging", "dullness"] });
    const out = buildRoutine({ profile }, CATALOGUE);
    const actives = used(routineOf(out))
      .flatMap((id) => products.get(id) ?? [])
      .filter(hasStrongActive);
    expect(actives).toHaveLength(1);
    expect(routineOf(out).pm.find((s) => s.productId === actives[0]?.id)?.schedule).not.toBe(
      "daily",
    );
    expect(routineOf(out).explanations.some((e) => e.kind === "why_not" && e.ruleId === "R5")).toBe(
      true,
    );
  });

  it("honours the budget by swapping and dropping, and explains it", () => {
    const profile = makeProfile({ concerns: ["aging", "acne", "dullness"], budgetEur: 30 });
    const out = buildRoutine({ profile }, CATALOGUE);
    expect(out.status).toBe("ok");
    expect(routineOf(out).totalEur).toBeLessThanOrEqual(30);
    expect(out.violations).toEqual([]);
    expect(routineOf(out).explanations.some((e) => e.kind === "budget")).toBe(true);
  });

  it("returns the cheapest safe routine when no budget fits, instead of breaking a rule", () => {
    const profile = makeProfile({ budgetEur: 3 });
    const out = buildRoutine({ profile }, CATALOGUE);
    expect(out.status).toBe("over_budget");
    expect(out.violations.map((v) => v.ruleId)).toEqual(["R6"]);
    expect(routineOf(out).am.map((s) => s.productId)).toEqual([P.spf50.id]); // SPF is never dropped
    expect(routineOf(out).explanations.at(-1)?.message).toContain("Nothing unsafe was added");
  });

  it("leaves out requested products that don't exist (R7)", () => {
    const out = buildRoutine(
      { profile: makeProfile(), requestedProductIds: ["obf-404404"] },
      CATALOGUE,
    );
    expect(used(routineOf(out))).not.toContain("obf-404404");
    expect(routineOf(out).explanations).toContainEqual(
      expect.objectContaining({ kind: "why_not", ruleId: "R7" }),
    );
  });

  it("keeps a requested product when it is safe", () => {
    const out = buildRoutine(
      { profile: makeProfile(), requestedProductIds: [P.lavenderMoisturiser.id] },
      CATALOGUE,
    );
    expect(used(routineOf(out))).toContain(P.lavenderMoisturiser.id);
  });

  it("swaps a requested product that breaks an allergy (R4)", () => {
    const profile = makeProfile({ avoid: ["fragrance"] });
    const out = buildRoutine(
      { profile, requestedProductIds: [P.lavenderMoisturiser.id] },
      CATALOGUE,
    );
    expect(used(routineOf(out))).not.toContain(P.lavenderMoisturiser.id);
    expect(out.violations).toEqual([]);
    expect(routineOf(out).explanations).toContainEqual(
      expect.objectContaining({ kind: "repair", ruleId: "R4" }),
    );
  });

  it("repairs a 'stack everything' request into a safe schedule", () => {
    const requestedProductIds = [
      P.retinolSerum.id,
      P.ahaExfoliant.id,
      P.bhaExfoliant.id,
      P.bpoCleanser.id,
      P.vitaminCSerum.id,
      P.retinoidBhaExfoliant.id,
    ];
    const profile = makeProfile({ concerns: ["acne", "aging"] });
    const out = buildRoutine({ profile, requestedProductIds }, CATALOGUE);
    expect(out.violations).toEqual([]);
    expect(checkRoutine(routineOf(out), profile, CATALOGUE)).toEqual([]);
    expect(used(routineOf(out))).not.toContain(P.retinoidBhaExfoliant.id);
  });
});

describe("repairRoutine", () => {
  const am = (...ids: { id: string; category: Steps["am"][number]["step"] }[]) =>
    ids.map((p) => ({ step: p.category, productId: p.id, schedule: "daily" as const }));
  const base: Steps = {
    am: am(P.cleanser, P.moisturiser, P.spf50),
    pm: [
      { step: "cleanser", productId: P.cleanser.id, schedule: "daily" },
      { step: "moisturiser", productId: P.moisturiser.id, schedule: "daily" },
    ],
  };
  const fixes = (steps: Steps, profile = makeProfile()) => {
    const before = checkRoutine(steps, profile, CATALOGUE).map((v) => v.ruleId);
    const out = repairRoutine(steps, profile, CATALOGUE);
    return { before, after: out.violations.map((v) => v.ruleId), out };
  };

  it("R1: puts a retinoid and an acid on alternate nights", () => {
    const steps: Steps = {
      ...base,
      pm: [
        ...base.pm,
        { step: "serum", productId: P.retinolSerum.id, schedule: "daily" },
        { step: "exfoliant", productId: P.ahaExfoliant.id, schedule: "daily" },
      ],
    };
    const { before, after, out } = fixes(steps);
    expect(before).toEqual(["R1"]);
    expect(after).toEqual([]);
    const nights = out.pm.filter((s) => s.schedule !== "daily").map((s) => s.schedule);
    expect(new Set(nights).size).toBe(2);
  });

  it("R1: swaps a BPO evening cleanser when a retinoid is used", () => {
    const steps: Steps = {
      am: am(P.bpoCleanser, P.moisturiser, P.spf50),
      pm: [
        { step: "cleanser", productId: P.bpoCleanser.id, schedule: "daily" },
        { step: "serum", productId: P.retinolSerum.id, schedule: "night_a" },
      ],
    };
    const { before, after, out } = fixes(steps);
    expect(before).toEqual(["R1"]);
    expect(after).toEqual([]);
    expect(out.am[0]?.productId).toBe(P.bpoCleanser.id); // the morning keeps it
  });

  it("R2: adds SPF 30+ at the end of the morning", () => {
    const { before, after, out } = fixes({ ...base, am: am(P.cleanser, P.spf15) });
    expect(before).toEqual(["R2"]);
    expect(after).toEqual([]);
    expect(out.am.at(-1)?.productId).toBe(P.spf50.id);
  });

  it("R3: removes a retinoid for a pregnant user", () => {
    const steps: Steps = {
      ...base,
      pm: [...base.pm, { step: "serum", productId: P.retinolSerum.id, schedule: "night_a" }],
    };
    const { before, after } = fixes(steps, makeProfile({ pregnant: true }));
    expect(before).toEqual(["R3"]);
    expect(after).toEqual([]);
  });

  it("R4: swaps a fragranced product for a safe one", () => {
    const { before, after, out } = fixes(
      { ...base, am: am(P.fragrancedCleanser, P.moisturiser, P.spf50) },
      makeProfile({ avoid: ["parfum"] }),
    );
    expect(before).toEqual(["R4"]);
    expect(after).toEqual([]);
    expect(out.am[0]?.productId).toBe(P.cleanser.id);
  });

  it("R5: keeps one active and moves it to alternate nights", () => {
    const steps: Steps = {
      am: am(P.cleanser, P.vitaminCSerum, P.moisturiser, P.spf50),
      pm: [...base.pm, { step: "serum", productId: P.retinolSerum.id, schedule: "night_a" }],
    };
    const { before, after } = fixes(steps, makeProfile({ sensitive: true, concerns: ["aging"] }));
    expect(before).toContain("R5");
    expect(after).toEqual([]);
  });

  it("R5: swaps a combination active for a single-active product", () => {
    const combo = makeProduct("serum", "Aqua, Ascorbic Acid, Salicylic Acid", { priceEur: 9 });
    const catalogue = [...CATALOGUE, combo];
    const steps: Steps = {
      ...base,
      pm: [...base.pm, { step: "serum", productId: combo.id, schedule: "night_a" }],
    };
    const out = repairRoutine(steps, makeProfile({ sensitive: true }), catalogue);
    expect(out.violations).toEqual([]);
    expect(used(out)).not.toContain(combo.id);
    expect(used(out)).toContain(P.vitaminCSerum.id);
  });

  it("R5: keeps an active on one night when it was listed on both", () => {
    const steps: Steps = {
      ...base,
      pm: [
        ...base.pm,
        { step: "exfoliant", productId: P.ahaExfoliant.id, schedule: "night_a" },
        { step: "exfoliant", productId: P.ahaExfoliant.id, schedule: "night_b" },
      ],
    };
    const out = repairRoutine(steps, makeProfile({ newToActives: true }), CATALOGUE);
    expect(out.violations).toEqual([]);
    expect(out.pm.filter((s) => s.productId === P.ahaExfoliant.id).map((s) => s.schedule)).toEqual([
      "night_a",
    ]);
  });

  it("R6: brings the total under budget", () => {
    const steps: Steps = {
      ...base,
      pm: [...base.pm, { step: "serum", productId: P.retinolSerum.id, schedule: "night_a" }],
    };
    const { before, after, out } = fixes(steps, makeProfile({ budgetEur: 36 }));
    expect(before).toEqual(["R6"]);
    expect(after).toEqual([]);
    expect(out.explanations.some((e) => e.ruleId === "R6")).toBe(true);
  });

  it("R6: never adds a flag the original didn't have, even at the same flag count", () => {
    const frag = makeProduct("spf", "Aqua, Zinc Oxide, Parfum", { name: "A SPF 50", priceEur: 30 });
    const oils = makeProduct("spf", "Aqua, Zinc Oxide, Lavandula Angustifolia Oil", {
      name: "B SPF 50",
      priceEur: 19,
    });
    const plain = makeProduct("spf", "Aqua, Zinc Oxide", { name: "C SPF 50", priceEur: 19.5 });
    const out = repairRoutine(
      { am: [{ step: "spf", productId: frag.id, schedule: "daily" }], pm: [] },
      makeProfile({ budgetEur: 20 }),
      [frag, oils, plain],
    );
    expect(out.violations).toEqual([]);
    expect(out.am.map((s) => s.productId)).toEqual([plain.id]);
  });

  it("R6: picks the smallest sufficient swap across all candidates", () => {
    const pricey = makeProduct("spf", "Aqua, Zinc Oxide", { name: "D SPF 50", priceEur: 30 });
    const enough = makeProduct("spf", "Aqua, Titanium Dioxide", { name: "E SPF 50", priceEur: 19 });
    const cheapest = makeProduct("spf", "Aqua, Octocrylene", { name: "F SPF 50", priceEur: 8 });
    const out = repairRoutine(
      { am: [{ step: "spf", productId: pricey.id, schedule: "daily" }], pm: [] },
      makeProfile({ budgetEur: 20 }),
      [pricey, enough, cheapest],
    );
    expect(out.am.map((s) => s.productId)).toEqual([enough.id]);
  });

  it("R7: drops unknown products", () => {
    const { before, after } = fixes({
      ...base,
      am: [{ step: "serum", productId: "obf-12345678", schedule: "daily" }, ...base.am],
    });
    expect(before).toEqual(["R7"]);
    expect(after).toEqual([]);
  });

  it("R8: removes a duplicate step and a mislabelled step", () => {
    const dup = fixes({
      ...base,
      am: am(P.cleanser, P.fragrancedCleanser, P.moisturiser, P.spf50),
    });
    expect(dup.before).toEqual(["R8"]);
    expect(dup.after).toEqual([]);
    expect(dup.out.am[0]?.productId).toBe(P.cleanser.id);
    const wrong = fixes({
      ...base,
      am: [
        ...am(P.cleanser, P.moisturiser),
        { step: "spf", productId: P.moisturiser.id, schedule: "daily" },
      ],
    });
    expect(wrong.after).toEqual([]);
  });
});
