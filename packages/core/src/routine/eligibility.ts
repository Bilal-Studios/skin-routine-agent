import { MIN_SPF } from "../rules/r2-spf-last.ts";
import { isHighStrengthBha } from "../rules/r3-pregnancy.ts";
import {
  type Active,
  type Category,
  hasStrongActive,
  type Product,
  STRONG_ACTIVES,
} from "../schemas/product.ts";
import type { SkinProfile } from "../schemas/profile.ts";
import type { AmStep, PmStep } from "../schemas/routine.ts";
import { concernScore } from "../search/concerns.ts";
import { avoidHits, resolveAvoid } from "../tagging/avoid.ts";

/** Why a product can never be used for a profile (R3 or R4), or null if it can. */
export interface Exclusion {
  ruleId: "R3" | "R4";
  reason: string;
}

export function exclusionFor(p: Product, profile: SkinProfile): Exclusion | null {
  if (profile.pregnant && p.actives.includes("retinoid")) {
    return {
      ruleId: "R3",
      reason: "it contains a retinoid, which is avoided in pregnancy and breastfeeding",
    };
  }
  if (profile.pregnant && isHighStrengthBha(p)) {
    return {
      ruleId: "R3",
      reason:
        "it counts as high-strength salicylic acid, which is avoided in pregnancy and breastfeeding",
    };
  }
  for (const term of profile.avoid) {
    const hits = avoidHits(p, resolveAvoid(term));
    if (hits.length > 0) {
      return { ruleId: "R4", reason: `it contains ${hits.join(", ")} and you avoid "${term}"` };
    }
  }
  return null;
}

export function strongActivesOf(p: Product): Active[] {
  return p.actives.filter((a) => STRONG_ACTIVES.includes(a));
}

/** The active a product is used for, or null for a base product (no strong actives). */
export function mainActive(p: Product): Active | null {
  return strongActivesOf(p)[0] ?? null;
}

/** A retinoid product that also carries an acid or BPO always breaks R1 on its own. */
export function isRetinoidCombo(p: Product): boolean {
  return (
    p.actives.includes("retinoid") &&
    p.actives.some((a) => a === "aha" || a === "bha" || a === "bpo")
  );
}

/** Products that may fill a step of `category` for this profile, ignoring role. */
export function usable(p: Product, category: Category, profile: SkinProfile): boolean {
  if (p.category !== category) return false;
  if (exclusionFor(p, profile)) return false;
  if (isRetinoidCombo(p)) return false;
  if (category === "spf" && (p.spf ?? 0) < MIN_SPF) return false;
  return true;
}

export type Ranking = "quality" | "price";

/** Sort candidates: best concern match, fewest flags, cheapest; or cheapest first. */
export function rank(
  products: Product[],
  profile: SkinProfile,
  by: Ranking = "quality",
): Product[] {
  return [...products].sort((a, b) => {
    if (by === "price") return a.priceEur - b.priceEur || a.id.localeCompare(b.id);
    return (
      concernScore(b.actives, profile.concerns) - concernScore(a.actives, profile.concerns) ||
      a.flags.length - b.flags.length ||
      a.priceEur - b.priceEur ||
      a.id.localeCompare(b.id)
    );
  });
}

/** Base products for a step: usable and free of strong actives. */
export function baseCandidates(
  catalogue: readonly Product[],
  category: Category,
  profile: SkinProfile,
): Product[] {
  return catalogue.filter((p) => usable(p, category, profile) && !hasStrongActive(p));
}

/**
 * Same-role replacements for a product: same category, the same main active (or none), and
 * no strong active the original doesn't have, so a swap never adds a new active. Excludes
 * the product itself.
 */
export function alternatives(
  p: Product,
  catalogue: readonly Product[],
  profile: SkinProfile,
): Product[] {
  const role = mainActive(p);
  const allowed = strongActivesOf(p);
  return catalogue.filter(
    (q) =>
      q.id !== p.id &&
      usable(q, p.category, profile) &&
      mainActive(q) === role &&
      strongActivesOf(q).every((a) => allowed.includes(a)),
  );
}

/** Canonical application order within a session. */
export const STEP_ORDER: Record<Category, number> = {
  cleanser: 0,
  exfoliant: 1,
  serum: 2,
  moisturiser: 3,
  spf: 4,
};

const NIGHT_ORDER: Record<PmStep["schedule"], number> = { daily: 0, night_a: 1, night_b: 2 };

export function sortAm(steps: AmStep[]): AmStep[] {
  return [...steps].sort((a, b) => STEP_ORDER[a.step] - STEP_ORDER[b.step]);
}

export function sortPm(steps: PmStep[]): PmStep[] {
  return [...steps].sort(
    (a, b) =>
      STEP_ORDER[a.step] - STEP_ORDER[b.step] || NIGHT_ORDER[a.schedule] - NIGHT_ORDER[b.schedule],
  );
}
