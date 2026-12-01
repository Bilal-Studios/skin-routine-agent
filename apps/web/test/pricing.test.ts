import { describe, expect, it } from "vitest";
import { conversationCostUsd, inputRangeCostUsd, usageCostUsd, usd } from "../src/lib/pricing.ts";

describe("API-equivalent pricing", () => {
  it("prices each token kind at its own rate", () => {
    const cost = usageCostUsd("claude-sonnet-5-5", {
      freshInput: 1_000_000,
      cacheWrite: 1_000_000,
      cacheRead: 1_000_000,
      output: 1_000_000,
    });
    expect(cost).toBeCloseTo(2 + 2.5 + 0.1 + 10, 6);
  });

  it("returns null for a model without a listed price", () => {
    expect(
      usageCostUsd("unknown-model", { freshInput: 1, cacheWrite: 0, cacheRead: 0, output: 0 }),
    ).toBeNull();
  });

  it("adds both sides of a conversation", () => {
    const side = { freshInput: 0, cacheWrite: 0, cacheRead: 0, output: 1_000_000 };
    const cost = conversationCostUsd({
      agent: { model: "claude-sonnet-5-5", ...side },
      customer: { model: "claude-haiku-5-5", ...side },
    });
    expect(cost?.agent).toBeCloseTo(10, 6);
    expect(cost?.customer).toBeCloseTo(0.5, 6);
    expect(cost?.total).toBeCloseTo(10.5, 6);
  });

  it("gives a cache-read to cache-write range when only total input is known", () => {
    const range = inputRangeCostUsd("claude-sonnet-5-5", 1_000_000, 0);
    expect(range?.min).toBeCloseTo(0.1, 6);
    expect(range?.max).toBeCloseTo(2.5, 6);
    expect(inputRangeCostUsd("gpt-6.2-sol", 1_000_000, 0)?.max).toBeCloseTo(2, 6);
  });

  it("formats small amounts", () => {
    expect(usd(0.0937)).toBe("$0.09");
    expect(usd(0.004)).toBe("<$0.01");
  });
});
