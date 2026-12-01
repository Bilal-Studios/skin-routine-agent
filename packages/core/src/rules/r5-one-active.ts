import { hasStrongActive, STRONG_ACTIVES } from "../schemas/product.ts";
import type { Violation } from "../schemas/routine.ts";
import { label, type Rule, routineProducts } from "./context.ts";

/**
 * R5: sensitive skin or new to actives means one strong active (retinoid, AHA, BHA, BPO or
 * vitamin C), counted by class and by product, used in PM on one alternate night only.
 * - At most one product with a strong active.
 * - That product carries one strong active class (a BHA + vitamin C serum is two).
 * - It is not used in AM, not as a daily PM step, and not on both night A and night B,
 *   which together would be every night.
 * Niacinamide is exempt on purpose: it is gentle and not an exfoliant or retinoid.
 */
export const R5: Rule = {
  id: "R5",
  rationale:
    "Starting one active at a time, every other night, limits irritation and shows what the skin tolerates.",
  check({ routine, profile, products }) {
    if (!profile.sensitive && !profile.newToActives) return [];
    const reason = profile.sensitive ? "sensitive skin" : "new to actives";
    const out: Violation[] = [];
    const actives = routineProducts(routine, products).filter(hasStrongActive);
    if (actives.length > 1) {
      out.push({
        ruleId: "R5",
        severity: "error",
        message: `With ${reason}, use at most one product with a strong active; this routine has ${actives.length}: ${actives.map(label).join(", ")}.`,
        productIds: actives.map((p) => p.id),
      });
    }
    for (const p of actives) {
      const classes = p.actives.filter((a) => STRONG_ACTIVES.includes(a));
      if (classes.length > 1) {
        out.push({
          ruleId: "R5",
          severity: "error",
          message: `With ${reason}, use one strong active at a time; ${label(p)} combines ${classes.join(" and ")}.`,
          productIds: [p.id],
        });
      }
      const steps = [...routine.am, ...routine.pm].filter((s) => s.productId === p.id);
      const nights = new Set(routine.pm.filter((s) => s.productId === p.id).map((s) => s.schedule));
      const everyDay =
        routine.am.some((s) => s.productId === p.id) ||
        nights.has("daily") ||
        (nights.has("night_a") && nights.has("night_b"));
      if (steps.length > 0 && everyDay) {
        out.push({
          ruleId: "R5",
          severity: "error",
          message: `With ${reason}, introduce ${label(p)} on alternate nights only, not every day or every night.`,
          productIds: [p.id],
        });
      }
    }
    return out;
  },
};
