import type { Active, Flag, Product } from "../schemas/product.ts";
import { ACTIVE_PATTERNS, FLAG_PATTERNS } from "./aliases.ts";
import { escapeRegExp, normalizeText } from "./normalize.ts";

/** What one "avoid" term from a profile expands to. */
export interface AvoidMatcher {
  term: string;
  actives: Active[];
  flags: Flag[];
  patterns: RegExp[];
}

interface GroupDef {
  match: RegExp;
  actives?: Active[];
  flags?: Flag[];
  patterns?: RegExp[];
}

// Known groups. A fragrance allergy also excludes essential oils: they carry the same
// allergens (linalool, limonene, ...) whether or not the label declares them.
const GROUPS: readonly GroupDef[] = [
  {
    match: /^(?:fragrances?|parfum|perfumes?|scents?|scented products|fragrance allergy)$/,
    flags: ["fragrance", "essential_oils"],
  },
  { match: /^(?:essential oils?)$/, flags: ["essential_oils"] },
  {
    match: /^(?:alcohols?|alcohol denat|denatured alcohol|drying alcohols?|ethanol)$/,
    flags: ["alcohol_denat"],
  },
  {
    match: /^(?:retinoids?|retinol|retinal|retinaldehyde|vitamin a|tretinoin|adapalene)$/,
    actives: ["retinoid"],
  },
  {
    match:
      /^(?:ahas?|alpha hydroxy acids?|glycolic(?: acid)?|lactic(?: acid)?|mandelic(?: acid)?)$/,
    actives: ["aha"],
  },
  { match: /^(?:bhas?|salicylic(?: acid)?|salicylates?|aspirin)$/, actives: ["bha"] },
  { match: /^(?:acids|exfoliating acids|chemical exfoliants?)$/, actives: ["aha", "bha"] },
  { match: /^(?:benzoyl peroxide|bpo)$/, actives: ["bpo"] },
  { match: /^(?:vitamin c|ascorbic acid)$/, actives: ["vitamin_c"] },
  { match: /^(?:niacinamide|nicotinamide|vitamin b3)$/, actives: ["niacinamide"] },
  { match: /^(?:coconut|coconut oil)$/, patterns: [/\bcocos nucifera\b/, /\bcoconut\b/] },
  { match: /^(?:shea|shea butter)$/, patterns: [/\bbutyrospermum\b/, /\bshea\b/] },
  {
    match: /^(?:nuts?|tree nuts?|nut oils?)$/,
    patterns: [
      /\bprunus amygdalus\b/,
      /\balmond\b/,
      /\bmacadamia\b/,
      /\bcorylus\b/,
      /\bhazelnut\b/,
      /\bjuglans\b/,
      /\bwalnut\b/,
      /\bargania\b/,
      /\bbertholletia\b/,
      /\banacardium\b/,
      /\bpistacia vera\b/,
      /\bcarya\b/,
    ],
  },
  { match: /^(?:almonds?|almond oil)$/, patterns: [/\bprunus amygdalus\b/, /\balmond\b/] },
  { match: /^(?:lanolin|wool wax)$/, patterns: [/\blanolin\b/, /\bwool wax\b/, /\badeps lanae\b/] },
  { match: /^(?:parabens?)$/, patterns: [/paraben\b/] },
  { match: /^(?:sulfates?|sulphates?|sls|sles)$/, patterns: [/\blaur(?:yl|eth) sulfate\b/] },
  { match: /^(?:silicones?)$/, patterns: [/\bdimethicon/, /siloxane\b/, /methicone\b/] },
  { match: /^(?:soy|soya)$/, patterns: [/\bglycine (?:soja|max)\b/, /\bsoybean\b/, /\bsoy\b/] },
  { match: /^(?:gluten|wheat)$/, patterns: [/\btriticum\b/, /\bwheat\b/, /\bhordeum\b/] },
  {
    match: /^(?:methylisothiazolinone|mi|mci|isothiazolinones?)$/,
    patterns: [/isothiazolinone\b/],
  },
  {
    match: /^(?:formaldehyde|formaldehyde releasers?)$/,
    patterns: [
      /\bformaldehyde\b/,
      /\bdmdm hydantoin\b/,
      /\b(?:imidazolidinyl|diazolidinyl) urea\b/,
      /\bquaternium-15\b/,
      /\bbromo-2-nitropropane/,
      /\bsodium hydroxymethylglycinate\b/,
    ],
  },
  { match: /^(?:oxybenzone|benzophenones?)$/, patterns: [/\boxybenzone\b/, /\bbenzophenone/] },
  { match: /^(?:propylene glycol)$/, patterns: [/\bpropylene glycol\b/] },
];

/** Normalise a user's avoid term: lowercase, no accents, no "allergic to"-style lead-ins. */
export function normalizeAvoidTerm(term: string): string {
  return normalizeText(term)
    .replace(/[^a-z0-9 -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Expand an avoid term into the tags and INCI patterns it excludes. */
export function resolveAvoid(rawTerm: string): AvoidMatcher {
  const term = normalizeAvoidTerm(rawTerm);
  const group = GROUPS.find((g) => g.match.test(term));
  if (group) {
    return {
      term,
      actives: group.actives ?? [],
      flags: group.flags ?? [],
      patterns: group.patterns ?? [],
    };
  }
  // Unknown term: match it literally against INCI names, singular or plural.
  const singular = term.endsWith("s") && term.length > 3 ? term.slice(0, -1) : term;
  return {
    term,
    actives: [],
    flags: [],
    patterns: [new RegExp(`\\b(?:${escapeRegExp(term)}|${escapeRegExp(singular)})\\b`)],
  };
}

/** INCI names in a product that an avoid term excludes. Empty means the product is fine. */
export function avoidHits(product: Pick<Product, "inci">, matcher: AvoidMatcher): string[] {
  const patterns = [
    ...matcher.patterns,
    ...matcher.actives.flatMap((a) => ACTIVE_PATTERNS[a]),
    ...matcher.flags.flatMap((f) => FLAG_PATTERNS[f]),
  ];
  return product.inci.filter((name) => patterns.some((p) => p.test(name)));
}
