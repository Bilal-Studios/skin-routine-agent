import { ACTIVES, type Active, FLAGS, type Flag } from "../schemas/product.ts";
import { ACTIVE_PATTERNS, FLAG_PATTERNS } from "./aliases.ts";
import { matchForm, normalizeText } from "./normalize.ts";

export interface Tags {
  actives: Active[];
  flags: Flag[];
}

function matchesAny(inci: readonly string[], patterns: readonly RegExp[]): boolean {
  return inci.some((name) => patterns.some((p) => p.test(matchForm(name))));
}

/** Tag a normalised INCI list with active classes and ingredient flags, in a fixed order. */
export function tagIngredients(inci: readonly string[]): Tags {
  return {
    actives: ACTIVES.filter((a) => matchesAny(inci, ACTIVE_PATTERNS[a])),
    flags: FLAGS.filter((f) => matchesAny(inci, FLAG_PATTERNS[f])),
  };
}

/** INCI names in a list that match a set of patterns. Used to explain a tag. */
export function matchingIngredients(
  inci: readonly string[],
  patterns: readonly RegExp[],
): string[] {
  return inci.filter((name) => patterns.some((p) => p.test(matchForm(name))));
}

/**
 * The SPF a product states in its name, e.g. "SPF 50+", "SPF50", "LSF 30" (German) or
 * "FPS 30" (French/Spanish). Returns the highest value found, or null.
 */
export function detectSpf(name: string): number | null {
  const text = normalizeText(name);
  let best: number | null = null;
  for (const m of text.matchAll(/\b(?:spf|lsf|fps)\s*[:-]?\s*(\d{1,3})\b/g)) {
    const value = Number(m[1]);
    if (value >= 2 && value <= 100 && (best === null || value > best)) best = value;
  }
  return best;
}
