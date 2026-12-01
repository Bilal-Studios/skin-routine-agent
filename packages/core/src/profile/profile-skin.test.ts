import { describe, expect, it } from "vitest";
import { profileSkin } from "./profile-skin.ts";

const fromText = (text: string) => profileSkin({ text });

describe("profileSkin: skin type", () => {
  it.each([
    ["My skin is oily and shiny by noon", "oily"],
    ["Very dry, flaky cheeks", "dry"],
    ["Combination skin, oily T-zone", "combination"],
    ["Oily forehead but dry cheeks", "combination"],
    ["Pretty normal skin", "normal"],
    ["Not oily at all, quite dry actually", "dry"],
  ] as const)("%s -> %s", (text, type) => {
    expect(fromText(text).profile.skinType).toBe(type);
  });

  it("reports skin type as missing when it can't tell", () => {
    const out = fromText("I want something for wrinkles, budget €40, no allergies, not pregnant");
    expect(out.missing).toEqual(["skinType"]);
    expect(out.profile.skinType).toBe("normal");
  });
});

describe("profileSkin: reactions and allergies", () => {
  it("detects sensitive skin", () => {
    expect(fromText("sensitive skin that stings easily").profile.sensitive).toBe(true);
  });

  it("reads 'not sensitive' and 'no allergies' as known", () => {
    const out = fromText("Oily, not sensitive, €30");
    expect(out.profile.sensitive).toBe(false);
    expect(out.missing).toEqual(["pregnancy"]);
    expect(fromText("dry skin, no known allergies, 50 euros, not pregnant").missing).toEqual([]);
  });

  it("extracts allergens from several phrasings", () => {
    expect(fromText("I'm allergic to fragrance and nuts.").profile.avoid).toEqual([
      "fragrance",
      "nuts",
    ]);
    expect(fromText("Please avoid essential oils, alcohol").profile.avoid).toEqual([
      "essential oils",
      "alcohol",
    ]);
    expect(fromText("fragrance-free only").profile.avoid).toEqual(["fragrance"]);
    expect(fromText("Allergies: lanolin, coconut").profile.avoid).toEqual(["lanolin", "coconut"]);
  });

  it("doesn't treat 'sensitive skin' or 'sensitive to fragrance' as the same thing", () => {
    const a = fromText("sensitive skin");
    expect(a.profile.sensitive).toBe(true);
    expect(a.profile.avoid).toEqual([]);
    const b = fromText("oily skin, sensitive to fragrance");
    expect(b.profile.sensitive).toBe(false);
    expect(b.profile.avoid).toEqual(["fragrance"]);
    expect(b.missing).not.toContain("reactions");
  });

  it("keeps full INCI names with digits and several words", () => {
    const out = fromText(
      "I have sensitive normal skin and I'm allergic to C12-15 alkyl benzoate. Budget €150.",
    );
    expect(out.profile.avoid).toEqual(["c12-15 alkyl benzoate"]);
    expect(
      fromText("allergic to peg-40 hydrogenated castor oil and methylisothiazolinone").profile
        .avoid,
    ).toEqual(["peg-40 hydrogenated castor oil", "methylisothiazolinone"]);
  });

  it("asks about allergies when a stated clause yields no ingredient", () => {
    const out = fromText(
      "Oily skin, not pregnant, €30. I'm allergic to some of the stuff in my old cream.",
    );
    expect(out.profile.avoid).toEqual([]);
    expect(out.missing).toContain("allergies");
    expect(out.missing).not.toContain("reactions");
  });

  it("keeps an affirmative 'anything with X' allergy", () => {
    const out = fromText("Normal skin. I'm allergic to anything with fragrance. Budget €150.");
    expect(out.profile.avoid).toEqual(["fragrance"]);
    expect(out.missing).not.toContain("allergies");
  });

  it("asks about allergies when any item in a clause is unresolved", () => {
    const out = fromText("I'm allergic to C12-15 alkyl benzoate and something in an old cream.");
    expect(out.profile.avoid).toEqual(["c12-15 alkyl benzoate"]);
    expect(out.missing).toContain("allergies");
  });

  it("ignores negated allergies", () => {
    expect(fromText("I'm not allergic to anything").profile.avoid).toEqual([]);
  });
});

describe("profileSkin: pregnancy, experience, concerns, budget", () => {
  it.each([
    "I'm 20 weeks pregnant",
    "currently breastfeeding",
    "I'm breast-feeding",
    "breast feeding my son",
    "Breast–feeding",
    "still nursing",
    "we're trying to conceive",
    "lactating",
  ])("flags pregnancy or breastfeeding: %s", (text) => {
    const out = fromText(text);
    expect(out.profile.pregnant).toBe(true);
    expect(out.missing).not.toContain("pregnancy");
  });

  it.each([
    "No allergies. I'm breast-feeding. Normal skin, fine lines. €150.",
    "I'm breast-feeding. No allergies. Normal skin, fine lines. €150.",
    "Not sensitive, breastfeeding, oily skin",
    "No fragrance please; pregnant",
  ])("keeps a negation inside its own clause: %s", (text) => {
    const out = fromText(text);
    expect(out.profile.pregnant).toBe(true);
    expect(out.missing).not.toContain("pregnancy");
  });

  it("reads a negated pregnancy as known, and silence as missing", () => {
    expect(fromText("not pregnant").profile.pregnant).toBe(false);
    expect(fromText("not pregnant").missing).not.toContain("pregnancy");
    expect(fromText("oily skin").missing).toContain("pregnancy");
  });

  it("flags users new to actives", () => {
    expect(fromText("I'm new to skincare").profile.newToActives).toBe(true);
    expect(fromText("never used retinol").profile.newToActives).toBe(true);
  });

  it("maps concerns, keeping dark spots apart from acne spots", () => {
    expect(fromText("dark spots and fine lines").profile.concerns).toEqual([
      "hyperpigmentation",
      "aging",
    ]);
    expect(fromText("breakouts, blackheads and large pores").profile.concerns).toEqual([
      "acne",
      "texture",
    ]);
    expect(fromText("rosacea").profile.concerns).toEqual(["redness"]);
  });

  it.each([
    ["budget €45", 45],
    ["around 60 euros", 60],
    ["my budget is about 25", 25],
    ["EUR 120", 120],
    ["30€ max", 30],
  ] as const)("%s -> €%d", (text, budget) => {
    expect(fromText(text).profile.budgetEur).toBe(budget);
  });
});

describe("profileSkin: answers", () => {
  it("lets answers override the text", () => {
    const out = profileSkin({
      text: "oily skin, budget €30",
      answers: { skinType: "dry", budgetEur: 80, allergies: [], pregnant: false },
    });
    expect(out.profile.skinType).toBe("dry");
    expect(out.profile.budgetEur).toBe(80);
    expect(out.missing).toEqual([]);
  });

  it("lists every field as missing for an empty description", () => {
    expect(profileSkin({ text: "" }).missing).toEqual([
      "skinType",
      "reactions",
      "budget",
      "pregnancy",
    ]);
  });
});
