import { ACTIVES, type Active, FLAGS, type Flag } from "../schemas/product.ts";
import { ACTIVE_PATTERNS, CONDITIONAL_AHA, DECLARED_PATTERNS, FLAG_PATTERNS } from "./aliases.ts";
import { matchForm, normalizeText, parseInciItems } from "./normalize.ts";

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

export interface Strength {
  active: Active;
  percent: number;
}

export interface ProductTags extends Tags {
  inci: string[];
  /** Actives the product name advertises (principal ingredients). */
  declaredActives: Active[];
  /** Highest stated percentage per active, from the name or the label. */
  strengths: Strength[];
}

/** Actives advertised in a product name. */
export function declaredActives(name: string): Active[] {
  const text = matchForm(normalizeText(name));
  return ACTIVES.filter((a) => DECLARED_PATTERNS[a].test(text));
}

function activeIn(text: string): Active | undefined {
  const t = matchForm(text);
  return ACTIVES.find(
    (a) => DECLARED_PATTERNS[a].test(t) || ACTIVE_PATTERNS[a].some((p) => p.test(t)),
  );
}

/** Percentages in a name, attributed to the active named right after or right before them. */
function nameStrengths(name: string): Strength[] {
  const text = normalizeText(name);
  const out: Strength[] = [];
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)) {
    const percent = Number((m[1] ?? "").replace(",", "."));
    const at = m.index ?? 0;
    const after = text.slice(at + m[0].length).split(/[+&,/]| and /)[0] ?? "";
    const before = (
      text
        .slice(0, at)
        .split(/[+&,/]| and /)
        .at(-1) ?? ""
    )
      .split(" ")
      .slice(-4)
      .join(" ");
    const active = activeIn(after.split(" ").slice(0, 4).join(" ")) ?? activeIn(before);
    if (active && percent > 0 && percent <= 100) out.push({ active, percent });
  }
  return out;
}

/**
 * Tag a product from its name and label text: actives, flags, declared actives and stated
 * strengths. Citric, malic and tartaric acid count as AHA only when the product declares
 * an acid or peel, or states a percentage for them.
 */
export function tagProduct(name: string, ingredientsText: string): ProductTags {
  const items = parseInciItems(ingredientsText);
  const inci = items.map((i) => i.name);
  const declared = declaredActives(name);
  const tags = tagIngredients(inci);
  const conditional = items.filter((i) => CONDITIONAL_AHA.some((p) => p.test(matchForm(i.name))));
  if (
    !tags.actives.includes("aha") &&
    conditional.length > 0 &&
    (declared.includes("aha") || conditional.some((i) => i.percent !== null))
  ) {
    tags.actives = ACTIVES.filter((a) => a === "aha" || tags.actives.includes(a));
  }

  const best = new Map<Active, number>();
  const strengths: Strength[] = [
    ...nameStrengths(name),
    ...items.flatMap((i) => {
      const active =
        ACTIVES.find((a) => ACTIVE_PATTERNS[a].some((p) => p.test(matchForm(i.name)))) ??
        (CONDITIONAL_AHA.some((p) => p.test(matchForm(i.name))) ? "aha" : undefined);
      return active && i.percent !== null ? [{ active, percent: i.percent }] : [];
    }),
  ];
  for (const s of strengths) {
    if (tags.actives.includes(s.active))
      best.set(s.active, Math.max(best.get(s.active) ?? 0, s.percent));
  }
  return {
    inci,
    ...tags,
    declaredActives: declared.filter((a) => tags.actives.includes(a)),
    strengths: ACTIVES.flatMap((a) =>
      best.has(a) ? [{ active: a, percent: best.get(a) ?? 0 }] : [],
    ),
  };
}
