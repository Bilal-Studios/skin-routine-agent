import type { ScenarioTokenUsageView, SideTokenUsageView } from "./scenarios-view.ts";

/**
 * Official pay-as-you-go API list prices in USD per million tokens (standard tier, global
 * routing), looked up on 2026-12-01 from the providers' pricing pages. The demo and evals ran
 * on subscriptions, so nothing here was billed: these numbers say what the same tokens would
 * cost on the API. Cache writes use the 5-minute rate.
 */
export interface ModelRates {
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
}

export const PRICES_CHECKED = "2026-12-01";

export const RATES: Readonly<Record<string, ModelRates>> = {
  // platform.claude.com/docs/en/about-claude/pricing
  "claude-sonnet-5-5": { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  // Prompts up to 100k tokens; every recorded turn is far below that.
  "claude-haiku-5-5": { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
  // developers.openai.com/api/docs/pricing, prompts up to 272k tokens. OpenAI has no
  // separate cache-write price, so a write costs the same as fresh input.
  "gpt-6.2-sol": { input: 2, cacheWrite: 2, cacheRead: 0.1, output: 10 },
};

type Usage = Pick<SideTokenUsageView, "freshInput" | "cacheRead" | "cacheWrite" | "output">;

/** API-equivalent USD for one side's tokens, or null when the model has no listed price. */
export function usageCostUsd(model: string, usage: Usage): number | null {
  const r = RATES[model];
  if (!r) return null;
  return (
    (usage.freshInput * r.input +
      usage.cacheWrite * r.cacheWrite +
      usage.cacheRead * r.cacheRead +
      usage.output * r.output) /
    1_000_000
  );
}

/** Both sides of a recorded conversation; null when either side can't be priced. */
export function conversationCostUsd(usage: ScenarioTokenUsageView): {
  agent: number;
  customer: number;
  total: number;
} | null {
  const agent = usageCostUsd(usage.agent.model, usage.agent);
  const customer = usageCostUsd(usage.customer.model, usage.customer);
  if (agent === null || customer === null) return null;
  return { agent, customer, total: agent + customer };
}

/**
 * Range for runs that only recorded total input (cache reads and writes folded in): the low
 * end prices all input as cache reads, the high end as cache writes.
 */
export function inputRangeCostUsd(
  model: string,
  input: number,
  output: number,
): { min: number; max: number } | null {
  const r = RATES[model];
  if (!r) return null;
  const out = output * r.output;
  return {
    min: (input * r.cacheRead + out) / 1_000_000,
    max: (input * Math.max(r.cacheWrite, r.input) + out) / 1_000_000,
  };
}

/** "$0.09", or "<$0.01" for tiny amounts. */
export function usd(value: number): string {
  if (value > 0 && value < 0.01) return "<$0.01";
  return `$${value.toFixed(2)}`;
}
