import { fill, theme } from "../theme.ts";
import { euro } from "./format.ts";
import type { RichRoutineView, ScenarioProfileView } from "./scenarios-view.ts";

type AppCopy = typeof theme.copy.app;
type CheckedRoutine = Extract<RichRoutineView, { totalEur: number }>;

/** "a", "a and b", "a, b and c". */
export function joinList(items: readonly string[], and: string): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")}${and}${items.at(-1)}`;
}

/** Actives in the routine, split by whether they only run on alternate nights. */
export function routineActives(routine: CheckedRoutine): {
  daily: string[];
  alternating: string[];
} {
  const daily = new Set<string>();
  const alternating = new Set<string>();
  for (const s of routine.am) for (const b of s.activeBadges) daily.add(b);
  for (const s of routine.pm) {
    for (const b of s.activeBadges) (s.schedule === "daily" ? daily : alternating).add(b);
  }
  for (const b of daily) alternating.delete(b);
  return { daily: [...daily], alternating: [...alternating] };
}

/**
 * One-line summary of a checked routine built from the profile the agent checked against:
 * skin type, exclusions, actives and budget. Pure; the copy is passed in for variants and tests.
 */
export function buildRoutineSummary(
  profile: ScenarioProfileView | null,
  routine: CheckedRoutine,
  copy: AppCopy = theme.copy.app,
): string {
  const s = copy.summary;
  const skin = profile ? `${copy.skinTypes[profile.skinType].toLowerCase()} skin` : s.yourSkin;
  const safe = profile?.pregnant
    ? s.pregnancySafe
    : profile?.sensitive || profile?.newToActives
      ? s.gentle
      : "";
  let out = fill(s.lead, { safe, skin });

  if (profile && profile.avoid.length > 0) {
    out += fill(s.avoid, { list: joinList(profile.avoid, s.and) });
  }

  const { daily, alternating } = routineActives(routine);
  if (alternating.length > 0) {
    out += fill(s.activesAlternating, { actives: joinList(alternating, s.and) });
  } else if (daily.length > 0) {
    out += fill(s.activesDaily, { actives: joinList(daily, s.and) });
  } else {
    out += s.noActives;
  }

  const budget = routine.budgetEur ?? profile?.budgetEur ?? null;
  if (budget === null) {
    out += fill(s.noBudget, { total: euro(routine.totalEur) });
  } else if (routine.totalEur <= budget) {
    out += fill(s.withinBudget, { budget: euro(budget) });
  } else {
    out += fill(s.overBudget, { total: euro(routine.totalEur), budget: euro(budget) });
  }
  return out;
}

/** Profile row values: skin type, exclusions and budget, with copy fallbacks. */
export function profileItems(
  profile: ScenarioProfileView | null,
  budgetEur: number | null,
  copy: AppCopy = theme.copy.app,
): { skinType: string; exclusions: string; budget: string } {
  const avoid = profile?.avoid ?? [];
  const budget = budgetEur ?? profile?.budgetEur ?? null;
  return {
    skinType: profile ? copy.skinTypes[profile.skinType] : copy.unknown,
    exclusions:
      avoid.length > 0
        ? joinList(
            avoid.map((a) => a.charAt(0).toUpperCase() + a.slice(1)),
            copy.summary.and,
          )
        : copy.noExclusions,
    budget: budget !== null ? euro(budget) : copy.noBudget,
  };
}
