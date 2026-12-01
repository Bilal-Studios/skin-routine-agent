import type { Violation } from "../schemas/routine.ts";
import { label, type Rule, sessions } from "./context.ts";

const CONFLICTS = ["aha", "bha", "bpo"] as const;

/** R1: no retinoid in the same session as an AHA, BHA or benzoyl peroxide. */
export const R1: Rule = {
  id: "R1",
  rationale:
    "Retinoids with exfoliating acids or benzoyl peroxide raise irritation, and BPO can degrade some retinoids; alternate nights instead.",
  check(ctx) {
    const out: Violation[] = [];
    for (const session of sessions(ctx)) {
      const products = session.steps.flatMap((s) => (s.product ? [s.product] : []));
      const retinoids = products.filter((p) => p.actives.includes("retinoid"));
      for (const r of retinoids) {
        for (const other of products) {
          const clash = CONFLICTS.filter((a) => other.actives.includes(a));
          if (clash.length === 0) continue;
          const message =
            other.id === r.id
              ? `${session.name}: ${label(r)} combines a retinoid with ${clash.join("/").toUpperCase()} in one product.`
              : `${session.name}: retinoid ${label(r)} is used with ${clash.join("/").toUpperCase()} product ${label(other)}. Put them on alternate nights.`;
          out.push({
            ruleId: "R1",
            severity: "error",
            message,
            productIds: other.id === r.id ? [r.id] : [r.id, other.id],
          });
        }
      }
    }
    return out;
  },
};
