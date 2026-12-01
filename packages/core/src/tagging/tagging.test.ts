import { describe, expect, it } from "vitest";
import { avoidHits, resolveAvoid } from "./avoid.ts";
import { parseInci } from "./normalize.ts";
import { detectSpf, tagIngredients, tagProduct } from "./tag.ts";

const tag = (text: string) => tagIngredients(parseInci(text));

describe("parseInci", () => {
  it("splits on top-level commas and keeps parenthesised synonyms together", () => {
    expect(
      parseInci("Ingredients: AQUA/WATER/EAU, Parfum (Fragrance, Linalool), Glycerin."),
    ).toEqual(["aqua/water/eau", "parfum (fragrance, linalool)", "glycerin"]);
  });

  it("drops percentages, asterisks and accents", () => {
    expect(parseInci("Zinc Oxide (9.0%), Niacinamide 5%, Huile d'Olive*, Glycérine")).toEqual([
      "zinc oxide",
      "niacinamide",
      "huile d'olive",
      "glycerine",
    ]);
  });
});

describe("tagIngredients: actives", () => {
  it.each([
    ["Aqua, Retinol, Glycerin", "retinoid"],
    ["Aqua, Retinal, Glycerin", "retinoid"],
    ["Aqua, Retinaldehyde", "retinoid"],
    ["Aqua, Retinyl Palmitate", "retinoid"],
    ["Aqua, Retinyl Acetate", "retinoid"],
    ["Aqua, Retinyl-Retinoate", "retinoid"],
    ["Aqua, Retinyl_Palmitate", "retinoid"],
    ["Aqua, Hydroxypinacolone Retinoate", "retinoid"],
    ["Aqua, Adapalene", "retinoid"],
    ["Aqua, Vitamin A Palmitate", "retinoid"],
    ["Aqua, Glycolic Acid", "aha"],
    ["Aqua, Lactic Acid", "aha"],
    ["Aqua, Mandelic Acid", "aha"],
    ["Aqua, Ammonium Glycolate", "aha"],
    ["Aqua, Salicylic Acid", "bha"],
    ["Aqua, Capryloyl Salicylic Acid", "bha"],
    ["Aqua, Betaine Salicylate", "bha"],
    ["Aqua, Salix Alba Bark Extract", "bha"],
    ["Aqua, Benzoyl Peroxide", "bpo"],
    ["Aqua, Ascorbic Acid", "vitamin_c"],
    ["Aqua, 3-O-Ethyl Ascorbic Acid", "vitamin_c"],
    ["Aqua, Sodium Ascorbyl Phosphate", "vitamin_c"],
    ["Aqua, Ascorbyl Glucoside", "vitamin_c"],
    ["Aqua, Tetrahexyldecyl Ascorbate", "vitamin_c"],
    ["Sodium Chloride, Fragrance, Vitamin C", "vitamin_c"],
    ["Aqua, Niacinamide", "niacinamide"],
  ] as const)("%s -> %s", (text, active) => {
    expect(tag(text).actives).toContain(active);
  });

  it.each([
    ["Aqua, Bakuchiol", "retinoid"],
    ["Aqua, Citric Acid", "aha"],
    ["Aqua, Sodium Lactate", "aha"],
    ["Aqua, Ascorbyl Palmitate", "vitamin_c"],
    ["Aqua, Sodium Hyaluronate", "bha"],
    ["Aqua, Ethylhexyl Salicylate", "bha"],
    ["Aqua, Methyl Lactate", "aha"],
  ] as const)("%s is not %s", (text, active) => {
    expect(tag(text).actives).not.toContain(active);
  });
});

describe("tagIngredients: flags", () => {
  it.each([
    ["Aqua, Parfum", "fragrance"],
    ["Aqua, Fragrance", "fragrance"],
    ["Aqua, Aroma", "fragrance"],
    ["Aqua, Linalool", "fragrance"],
    ["Aqua, Limonene", "fragrance"],
    ["Aqua, Citronellol", "fragrance"],
    ["Aqua, Hexyl Cinnamal", "fragrance"],
    ["Aqua, Benzyl Alcohol", "fragrance"],
    ["Aqua, Linalyl Acetate", "fragrance"],
    ["Aqua, Alpha Isomethyl Ionone", "fragrance"],
    ["Aqua, Terpineol", "fragrance"],
    ["Aqua, Alcohol Denat.", "alcohol_denat"],
    ["Aqua, Alcohol", "alcohol_denat"],
    ["Aqua, SD Alcohol 40-B", "alcohol_denat"],
    ["Aqua, Lavandula Angustifolia Oil", "essential_oils"],
    ["Aqua, Melaleuca Alternifolia Leaf Oil", "essential_oils"],
    ["Aqua, Citrus Aurantium Dulcis Peel Oil", "essential_oils"],
    ["Aqua, Tea Tree Oil", "essential_oils"],
    ["Aqua, Rosa Damascena Flower Oil", "essential_oils"],
  ] as const)("%s -> %s", (text, flag) => {
    expect(tag(text).flags).toContain(flag);
  });

  it.each([
    ["Aqua, Cetearyl Alcohol, Cetyl Alcohol, Stearyl Alcohol", "alcohol_denat"],
    ["Aqua, Simmondsia Chinensis Seed Oil, Helianthus Annuus Seed Oil", "essential_oils"],
    ["Aqua, Olea Europaea Fruit Oil", "essential_oils"],
    ["Aqua, Glycerin", "fragrance"],
    ["Aqua, Phenethyl Alcohol", "alcohol_denat"],
    ["Aqua, Rosmarinus Officinalis Leaf Extract", "essential_oils"],
    ["Aqua, Citrus Limon Fruit Extract", "essential_oils"],
  ] as const)("%s is not %s", (text, flag) => {
    expect(tag(text).flags).not.toContain(flag);
  });

  it("returns tags in a fixed order", () => {
    expect(tag("Retinol, Niacinamide, Parfum, Alcohol Denat., Salicylic Acid")).toEqual({
      actives: ["retinoid", "bha", "niacinamide"],
      flags: ["fragrance", "alcohol_denat"],
    });
  });
});

describe("detectSpf", () => {
  it.each([
    ["UV Clear Broad Spectrum SPF 46 Face Sunscreen", 46],
    ["Anthelios SPF50+", 50],
    ["Sonnencreme LSF 30", 30],
    ["Crème solaire FPS 15", 15],
    ["Day cream spf-20 and SPF 30", 30],
  ] as const)("%s -> %d", (name, spf) => {
    expect(detectSpf(name)).toBe(spf);
  });

  it("returns null without a stated SPF", () => {
    expect(detectSpf("Hydrating Facial Cleanser")).toBeNull();
    expect(detectSpf("Crispy 500 g")).toBeNull();
  });
});

describe("resolveAvoid", () => {
  const product = (text: string) => ({ inci: parseInci(text) });

  it("expands fragrance to perfume aliases and essential oils", () => {
    const m = resolveAvoid("Fragrance");
    expect(avoidHits(product("Aqua, Parfum"), m)).toEqual(["parfum"]);
    expect(avoidHits(product("Aqua, Linalool"), m)).toEqual(["linalool"]);
    expect(avoidHits(product("Aqua, Lavandula Angustifolia Oil"), m)).toHaveLength(1);
    expect(avoidHits(product("Aqua, Glycerin"), m)).toEqual([]);
  });

  it("maps active names to their whole class", () => {
    expect(avoidHits(product("Aqua, Retinyl Palmitate"), resolveAvoid("retinol"))).toHaveLength(1);
    expect(avoidHits(product("Aqua, Betaine Salicylate"), resolveAvoid("aspirin"))).toHaveLength(1);
  });

  it("maps common names to INCI names", () => {
    expect(avoidHits(product("Aqua, Cocos Nucifera Oil"), resolveAvoid("coconut"))).toHaveLength(1);
    expect(
      avoidHits(product("Butyrospermum Parkii Butter"), resolveAvoid("shea butter")),
    ).toHaveLength(1);
    expect(avoidHits(product("Aqua, Methylparaben"), resolveAvoid("parabens"))).toHaveLength(1);
  });

  it("matches unknown terms literally, singular or plural", () => {
    expect(avoidHits(product("Aqua, Propolis Extract"), resolveAvoid("Propolis"))).toHaveLength(1);
    expect(avoidHits(product("Aqua, Lanolin"), resolveAvoid("lanolins"))).toHaveLength(1);
    expect(avoidHits(product("Aqua, Glycerin"), resolveAvoid("propolis"))).toEqual([]);
  });

  it("expands synonyms in both directions", () => {
    const pairs = [
      ["octinoxate", "Aqua, Ethylhexyl Methoxycinnamate"],
      ["ethylhexyl methoxycinnamate", "Aqua, Octinoxate"],
      ["avobenzone", "Aqua, Butyl Methoxydibenzoylmethane"],
      ["butyl methoxydibenzoylmethane", "Aqua, Avobenzone"],
      ["octisalate", "Aqua, Ethylhexyl Salicylate"],
      ["titanium dioxide", "Aqua, CI 77891"],
      ["vitamin E", "Aqua, Tocopheryl Acetate"],
      ["castor oil", "Ricinus Communis Seed Oil"],
      ["Tinosorb S", "Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine"],
    ] as const;
    for (const [term, text] of pairs) {
      expect(avoidHits(product(text), resolveAvoid(term)), term).toHaveLength(1);
    }
  });

  it("matches digit-bearing INCI names regardless of spaces or hyphens", () => {
    const p = product("Aqua, C12-15 Alkyl Benzoate, Glycerin");
    expect(avoidHits(p, resolveAvoid("C12-15 alkyl benzoate"))).toEqual(["c12-15 alkyl benzoate"]);
    expect(avoidHits(p, resolveAvoid("c12 15 alkyl benzoate"))).toHaveLength(1);
    expect(
      avoidHits(product("Aqua, C12-15 Alkyl Lactate"), resolveAvoid("c12-15 alkyl benzoate")),
    ).toEqual([]);
  });

  it("does not let alcohol avoidance exclude fatty alcohols", () => {
    expect(avoidHits(product("Aqua, Cetearyl Alcohol"), resolveAvoid("alcohol"))).toEqual([]);
  });
});

describe("tagProduct: declared actives and strength evidence", () => {
  it("tags citric acid as AHA only when the product declares an acid or peel", () => {
    expect(tagProduct("Fruit Acid Peel", "Aqua, Citric Acid, Glycerin").actives).toContain("aha");
    expect(tagProduct("Citric Acid 10% Resurfacing", "Aqua, Citric Acid").actives).toContain("aha");
    expect(tagProduct("Gentle Gel", "Aqua, Citric Acid (8%), Glycerin").actives).toContain("aha");
    expect(tagProduct("Day Cream", "Aqua, Glycerin, Citric Acid").actives).not.toContain("aha");
  });

  it("keeps stated strengths from the label and the name", () => {
    expect(tagProduct("Wash", "Aqua, Salicylic Acid (2%)").strengths).toEqual([
      { active: "bha", percent: 2 },
    ]);
    expect(tagProduct("10% Salicylic Acid Wash", "Aqua, Salicylic Acid").strengths).toEqual([
      { active: "bha", percent: 10 },
    ]);
    expect(
      tagProduct(
        "Skin Perfecting 6% Mandelic Acid + 2% Lactic Acid",
        "Aqua, Mandelic Acid, Lactic Acid",
      ).strengths,
    ).toEqual([{ active: "aha", percent: 6 }]);
    expect(
      tagProduct("Niacinamide 10% + Zinc 1%", "Aqua, Niacinamide, Zinc PCA").strengths,
    ).toEqual([{ active: "niacinamide", percent: 10 }]);
  });

  it("records what the name advertises, limited to actives the label contains", () => {
    expect(tagProduct("Salicylic Acid Daily Wash", "Aqua, Salicylic Acid").declaredActives).toEqual(
      ["bha"],
    );
    expect(tagProduct("Retinol Night Cream", "Aqua, Glycerin").declaredActives).toEqual([]);
  });
});

describe("avoidHits with context-dependent tags", () => {
  it("excludes a citric-acid peel tagged AHA, but not a day cream with citric acid", () => {
    const peel = tagProduct("Peeling Cream", "Aqua, Citric Acid, Glycerin");
    const cream = tagProduct("Day Cream", "Aqua, Glycerin, Citric Acid");
    expect(avoidHits(peel, resolveAvoid("AHAs"))).toEqual(["citric acid"]);
    expect(avoidHits(cream, resolveAvoid("AHAs"))).toEqual([]);
  });
});
