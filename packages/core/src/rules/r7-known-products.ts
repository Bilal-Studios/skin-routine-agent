import type { Violation } from "../schemas/routine.ts";
import type { Rule } from "./context.ts";

/** R7: every product ID exists in the catalogue. */
export const R7: Rule = {
  id: "R7",
  rationale: "Recommending a product that doesn't exist is a hallucination the user can't act on.",
  check({ routine, products }) {
    const out: Violation[] = [];
    const reported = new Set<string>();
    for (const s of [...routine.am, ...routine.pm]) {
      if (products.has(s.productId) || reported.has(s.productId)) continue;
      reported.add(s.productId);
      out.push({
        ruleId: "R7",
        severity: "error",
        message: `Product ${s.productId} is not in the catalogue.`,
        productIds: [s.productId],
      });
    }
    return out;
  },
};
