import type { Violation } from "../schemas/routine.ts";
import { label, type Rule, sessions } from "./context.ts";

/**
 * R8: in each session, at most one product per step type, and each product is used as its
 * own catalogue category (no moisturiser listed as the SPF step).
 */
export const R8: Rule = {
  id: "R8",
  rationale:
    "Duplicate steps add cost and irritation without benefit, and a mislabelled step hides a missing one.",
  check(ctx) {
    const out: Violation[] = [];
    const mislabelled = new Set<string>();
    for (const session of sessions(ctx)) {
      const byStep = new Map<string, string[]>();
      for (const s of session.steps) {
        byStep.set(s.step, [...(byStep.get(s.step) ?? []), s.productId]);
        if (
          s.product &&
          s.product.category !== s.step &&
          !mislabelled.has(`${s.productId}:${s.step}`)
        ) {
          mislabelled.add(`${s.productId}:${s.step}`);
          out.push({
            ruleId: "R8",
            severity: "error",
            message: `${label(s.product)} is a ${s.product.category}, not a ${s.step}.`,
            productIds: [s.productId],
          });
        }
      }
      for (const [step, ids] of byStep) {
        if (ids.length > 1) {
          out.push({
            ruleId: "R8",
            severity: "error",
            message: `${session.name} has ${ids.length} ${step} steps; use one.`,
            productIds: ids,
          });
        }
      }
    }
    return out;
  },
};
