import type { Active, Flag, Product } from "../schemas/product.ts";
import { ACTIVE_PATTERNS, CONDITIONAL_AHA, FLAG_PATTERNS } from "./aliases.ts";
import { escapeRegExp, matchForm, normalizeText } from "./normalize.ts";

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

/**
 * Synonym groups: INCI names, common names and trade names for the same ingredient. A
 * term matching any name in a group excludes every name in it, in both directions. Each
 * group has at least one spelling that occurs in the catalogue snapshot (tested).
 */
export const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["octinoxate", "ethylhexyl methoxycinnamate", "octyl methoxycinnamate"],
  ["avobenzone", "butyl methoxydibenzoylmethane"],
  ["octisalate", "ethylhexyl salicylate", "octyl salicylate"],
  ["ensulizole", "phenylbenzimidazole sulfonic acid"],
  ["bemotrizinol", "tinosorb s", "bis-ethylhexyloxyphenol methoxyphenyl triazine"],
  ["bisoctrizole", "tinosorb m", "methylene bis-benzotriazolyl tetramethylbutylphenol"],
  ["uvinul a plus", "diethylamino hydroxybenzoyl hexyl benzoate"],
  ["uvinul t 150", "octyl triazone", "ethylhexyl triazone"],
  ["ecamsule", "mexoryl sx", "terephthalylidene dicamphor sulfonic acid"],
  ["mexoryl xl", "drometrizole trisiloxane"],
  ["titanium dioxide", "ci 77891"],
  ["zinc oxide", "ci 77947"],
  ["vitamin e", "tocopherol", "tocopheryl acetate"],
  ["glycerin", "glycerine", "glycerol"],
  ["castor oil", "ricinus communis"],
  ["jojoba", "simmondsia chinensis"],
  ["beeswax", "cera alba"],
  ["aloe vera", "aloe barbadensis"],
  ["sunflower oil", "helianthus annuus"],
  ["olive oil", "olea europaea"],
  ["witch hazel", "hamamelis virginiana"],
  ["panthenol", "provitamin b5", "dexpanthenol"],
];

/** A regex for a literal name that tolerates space/hyphen differences ("c12 15" = "c12-15"). */
function literal(name: string): RegExp {
  const body = matchForm(name)
    .split(/[\s-]+/)
    .map(escapeRegExp)
    .join("[\\s-]*");
  return new RegExp(`(?:^|[^a-z0-9])${body}(?![a-z0-9])`);
}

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
  const singular = term.endsWith("s") && term.length > 3 ? term.slice(0, -1) : term;
  const synonyms = SYNONYM_GROUPS.find((g) =>
    g.some(
      (name) => matchForm(name) === matchForm(term) || matchForm(name) === matchForm(singular),
    ),
  );
  if (synonyms) return { term, actives: [], flags: [], patterns: synonyms.map(literal) };
  // Unknown term: match it literally against INCI names, singular or plural.
  return { term, actives: [], flags: [], patterns: [literal(term), literal(singular)] };
}

/**
 * INCI names in a product that an avoid term excludes. Empty means the product is fine.
 *
 * Active classes are matched against the product's tags as well as its ingredient names,
 * so a class decided from context (citric acid in a declared peel counts as AHA) is
 * excluded too. The pH-adjuster case stays allowed because it is never tagged.
 */
export function avoidHits(
  product: Pick<Product, "inci"> & Partial<Pick<Product, "actives">>,
  matcher: AvoidMatcher,
): string[] {
  const patterns = [
    ...matcher.patterns,
    ...matcher.actives.flatMap((a) => ACTIVE_PATTERNS[a]),
    ...matcher.flags.flatMap((f) => FLAG_PATTERNS[f]),
  ];
  const hits = product.inci.filter((name) => patterns.some((p) => p.test(matchForm(name))));
  const tagged = matcher.actives.filter((a) => product.actives?.includes(a));
  if (tagged.length === 0) return hits;
  // Name the ingredients behind a context-dependent tag (citric/malic/tartaric acid).
  const conditional = tagged.includes("aha")
    ? product.inci.filter((name) => CONDITIONAL_AHA.some((p) => p.test(matchForm(name))))
    : [];
  const named = [...new Set([...hits, ...conditional])];
  return named.length > 0 ? named : tagged.map((a) => `${a} (tagged)`);
}
