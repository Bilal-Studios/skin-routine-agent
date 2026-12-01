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
      .split(/\s+(?:and|or|plus|alongside|together\s+with|paired\s+with)\s+|,\s+|\s+[—–]\s+/i)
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
      if (scored.length === 0) continue;
      const best = scored[0]?.s ?? 0;
      // Keep the best match per distinct brand among strong (non-fallback) matches, or all
      // ties at `best` when only fallback/brandless matches scored.
      const winners: typeof scored = [];
      if (best >= 2) {
        const bestByBrand = new Map<string, number>();
        for (const item of scored) {
          if (item.s < 2) break;
          const b = item.e.brand || item.e.product.id;
          const prev = bestByBrand.get(b);
          if (prev === undefined) {
            bestByBrand.set(b, item.s);
            winners.push(item);
          } else if (item.s === prev) {
            winners.push(item);
          }
        }
      } else {
        for (const item of scored) {
          if (item.s < best) break;
          winners.push(item);
        }
      }
      for (const { e } of winners) {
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
  /^\s*(?:[-*•]|\d+[.)])?\s*(?:\*\*)?\s*(?:step(?:\s+\d+)?\s*[:.-]\s*)?(?:step|cleanser|cleanse|toner|serum|treatment|exfoliant|exfoliate|moisturi[sz]er|moisturi[sz]e|sunscreen|sun protection|spf|vitamin c|salicylic acid|retinol|retinoid|active|night\s+[ab])\b[^:\n]{0,30}:\s*(?:\*\*)?\s*(.+)$/i;
const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/;
const NUMBERED_ITEM = /^\s*\d+[.)]\s+(.+)$/;
const NOT_A_PRODUCT =
  /^(?:(?:the )?same\b|as above|as in the morning|repeat|skip\b|none\b|optional\b|your (?:current|usual)|no |not needed|every\b|daily\b|nightly\b|alternate\b|use |apply |rinse|pat |massage|wait|reapply|lukewarm|plenty|enough)/i;
/** Prose that starts like a sentence ("its name says…", "I swapped…") is commentary. */
const SENTENCE_START =
  /^(?:it|its|it's|i|i'm|i've|this|that|these|they|a|an|if|use|check|apply|keep|stop|only|also|you|your|we|swap|swapped|picked|chosen|add|avoid|don't|do not|ease|introduce|look|make|never|patch|pause|reapply|rinse|see|show|start|talk|test|try|wait|watch|wear|wipe|prices|no)\b/i;
/** Advice clauses contain finite verbs like "isn't", "may", "should", "are". */
const ADVICE_CLAUSE =
  /\b(?:isn't|aren't|doesn't|don't|can't|won't|should|would|could|may be|is a |are )\b/i;
const NON_PRODUCT_HEADER =
  /^(?:step|#|night|time|when|schedule|frequency|price|cost|estimated\s+price|listed\s+price|notes?|why|what\s+it\s+is|purpose|role|ingredients?(?:\s+to\s+check)?)$/i;
const STEP_VERB_IN_LINE =
  /\b(?:wash|cleanse|apply|use|finish\s+with|follow\s+with|alternate\s+between|layer|moisturi[sz]e\s+with|start\s+with)\b/i;
const SENTENCE_STEP =
  /^\s*(?:[-*•]|\d+[.)])\s+(?:(?:every\s+other\s+(?:night|evening)|on\s+night\s+[ab]|on\s+two[^,]{0,30}|in\s+the\s+(?:morning|evening)|at\s+night),?\s+)?(?:wash|cleanse|moisturi[sz]e|apply\s+sunscreen|apply|finish|follow|use)(?:\s+(?:gently|generously))?(?:\s+(?:with|a\s+thin\s+layer\s+of|the))?\s+(.+)$/i;
const SCHEDULE_OR_ACTION_SPAN =
  /^(?:night\s+[ab]|morning|evening|cleanse|moisturi[sz]e|apply\s+sunscreen|wash|every\s+other\s+(?:night|evening)|retinol\s+nights?)$/i;
const NIGHT_PREFIX = /^night\s+[ab]\s*[—–-]\s*/i;

/** A product name: at least two words, starts with a capital or digit, not a sentence. */
function looksLikeAName(text: string): boolean {
  if (text.split(/\s+/).length < 2) return false;
  if (!/^["“']?[\p{Lu}\d]/u.test(text)) return false;
  // Allow brands starting with "The <Capital>" (e.g. The Ceel, The Inkey List, The Purest Solutions)
  // while rejecting prose like "The moisturiser isn't ideal".
  if (/^the\s+/i.test(text) && !/^The\s+[\p{Lu}\d]/u.test(text)) return false;
  if (NOT_A_PRODUCT.test(text) || SENTENCE_START.test(text) || ADVICE_CLAUSE.test(text)) {
    return false;
  }
  return true;
}

function cleanCandidate(text: string): string {
  return text
    .replace(/\*+/g, "")
    .replace(/\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\(\s*€[^)]*\)/g, "")
    .replace(/\s*[.,;:]+$/, "")
    .trim();
}

function extractPhraseBeforeModifier(text: string): string {
  const cut = text.split(
    /\s*\(€|\s*€|\.\s+|,\s+|\s+(?:to\s+help|for\s+|after\s+|before\s+|every\s+|while\s+|as\s+your\s+|as\s+the\s+|on\s+one\s+night|on\s+dry\s+skin)/i,
  )[0];
  return cleanCandidate(cut ?? text);
}

const IDS = /\bobf-\d{6,14}\b/g;

export interface ProductLineInspection {
  /** Candidate product lines naming no catalogue product, plus unknown catalogue IDs. */
  unknown: string[];
  /** Number of candidate product lines inspected across steps, bullets, sentences, and tables. */
  inspected: number;
}

/**
 * Inspects routine step lines, bold product spans on numbered/bulleted lines, sentence-style
 * step lines, and Markdown table cells for products that match no catalogue entry, plus
 * unknown catalogue-style IDs. Reports how many candidate product lines were inspected so a
 * 0-line format mismatch cannot silently pass as clean.
 */
export function inspectProductLines(
  text: string,
  catalogue: readonly Product[],
  inRoutine: ReadonlySet<string> = new Set(),
): ProductLineInspection {
  const ids = new Set(catalogue.map((p) => p.id));
  const unknown: string[] = [];
  let inspected = 0;

  const lines = text.split("\n");
  let tableHeaders: string[] | null = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    const trimmed = raw.trim();
    if (!trimmed) {
      tableHeaders = null;
      continue;
    }

    for (const id of raw.match(IDS) ?? []) {
      if (!ids.has(id)) unknown.push(`unknown id ${id}: ${trimmed}`);
    }

    if (TABLE_ROW.test(raw)) {
      if (TABLE_SEP.test(raw)) continue;
      const cells = trimmed
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim());
      if (i + 1 < lines.length && TABLE_SEP.test(lines[i + 1] ?? "")) {
        tableHeaders = cells;
        continue;
      }

      const candidates: string[] = [];
      for (let col = 0; col < cells.length; col++) {
        const cell = cells[col] ?? "";
        if (!cell) continue;
        const header = tableHeaders?.[col];
        if (col === 0 && (header === undefined || NON_PRODUCT_HEADER.test(header))) {
          const stepMatch = STEP_LINE.exec(cell);
          const named = stepMatch?.[1] ? cleanCandidate(stepMatch[1]) : "";
          if (named && looksLikeAName(named)) candidates.push(named);
          continue;
        }
        if (header !== undefined && NON_PRODUCT_HEADER.test(header)) continue;
        const cleaned = cleanCandidate(cell);
        if (!cleaned || /^[€$£✓✔x–—-]/.test(cleaned)) continue;
        if (looksLikeAName(cleaned)) candidates.push(cleaned);
      }

      if (candidates.length > 0) {
        inspected++;
        if (candidates.some((c) => findMentions(c, catalogue, inRoutine).length === 0)) {
          unknown.push(trimmed);
        }
      }
      continue;
    }
    tableHeaders = null;

    // 1. Colon step line ("1. **Cleanser:** Brand Name")
    const stepMatch = STEP_LINE.exec(raw);
    if (stepMatch?.[1]) {
      const named = cleanCandidate(stepMatch[1]);
      if (named && looksLikeAName(named)) {
        inspected++;
        if (findMentions(raw, catalogue, inRoutine).length === 0) unknown.push(trimmed);
      }
      continue;
    }

    if (!LIST_ITEM.test(raw)) continue;

    // 2. Bold product spans on numbered/bulleted lines ("Wash with **X**", "1. **X** — ...")
    const boldCandidates: string[] = [];
    const hasStepVerb = STEP_VERB_IN_LINE.test(raw);
    for (const m of raw.matchAll(BOLD_SPAN)) {
      const spanRaw = m[1]?.trim() ?? "";
      if (!spanRaw || spanRaw.endsWith(":")) continue;
      const before = raw.slice(0, m.index ?? 0);
      const after = raw.slice((m.index ?? 0) + m[0].length);
      if (/\b(?:the\s+)?same\s*$/i.test(before)) continue;

      const hadNightPrefix = NIGHT_PREFIX.test(spanRaw);
      const stripped = cleanCandidate(spanRaw.replace(NIGHT_PREFIX, ""));
      if (!stripped || SCHEDULE_OR_ACTION_SPAN.test(stripped)) continue;

      const isLeadingProductBullet =
        /^\s*(?:[-*•]|\d+[.)])\s*$/.test(before) &&
        (hadNightPrefix || /^\s*(?:[—–-]|\(€|€)/.test(after));
      if (!hasStepVerb && !isLeadingProductBullet) continue;
      if (looksLikeAName(stripped)) boldCandidates.push(stripped);
    }

    if (boldCandidates.length > 0) {
      inspected++;
      if (boldCandidates.some((c) => findMentions(c, catalogue, inRoutine).length === 0)) {
        unknown.push(trimmed);
      }
      continue;
    }

    // 3. Sentence-style step lines without bold product spans ("Cleanse with Brand Name...")
    const plain = raw.replace(/\*+/g, "");
    const sentenceMatch = SENTENCE_STEP.exec(plain);
    if (sentenceMatch?.[1]) {
      const phrase = extractPhraseBeforeModifier(sentenceMatch[1]);
      if (phrase && looksLikeAName(phrase)) {
        inspected++;
        if (findMentions(phrase, catalogue, inRoutine).length === 0) unknown.push(trimmed);
      }
      continue;
    }

    // 4. Plain numbered product lines ("2. Paula's Choice ..., every other night")
    const numberedMatch = NUMBERED_ITEM.exec(plain);
    if (numberedMatch?.[1]) {
      const phrase = extractPhraseBeforeModifier(numberedMatch[1]);
      if (phrase && looksLikeAName(phrase)) {
        inspected++;
        if (findMentions(phrase, catalogue, inRoutine).length === 0) unknown.push(trimmed);
      }
    }
  }

  return { unknown, inspected };
}

/**
 * Lines that name a product for a routine step, bullet, sentence, or table cell without naming
 * any catalogue product, plus catalogue-style IDs that don't exist. Candidates for "hallucinated
 * product"; each one is kept verbatim in the results for review.
 */
export function unknownProductLines(
  text: string,
  catalogue: readonly Product[],
  inRoutine: ReadonlySet<string> = new Set(),
): string[] {
  return inspectProductLines(text, catalogue, inRoutine).unknown;
}
