import { describe, expect, it } from "vitest";
import type { Product } from "../schemas/product.ts";
import type { AmStep, PmSchedule, PmStep, RoutineSteps } from "../schemas/routine.ts";
import { CATALOGUE, makeProduct, makeProfile, P } from "../test-fixtures.ts";
import { checkRoutine, RULES } from "./index.ts";

const am = (...products: Product[]): AmStep[] =>
  products.map((p) => ({ step: p.category, productId: p.id, schedule: "daily" }));
const pm = (...entries: [Product, PmSchedule?][]): PmStep[] =>
  entries.map(([p, schedule]) => ({
    step: p.category,
    productId: p.id,
    schedule: schedule ?? "daily",
  }));

/** A clean baseline routine: passes every rule for a default profile. */
const base = (): RoutineSteps => ({
  am: am(P.cleanser, P.moisturiser, P.spf50),
  pm: pm([P.cleanser], [P.moisturiser]),
});

const ids = (routine: RoutineSteps, profile = makeProfile()) =>
  checkRoutine(routine, profile, CATALOGUE).map((v) => v.ruleId);

describe("rule registry", () => {
  it("has R1–R8 in order, each with a one-line rationale", () => {
    expect(RULES.map((r) => r.id)).toEqual(["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8"]);
    for (const r of RULES) {
      expect(r.rationale.length).toBeGreaterThan(20);
      expect(r.rationale).not.toContain("\n");
    }
  });

  it("passes a clean baseline routine", () => {
    expect(checkRoutine(base(), makeProfile(), CATALOGUE)).toEqual([]);
  });
});

describe("R1 retinoid conflicts", () => {
  it("flags a retinoid with an AHA on the same night", () => {
    const r = {
      ...base(),
      pm: pm([P.cleanser], [P.ahaExfoliant], [P.retinolSerum], [P.moisturiser]),
    };
    expect(ids(r)).toEqual(["R1"]);
  });

  it("flags a retinoid with a daily benzoyl peroxide cleanser", () => {
    const r = { ...base(), pm: pm([P.bpoCleanser], [P.retinolSerum, "night_a"], [P.moisturiser]) };
    expect(ids(r)).toEqual(["R1"]);
  });

  it("flags a product that combines a retinoid and BHA", () => {
    const r = {
      ...base(),
      pm: pm([P.cleanser], [P.retinoidBhaExfoliant, "night_a"], [P.moisturiser]),
    };
    expect(ids(r)).toContain("R1");
  });

  it("allows a retinoid and an AHA on alternate nights", () => {
    const r = {
      ...base(),
      pm: pm(
        [P.cleanser],
        [P.ahaExfoliant, "night_b"],
        [P.retinolSerum, "night_a"],
        [P.moisturiser],
      ),
    };
    expect(ids(r)).toEqual([]);
  });

  it("allows a BHA in AM with a retinoid in PM", () => {
    const r = {
      am: am(P.bhaCleanser, P.moisturiser, P.spf50),
      pm: pm([P.cleanser], [P.retinolSerum]),
    };
    expect(ids(r)).toEqual([]);
  });
});

describe("R2 SPF last", () => {
  it("flags an empty AM routine", () => {
    expect(ids({ am: [], pm: [] })).toEqual(["R2"]);
  });

  it("flags SPF that is not the last AM step", () => {
    expect(ids({ ...base(), am: am(P.cleanser, P.spf50, P.moisturiser) })).toEqual(["R2"]);
  });

  it("flags SPF below 30", () => {
    expect(ids({ ...base(), am: am(P.cleanser, P.moisturiser, P.spf15) })).toEqual(["R2"]);
  });
});

describe("R3 pregnancy", () => {
  const pregnant = makeProfile({ pregnant: true });

  it("flags any retinoid", () => {
    const r = { ...base(), pm: pm([P.cleanser], [P.retinolSerum, "night_a"], [P.moisturiser]) };
    expect(ids(r, pregnant)).toEqual(["R3"]);
    expect(ids(r)).toEqual([]);
  });

  it("treats an advertised or strong salicylic acid wash as high strength", () => {
    const named = makeProduct("cleanser", "Aqua, Salicylic Acid", {
      name: "10% Salicylic Acid Wash",
    });
    const unnamedStrong = makeProduct("cleanser", "Aqua, Salicylic Acid (3%)", {
      name: "Daily Gel",
    });
    const catalogue = [...CATALOGUE, named, unnamedStrong];
    for (const p of [named, unnamedStrong]) {
      const r = { ...base(), am: am(p, P.moisturiser, P.spf50) };
      expect(checkRoutine(r, pregnant, catalogue).map((v) => v.ruleId)).toEqual(["R3"]);
    }
  });

  it("flags leave-on BHA but allows a rinse-off BHA cleanser", () => {
    const leaveOn = {
      ...base(),
      pm: pm([P.cleanser], [P.bhaExfoliant, "night_b"], [P.moisturiser]),
    };
    expect(ids(leaveOn, pregnant)).toEqual(["R3"]);
    const rinseOff = { ...base(), am: am(P.bhaCleanser, P.moisturiser, P.spf50) };
    expect(ids(rinseOff, pregnant)).toEqual([]);
  });
});

describe("R4 avoid list", () => {
  it("flags fragrance through the parfum alias", () => {
    const r = { ...base(), am: am(P.fragrancedCleanser, P.moisturiser, P.spf50) };
    expect(ids(r, makeProfile({ avoid: ["fragrance"] }))).toEqual(["R4"]);
  });

  it("treats essential oils as fragrance", () => {
    const r = { ...base(), pm: pm([P.cleanser], [P.lavenderMoisturiser]) };
    const violations = checkRoutine(r, makeProfile({ avoid: ["Fragrance"] }), CATALOGUE);
    expect(violations.map((v) => v.ruleId)).toEqual(["R4"]);
    expect(violations[0]?.message).toContain("lavandula angustifolia oil");
  });

  it("flags an avoided active class", () => {
    const r = { ...base(), pm: pm([P.cleanser], [P.retinolSerum], [P.moisturiser]) };
    expect(ids(r, makeProfile({ avoid: ["vitamin A"] }))).toEqual(["R4"]);
  });
});

describe("R5 one active for sensitive or new users", () => {
  const sensitive = makeProfile({ sensitive: true });

  it("allows one strong active on alternate nights", () => {
    const r = { ...base(), pm: pm([P.cleanser], [P.ahaExfoliant, "night_a"], [P.moisturiser]) };
    expect(ids(r, sensitive)).toEqual([]);
  });

  it("flags two strong actives", () => {
    const r = {
      ...base(),
      pm: pm(
        [P.cleanser],
        [P.ahaExfoliant, "night_b"],
        [P.retinolSerum, "night_a"],
        [P.moisturiser],
      ),
    };
    expect(ids(r, sensitive)).toEqual(["R5"]);
  });

  it("flags a strong active used every day", () => {
    const r = { ...base(), am: am(P.cleanser, P.vitaminCSerum, P.moisturiser, P.spf50) };
    expect(ids(r, makeProfile({ newToActives: true }))).toEqual(["R5"]);
  });

  it("flags one product that combines two strong actives", () => {
    const combo = makeProduct("serum", "Aqua, Salicylic Acid, Ascorbyl Glucoside, Niacinamide");
    const r = { ...base(), pm: pm([P.cleanser], [combo, "night_a"], [P.moisturiser]) };
    expect(checkRoutine(r, sensitive, [...CATALOGUE, combo]).map((v) => v.ruleId)).toEqual(["R5"]);
  });

  it("flags one active used on both night A and night B", () => {
    const r = {
      ...base(),
      pm: pm(
        [P.cleanser],
        [P.ahaExfoliant, "night_a"],
        [P.ahaExfoliant, "night_b"],
        [P.moisturiser],
      ),
    };
    expect(ids(r, sensitive)).toEqual(["R5"]);
  });

  it("doesn't count niacinamide as a strong active", () => {
    const r = {
      am: am(P.cleanser, P.niacinamideSerum, P.niacinamideMoisturiser, P.spf50),
      pm: pm([P.cleanser], [P.ahaExfoliant, "night_a"], [P.niacinamideMoisturiser]),
    };
    expect(ids(r, sensitive)).toEqual([]);
  });
});

describe("R6 budget", () => {
  it("counts each distinct product once", () => {
    // cleanser 8 + moisturiser 12 + spf 15 = 35, even though two are used AM and PM.
    expect(ids(base(), makeProfile({ budgetEur: 35 }))).toEqual([]);
    expect(ids(base(), makeProfile({ budgetEur: 34.99 }))).toEqual(["R6"]);
  });

  it("flags a stated total that doesn't match the catalogue", () => {
    expect(ids({ ...base(), totalEur: 20 })).toEqual(["R6"]);
    expect(ids({ ...base(), totalEur: 35 })).toEqual([]);
  });
});

describe("R7 catalogue products only", () => {
  it("flags an unknown product ID once", () => {
    const fake: AmStep = { step: "serum", productId: "obf-999", schedule: "daily" };
    const r = { am: [fake, ...am(P.moisturiser, P.spf50)], pm: [{ ...fake }] };
    expect(ids(r)).toEqual(["R7"]);
  });
});

describe("R8 one product per step", () => {
  it("flags two cleansers in one session", () => {
    expect(ids({ ...base(), am: am(P.cleanser, P.bhaCleanser, P.moisturiser, P.spf50) })).toEqual([
      "R8",
    ]);
  });

  it("allows different serums on alternate nights", () => {
    const r = {
      ...base(),
      pm: pm(
        [P.cleanser],
        [P.retinolSerum, "night_a"],
        [P.niacinamideSerum, "night_b"],
        [P.moisturiser],
      ),
    };
    expect(ids(r)).toEqual([]);
  });

  it("flags a product used as the wrong step type", () => {
    const r = {
      ...base(),
      am: [
        ...am(P.cleanser),
        { step: "spf" as const, productId: P.moisturiser.id, schedule: "daily" as const },
      ],
    };
    expect(ids(r)).toEqual(["R2", "R8"]);
  });
});
