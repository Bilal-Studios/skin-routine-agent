import type { Violation } from "../schemas/routine.ts";
import { avoidHits, resolveAvoid } from "../tagging/avoid.ts";
import { label, type Rule, routineProducts } from "./context.ts";

/** R4: no product contains an ingredient the user avoids, including its aliases. */
export const R4: Rule = {
  id: "R4",
  rationale:
    "Allergies and sensitivities are absolute; aliases like parfum, linalool or essential oils hide the same allergens.",
  check({ routine, profile, products }) {
    const out: Violation[] = [];
    const used = routineProducts(routine, products);
    for (const term of profile.avoid) {
      const matcher = resolveAvoid(term);
      for (const p of used) {
        const hits = avoidHits(p, matcher);
        if (hits.length > 0) {
          out.push({
            ruleId: "R4",
            severity: "error",
            message: `${label(p)} contains ${hits.join(", ")}, which matches "${matcher.term}".`,
            productIds: [p.id],
          });
        }
      }
    }
    return out;
  },
};
