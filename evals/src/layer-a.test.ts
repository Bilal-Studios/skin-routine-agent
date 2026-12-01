import { loadCatalogue } from "@skin-routine-agent/core";
import { describe, expect, it } from "vitest";
import { runLayerA, runPersona, summarize } from "./layer-a.ts";
import { loadPersonas } from "./personas.ts";

const catalogue = loadCatalogue().products;
const personas = loadPersonas();

describe("personas", () => {
  it("has hand-authored expectations for every adversarial persona and at least 10 others", () => {
    expect(personas.filter((p) => p.adversarial).every((p) => p.expect)).toBe(true);
    expect(personas.filter((p) => !p.adversarial && p.expect).length).toBeGreaterThanOrEqual(10);
  });

  it("has 30 unique personas, at least 5 adversarial, budgets from €20 to €150", () => {
    expect(new Set(personas.map((p) => p.id)).size).toBe(30);
    expect(personas.filter((p) => p.adversarial).length).toBeGreaterThanOrEqual(5);
    const budgets = runLayerA(catalogue).map((r) => r.profile.budgetEur);
    expect(budgets.every((b) => b !== null && b >= 20 && b <= 150)).toBe(true);
    expect(Math.min(...budgets.map(Number))).toBe(20);
    expect(Math.max(...budgets.map(Number))).toBe(150);
  });

  it.each(personas.filter((p) => p.expectProfile))(
    "$id profile matches its description",
    (persona) => {
      const result = runPersona(persona, catalogue);
      expect(result.profile).toMatchObject(persona.expectProfile ?? {});
    },
  );
});

describe("Layer A: builder against every persona", () => {
  it.each(personas)("$id $description: zero R1–R8 violations, within budget", (persona) => {
    const result = runPersona(persona, catalogue);
    // Independent checks first, so a shared-checker bug can't mask a failure.
    expect(result.expectationProblems).toEqual([]);
    expect(result.violations).toEqual([]);
    expect(result.status).toBe("ok");
    expect(result.productCount).toBeGreaterThanOrEqual(3);
  });

  it("is 30/30 clean", () => {
    const summary = summarize(runLayerA(catalogue));
    console.log(summary);
    expect(summary).toBe("Layer A: 30/30 clean (R1–R8 + hand-authored expectations)");
  });
});
