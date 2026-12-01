import { describe, expect, it } from "vitest";
import type {
  RichRoutineView,
  RichStepView,
  ScenarioProfileView,
} from "../src/lib/scenarios-view.ts";
import { buildRoutineSummary, joinList, profileItems } from "../src/lib/summary.ts";

type Checked = Extract<RichRoutineView, { totalEur: number }>;

function step(partial: Partial<RichStepView>): RichStepView {
  return {
    step: "cleanser",
    categoryLabel: "Cleanser",
    productId: "p",
    productName: "P",
    brand: "",
    priceEur: 10,
    href: "https://example.com",
    schedule: "daily",
    scheduleLabel: "Every day",
    activeBadges: [],
    howToUse: "",
    activeTips: [],
    ...partial,
  };
}

function routine(partial: Partial<Checked> = {}): Checked {
  return {
    status: "passed",
    totalEur: 46.46,
    budgetEur: 60,
    warnings: [],
    am: [step({})],
    pm: [step({ step: "exfoliant", schedule: "night_a", activeBadges: ["BHA"] })],
    hasAlternatingNights: true,
    week: [],
    choices: [],
    ...partial,
  };
}

const profile: ScenarioProfileView = {
  skinType: "combination",
  sensitive: false,
  newToActives: false,
  pregnant: false,
  avoid: ["fragrance"],
  budgetEur: 60,
};

describe("routine summary", () => {
  it("joins lists in plain English", () => {
    expect(joinList([], " and ")).toBe("");
    expect(joinList(["a"], " and ")).toBe("a");
    expect(joinList(["a", "b", "c"], " and ")).toBe("a, b and c");
  });

  it("describes skin type, exclusions, alternate-night actives and budget", () => {
    expect(buildRoutineSummary(profile, routine())).toBe(
      "A simple routine for combination skin, free of fragrance, with BHA on alternate nights, and a total within your €60 budget.",
    );
  });

  it("marks pregnancy-safe and gentle routines", () => {
    expect(buildRoutineSummary({ ...profile, pregnant: true }, routine())).toMatch(
      /^A simple pregnancy-safe routine/,
    );
    expect(buildRoutineSummary({ ...profile, sensitive: true }, routine())).toMatch(
      /^A simple gentle routine/,
    );
  });

  it("handles no actives, over budget and no budget", () => {
    const plain = routine({ pm: [step({})], hasAlternatingNights: false });
    expect(buildRoutineSummary(profile, plain)).toContain("with no strong actives");
    expect(buildRoutineSummary(profile, routine({ totalEur: 72.5 }))).toContain(
      "a total of €72.50, over your €60 budget.",
    );
    expect(buildRoutineSummary(null, routine({ budgetEur: null }))).toBe(
      "A simple routine for your skin, with BHA on alternate nights, totalling €46.46.",
    );
  });

  it("lists daily actives when nothing alternates", () => {
    const daily = routine({
      am: [step({ step: "serum", activeBadges: ["Niacinamide"] })],
      pm: [step({})],
    });
    expect(buildRoutineSummary(profile, daily)).toContain(", with Niacinamide,");
  });

  it("fills the profile row with fallbacks", () => {
    expect(profileItems(profile, 60)).toEqual({
      skinType: "Combination",
      exclusions: "Fragrance",
      budget: "€60",
    });
    expect(profileItems(null, null)).toEqual({
      skinType: "Not stated",
      exclusions: "None",
      budget: "No limit",
    });
  });
});
