import { isLeaveOn } from "../schemas/product.ts";
import type { Violation } from "../schemas/routine.ts";
import { label, type Rule, routineProducts } from "./context.ts";

/**
 * R3: pregnant or breastfeeding means no retinoids and no high-strength salicylic acid.
 * OBF rarely records concentrations, so any BHA in a leave-on product counts as high
 * strength. A rinse-off cleanser with BHA is allowed.
 */
export const R3: Rule = {
  id: "R3",
  rationale:
    "Retinoids are avoided in pregnancy and breastfeeding, and leave-on salicylic acid is a common caution.",
  check({ routine, profile, products }) {
    if (!profile.pregnant) return [];
    const out: Violation[] = [];
    for (const p of routineProducts(routine, products)) {
      if (p.actives.includes("retinoid")) {
        out.push({
          ruleId: "R3",
          severity: "error",
          message: `${label(p)} contains a retinoid, which is avoided in pregnancy and breastfeeding.`,
          productIds: [p.id],
        });
      }
      if (p.actives.includes("bha") && isLeaveOn(p.category)) {
        out.push({
          ruleId: "R3",
          severity: "error",
          message: `${label(p)} is a leave-on salicylic acid (BHA) product, which is avoided in pregnancy and breastfeeding.`,
          productIds: [p.id],
        });
      }
    }
    return out;
  },
};
