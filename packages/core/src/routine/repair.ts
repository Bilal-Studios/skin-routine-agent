import { label, routineProducts, routineTotalEur } from "../rules/context.ts";
import { checkRoutine } from "../rules/index.ts";
import { type Category, hasStrongActive, type Product } from "../schemas/product.ts";
import type { SkinProfile } from "../schemas/profile.ts";
import type { AmStep, Explanation, PmStep, RuleId, Violation } from "../schemas/routine.ts";
import { concernScore } from "../search/concerns.ts";
import {
  alternatives,
  baseCandidates,
  exclusionFor,
  mainActive,
  rank,
  sortAm,
  sortPm,
  strongActivesOf,
  usable,
} from "./eligibility.ts";

export interface Steps {
  am: AmStep[];
  pm: PmStep[];
}

export interface RepairResult extends Steps {
  /** Violations that could not be repaired. Only R6 can remain, when no budget fits. */
  violations: Violation[];
  explanations: Explanation[];
}

/** Rules are repaired in this order: integrity first, then safety, then budget. */
const PRIORITY: readonly RuleId[] = ["R7", "R8", "R4", "R3", "R1", "R5", "R2", "R6"];
const BASE_CATEGORIES: readonly Category[] = ["cleanser", "moisturiser", "spf"];
const MAX_ITERATIONS = 80;

class Repairer {
  am: AmStep[];
  pm: PmStep[];
  readonly explanations: Explanation[] = [];
  private readonly swappedFrom = new Map<string, Product>();
  private readonly products: ReadonlyMap<string, Product>;
  private readonly profile: SkinProfile;
  private readonly catalogue: readonly Product[];

  constructor(steps: Steps, profile: SkinProfile, catalogue: readonly Product[]) {
    this.profile = profile;
    this.catalogue = catalogue;
    this.am = sortAm(steps.am);
    this.pm = sortPm(steps.pm);
    this.products = new Map(catalogue.map((p) => [p.id, p]));
  }

  check(): Violation[] {
    return checkRoutine({ am: this.am, pm: this.pm }, this.profile, this.products);
  }

  run(): RepairResult {
    const stuck = new Set<string>();
    for (let i = 0; i < MAX_ITERATIONS; i += 1) {
      const next = this.check()
        .filter((v) => !stuck.has(key(v)))
        .sort((a, b) => PRIORITY.indexOf(a.ruleId) - PRIORITY.indexOf(b.ruleId))[0];
      if (!next) break;
      if (!this.repair(next)) stuck.add(key(next));
      this.am = dedupe(sortAm(this.am));
      this.pm = dedupe(sortPm(this.pm));
    }
    return { am: this.am, pm: this.pm, violations: this.check(), explanations: this.explanations };
  }

  private explain(e: Explanation): void {
    if (!this.explanations.some((x) => x.message === e.message)) this.explanations.push(e);
  }

  private product(id: string | undefined): Product | undefined {
    return id === undefined ? undefined : this.products.get(id);
  }

  private replace(fromId: string, toId: string, where: "am" | "pm" | "both" = "both"): void {
    if (where !== "pm")
      this.am = this.am.map((s) => (s.productId === fromId ? { ...s, productId: toId } : s));
    if (where !== "am")
      this.pm = this.pm.map((s) => (s.productId === fromId ? { ...s, productId: toId } : s));
  }

  private remove(id: string, where: "am" | "pm" | "both" = "both"): void {
    if (where !== "pm") this.am = this.am.filter((s) => s.productId !== id);
    if (where !== "am") this.pm = this.pm.filter((s) => s.productId !== id);
  }

  private repair(v: Violation): boolean {
    switch (v.ruleId) {
      case "R7":
        return this.fixUnknown(v);
      case "R8":
        return this.fixDuplicateStep(v);
      case "R3":
      case "R4":
        return this.fixExcluded(v);
      case "R1":
        return this.fixRetinoidConflict(v);
      case "R5":
        return this.fixTooManyActives(v);
      case "R2":
        return this.fixSpf();
      case "R6":
        return this.fixBudget();
    }
  }

  // R7: drop IDs that aren't in the catalogue.
  private fixUnknown(v: Violation): boolean {
    const id = v.productIds[0];
    if (id === undefined) return false;
    this.remove(id);
    this.explain({
      kind: "repair",
      ruleId: "R7",
      productId: id,
      message: `Removed ${id}: it isn't in the catalogue, so it can't be recommended.`,
    });
    return true;
  }

  // R8: a product used as the wrong step, or two products for one step in a session.
  private fixDuplicateStep(v: Violation): boolean {
    const [first, ...rest] = v.productIds;
    const p = this.product(first);
    if (rest.length === 0 && p) {
      this.am = this.am.filter((s) => !(s.productId === p.id && s.step !== p.category));
      this.pm = this.pm.filter((s) => !(s.productId === p.id && s.step !== p.category));
      this.explain({
        kind: "repair",
        ruleId: "R8",
        productId: p.id,
        message: `Removed ${label(p)} from a step it isn't made for (it is a ${p.category}).`,
      });
      return true;
    }
    const where = v.message.startsWith("AM") ? "am" : "pm";
    let changed = false;
    for (const id of rest) {
      if (id === first) continue;
      const q = this.product(id);
      const before = where === "am" ? this.am.length : this.pm.length;
      if (where === "am")
        this.am = this.am.filter((s) => s.productId !== id || s.step !== q?.category);
      else this.pm = this.pm.filter((s) => s.productId !== id || s.step !== q?.category);
      changed ||= (where === "am" ? this.am.length : this.pm.length) < before;
      const keep = this.product(first);
      if (q && keep) {
        this.explain({
          kind: "why_not",
          ruleId: "R8",
          productId: q.id,
          message: `Left out ${label(q)}: ${label(keep)} already covers the ${q.category} step.`,
        });
      }
    }
    return changed;
  }

  // R3/R4: swap for a same-role product the profile allows, or remove.
  private fixExcluded(v: Violation): boolean {
    const p = this.product(v.productIds[0]);
    if (!p) return false;
    const reason = exclusionFor(p, this.profile)?.reason ?? v.message;
    const alt = rank(alternatives(p, this.catalogue, this.profile), this.profile)[0];
    if (alt) {
      this.replace(p.id, alt.id);
      this.explain({
        kind: "repair",
        ruleId: v.ruleId,
        productId: alt.id,
        message: `Swapped ${label(p)} for ${label(alt)}: ${reason}.`,
      });
    } else {
      this.remove(p.id);
      this.explain({
        kind: "why_not",
        ruleId: v.ruleId,
        productId: p.id,
        message: `Left out ${label(p)}: ${reason}, and no safe alternative is in the catalogue.`,
      });
    }
    return true;
  }

  // R1: never a retinoid with an acid or BPO in one session.
  private fixRetinoidConflict(v: Violation): boolean {
    const [rId, otherId] = v.productIds;
    const r = this.product(rId);
    if (!r) return false;
    if (otherId === undefined) {
      // One product with both: replace it with a plain retinoid, or drop it.
      return this.fixExcluded({
        ...v,
        message: `${label(r)} combines a retinoid with an exfoliant or BPO`,
      });
    }
    const other = this.product(otherId);
    if (!other) return false;

    if (v.message.startsWith("AM")) {
      this.remove(r.id, "am");
      if (!this.pm.some((s) => s.productId === r.id))
        this.pm.push({ step: r.category, productId: r.id, schedule: "night_a" });
      this.explain({
        kind: "schedule",
        ruleId: "R1",
        productId: r.id,
        message: `Moved ${label(r)} to the evening: retinoids don't go with ${label(other)}.`,
      });
      return true;
    }
    if (BASE_CATEGORIES.includes(other.category)) {
      const alt = rank(
        baseCandidates(this.catalogue, other.category, this.profile),
        this.profile,
      )[0];
      if (alt) {
        this.replace(other.id, alt.id, "pm");
        this.explain({
          kind: "repair",
          ruleId: "R1",
          productId: alt.id,
          message: `Used ${label(alt)} in the evening instead of ${label(other)}: its ${mainActive(other) ?? "active"} clashes with the retinoid.`,
        });
      } else {
        this.remove(other.id, "pm");
        this.explain({
          kind: "why_not",
          ruleId: "R1",
          productId: other.id,
          message: `Left ${label(other)} out of the evening: it clashes with the retinoid.`,
        });
      }
      return true;
    }
    const rNight = this.pm.find((s) => s.productId === r.id)?.schedule;
    const target = rNight === "night_b" ? "night_a" : "night_b";
    this.pm = this.pm.map((s) => {
      if (s.productId === r.id && s.schedule === "daily") return { ...s, schedule: "night_a" };
      if (s.productId === other.id) return { ...s, schedule: target };
      return s;
    });
    this.explain({
      kind: "schedule",
      ruleId: "R1",
      message: `${label(r)} and ${label(other)} go on alternate nights, never together.`,
    });
    return true;
  }

  // R5: one strong active, on alternate nights only.
  private fixTooManyActives(v: Violation): boolean {
    const reason = this.profile.sensitive ? "with sensitive skin" : "while you're new to actives";
    if (v.productIds.length > 1) {
      const actives = v.productIds.flatMap((id) => this.product(id) ?? []);
      const keep = [...actives].sort(
        (a, b) =>
          Number(BASE_CATEGORIES.includes(a.category)) -
            Number(BASE_CATEGORIES.includes(b.category)) ||
          strongActivesOf(a).length - strongActivesOf(b).length ||
          concernScore(b.actives, this.profile.concerns) -
            concernScore(a.actives, this.profile.concerns) ||
          a.flags.length - b.flags.length ||
          a.priceEur - b.priceEur ||
          a.id.localeCompare(b.id),
      )[0];
      for (const p of actives) {
        if (p.id === keep?.id) continue;
        this.dropActive(
          p,
          `${reason}, start one active at a time (kept ${keep ? label(keep) : "one"})`,
          "R5",
        );
      }
      return true;
    }
    const p = this.product(v.productIds[0]);
    if (!p) return false;
    if (BASE_CATEGORIES.includes(p.category)) {
      this.dropActive(
        p,
        `${reason}, actives belong on alternate nights, not in an everyday step`,
        "R5",
      );
      return true;
    }
    if (strongActivesOf(p).length > 1) {
      // A combination product: use a same-step product with just one of its strong actives.
      const own = strongActivesOf(p);
      const single = rank(
        this.catalogue.filter((q) => {
          const qs = strongActivesOf(q);
          return (
            q.id !== p.id &&
            usable(q, p.category, this.profile) &&
            qs.length === 1 &&
            own.includes(qs[0] ?? "niacinamide")
          );
        }),
        this.profile,
      )[0];
      if (single) {
        this.replace(p.id, single.id);
        this.explain({
          kind: "repair",
          ruleId: "R5",
          productId: single.id,
          message: `Swapped ${label(p)} for ${label(single)}: ${reason}, use one strong active at a time and ${label(p)} combines ${strongActivesOf(p).join(" and ")}.`,
        });
      } else {
        this.dropActive(p, `${reason}, it combines ${strongActivesOf(p).join(" and ")}`, "R5");
      }
      return true;
    }
    // Exposure: one night only, never AM or every night.
    const night =
      this.pm.find((s) => s.productId === p.id && s.schedule !== "daily")?.schedule ?? "night_a";
    const step = this.pm.find((s) => s.productId === p.id)?.step ?? p.category;
    this.remove(p.id);
    this.pm = [...this.pm, { step, productId: p.id, schedule: night }];
    this.explain({
      kind: "schedule",
      ruleId: "R5",
      productId: p.id,
      message: `${label(p)} goes on alternate nights only: ${reason}, introduce actives slowly.`,
    });
    return true;
  }

  /** Remove an active product; a base step gets a gentle replacement instead. */
  private dropActive(p: Product, why: string, ruleId: RuleId): void {
    if (BASE_CATEGORIES.includes(p.category)) {
      const alt = rank(baseCandidates(this.catalogue, p.category, this.profile), this.profile)[0];
      if (alt) {
        this.replace(p.id, alt.id);
        this.explain({
          kind: "repair",
          ruleId,
          productId: alt.id,
          message: `Swapped ${label(p)} for ${label(alt)}: ${why}.`,
        });
        return;
      }
    }
    this.remove(p.id);
    this.explain({
      kind: "why_not",
      ruleId,
      productId: p.id,
      message: `Left out ${label(p)}: ${why}.`,
    });
  }

  // R2: AM ends with SPF 30+.
  private fixSpf(): boolean {
    const candidate = rank(baseCandidates(this.catalogue, "spf", this.profile), this.profile)[0];
    if (!candidate) return false;
    const weak = this.am.find((s) => s.step === "spf");
    this.am = [
      ...this.am.filter((s) => s.step !== "spf"),
      { step: "spf", productId: candidate.id, schedule: "daily" },
    ];
    const was = this.product(weak?.productId);
    this.explain({
      kind: "repair",
      ruleId: "R2",
      productId: candidate.id,
      message: was
        ? `Swapped ${label(was)} for ${label(candidate)}: the morning must end with SPF 30 or higher.`
        : `Added ${label(candidate)}: the morning must end with SPF 30 or higher.`,
    });
    return true;
  }

  // R6, in order: (1) if same-role swaps that add no ingredient flags can reach the budget,
  // make the smallest sufficient swap; (2) otherwise drop the least useful optional step;
  // (3) with only base steps left, allow cheaper swaps with more flags; (4) drop the
  // moisturiser, then the cleanser. SPF is never dropped.
  private fixBudget(): boolean {
    const budget = this.profile.budgetEur;
    if (budget === null) return false;
    const used = routineProducts({ am: this.am, pm: this.pm }, this.products);
    const over = routineTotalEur({ am: this.am, pm: this.pm }, this.products) - budget;
    const cheaper = (p: Product, sameFlags: boolean) =>
      rank(alternatives(p, this.catalogue, this.profile), this.profile, "price").filter(
        (q) =>
          q.priceEur < p.priceEur &&
          !used.some((u) => u.id === q.id) &&
          // "No extra flags" means the replacement's flags are a subset of the original's.
          (!sameFlags || q.flags.every((f) => p.flags.includes(f))),
      );
    const swapStep = (candidates: Product[], sameFlags: boolean): boolean => {
      // Every viable (product, replacement) pair, not just the cheapest per product.
      const swaps = candidates.flatMap((from) =>
        cheaper(from, sameFlags).map((to) => ({ from, to, saving: from.priceEur - to.priceEur })),
      );
      const tie = (a: (typeof swaps)[number], b: (typeof swaps)[number]) =>
        a.to.flags.length - b.to.flags.length || a.to.id.localeCompare(b.to.id);
      // The smallest swap that fits the budget changes least; otherwise save the most.
      const enough = swaps
        .filter((x) => x.saving >= over - 1e-9)
        .sort((a, b) => a.saving - b.saving || tie(a, b));
      const best = enough[0] ?? swaps.sort((a, b) => b.saving - a.saving || tie(a, b))[0];
      if (!best) return false;
      this.replace(best.from.id, best.to.id);
      this.explainSwap(best.from, best.to, budget);
      return true;
    };

    const floor = used.reduce((sum, p) => sum + (cheaper(p, true)[0]?.priceEur ?? p.priceEur), 0);
    if (floor <= budget + 1e-9) {
      const base = used.filter((p) => mainActive(p) === null);
      const actives = used.filter((p) => mainActive(p) !== null);
      if (swapStep(base, true) || swapStep(actives, true)) return true;
    }

    const optional = used
      .filter((p) => !BASE_CATEGORIES.includes(p.category))
      .sort(
        (a, b) =>
          concernScore(a.actives, this.profile.concerns) -
            concernScore(b.actives, this.profile.concerns) ||
          Number(hasStrongActive(a)) - Number(hasStrongActive(b)) ||
          b.priceEur - a.priceEur,
      );
    if (optional.length === 0 && swapStep(used, false)) return true;
    const drop =
      optional[0] ??
      used.find((p) => p.category === "moisturiser") ??
      used.find((p) => p.category === "cleanser");
    if (!drop) return false;
    this.remove(drop.id);
    this.explain({
      kind: "budget",
      ruleId: "R6",
      productId: drop.id,
      message: `Left out ${label(drop)} (€${drop.priceEur.toFixed(2)}) to stay within your €${budget} budget.`,
    });
    return true;
  }

  /** One explanation per step, even when a budget swap happens in several rounds. */
  private explainSwap(from: Product, to: Product, budget: number): void {
    const original = this.swappedFrom.get(from.id) ?? from;
    this.swappedFrom.set(to.id, original);
    const i = this.explanations.findIndex((e) => e.kind === "budget" && e.productId === from.id);
    if (i >= 0) this.explanations.splice(i, 1);
    this.explain({
      kind: "budget",
      ruleId: "R6",
      productId: to.id,
      message: `Swapped ${label(original)} (€${original.priceEur.toFixed(2)}) for ${label(to)} (€${to.priceEur.toFixed(2)}) to fit your €${budget} budget.`,
    });
  }
}

function key(v: Violation): string {
  return `${v.ruleId}|${v.message}`;
}

function dedupe<T extends { step: string; productId: string; schedule: string }>(steps: T[]): T[] {
  const seen = new Set<string>();
  return steps.filter((s) => {
    const k = `${s.step}|${s.productId}|${s.schedule}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Repair a routine until it passes R1–R8, or until only an unmeetable budget (R6) is left.
 * Works on any routine: one drafted by the builder, or one a user or model proposed. Every
 * change is recorded as an explanation.
 */
export function repairRoutine(
  steps: Steps,
  profile: SkinProfile,
  catalogue: readonly Product[],
): RepairResult {
  return new Repairer(steps, profile, catalogue).run();
}

/** Total in EUR for a set of steps, from catalogue prices. */
export function totalFor(steps: Steps, catalogue: readonly Product[]): number {
  return routineTotalEur(steps, new Map(catalogue.map((p) => [p.id, p])));
}
