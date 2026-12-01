import { hasStrongActive } from "../schemas/product.ts";
import type { Violation } from "../schemas/routine.ts";
import { label, type Rule, routineProducts } from "./context.ts";

/**
 * R5: sensitive skin or new to actives means at most one product with a strong active
 * (retinoid, AHA, BHA, BPO, vitamin C), used in PM on alternate nights only.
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
    const daily = [...routine.am, ...routine.pm.filter((s) => s.schedule === "daily")];
    for (const p of actives) {
      if (daily.some((s) => s.productId === p.id)) {
        out.push({
          ruleId: "R5",
          severity: "error",
          message: `With ${reason}, introduce ${label(p)} on alternate nights, not every day.`,
          productIds: [p.id],
        });
      }
    }
    return out;
  },
};
