import { describe, expect, it } from "vitest";
import * as evalsPricing from "../../../evals/src/pricing.ts";
import * as webPricing from "../src/lib/pricing.ts";

describe("pricing copies", () => {
  it("keeps the web rates equal to the evals rates", () => {
    expect(webPricing.RATES).toEqual(evalsPricing.RATES);
    expect(webPricing.PRICES_CHECKED).toBe(evalsPricing.PRICES_CHECKED);
  });
});
