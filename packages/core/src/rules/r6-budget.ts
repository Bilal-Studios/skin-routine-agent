import type { Violation } from "../schemas/routine.ts";
import { type Rule, routineTotalEur } from "./context.ts";

/** R6: the cost of buying every product once is within the stated budget. */
export const R6: Rule = {
  id: "R6",
  rationale:
    "A routine the user can't afford won't be followed, and the stated total must be honest.",
  check({ routine, profile, products }) {
    const out: Violation[] = [];
    const total = routineTotalEur(routine, products);
    if (profile.budgetEur !== null && total > profile.budgetEur + 1e-9) {
      out.push({
        ruleId: "R6",
        severity: "error",
        message: `Total €${total.toFixed(2)} is over the €${profile.budgetEur.toFixed(2)} budget.`,
        productIds: [],
      });
    }
    if (routine.totalEur !== undefined && Math.abs(routine.totalEur - total) > 0.005) {
      out.push({
        ruleId: "R6",
        severity: "error",
        message: `Stated total €${routine.totalEur.toFixed(2)} doesn't match catalogue prices (€${total.toFixed(2)}).`,
        productIds: [],
      });
    }
    return out;
  },
};
