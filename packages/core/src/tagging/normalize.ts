/** Lowercase, strip accents, unify dashes, and collapse whitespace. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-") // typographic dashes and minus
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The form an INCI name is matched in: hyphens and underscores between letters become
 * spaces, so "retinyl-retinoate" and "retinyl retinoate" match the same patterns. Hyphens
 * next to digits ("c12-15", "peg-40") are kept because they are part of the name.
 */
export function matchForm(name: string): string {
  return name.replace(/(?<=[a-z])[-_]+(?=[a-z])/g, " ").replace(/\s+/g, " ");
}

/** Escape a literal string for use inside a RegExp. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface InciItem {
  name: string;
  /** Percentage stated next to the ingredient on the label, if any. */
  percent: number | null;
}

/**
 * Split a label's ingredient text into normalised INCI items, in label order, keeping any
 * stated percentage as strength evidence.
 *
 * Commas inside parentheses or brackets (e.g. "Parfum (Fragrance, Linalool)") don't split.
 * Percentages, asterisks, footnote markers and a leading "Ingredients:" are removed from
 * the names.
 */
export function parseInciItems(text: string): InciItem[] {
  const cleaned = normalizeText(text)
    .replace(/^.*?\b(?:ingredients?|ingredientes|inci)\s*:\s*/, "")
    .replace(/[•·;]/g, ",");

  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of cleaned) {
    if (ch === "(" || ch === "[") depth += 1;
    if ((ch === ")" || ch === "]") && depth > 0) depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current);

  const out: InciItem[] = [];
  for (const raw of parts) {
    const pct = raw.match(/(\d+(?:[.,]\d+)?)\s*%/);
    const name = raw
      .replace(/\(?\s*\d+(?:[.,]\d+)?\s*%\s*\)?/g, " ")
      .replace(/[*†‡]+/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s.:-]+|[\s.:-]+$/g, "")
      .trim();
    // "May contain" lists colourants; drop the lead-in, keep the names.
    const stripped = name.replace(/^(?:\+\/-|may contain|peut contenir)\s*:?\s*/, "");
    if (stripped.length < 2) continue;
    const percent = pct?.[1] ? Number(pct[1].replace(",", ".")) : null;
    out.push({
      name: stripped,
      percent: percent !== null && percent > 0 && percent <= 100 ? percent : null,
    });
  }
  return out;
}

/** Normalised INCI names, in label order. */
export function parseInci(text: string): string[] {
  return parseInciItems(text).map((i) => i.name);
}
