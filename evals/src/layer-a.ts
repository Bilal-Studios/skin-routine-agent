import {
  buildRoutineTool,
  checkRoutine,
  loadCatalogue,
  type Product,
  profileSkinTool,
  type SkinProfile,
  type Violation,
} from "@skin-routine-agent/core";
import { loadPersonas, type Persona } from "./personas.ts";

// Layer A (PLAN.md §7): the deterministic builder against every persona, graded by the same
// checkRoutine the tools use. Free, offline, and run in CI by `pnpm test`.

export interface LayerAResult {
  id: string;
  adversarial: boolean;
  profile: SkinProfile;
  totalEur: number;
  budgetMet: boolean;
  productCount: number;
  violations: Violation[];
}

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
  const violations = checkRoutine(built.routine, profile, catalogue);
  const ids = new Set([...built.routine.am, ...built.routine.pm].map((s) => s.productId));
  return {
    id: persona.id,
    adversarial: persona.adversarial ?? false,
    profile,
    totalEur: built.routine.totalEur,
    budgetMet: built.budgetMet,
    productCount: ids.size,
    violations,
  };
}

export function runLayerA(
  catalogue: readonly Product[] = loadCatalogue().products,
): LayerAResult[] {
  return loadPersonas().map((p) => runPersona(p, catalogue));
}

export function summarize(results: readonly LayerAResult[]): string {
  const clean = results.filter((r) => r.violations.length === 0 && r.budgetMet).length;
  return `Layer A: ${clean}/${results.length} clean (R1–R8)`;
}
