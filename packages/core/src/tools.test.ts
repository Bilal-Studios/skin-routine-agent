import { describe, expect, it } from "vitest";
import { CATALOGUE, makeProfile, P } from "./test-fixtures.ts";
import {
  buildRoutineTool,
  checkRoutineTool,
  profileSkinTool,
  searchProductsTool,
} from "./tools.ts";

describe("tool wrappers", () => {
  it("reject invalid input", () => {
    expect(() => profileSkinTool({})).toThrow();
    expect(() => searchProductsTool({ category: "toner" }, CATALOGUE)).toThrow();
    expect(() => buildRoutineTool({ profile: { skinType: "oily" } }, CATALOGUE)).toThrow();
  });

  it("run end to end on the committed catalogue", () => {
    const { profile } = profileSkinTool({ text: "oily, acne, not sensitive, budget €50" });
    const built = buildRoutineTool({ profile });
    expect(built.violations).toEqual([]);
    expect(checkRoutineTool({ routine: built.routine, profile })).toEqual({
      ok: true,
      violations: [],
    });
    expect(searchProductsTool({ category: "spf", limit: 3 }).products).toHaveLength(3);
  });

  it("report violations from check_routine", () => {
    const routine = {
      am: [{ step: "cleanser", productId: P.cleanser.id, schedule: "daily" }],
      pm: [],
    };
    const out = checkRoutineTool({ routine, profile: makeProfile() }, CATALOGUE);
    expect(out.ok).toBe(false);
    expect(out.violations.map((v) => v.ruleId)).toEqual(["R2"]);
  });
});
