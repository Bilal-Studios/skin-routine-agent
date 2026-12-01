import type { Category, Product } from "../schemas/product.ts";
import type { SkinProfile } from "../schemas/profile.ts";
import type { RoutineSteps, RuleId, Violation } from "../schemas/routine.ts";

export interface RuleContext {
  routine: RoutineSteps;
  profile: SkinProfile;
  products: ReadonlyMap<string, Product>;
}

export interface Rule {
  id: RuleId;
  /** One-line rationale, shown in docs and reviews. */
  rationale: string;
  check(ctx: RuleContext): Violation[];
}

export interface SessionStep {
  step: Category;
  productId: string;
  product: Product | undefined;
}

/** One application session: AM, or a PM night. Products in a session touch the skin together. */
export interface Session {
  name: string;
  steps: SessionStep[];
}

/**
 * Split a routine into sessions. PM is one session unless it has alternate-night steps; then
 * it is two ("PM night A" and "PM night B"), each with the daily steps plus that night's.
 */
export function sessions(ctx: RuleContext): Session[] {
  const { routine, products } = ctx;
  const toStep = (s: { step: Category; productId: string }): SessionStep => ({
    step: s.step,
    productId: s.productId,
    product: products.get(s.productId),
  });
  const out: Session[] = [{ name: "AM", steps: routine.am.map(toStep) }];
  const alternates = routine.pm.some((s) => s.schedule !== "daily");
  if (!alternates) {
    out.push({ name: "PM", steps: routine.pm.map(toStep) });
  } else {
    for (const night of ["night_a", "night_b"] as const) {
      out.push({
        name: night === "night_a" ? "PM night A" : "PM night B",
        steps: routine.pm.filter((s) => s.schedule === "daily" || s.schedule === night).map(toStep),
      });
    }
  }
  return out;
}

/** Distinct catalogue products used anywhere in the routine, in first-use order. */
export function routineProducts(
  routine: RoutineSteps,
  products: ReadonlyMap<string, Product>,
): Product[] {
  const seen = new Map<string, Product>();
  for (const s of [...routine.am, ...routine.pm]) {
    const p = products.get(s.productId);
    if (p && !seen.has(p.id)) seen.set(p.id, p);
  }
  return [...seen.values()];
}

/** Cost of buying every distinct catalogue product once, rounded to cents. */
export function routineTotalEur(
  routine: RoutineSteps,
  products: ReadonlyMap<string, Product>,
): number {
  const sum = routineProducts(routine, products).reduce((acc, p) => acc + p.priceEur, 0);
  return Math.round(sum * 100) / 100;
}

/** "Brand Name", without repeating a brand the name already starts with. */
export function label(p: Pick<Product, "brand" | "name">): string {
  if (!p.brand || p.name.toLowerCase().startsWith(p.brand.toLowerCase())) return p.name;
  return `${p.brand} ${p.name}`;
}
