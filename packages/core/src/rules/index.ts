import type { Product } from "../schemas/product.ts";
import type { SkinProfile } from "../schemas/profile.ts";
import type { RoutineSteps, Violation } from "../schemas/routine.ts";
import type { Rule, RuleContext } from "./context.ts";
import { R1 } from "./r1-retinoid-conflicts.ts";
import { R2 } from "./r2-spf-last.ts";
import { R3 } from "./r3-pregnancy.ts";
import { R4 } from "./r4-avoid.ts";
import { R5 } from "./r5-one-active.ts";
import { R6 } from "./r6-budget.ts";
import { R7 } from "./r7-known-products.ts";
import { R8 } from "./r8-one-per-step.ts";

export {
  label,
  type Rule,
  type RuleContext,
  routineProducts,
  routineTotalEur,
  sessions,
} from "./context.ts";
export { MIN_SPF } from "./r2-spf-last.ts";

/** Every safety rule, in ID order. */
export const RULES: readonly Rule[] = [R1, R2, R3, R4, R5, R6, R7, R8];

function asMap(
  catalogue: readonly Product[] | ReadonlyMap<string, Product>,
): ReadonlyMap<string, Product> {
  return catalogue instanceof Map
    ? catalogue
    : new Map((catalogue as readonly Product[]).map((p) => [p.id, p]));
}

/**
 * Check a routine against R1–R8. Pure: same input, same output. Violations are ordered by
 * rule ID and de-duplicated.
 */
export function checkRoutine(
  routine: RoutineSteps,
  profile: SkinProfile,
  catalogue: readonly Product[] | ReadonlyMap<string, Product>,
): Violation[] {
  const ctx: RuleContext = { routine, profile, products: asMap(catalogue) };
  const seen = new Set<string>();
  const out: Violation[] = [];
  for (const rule of RULES) {
    for (const v of rule.check(ctx)) {
      const key = `${v.ruleId}|${v.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}
