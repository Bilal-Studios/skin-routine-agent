// Builds data/catalogue.json from Open Beauty Facts' public search API.
//
//   pnpm catalogue:fetch            use cached API responses when present
//   pnpm catalogue:fetch --refresh  ignore the cache and re-download
//
// The API is free and needs no key. Requests send a descriptive User-Agent and are spaced
// out to stay under OBF's search rate limit (10 requests per minute). Raw responses are
// cached under node_modules/.cache/obf so re-runs don't hit the API again.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  ACTIVES,
  CATEGORIES,
  type Catalogue,
  type Category,
  classifyProduct,
  detectSpf,
  FLAGS,
  fnv1a,
  hasStrongActive,
  isFacialSkincare,
  normalizeText,
  type Product,
  parseCatalogue,
  STRONG_ACTIVES,
  syntheticPriceEur,
  tagProduct,
} from "@skin-routine-agent/core";
import { z } from "zod";

const USER_AGENT = "skin-routine-agent/0.1 (+https://github.com/Bilal-Studios/skin-routine-agent)";
const BASE = "https://world.openbeautyfacts.org";
const FIELDS = [
  "code",
  "product_name",
  "product_name_en",
  "brands",
  "ingredients_text",
  "ingredients_text_en",
  "categories_tags",
].join(",");
const PAGE_SIZE = 100;
const DELAY_MS = 6500;
const MIN_INGREDIENTS = 5;

/** How many products to keep per step category. Total lands inside PLAN.md's 150–250. */
const TARGET: Record<Category, number> = {
  cleanser: 45,
  exfoliant: 30,
  serum: 45,
  moisturiser: 50,
  spf: 40,
};

interface Query {
  label: string;
  url: (page: number) => string;
  pages: number;
}

const byTag = (tag: string, pages: number): Query => ({
  label: `category ${tag}`,
  pages,
  url: (page) =>
    `${BASE}/api/v2/search?categories_tags=${encodeURIComponent(tag)}&fields=${FIELDS}&page_size=${PAGE_SIZE}&page=${page}&sort_by=code`,
});

const byText = (terms: string, pages: number): Query => ({
  label: `text "${terms}"`,
  pages,
  url: (page) =>
    `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(terms)}&search_simple=1&json=1&fields=${FIELDS}&page_size=${PAGE_SIZE}&page=${page}&sort_by=code`,
});

// OBF has few products tagged as serums or exfoliants, so those come from full-text search.
const QUERIES: readonly Query[] = [
  byTag("en:cleansers", 4),
  byTag("en:facial-creams", 6),
  byTag("en:moisturizers", 1),
  byTag("en:day-creams", 1),
  byTag("en:night-creams", 1),
  byTag("en:facial-sunscreens", 1),
  byTag("en:sunscreen", 7),
  byTag("en:facial-exfoliants", 1),
  byTag("en:face-scrubs", 1),
  byText("serum", 9),
  byText("retinol", 1),
  byText("vitamin c", 4),
  byText("niacinamide", 1),
  byText("glycolic", 1),
  byText("salicylic", 1),
  byText("peeling", 1),
  byText("exfoliant", 1),
  byText("toner", 2),
  byText("benzoyl peroxide", 1),
];

const ObfProduct = z.object({
  code: z.string(),
  product_name: z.string().optional(),
  product_name_en: z.string().optional(),
  brands: z.string().optional(),
  ingredients_text: z.string().optional(),
  ingredients_text_en: z.string().optional(),
  categories_tags: z.array(z.string()).optional(),
});
type ObfProduct = z.infer<typeof ObfProduct>;

const ObfPage = z.object({
  count: z.coerce.number(),
  products: z.array(z.unknown()),
});

const cacheDir = new URL("../node_modules/.cache/obf/", import.meta.url);
const refresh = process.argv.includes("--refresh");
let lastRequest = 0;

async function fetchJson(url: string): Promise<unknown> {
  const key = createHash("sha256").update(url).digest("hex").slice(0, 16);
  const file = new URL(`${key}.json`, cacheDir);
  if (!refresh && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));

  const wait = lastRequest + DELAY_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.ok) {
      const json: unknown = await res.json();
      mkdirSync(cacheDir, { recursive: true });
      writeFileSync(file, JSON.stringify(json));
      return json;
    }
    console.warn(`  HTTP ${res.status}, retrying in ${attempt * 20}s`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 20_000));
  }
  throw new Error(`Failed to fetch ${url}`);
}

function toProduct(raw: ObfProduct): (Product & { categoriesTags: string[] }) | null {
  if (!/^\d{6,14}$/.test(raw.code)) return null;
  const name = (raw.product_name_en || raw.product_name || "").trim();
  const text = (raw.ingredients_text_en || raw.ingredients_text || "").trim();
  if (!name || !text) return null;
  const categoriesTags = raw.categories_tags ?? [];
  if (!isFacialSkincare(name, categoriesTags)) return null;

  const { inci, actives, flags, declaredActives, strengths } = tagProduct(name, text);
  if (inci.length < MIN_INGREDIENTS) return null;
  const spf = detectSpf(name);
  const category = classifyProduct({ name, categoriesTags, spf, actives });
  if (!category) return null;

  return {
    id: `obf-${raw.code}`,
    barcode: raw.code,
    name,
    brand: (raw.brands ?? "").split(",")[0]?.trim() ?? "",
    category,
    inci,
    actives,
    flags,
    declaredActives,
    strengths,
    spf,
    priceEur: syntheticPriceEur(raw.code, category),
    priceSynthetic: true,
    sourceUrl: `${BASE}/product/${raw.code}`,
    categoriesTags,
  };
}

/** Group key for a product's main active, so serums and exfoliants cover every class. */
function primaryActive(p: Product): string {
  return STRONG_ACTIVES.find((a) => p.actives.includes(a)) ?? (p.actives[0] || "none");
}

/**
 * Pick `n` products deterministically. Serums and exfoliants round-robin over their main
 * active so each class is represented. Base steps prefer products without strong actives,
 * and half of them have no fragrance, alcohol or essential-oil flags.
 */
function select(products: Product[], category: Category, n: number): Product[] {
  const sorted = [...products].sort((a, b) => fnv1a(a.barcode) - fnv1a(b.barcode));
  if (category === "serum" || category === "exfoliant") {
    const buckets = new Map<string, Product[]>();
    for (const p of sorted) {
      const key = primaryActive(p);
      buckets.set(key, [...(buckets.get(key) ?? []), p]);
    }
    const keys = [...buckets.keys()].sort();
    const out: Product[] = [];
    while (out.length < n && keys.some((k) => (buckets.get(k)?.length ?? 0) > 0)) {
      for (const k of keys) {
        const next = buckets.get(k)?.shift();
        if (next && out.length < n) out.push(next);
      }
    }
    return out;
  }
  // Half the base slots go to products with no flags, so allergy profiles have choices.
  const gentle = sorted.filter((p) => !hasStrongActive(p));
  const flagFree = gentle.filter((p) => p.flags.length === 0).slice(0, Math.ceil(n / 2));
  const others = [...gentle, ...sorted.filter((p) => hasStrongActive(p))].filter(
    (p) => !flagFree.includes(p),
  );
  return [...flagFree, ...others].slice(0, n);
}

function countBy<T extends string>(
  products: Product[],
  keys: readonly T[],
  has: (p: Product, k: T) => boolean,
) {
  return Object.fromEntries(
    keys.map((k) => [k, products.filter((p) => has(p, k)).length]),
  ) as Record<T, number>;
}

async function main(): Promise<void> {
  const byCode = new Map<string, Product>();
  const seenNames = new Set<string>();
  let fetched = 0;

  for (const q of QUERIES) {
    for (let page = 1; page <= q.pages; page += 1) {
      const parsed = ObfPage.safeParse(await fetchJson(q.url(page)));
      if (!parsed.success) throw new Error(`Unexpected response for ${q.label} page ${page}`);
      const items = parsed.data.products;
      fetched += items.length;
      for (const item of items) {
        const raw = ObfProduct.safeParse(item);
        if (!raw.success) continue;
        const product = toProduct(raw.data);
        if (!product || byCode.has(product.barcode)) continue;
        // The same product often appears under several barcodes (sizes, regions).
        const nameKey = normalizeText(`${product.brand} ${product.name}`);
        if (seenNames.has(nameKey)) continue;
        seenNames.add(nameKey);
        const { categoriesTags: _tags, ...clean } = product;
        byCode.set(product.barcode, clean);
      }
      console.log(`${q.label} page ${page}: ${items.length} items, ${byCode.size} usable so far`);
      if (page * PAGE_SIZE >= parsed.data.count) break;
    }
  }

  const all = [...byCode.values()];
  const products = CATEGORIES.flatMap((c) =>
    select(
      all.filter((p) => p.category === c),
      c,
      TARGET[c],
    ),
  ).sort((a, b) => a.id.localeCompare(b.id));

  const snapshotDate = new Date().toISOString().slice(0, 10);
  const catalogue: Catalogue = parseCatalogue({
    source: "Open Beauty Facts",
    license: "ODbL-1.0",
    snapshotDate,
    products,
  });

  const dataDir = new URL("../data/", import.meta.url);
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(new URL("catalogue.json", dataDir), `${JSON.stringify(catalogue, null, 2)}\n`);

  const stats = {
    fetched,
    usable: all.length,
    kept: products.length,
    available: countBy(all, CATEGORIES, (p, c) => p.category === c),
    categories: countBy(products, CATEGORIES, (p, c) => p.category === c),
    actives: countBy(products, ACTIVES, (p, a) => p.actives.includes(a)),
    flags: countBy(products, FLAGS, (p, f) => p.flags.includes(f)),
    spf30: products.filter((p) => (p.spf ?? 0) >= 30).length,
  };
  writeFileSync(new URL("catalogue.stats.json", dataDir), `${JSON.stringify(stats, null, 2)}\n`);
  console.log(JSON.stringify(stats, null, 2));
}

await main();
