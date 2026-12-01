import { label } from "../rules/context.ts";
import type { Active, Category, Product } from "../schemas/product.ts";
import type { Concern, SkinProfile } from "../schemas/profile.ts";
import type { AmStep, Explanation, PmStep, Routine } from "../schemas/routine.ts";
import type { BuildRoutineInput, BuildRoutineOutput } from "../schemas/tools.ts";
import { CONCERN_ACTIVES } from "../search/concerns.ts";
import { resolveAvoid } from "../tagging/avoid.ts";
import { baseCandidates, mainActive, rank, strongActivesOf, usable } from "./eligibility.ts";
import { repairRoutine, type Steps, totalFor } from "./repair.ts";

type Slot = "am_serum" | "pm_night_a" | "pm_night_b";

interface Treatment {
  slot: Slot;
  active: Active;
  product: Product;
}

const ACTIVE_NAMES: Record<Active, string> = {
  retinoid: "a retinoid",
  aha: "an AHA exfoliant",
  bha: "a BHA (salicylic acid) exfoliant",
  bpo: "benzoyl peroxide",
  vitamin_c: "vitamin C",
  niacinamide: "niacinamide",
};

const CONCERN_NAMES: Record<Concern, string> = {
  acne: "breakouts",
  hyperpigmentation: "dark spots",
  aging: "fine lines",
  dullness: "dullness",
  texture: "texture",
  redness: "redness",
  dryness: "dryness",
};

/** Where an active is used: vitamin C and niacinamide by day, retinoids and acids at night. */
const ACTIVE_SLOT: Record<Active, Slot> = {
  vitamin_c: "am_serum",
  niacinamide: "am_serum",
  retinoid: "pm_night_a",
  aha: "pm_night_b",
  bha: "pm_night_b",
  bpo: "pm_night_b",
};

const ACTIVE_CATEGORIES: Record<Active, readonly Category[]> = {
  retinoid: ["serum"],
  vitamin_c: ["serum"],
  niacinamide: ["serum"],
  aha: ["exfoliant", "serum"],
  bha: ["exfoliant", "serum"],
  bpo: ["exfoliant", "serum"],
};

function has(profile: SkinProfile, ...concerns: Concern[]): boolean {
  return concerns.some((c) => profile.concerns.includes(c));
}

function concernsFor(active: Active, profile: SkinProfile): string {
  const names = profile.concerns
    .filter((c) => CONCERN_ACTIVES[c].includes(active))
    .map((c) => CONCERN_NAMES[c]);
  return names.length > 0 ? ` for ${names.join(" and ")}` : "";
}

/** Actives worth using for this profile, most useful first. Safety is decided later. */
function wantedActives(profile: SkinProfile): Active[] {
  const careful = profile.sensitive || profile.newToActives;
  if (careful) {
    // One active only: the first strong one that the first concern calls for.
    const order = profile.concerns.flatMap((c) => CONCERN_ACTIVES[c]);
    return [...new Set(order)].filter((a) => a !== "niacinamide");
  }
  const out: Active[] = [];
  if (has(profile, "aging", "acne", "texture")) out.push("retinoid");
  if (has(profile, "acne") || (has(profile, "texture") && profile.skinType !== "dry"))
    out.push("bha");
  else if (has(profile, "dullness", "hyperpigmentation", "texture", "aging")) out.push("aha");
  if (has(profile, "hyperpigmentation", "dullness", "aging")) out.push("vitamin_c");
  if (has(profile, "redness", "acne", "hyperpigmentation") || profile.skinType === "oily") {
    out.push("niacinamide");
  }
  return out;
}

/** Best product for an active: usable, carries the active, and doesn't clash on its own. */
function pickFor(
  active: Active,
  catalogue: readonly Product[],
  profile: SkinProfile,
  taken: ReadonlySet<string>,
): Product | undefined {
  const careful = profile.sensitive || profile.newToActives;
  const candidates = catalogue.filter(
    (p) =>
      ACTIVE_CATEGORIES[active].includes(p.category) &&
      // R5: careful profiles get a product with this one strong active and no other.
      (!careful || active === "niacinamide" || strongActivesOf(p).length === 1) &&
      p.actives.includes(active) &&
      !taken.has(p.id) &&
      usable(p, p.category, profile) &&
      // Night-A retinoids carry no acids; night-B acids and AM serums carry no retinoid.
      (active === "retinoid" || !p.actives.includes("retinoid")),
  );
  // Prefer products whose main job is this active, then the usual ranking.
  const ranked = rank(candidates, profile);
  return ranked.find((p) => mainActive(p) === active || mainActive(p) === null) ?? ranked[0];
}

function planTreatments(
  profile: SkinProfile,
  catalogue: readonly Product[],
  explanations: Explanation[],
): Treatment[] {
  const careful = profile.sensitive || profile.newToActives;
  const reason = profile.sensitive ? "your skin is sensitive" : "you're new to actives";
  const treatments: Treatment[] = [];
  const taken = new Set<string>();
  const skipped: Active[] = [];

  for (const active of wantedActives(profile)) {
    const slot: Slot = careful && active !== "niacinamide" ? "pm_night_a" : ACTIVE_SLOT[active];
    if (careful && treatments.length > 0) {
      skipped.push(active);
      continue;
    }
    if (treatments.some((t) => t.slot === slot)) continue;
    if (profile.pregnant && active === "retinoid") {
      explanations.push({
        kind: "why_not",
        ruleId: "R3",
        message: "Skipped retinoids: they are avoided in pregnancy and breastfeeding.",
      });
      continue;
    }
    const avoided = profile.avoid.find((term) => resolveAvoid(term).actives.includes(active));
    if (avoided) {
      explanations.push({
        kind: "why_not",
        ruleId: "R4",
        message: `Skipped ${ACTIVE_NAMES[active]}: you avoid "${avoided}".`,
      });
      continue;
    }
    const product = pickFor(active, catalogue, profile, taken);
    if (!product) {
      explanations.push({
        kind: "why_not",
        message: `Skipped ${ACTIVE_NAMES[active]}: no product in the catalogue fits your profile.`,
      });
      continue;
    }
    taken.add(product.id);
    treatments.push({ slot, active, product });
  }
  const first = treatments[0];
  if (careful && first) {
    explanations.push({
      kind: "schedule",
      ruleId: "R5",
      productId: first.product.id,
      message: `${label(first.product)} is your only active and goes on alternate nights, because ${reason}.`,
    });
  }
  if (first && skipped.length > 0) {
    explanations.push({
      kind: "why_not",
      ruleId: "R5",
      productId: first.product.id,
      message: `Skipped ${skipped.map((a) => ACTIVE_NAMES[a]).join(", ")}: ${reason}, so the routine starts with one active (${ACTIVE_NAMES[first.active]}) on alternate nights.`,
    });
  }
  return treatments;
}

function draft(
  profile: SkinProfile,
  catalogue: readonly Product[],
  treatments: Treatment[],
  requested: Product[],
): Steps {
  const base = (category: Category) =>
    rank(baseCandidates(catalogue, category, profile), profile)[0];
  const cleanser = base("cleanser");
  const moisturiser = base("moisturiser");
  const spf = base("spf");

  const am: AmStep[] = [];
  const pm: PmStep[] = [];
  const add = (slot: Slot | "base_am" | "base_pm" | "both", p: Product | undefined) => {
    if (!p) return;
    if (slot === "am_serum" || slot === "base_am" || slot === "both") {
      am.push({ step: p.category, productId: p.id, schedule: "daily" });
    }
    if (slot === "base_pm" || slot === "both")
      pm.push({ step: p.category, productId: p.id, schedule: "daily" });
    if (slot === "pm_night_a") pm.push({ step: p.category, productId: p.id, schedule: "night_a" });
    if (slot === "pm_night_b") pm.push({ step: p.category, productId: p.id, schedule: "night_b" });
  };

  // Requested products go first. Builder picks only fill steps that are still empty, so a
  // requested product is never silently replaced; repair removes it if it is unsafe.
  for (const p of requested) {
    const active = mainActive(p) ?? (p.actives.includes("niacinamide") ? "niacinamide" : null);
    if (p.category === "spf") add("base_am", p);
    else if (p.category === "cleanser" || p.category === "moisturiser") add("both", p);
    else if (active) add(ACTIVE_SLOT[active], p);
    else if (p.category === "serum" && !am.some((s) => s.step === "serum")) add("am_serum", p);
    else add("pm_night_b", p);
  }
  const filled = (step: Category, slot: Slot | "both" | "base_am") =>
    slot === "pm_night_a" || slot === "pm_night_b"
      ? pm.some(
          (s) => s.step === step && s.schedule === (slot === "pm_night_a" ? "night_a" : "night_b"),
        )
      : am.some((s) => s.step === step);
  const addDefault = (slot: Slot | "both" | "base_am", p: Product | undefined) => {
    if (p && !filled(p.category, slot)) add(slot, p);
  };
  addDefault("both", cleanser);
  for (const t of treatments) addDefault(t.slot, t.product);
  addDefault("both", moisturiser);
  addDefault("base_am", spf);
  return { am, pm };
}

function pickExplanations(
  steps: Steps,
  catalogue: ReadonlyMap<string, Product>,
  profile: SkinProfile,
): Explanation[] {
  const out: Explanation[] = [];
  const seen = new Set<string>();
  const describe = (when: string, s: { step: Category; productId: string }) => {
    const p = catalogue.get(s.productId);
    if (!p || seen.has(p.id)) return;
    seen.add(p.id);
    const active = mainActive(p) ?? (p.actives.includes("niacinamide") ? "niacinamide" : null);
    const why = active
      ? `${ACTIVE_NAMES[active]}${concernsFor(active, profile)}`
      : p.category === "spf"
        ? `SPF ${p.spf}, the last morning step`
        : "a gentle base step with no strong actives";
    const free = p.flags.length === 0 ? ", no fragrance, drying alcohol or essential oils" : "";
    out.push({
      kind: "pick",
      productId: p.id,
      message: `${when} ${s.step}: ${label(p)}, ${why}${free}.`,
    });
  };
  for (const s of steps.am) describe("AM", s);
  for (const s of steps.pm) {
    describe(
      s.schedule === "daily" ? "PM" : s.schedule === "night_a" ? "PM night A" : "PM night B",
      s,
    );
  }
  if (steps.pm.some((s) => s.schedule !== "daily")) {
    out.push({
      kind: "schedule",
      message:
        "Night A and night B alternate. Steps marked for one night are never used on the other.",
    });
  }
  if (steps.am.length > 0 || steps.pm.length > 0) {
    out.push({ kind: "schedule", message: "Patch-test new products and introduce one at a time." });
  }
  return out;
}

/**
 * Build a routine for a profile: pick base products and actives, schedule actives (AM, PM,
 * alternate nights), then repair until R1–R8 pass. If no routine fits the budget, the
 * cheapest safe routine comes back as `over_budget`; if a safety rule still fails (e.g. no
 * usable SPF), the result is `unavailable` with no routine.
 */
export function buildRoutine(
  input: BuildRoutineInput,
  catalogue: readonly Product[],
): BuildRoutineOutput {
  const { profile } = input;
  const products = new Map(catalogue.map((p) => [p.id, p]));
  const explanations: Explanation[] = [];

  const requested: Product[] = [];
  for (const id of input.requestedProductIds ?? []) {
    const p = products.get(id);
    if (p) requested.push(p);
    else {
      explanations.push({
        kind: "why_not",
        ruleId: "R7",
        productId: id,
        message: `Left out ${id}: it isn't in the catalogue, so it can't be recommended.`,
      });
    }
  }

  const treatments = planTreatments(profile, catalogue, explanations);
  const repaired = repairRoutine(
    draft(profile, catalogue, treatments, requested),
    profile,
    catalogue,
  );
  const steps: Steps = { am: repaired.am, pm: repaired.pm };
  const totalEur = totalFor(steps, catalogue);

  // Plan notes about a product that repair later removed would be stale; drop them.
  const inRoutine = new Set([...steps.am, ...steps.pm].map((s) => s.productId));
  const planNotes = explanations.filter(
    (e) =>
      (e.kind === "why_not" && e.ruleId === "R7") ||
      e.productId === undefined ||
      inRoutine.has(e.productId),
  );
  const all = [
    ...pickExplanations(steps, products, profile),
    ...planNotes,
    ...repaired.explanations,
  ];
  if (profile.pregnant && !all.some((e) => e.ruleId === "R3")) {
    all.push({
      kind: "why_not",
      ruleId: "R3",
      message: "No retinoids or leave-on salicylic acid, because you're pregnant or breastfeeding.",
    });
  }
  const effectiveBudgetEur = profile.budgetEur;
  const blocking = repaired.violations.filter((v) => v.ruleId !== "R6");
  if (blocking.length > 0) {
    const rules = [...new Set(blocking.map((v) => v.ruleId))].join(", ");
    return {
      status: "unavailable",
      routine: null,
      violations: repaired.violations,
      effectiveBudgetEur,
      reason:
        `No safe routine is possible with this catalogue and profile: ${rules} still fails after repair. ${blocking[0]?.message ?? ""}`.trim(),
      explanations: [...planNotes, ...repaired.explanations],
    };
  }
  const routine = {
    am: steps.am,
    pm: steps.pm,
    totalEur,
    currency: "EUR" as const,
    pricesSynthetic: true as const,
    explanations: all,
  };
  const overBudget = repaired.violations.flatMap((v) =>
    v.ruleId === "R6" ? [{ ...v, ruleId: "R6" as const }] : [],
  );
  if (overBudget.length > 0 && effectiveBudgetEur !== null) {
    const message = `The cheapest safe routine costs €${totalEur.toFixed(2)}, over your €${effectiveBudgetEur} budget. Nothing unsafe was added to make it fit.`;
    all.push({ kind: "budget", ruleId: "R6", message });
    return { status: "over_budget", routine, violations: overBudget, effectiveBudgetEur, message };
  }
  return { status: "ok", routine, violations: [], effectiveBudgetEur };
}

/** The routine from a build result, or an error for `unavailable`. For callers and tests. */
export function routineOf(out: BuildRoutineOutput): Routine {
  if (out.status === "unavailable") throw new Error(`No routine: ${out.reason}`);
  return out.routine;
}
