import { label, type Rule } from "./context.ts";

export const MIN_SPF = 30;

/** R2: the AM routine ends with an SPF 30+ product. */
export const R2: Rule = {
  id: "R2",
  rationale:
    "Daily broad-spectrum SPF 30+ is the best-established step, and actives raise sun sensitivity.",
  check({ routine, products }) {
    const last = routine.am.at(-1);
    if (!last) {
      return [
        {
          ruleId: "R2",
          severity: "error",
          message: "The AM routine is empty; it must end with SPF 30 or higher.",
          productIds: [],
        },
      ];
    }
    const product = products.get(last.productId);
    if (!product || (product.spf ?? 0) < MIN_SPF) {
      const what = product ? `${label(product)} (SPF ${product.spf ?? "none"})` : last.productId;
      return [
        {
          ruleId: "R2",
          severity: "error",
          message: `The AM routine must end with SPF ${MIN_SPF} or higher; it ends with ${what}.`,
          productIds: [last.productId],
        },
      ];
    }
    return [];
  },
};
