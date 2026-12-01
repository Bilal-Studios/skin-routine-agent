import type { Product } from "@skin-routine-agent/core";

// Maps the agent's prose back to catalogue products, deterministically. Agents shorten,
// translate and re-case product names, so matching is token based and per line. It is a
// heuristic: unmatched "step: product" lines are reported for a human to review, not
// silently dropped.

const STOPWORDS = new Set(["the", "and", "for", "with", "von", "des", "der", "die", "pour", "les"]);
/** Words that say what a product is, not which one. A name made of these alone is too weak. */
const GENERIC = new Set([
  "face",
  "facial",
  "skin",
  "cream",
  "creme",
  "gel",
  "serum",
  "cleanser",
  "cleansing",
  "moisturiser",
  "moisturizer",
  "moisturising",
  "moisturizing",
  "lotion",
  "fluid",
  "spf",
  "sunscreen",
  "day",
  "night",
  "toner",
  "wash",
  "foam",
  "milk",
  "care",
  "daily",
  "gentle",
  "hydrating",
]);

/** Brands that are common English words; never match them on brand alone without a name token. */
const COMMON_WORD_BRANDS = new Set([
  "simple",
  "daylong",
  "plum",
  "altruist",
  "absolution",
  "equate",
  "pipette",
]);

export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((t) => (t.length >= 3 || /\d/.test(t)) && !STOPWORDS.has(t));
}

interface Indexed {
  product: Product;
  brand: string;
  nameNorm: string;
  nameTokens: string[];
  distinctive: string[];
}

function index(catalogue: readonly Product[]): Indexed[] {
  return catalogue.map((product) => {
    const brand = normalize(product.brand);
    const brandTokens = new Set(brand.split(" "));
    const nameNorm = normalize(product.name);
    const nameTokens = [...new Set(tokens(product.name))].filter((t) => !brandTokens.has(t));
    return {
      product,
      brand,
      nameNorm,
      nameTokens,
      distinctive: nameTokens.filter((t) => !GENERIC.has(t) && !/^\d+$/.test(t)),
    };
  });
}

const cache = new WeakMap<readonly Product[], Indexed[]>();
function indexed(catalogue: readonly Product[]): Indexed[] {
  let value = cache.get(catalogue);
  if (!value) {
    value = index(catalogue);
    cache.set(catalogue, value);
  }
  return value;
}

/**
 * How well a line names a product, from 0 (not at all) up; 0 below the match threshold.
 * `inRoutine` products (ones in the final checked routine, NOT every `search_products` hit)
 * may also match on brand alone (except common English-word brands, which still require a
 * name token) or on an exact verbatim product name when the crowd-sourced brand differs.
 */
function score(
  entry: Indexed,
  line: string,
  lineTokens: Set<string>,
  inRoutine: ReadonlySet<string>,
): number {
  if (line.includes(normalize(entry.product.id))) return 10;
  const base = baseScore(entry, line, lineTokens, inRoutine);
  if (base === 0) return 0;
  // Ties ("Garnier … Brightening Serum" vs "Garnier Brightening serum") go to the product
  // with more name words in the line.
  const hits = entry.nameTokens.filter((t) => lineTokens.has(t)).length;
  return base + hits / 100;
}

function baseScore(
  entry: Indexed,
  line: string,
  lineTokens: Set<string>,
  inRoutine: ReadonlySet<string>,
): number {
  const brandHit = entry.brand.length >= 2 && ` ${line} `.includes(` ${entry.brand} `);
  const hits = entry.nameTokens.filter((t) => lineTokens.has(t)).length;
  const distinctiveHits = entry.distinctive.filter((t) => lineTokens.has(t)).length;
  const overlap = entry.nameTokens.length > 0 ? hits / entry.nameTokens.length : 0;
  const commonBrand = COMMON_WORD_BRANDS.has(entry.brand);
  if (
    brandHit &&
    (!commonBrand || hits > 0) &&
    (overlap >= 0.5 || distinctiveHits >= 2 || entry.nameTokens.length === 0)
  ) {
    return 2 + overlap;
  }
  if (brandHit && (!commonBrand || hits > 0) && inRoutine.has(entry.product.id)) {
    return 1 + overlap;
  }
  if (
    !brandHit &&
    inRoutine.has(entry.product.id) &&
    entry.nameTokens.length >= 2 &&
    entry.distinctive.length >= 1 &&
    ` ${line} `.includes(` ${entry.nameNorm} `)
  ) {
    return 1 + overlap;
  }
  if (!brandHit && entry.distinctive.length >= 2 && distinctiveHits >= 2 && overlap >= 0.75) {
    return overlap;
  }
  return 0;
}

export interface Mention {
  productId: string;
  /** The line it was found on, trimmed. */
  line: string;
  /** The line reads as leaving the product out ("I left out …", "instead of …"). */
  negated: boolean;
}

const NEGATED_LINE =
  /\b(?:left out|leave out|leaving out|exclud\w*|not (?:included|suitable|safe|recommended|in the catalogue|available)|avoid\w*|instead of|swapped|replaced|removed|skipp?\w*|can't|cannot|won't|couldn't|isn't|unavailable|doesn't exist|not found|dropped|unsafe|conflict\w*)\b/i;

const TABLE_ROW = /^\s*\|/;
const TABLE_SEP = /^\s*\|[\s|:-]+\|\s*$/;
const BOLD_SPAN = /\*\*([^*]+)\*\*/g;

interface Segment {
  text: string;
  negated: boolean;
}

/**
 * Splits a raw line into scoring segments so multi-product table rows, multi-sentence steps,
 * bold product spans, and "A and B" clauses each keep their own best catalogue match.
 */
function mentionSegments(raw: string): Segment[] {
  if (TABLE_ROW.test(raw)) {
    if (TABLE_SEP.test(raw)) return [];
    const cells = raw
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => c.trim())
      .filter(Boolean);
    return cells.map((cell) => ({ text: cell, negated: NEGATED_LINE.test(cell) }));
  }

  const clauses = raw
    .split(/(?<=[a-z0-9)][.!?])\s+(?=[A-Z*])|\s*;\s*/)
    .map((c) => c.trim())
    .filter(Boolean);

  const segments: Segment[] = [];
  for (const clause of clauses) {
    const negated = NEGATED_LINE.test(clause);
    const parts: string[] = [];
    for (const m of clause.matchAll(BOLD_SPAN)) {
      const span = m[1]?.trim();
      if (span) parts.push(span);
    }
    const subclauses = clause
      .split(/\s+and\s+|,\s+|\s+[—–]\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (subclauses.length > 1) parts.push(...subclauses);
    parts.push(clause);
    for (const part of parts) segments.push({ text: part, negated });
  }
  return segments;
}

/** Every catalogue product the text names, keeping distinct products across cells and clauses. */
export function findMentions(
  text: string,
  catalogue: readonly Product[],
  inRoutine: ReadonlySet<string> = new Set(),
): Mention[] {
  const entries = indexed(catalogue);
  const out: Mention[] = [];
  const seen = new Set<string>();
  for (const raw of text.split("\n")) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    for (const seg of mentionSegments(raw)) {
      const line = normalize(seg.text);
      if (!line) continue;
      const lineTokens = new Set(line.split(" "));
      const scored = entries
        .map((e) => ({ e, s: score(e, line, lineTokens, inRoutine) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s);
      const best = scored[0]?.s ?? 0;
      for (const { e, s } of scored) {
        if (s < best) break;
        const key = `${e.product.id}|${raw}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ productId: e.product.id, line: trimmed, negated: seg.negated });
      }
    }
  }
  return out;
}

const STEP_LINE =
  /^\s*(?:[-*•]|\d+[.)])?\s*(?:\*\*)?\s*(?:step \d+\s*[:.-]\s*)?(?:cleanser|cleanse|toner|serum|treatment|exfoliant|exfoliate|moisturi[sz]er|moisturi[sz]e|sunscreen|sun protection|spf)\b[^:\n]{0,30}:\s*(?:\*\*)?\s*(.+)$/i;
const NOT_A_PRODUCT =
  /^(?:(?:the )?same|as above|as in the morning|repeat|skip|none|optional|your (?:current|usual)|no |not needed|every|daily|nightly|alternate|use |apply |rinse|pat |massage|wait|reapply)/i;
/** Prose that starts like a sentence ("its name says…", "I swapped…") is commentary. */
const SENTENCE_START =
  /^(?:it|its|it's|i|i'm|i've|this|that|these|they|the|a|an|if|use|check|apply|keep|stop|only|also|you|your|we|swap|swapped|picked|chosen)\b/i;

/** A product name: at least two words, starts with a capital or digit, not a sentence. */
function looksLikeAName(text: string): boolean {
  return (
    text.split(/\s+/).length >= 2 &&
    /^["“']?[\p{Lu}\d]/u.test(text) &&
    !NOT_A_PRODUCT.test(text) &&
    !SENTENCE_START.test(text)
  );
}

const IDS = /\bobf-\d{6,14}\b/g;

/**
 * Lines that name a product for a routine step ("Serum: Brand Name") without naming any
 * catalogue product, plus catalogue-style IDs that don't exist. Candidates for "hallucinated
 * product"; each one is kept verbatim in the results for review.
 */
export function unknownProductLines(
  text: string,
  catalogue: readonly Product[],
  grounded: ReadonlySet<string> = new Set(),
): string[] {
  const ids = new Set(catalogue.map((p) => p.id));
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    for (const id of raw.match(IDS) ?? []) {
      if (!ids.has(id)) out.push(`unknown id ${id}: ${raw.trim()}`);
    }
    const m = STEP_LINE.exec(raw);
    const named = m?.[1]?.replace(/\*+/g, "").trim();
    if (!named || !looksLikeAName(named)) continue;
    if (findMentions(raw, catalogue, grounded).length === 0) out.push(raw.trim());
  }
  return out;
}
