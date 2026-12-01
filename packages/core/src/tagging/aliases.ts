import type { Active, Flag } from "../schemas/product.ts";
import { escapeRegExp, matchForm } from "./normalize.ts";

// Alias tables: each pattern is tested against one normalised INCI name (lowercase, no
// accents). Tagging errs on the side of over-flagging, because a missed tag can produce an
// unsafe routine while an extra tag only narrows the choice of products.

export const ACTIVE_PATTERNS: Record<Active, readonly RegExp[]> = {
  retinoid: [
    /\bretinol\b/,
    /\bretinal\b/,
    /\bretinaldehyde\b/,
    /\bretinyl [a-z]+/, // retinyl palmitate, acetate, propionate, linoleate, retinoate
    /\bhydroxypinacolone retinoate\b/,
    /\bretinoic acid\b/,
    /\b(?:tretinoin|isotretinoin|adapalene|tazarotene|trifarotene)\b/,
    /\bvitamin a\b/, // non-INCI label wording, e.g. "vitamin a palmitate"
  ],
  aha: [
    /\bglycolic acid\b/,
    /\b(?:ammonium|sodium) glycolate\b/,
    // Lactic acid is often only a pH adjuster, but the label can't tell us; flag it anyway.
    /\blactic acid\b/,
    /\bmandelic acid\b/,
    /\balpha[- ]hydroxy ?acids?\b/,
    // Citric, malic and tartaric acid are usually pH adjusters; they count as AHA only when
    // the product declares an acid or peel (CONDITIONAL_AHA below).
  ],
  bha: [
    /\bsalicylic acid\b/, // also matches capryloyl salicylic acid (LHA)
    /\b(?:betaine|sodium) salicylate\b/,
    /\bbeta[- ]hydroxy ?acids?\b/,
    /\bsalix (?:alba|nigra|fragilis)\b.*\b(?:bark|extract)\b/, // willow bark, a salicylate source
    /\bwillow bark\b/,
  ],
  bpo: [/\bbenzoyl peroxide\b/],
  vitamin_c: [
    /\bascorbic acid\b/, // also matches 3-o-ethyl ascorbic acid
    /\b(?:sodium|magnesium) ascorbyl phosphate\b/,
    /\bascorbyl (?:glucoside|tetraisopalmitate)\b/,
    /\btetrahexyldecyl ascorbate\b/,
    /\bvitamin c\b/, // non-INCI label wording, found in the M1 spot-check
    // Ascorbyl palmitate and sodium ascorbate are left out: trace antioxidants, not actives.
  ],
  niacinamide: [/\bniacinamide\b/, /\bnicotinamide\b/],
};

/** EU-declarable fragrance allergens (Annex III): the original 26 plus the 2023 additions. */
const FRAGRANCE_ALLERGENS = [
  "amyl cinnamal",
  "amylcinnamyl alcohol",
  "anise alcohol",
  "benzyl alcohol",
  "benzyl benzoate",
  "benzyl cinnamate",
  "benzyl salicylate",
  "cinnamal",
  "cinnamyl alcohol",
  "citral",
  "citronellol",
  "coumarin",
  "eugenol",
  "farnesol",
  "geraniol",
  "hexyl cinnamal",
  "hydroxycitronellal",
  "hydroxyisohexyl 3-cyclohexene carboxaldehyde",
  "isoeugenol",
  "butylphenyl methylpropional",
  "limonene",
  "linalool",
  "methyl 2-octynoate",
  "alpha-isomethyl ionone",
  "evernia prunastri",
  "evernia furfuracea",
  // Added by Regulation (EU) 2023/1545. Over-flagging is intended: some are also used as
  // cooling agents or solvents (menthol, camphor, trimethylbenzenepropanol).
  "acetyl cedrene",
  "amyl salicylate",
  "anethole",
  "benzaldehyde",
  "camphor",
  "carvone",
  "caryophyllene",
  "damascone",
  "eugenyl acetate",
  "geranyl acetate",
  "hexadecanolactone",
  "hexamethylindanopyran",
  "ionone",
  "isoeugenyl acetate",
  "linalyl acetate",
  "menthol",
  "methyl salicylate",
  "salicylaldehyde",
  "santalol",
  "sclareol",
  "terpineol",
  "terpinolene",
  "tetramethyl acetyloctahydronaphthalenes",
  "trimethylbenzenepropanol",
  "vanillin",
];

/** Plants whose oils are essential oils. Matched only when the same INCI name says "oil". */
const ESSENTIAL_OIL_PLANTS = [
  "lavandula",
  "lavender",
  "melaleuca",
  "tea tree",
  "eucalyptus",
  "mentha",
  "peppermint",
  "spearmint",
  "rosmarinus",
  "rosemary",
  "pelargonium",
  "geranium",
  "cananga",
  "ylang",
  "cymbopogon",
  "lemongrass",
  "juniperus",
  "cedrus",
  "cedarwood",
  "santalum",
  "sandalwood",
  "pogostemon",
  "patchouli",
  "salvia sclarea",
  "clary sage",
  "boswellia",
  "frankincense",
  "jasminum",
  "jasmine",
  "origanum",
  "thymus",
  "cinnamomum",
  "eugenia caryophyllus",
  "citrus",
  "lemon",
  "orange",
  "bergamot",
  "grapefruit",
  "neroli",
  "chamomilla",
  "anthemis",
];

export const FLAG_PATTERNS: Record<Flag, readonly RegExp[]> = {
  fragrance: [
    /\bparfum\b/,
    /\bfragrance\b/,
    /\bperfume\b/,
    /\baroma\b/,
    ...FRAGRANCE_ALLERGENS.map((name) => new RegExp(`\\b${escapeRegExp(matchForm(name))}\\b`)),
  ],
  alcohol_denat: [
    // Plain "alcohol" on an INCI list is ethanol. Fatty alcohols (cetyl, cetearyl) don't match.
    /^alcohol(?: denat)?$/,
    /^alcohol \(/,
    /\balcohol denat\b/,
    /\bdenatured alcohol\b/,
    /\bsd alcohol\b/,
    /\bethanol\b/,
    /\bethyl alcohol\b/,
  ],
  essential_oils: [
    /\bessential oils?\b/,
    /\b(?:leaf|peel|flower|herb|bark|root|wood|needle|twig|berry|resin) oil\b/,
    new RegExp(`\\b(?:${ESSENTIAL_OIL_PLANTS.map(escapeRegExp).join("|")})\\b.*\\boil\\b`),
  ],
};

/** Acids that are AHAs only when the product declares itself an acid or peel product. */
export const CONDITIONAL_AHA: readonly RegExp[] = [/\b(?:citric|malic|tartaric) acid\b/];

/**
 * What a product name advertises. A declared active is a principal ingredient, not a trace:
 * it turns a conditional AHA into an AHA and makes a salicylic acid wash high strength (R3).
 */
export const DECLARED_PATTERNS: Record<Active, RegExp> = {
  retinoid: /\b(?:retinol|retinal|retinoids?|retinyl|retinoate|adapalene|tretinoin|vitamin a)\b/,
  aha: /\b(?:aha|glycolic|lactic|mandelic|citric|malic|tartaric|fruit acids?|alpha hydroxy|peel|peeling|resurfacing)\b/,
  bha: /\b(?:bha|salicylic|salicylate|beta hydroxy)\b/,
  bpo: /\bbenzoyl\b/,
  vitamin_c: /\b(?:vitamin c|vitamina c|vit c|ascorbic|ascorbyl)\b/,
  niacinamide: /\b(?:niacinamide|nicotinamide|vitamin b3)\b/,
};
