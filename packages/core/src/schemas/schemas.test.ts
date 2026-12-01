import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  BuildRoutineInput,
  BuildRoutineOutput,
  CheckRoutineInput,
  CheckRoutineOutput,
  Product,
  ProfileSkinInput,
  ProfileSkinOutput,
  SearchProductsInput,
  SearchProductsOutput,
  SkinProfile,
} from "./index.ts";

const profile: SkinProfile = {
  skinType: "oily",
  sensitive: false,
  newToActives: false,
  pregnant: false,
  concerns: ["acne"],
  avoid: [],
  budgetEur: 50,
};

describe("schemas", () => {
  it("accepts a valid profile and rejects an out-of-range budget", () => {
    expect(SkinProfile.safeParse(profile).success).toBe(true);
    expect(SkinProfile.safeParse({ ...profile, budgetEur: -5 }).success).toBe(false);
  });

  it("requires text or answers for profile_skin", () => {
    expect(ProfileSkinInput.safeParse({}).success).toBe(false);
    expect(ProfileSkinInput.safeParse({ text: "oily skin" }).success).toBe(true);
  });

  it("rejects AM steps scheduled on alternate nights", () => {
    const routine = { am: [{ step: "spf", productId: "obf-123456", schedule: "night_a" }], pm: [] };
    expect(CheckRoutineInput.safeParse({ routine, profile }).success).toBe(false);
  });

  it("rejects products without the synthetic-price label", () => {
    const product = {
      id: "obf-1234567",
      barcode: "1234567",
      name: "Gel",
      brand: "B",
      category: "cleanser",
      inci: ["aqua"],
      actives: [],
      flags: [],
      declaredActives: [],
      strengths: [],
      spf: null,
      priceEur: 5,
      priceSynthetic: false,
      sourceUrl: "https://world.openbeautyfacts.org/product/1234567",
    };
    expect(Product.safeParse(product).success).toBe(false);
    expect(Product.safeParse({ ...product, priceSynthetic: true }).success).toBe(true);
  });

  it("gives every tool input schema a root type of object, as MCP requires", () => {
    for (const schema of [
      ProfileSkinInput,
      SearchProductsInput,
      BuildRoutineInput,
      CheckRoutineInput,
    ]) {
      expect(z.toJSONSchema(schema, { io: "input" }).type).toBe("object");
    }
  });

  it("converts every tool schema to JSON Schema for MCP", () => {
    for (const schema of [
      ProfileSkinInput,
      ProfileSkinOutput,
      SearchProductsInput,
      SearchProductsOutput,
      BuildRoutineInput,
      BuildRoutineOutput,
      CheckRoutineInput,
      CheckRoutineOutput,
    ]) {
      const json = z.toJSONSchema(schema, { io: "input" });
      expect(json.type === "object" || Array.isArray(json.anyOf ?? json.oneOf)).toBe(true);
    }
  });

  it("makes the profile_skin JSON Schema and zod agree on what is valid", () => {
    const ajv = new Ajv2020({ strict: false });
    const schema = z.toJSONSchema(ProfileSkinInput, { io: "input" });
    expect(schema.type).toBe("object"); // MCP requires an object at the root
    const validate = ajv.compile(schema);
    const cases: [unknown, boolean][] = [
      [{ text: "oily skin" }, true],
      [{ answers: { skinType: "dry" } }, true],
      [{ text: "oily", answers: { budgetEur: 40 } }, true],
      [{ answers: {} }, true],
      [{}, false],
      [{ text: "" }, false],
      [{ text: 42 }, false],
      [{ answers: { skinType: "scaly" } }, false],
      [{ answers: { budgetEur: -1 } }, false],
      ["oily skin", false],
    ];
    for (const [payload, valid] of cases) {
      expect(validate(payload), JSON.stringify(payload)).toBe(valid);
      expect(ProfileSkinInput.safeParse(payload).success, JSON.stringify(payload)).toBe(valid);
    }
  });
});
