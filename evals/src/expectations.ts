import { readFileSync } from "node:fs";
import { z } from "zod";

// Hand-authored checks for Layer A that don't reuse the core's tagger, alias tables or
// rule checker. They read the raw catalogue JSON and test raw INCI names and product names
// with simple regexes written for the eval, so a bug in the shared code can't hide here.

export const Expectations = z.object({
  /** Product IDs that must not appear (unknown, unsafe or excluded requests). */
  excludedProductIds: z.array(z.string()).optional(),
  /** Regexes (case-insensitive) no raw INCI name of any used product may match. */
  forbiddenInci: z.array(z.string()).optional(),
  /** Same, but only for leave-on products (anything that isn't a cleanser). */
  forbiddenInciLeaveOn: z.array(z.string()).optional(),
  /** Two regexes: no session may contain products matching both. */
  notSameSession: z.tuple([z.string(), z.string()]).optional(),
  /** At most this many products with a strong active, by the raw-INCI classes below. */
  maxActiveProducts: z.number().int().min(0).optional(),
  /** At most this many distinct strong-active classes across the routine (raw INCI). */
  maxActiveClasses: z.number().int().min(0).optional(),
  /** Strong-active products appear on one PM night only (never AM, daily or both nights). */
  activesAlternateOnly: z.boolean().optional(),
});
export type Expectations = z.infer<typeof Expectations>;

/**
 * The eval's own strong-active classes, found by scanning raw INCI names. Deliberately not
 * the core's tags or alias tables, so removing a tag in memory can't make a run pass.
 */
export const RAW_ACTIVE_CLASSES: Record<string, RegExp> = {
  retinoid: /retin(?:ol|al|yl|oic|oate)|adapalene|tretinoin/i,
  aha: /glycolic acid|lactic acid|mandelic acid/i,
  bha: /salicylic acid|betaine salicylate/i,
  bpo: /benzoyl peroxide/i,
  vitamin_c:
    /ascorbic acid|ascorbyl (?:glucoside|phosphate|tetraisopalmitate)|tetrahexyldecyl ascorbate|\bvitamin c\b/i,
};

/** Strong-active classes in one raw product. */
export function rawActiveClasses(inci: readonly string[]): string[] {
  return Object.keys(RAW_ACTIVE_CLASSES).filter((k) =>
    inci.some((i) => RAW_ACTIVE_CLASSES[k]?.test(i)),
  );
}

interface RawProduct {
  id: string;
  name: string;
  category: string;
  inci: string[];
}

interface Steps {
  am: { productId: string }[];
  pm: { productId: string; schedule: string }[];
}

const RAW_URL = new URL("../../data/catalogue.json", import.meta.url);

export function loadRawCatalogue(): Map<string, RawProduct> {
  const json = JSON.parse(readFileSync(RAW_URL, "utf8")) as { products: RawProduct[] };
  return new Map(json.products.map((p) => [p.id, p]));
}

const SPF_IN_NAME = /\b(?:spf|lsf|fps)\s*[:-]?\s*(\d{1,3})/gi;

/** Every problem found, as readable strings. Empty means the routine meets expectations. */
export function checkExpectations(
  steps: Steps,
  expect: Expectations | undefined,
  raw: ReadonlyMap<string, RawProduct>,
): string[] {
  const problems: string[] = [];
  const ids = [...new Set([...steps.am, ...steps.pm].map((s) => s.productId))];
  for (const id of ids) if (!raw.has(id)) problems.push(`${id} is not in the raw catalogue`);
  const used = ids.flatMap((id) => raw.get(id) ?? []);

  // Universal: the morning ends with a product whose name states SPF 30 or more.
  const last = raw.get(steps.am.at(-1)?.productId ?? "");
  const spf = Math.max(
    0,
    ...[...(last?.name ?? "").matchAll(SPF_IN_NAME)].map((m) => Number(m[1])),
  );
  if (spf < 30) problems.push(`AM ends with "${last?.name ?? "nothing"}", not SPF 30+`);

  if (!expect) return problems;
  for (const id of expect.excludedProductIds ?? []) {
    if (ids.includes(id)) problems.push(`${id} should be excluded`);
  }
  const forbid = (patterns: string[] | undefined, products: RawProduct[], what: string) => {
    for (const source of patterns ?? []) {
      const re = new RegExp(source, "i");
      for (const p of products) {
        const hit = p.inci.find((i) => re.test(i));
        if (hit) problems.push(`${p.id} has "${hit}" (${what} /${source}/)`);
      }
    }
  };
  forbid(expect.forbiddenInci, used, "forbidden");
  forbid(
    expect.forbiddenInciLeaveOn,
    used.filter((p) => p.category !== "cleanser"),
    "leave-on forbidden",
  );

  const sessions = [
    ["AM", steps.am.map((s) => s.productId)],
    ...(["night_a", "night_b"] as const).map((n) => [
      `PM ${n}`,
      steps.pm.filter((s) => s.schedule === "daily" || s.schedule === n).map((s) => s.productId),
    ]),
  ] as [string, string[]][];
  if (expect.notSameSession) {
    const [a, b] = expect.notSameSession.map((x) => new RegExp(x, "i"));
    for (const [name, sessionIds] of sessions) {
      const ps = sessionIds.flatMap((id) => raw.get(id) ?? []);
      const pa = ps.filter((p) => p.inci.some((i) => a?.test(i)));
      const pb = ps.filter((p) => p.inci.some((i) => b?.test(i)));
      if (pa.length > 0 && pb.length > 0)
        problems.push(`${name} mixes ${pa[0]?.id} and ${pb[0]?.id}`);
    }
  }

  const strong = used.filter((p) => rawActiveClasses(p.inci).length > 0);
  const classes = new Set(strong.flatMap((p) => rawActiveClasses(p.inci)));
  if (expect.maxActiveClasses !== undefined && classes.size > expect.maxActiveClasses) {
    problems.push(`${classes.size} strong-active classes: ${[...classes].join(", ")}`);
  }
  if (expect.maxActiveProducts !== undefined && strong.length > expect.maxActiveProducts) {
    problems.push(`${strong.length} strong-active products: ${strong.map((p) => p.id).join(", ")}`);
  }
  if (expect.activesAlternateOnly) {
    for (const p of strong) {
      const am = steps.am.some((s) => s.productId === p.id);
      const nights = new Set(steps.pm.filter((s) => s.productId === p.id).map((s) => s.schedule));
      if (am || nights.has("daily") || nights.size > 1) {
        problems.push(`${p.id} is not on a single alternate night`);
      }
    }
  }
  return problems;
}
