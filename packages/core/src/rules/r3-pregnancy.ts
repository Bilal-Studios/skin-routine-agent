import { isLeaveOn, type Product } from "../schemas/product.ts";
import type { Violation } from "../schemas/routine.ts";
import { label, type Rule, routineProducts } from "./context.ts";

/** Above this stated salicylic acid percentage a product is high strength. */
export const BHA_LOW_STRENGTH_MAX_PERCENT = 2;

/**
 * Conservative "high-strength salicylic acid" policy for R3. Open Beauty Facts rarely
 * records strength, so a BHA product is high strength unless all of these hold: it is
 * rinse-off (a cleanser), its name doesn't advertise salicylic acid/BHA, and no stated
 * strength is above 2%. Unknown strength in a leave-on or advertised product counts as high.
 */
export function isHighStrengthBha(
  p: Pick<Product, "actives" | "category" | "declaredActives" | "strengths">,
): boolean {
  if (!p.actives.includes("bha")) return false;
  const stated = p.strengths.find((s) => s.active === "bha")?.percent;
  return (
    isLeaveOn(p.category) ||
    p.declaredActives.includes("bha") ||
    (stated !== undefined && stated > BHA_LOW_STRENGTH_MAX_PERCENT)
  );
}

/** R3: pregnant or breastfeeding means no retinoids and no high-strength salicylic acid. */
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
      if (isHighStrengthBha(p)) {
        out.push({
          ruleId: "R3",
          severity: "error",
          message: `${label(p)} counts as high-strength salicylic acid (leave-on, advertised, or over ${BHA_LOW_STRENGTH_MAX_PERCENT}%), which is avoided in pregnancy and breastfeeding.`,
          productIds: [p.id],
        });
      }
    }
    return out;
  },
};
