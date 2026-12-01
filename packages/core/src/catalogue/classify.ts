import type { Active, Category } from "../schemas/product.ts";
import { normalizeText } from "../tagging/normalize.ts";

export interface ClassifyInput {
  name: string;
  /** Open Beauty Facts `categories_tags`, e.g. "en:facial-creams". */
  categoriesTags: readonly string[];
  spf: number | null;
  actives: readonly Active[];
}

// Products that aren't facial skincare: body, hair, lips, eyes, babies, tanning, make-up.
const EXCLUDED_NAME =
  /\b(?:body|corps|korper|hair|cheveux|shampoo|lip|levres|eye|yeux|augen|contour|baby|bebe|kids?|enfants?|hand|mains|foot|feet|pieds|deo|deodorant|after[- ]?sun|apres[- ]soleil|self[- ]tan|autobronzant|tanning|bronz|mascara|foundation|fond de teint|bb cream|cc cream|concealer|primer|tinted|teinte|shaving|rasage|beard|barbe|toothpaste|intimate)\b/;
const EXCLUDED_TAGS =
  /^en:(?:body|hair|lip|eye|baby|babies|make-?up|after-sun|self-tan|shaving|deodorant)/;

const NAME_RULES: readonly [Category, RegExp][] = [
  [
    "cleanser",
    /\b(?:cleans(?:er|ing)|nettoyant|demaquillant|limpiador|reinigung\w*|wash|waschgel|micellar|micellaire|mizellen\w*|cleansing)\b/,
  ],
  [
    "exfoliant",
    /\b(?:peel(?:ing)?|exfoli\w*|scrub|gommage|aha|bha|glycolic|salicylic|toner|tonic)\b/,
  ],
  ["serum", /\b(?:serum|ampoule|booster|concentrate|concentre|drops|elixir)\b/],
  [
    "moisturiser",
    /\b(?:cream|creme|krem|crema|moisturi[sz]\w*|hydrat\w*|gel[- ]cream|emulsion|fluid|fluide|lotion|balm|baume)\b/,
  ],
];

const TAG_RULES: readonly [Category, RegExp][] = [
  ["cleanser", /^en:(?:cleansers|facial-cleansers|face-cleansers|make-up-removers)$/],
  ["exfoliant", /^en:(?:facial-exfoliants|face-scrubs|peelings|exfoliants)$/],
  ["serum", /^en:(?:serums|face-serums|facial-serums)$/],
  [
    "moisturiser",
    /^en:(?:facial-creams|face-creams|moisturizers|day-creams|night-creams|face-moisturizers)$/,
  ],
];

/** True when a product looks like facial skincare rather than body, hair or make-up. */
export function isFacialSkincare(name: string, categoriesTags: readonly string[]): boolean {
  if (EXCLUDED_NAME.test(normalizeText(name))) return false;
  const tags = categoriesTags.map((t) => t.toLowerCase());
  const facial = tags.some((t) => t === "en:face" || t.startsWith("en:facial"));
  return facial || !tags.some((t) => EXCLUDED_TAGS.test(t));
}

/**
 * Assign a routine step category. A stated SPF wins (it decides R2). Then the product name,
 * because OBF categories are often broad, then the OBF category tags. Toners only count as
 * exfoliants when they contain an AHA or BHA. Returns null when nothing fits.
 */
export function classifyProduct(input: ClassifyInput): Category | null {
  if (input.spf !== null) return "spf";
  const tags = input.categoriesTags.map((t) => t.toLowerCase());
  // A sun product whose name states no SPF can't be checked against R2, so leave it out.
  if (tags.some((t) => /^en:(?:sunscreens?|sun-protection|in-sun-protections|suncare)/.test(t))) {
    return null;
  }
  const name = normalizeText(input.name);
  const hasAcid = input.actives.includes("aha") || input.actives.includes("bha");
  for (const [category, pattern] of NAME_RULES) {
    const m = name.match(pattern);
    if (!m) continue;
    if (category === "exfoliant" && /^(?:toner|tonic)$/.test(m[0]) && !hasAcid) continue;
    return category;
  }
  for (const [category, pattern] of TAG_RULES) {
    if (tags.some((t) => pattern.test(t))) return category;
  }
  return null;
}
