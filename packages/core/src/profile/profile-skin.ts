import {
  BUDGET_MAX_EUR,
  BUDGET_MIN_EUR,
  CONCERNS,
  type Concern,
  type MissingField,
  type SkinProfile,
  type SkinType,
} from "../schemas/profile.ts";
import type { ProfileSkinInput, ProfileSkinOutput } from "../schemas/tools.ts";
import { normalizeAvoidTerm } from "../tagging/avoid.ts";
import { normalizeText } from "../tagging/normalize.ts";

// Deterministic keyword mapping from free text to a profile (PLAN.md §4). It is deliberately
// simple: anything it can't determine is reported in `missing`, and the agent asks for it.

const NEGATION =
  /\b(?:not|no|never|without|isn't|isnt|aren't|arent|don't|dont|doesn't|doesnt|nor)\b(?:\s+\S+){0,2}\s*$/;

/**
 * The text just before `index`, limited to its own clause, so a negation in an earlier
 * sentence or clause ("No allergies. I'm breast-feeding.") can't reach a later match.
 */
function clauseBefore(text: string, index: number): string {
  const window = text.slice(Math.max(0, index - 30), index);
  const parts = window.split(/[.;!?,:]|\bbut\b/);
  return parts.at(-1) ?? "";
}

/** Matches of `pattern` in `text` that aren't negated within their own clause. */
function positive(text: string, pattern: RegExp): RegExpMatchArray[] {
  const global = new RegExp(pattern.source, "g");
  return [...text.matchAll(global)].filter((m) => !NEGATION.test(clauseBefore(text, m.index ?? 0)));
}

function negated(text: string, pattern: RegExp): boolean {
  const global = new RegExp(pattern.source, "g");
  return [...text.matchAll(global)].some((m) => NEGATION.test(clauseBefore(text, m.index ?? 0)));
}

const SKIN_TYPE_PATTERNS: Record<SkinType, RegExp> = {
  oily: /\b(?:oily|greasy|shiny|oil[- ]prone)\b/,
  dry: /\b(?:dry|flaky|parched)\b(?! touch)/,
  combination: /\b(?:combination|combo|mixed skin|t[- ]zone)\b/,
  normal: /\bnormal(?: skin| skin type)?\b/,
};

const CONCERN_PATTERNS: Record<Concern, RegExp> = {
  hyperpigmentation:
    /\b(?:dark spots?|sun spots?|age spots?|pigmentation|hyperpigmentation|melasma|uneven (?:skin )?tone|acne marks|post[- ]acne marks|discolou?ration)\b/,
  acne: /\b(?:acne|breakouts?|break(?:ing)? out|pimples?|spots|blemish\w*|blackheads?|whiteheads?|clogged pores|zits)\b/,
  aging:
    /\b(?:wrinkles?|fine lines|aging|ageing|anti[- ]?ag(?:e|ing|eing)|firmness|sagging|crow'?s feet)\b/,
  dullness: /\b(?:dull\w*|glow\w*|radian\w*|brighten\w*|tired[- ]looking)\b/,
  texture: /\b(?:texture|rough|bumpy|(?:large|enlarged|big|visible) pores)\b/,
  redness: /\b(?:redness|red patches|rosacea|flushing|blotchy)\b/,
  dryness: /\b(?:dehydrated|dehydration|dryness|flak(?:y|iness)|tightness|feels tight)\b/,
};

const SENSITIVE =
  /\b(?:sensitive|reactive|irritat\w*|stings?|stinging|burns|burning|rosacea|eczema|easily red\w*)\b(?! to\b)/;
const NO_REACTIONS =
  /\b(?:no (?:known )?(?:allergies|allergy|reactions|sensitivities)|nothing irritates|tolerates? everything|never react\w*|not sensitive)\b/;
// Separators vary ("breast-feeding", "breast feeding", "breastfeeding"), so allow any.
const PREGNANT =
  /\b(?:pregnan\w*|expecting (?:a baby|a child)|i'm expecting|breast[\s-]*fe(?:e|d)\w*|chest[\s-]*feed\w*|nursing|lactating|trying (?:to conceive|for a baby)|ttc)\b/;
const NOT_PREGNANT =
  /\b(?:not (?:pregnant|breast[\s-]*feeding|nursing)|no pregnancy|not trying to conceive)\b/;
const NEW_TO_ACTIVES =
  /\b(?:new to (?:actives|skin ?care|acids|retinol|retinoids|exfoliants?)|beginner|never used (?:actives|acids|retinol|retinoids|exfoliants?)|first (?:routine|skincare routine|time)|never tried (?:actives|acids|retinol|anything))\b/;
const ALLERGY_LEAD =
  /\b(?:allergic|allergy|allergies|react(?:s|ion|ions)?|sensitive|sensitivity|intolerant|intolerance|breaks? out)\s+(?:to|with|from)\s+([^.;!?]+)|\ballerg(?:y|ies)\s*:\s*([^.;!?]+)/g;
const AVOID_LEAD = /\b(?:avoid(?:ing)?|can't use|cannot use|can't tolerate)\s+([^.;!?]+)/g;
const FREE_OF =
  /\b(?:fragrance|perfume|alcohol|essential oil)[- ]free\b|\bno (fragrance|perfume|parfum|essential oils?|alcohol)\b/g;
const STOP =
  /\b(?:because|but|since|as|which|that|so|when|if|i|my|it|they|in|on|for|budget|and i|please)\b.*$/;

/**
 * Split an allergy list into avoid terms. `unresolved` is true when any item is neither an
 * ingredient-like name nor a description of the skin (e.g. "something in an old cream"),
 * so the agent asks instead of silently dropping it.
 */
function splitTerms(list: string): { terms: string[]; unresolved: boolean } {
  const terms: string[] = [];
  let unresolved = false;
  const items = list
    .replace(STOP, "")
    .split(/,|\band\b|\bor\b|\/|&/)
    .map((t) =>
      normalizeAvoidTerm(t)
        .replace(
          /^(?:any|all|the|some|most|anything with|anything containing|products with|stuff with)\s+/,
          "",
        )
        .replace(/\s+(?:products?|ingredients?|stuff)$/, "")
        .trim(),
    )
    .filter((t) => t.length > 0);
  for (const t of items) {
    if (looksLikeProfile(t)) continue; // the list ran into a skin description
    const vague =
      t.length < 2 ||
      t.length > 60 ||
      t.split(" ").length > 6 ||
      /^(?:it|them|things|everything|anything)$/.test(t) ||
      /\b(?:of|the|stuff|things?|something|some|products?|creams?|brands?|old|certain)\b/.test(t);
    if (vague) unresolved = true;
    else terms.push(t);
  }
  return { terms, unresolved };
}

/** Allergy lists run to the end of the sentence; drop items that describe the skin instead. */
function looksLikeProfile(term: string): boolean {
  // Digits alone are a budget or age; digits inside a name ("c12-15 alkyl benzoate") are INCI.
  if (/^[\d\s.,%-]+$|€|\b(?:skin|budget|euros?|eur|routine|face)\b/.test(term)) return true;
  return [
    ...Object.values(CONCERN_PATTERNS),
    ...Object.values(SKIN_TYPE_PATTERNS),
    SENSITIVE,
    PREGNANT,
  ].some((p) => p.test(term));
}

/**
 * Explicit allergy and avoid clauses, parsed on their own so full INCI names survive.
 * `unparsed` is true when a clause, or any item in it, couldn't be resolved to a name.
 */
function parseAvoid(text: string): { terms: string[]; known: boolean; unparsed: boolean } {
  const terms: string[] = [];
  let unparsed = false;
  for (const m of text.matchAll(ALLERGY_LEAD)) {
    // "sensitive skin" and "reactive skin" describe the skin, not an allergen.
    const list = m[1] ?? m[2] ?? "";
    if (/^\s*skin\b/.test(list)) continue;
    if (NEGATION.test(clauseBefore(text, m.index ?? 0)) || /^\s*nothing\b/.test(list)) continue;
    const found = splitTerms(list);
    if (found.unresolved || found.terms.length === 0) unparsed = true;
    terms.push(...found.terms);
  }
  for (const m of text.matchAll(AVOID_LEAD)) {
    const found = splitTerms(m[1] ?? "");
    if (found.unresolved || found.terms.length === 0) unparsed = true;
    terms.push(...found.terms);
  }
  for (const m of text.matchAll(FREE_OF)) {
    const word = m[1] ?? m[0].replace(/[- ]free$/, "");
    terms.push(normalizeAvoidTerm(word));
  }
  return { terms: [...new Set(terms)], known: terms.length > 0 || unparsed, unparsed };
}

function parseBudget(text: string): number | null {
  const patterns = [
    /(?:€|eur\b|euros?\b)\s*(\d{1,4}(?:[.,]\d{1,2})?)/,
    /(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|eur\b|euros?\b)/,
    /\bbudget\b[^0-9.;!?]{0,25}(\d{1,4}(?:[.,]\d{1,2})?)/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) {
      const value = Number(m[1].replace(",", "."));
      if (value >= BUDGET_MIN_EUR && value <= BUDGET_MAX_EUR) return value;
    }
  }
  return null;
}

function parseSkinType(text: string): SkinType | null {
  const found = (Object.keys(SKIN_TYPE_PATTERNS) as SkinType[]).filter(
    (t) => positive(text, SKIN_TYPE_PATTERNS[t]).length > 0,
  );
  if (found.includes("combination")) return "combination";
  if (found.includes("oily") && found.includes("dry")) return "combination";
  if (found.includes("oily")) return "oily";
  if (found.includes("dry")) return "dry";
  if (found.includes("normal")) return "normal";
  return null;
}

function parseConcerns(text: string): Concern[] {
  // Remove pigmentation phrases first so "dark spots" doesn't also count as acne "spots".
  const withoutPigment = text.replace(
    new RegExp(CONCERN_PATTERNS.hyperpigmentation.source, "g"),
    " ",
  );
  return CONCERNS.filter(
    (c) => positive(c === "acne" ? withoutPigment : text, CONCERN_PATTERNS[c]).length > 0,
  );
}

/**
 * Map free text and/or structured answers to a SkinProfile. Answers win over text. Fields
 * that fall back to a default are listed in `missing`.
 */
export function profileSkin(input: ProfileSkinInput): ProfileSkinOutput {
  const text = normalizeText(input.text ?? "").replace(/[’`]/g, "'");
  const answers = input.answers ?? {};

  const textType = parseSkinType(text);
  const textSensitive = positive(text, SENSITIVE).length > 0;
  const textNotSensitive = positive(text, NO_REACTIONS).length > 0 || negated(text, SENSITIVE);
  const avoid = parseAvoid(text);

  const skinType = answers.skinType ?? textType;
  const sensitive = answers.sensitive ?? (textSensitive ? true : textNotSensitive ? false : null);
  const allergies = answers.allergies?.map(normalizeAvoidTerm) ?? avoid.terms;
  const reactionsKnown =
    answers.sensitive !== undefined ||
    answers.allergies !== undefined ||
    textSensitive ||
    textNotSensitive ||
    avoid.known;
  const budgetEur = answers.budgetEur ?? parseBudget(text);
  const textPregnant = positive(text, PREGNANT).length > 0;
  const pregnancyKnown =
    answers.pregnant !== undefined ||
    textPregnant ||
    positive(text, NOT_PREGNANT).length > 0 ||
    negated(text, PREGNANT);

  const concerns = new Set<Concern>([...parseConcerns(text), ...(answers.concerns ?? [])]);
  if (/\brosacea\b/.test(text)) concerns.add("redness");

  const profile: SkinProfile = {
    skinType: skinType ?? "normal",
    sensitive: sensitive ?? false,
    newToActives: answers.newToActives ?? positive(text, NEW_TO_ACTIVES).length > 0,
    pregnant: answers.pregnant ?? textPregnant,
    concerns: CONCERNS.filter((c) => concerns.has(c)),
    avoid: [...new Set(allergies)].filter((t) => t.length >= 2).slice(0, 20),
    budgetEur,
  };

  const missing: MissingField[] = [];
  if (skinType === null) missing.push("skinType");
  if (!reactionsKnown) missing.push("reactions");
  if (budgetEur === null) missing.push("budget");
  if (!pregnancyKnown) missing.push("pregnancy");
  if (answers.allergies === undefined && avoid.unparsed) missing.push("allergies");
  return { profile, missing };
}
