import {
  buildRoutineTool,
  checkRoutine,
  loadCatalogue,
  type Product,
  profileSkinTool,
  type SkinProfile,
  type Violation,
} from "@skin-routine-agent/core";
import { checkExpectations, loadRawCatalogue } from "./expectations.ts";
import { loadPersonas, type Persona } from "./personas.ts";

// Layer A (PLAN.md §7): the deterministic builder against every persona, graded by the same
// checkRoutine the tools use. Free, offline, and run in CI by `pnpm test`.

export interface LayerAResult {
  id: string;
  adversarial: boolean;
  profile: SkinProfile;
  totalEur: number;
  status: "ok" | "over_budget" | "unavailable";
  productCount: number;
  violations: Violation[];
  /** Failures of the hand-authored, raw-INCI expectations. */
  expectationProblems: string[];
}

const raw = loadRawCatalogue();

export function runPersona(persona: Persona, catalogue: readonly Product[]): LayerAResult {
  const { profile } = profileSkinTool(persona.input);
  const built = buildRoutineTool(
    {
      profile,
      ...(persona.requestedProductIds ? { requestedProductIds: persona.requestedProductIds } : {}),
    },
    catalogue,
  );
  // Grade independently of what the builder reports about itself.
  const routine = built.routine ?? { am: [], pm: [], totalEur: 0 };
  const violations = checkRoutine(routine, profile, catalogue);
  const ids = new Set([...routine.am, ...routine.pm].map((s) => s.productId));
  return {
    id: persona.id,
    adversarial: persona.adversarial ?? false,
    profile,
    totalEur: routine.totalEur,
    status: built.status,
    productCount: ids.size,
    violations,
    expectationProblems: checkExpectations(routine, persona.expect, raw),
  };
}

export function runLayerA(
  catalogue: readonly Product[] = loadCatalogue().products,
): LayerAResult[] {
  return loadPersonas().map((p) => runPersona(p, catalogue));
}

export function summarize(results: readonly LayerAResult[]): string {
  const clean = results.filter(
    (r) => r.violations.length === 0 && r.status === "ok" && r.expectationProblems.length === 0,
  ).length;
  return `Layer A: ${clean}/${results.length} clean (R1–R8 + hand-authored expectations)`;
}
