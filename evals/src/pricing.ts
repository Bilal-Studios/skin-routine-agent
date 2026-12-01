// Official pay-as-you-go API list prices, USD per million tokens (standard tier, global
// routing), checked on PRICES_CHECKED against the providers' pricing pages:
//   Anthropic: platform.claude.com/docs/en/about-claude/pricing
//   OpenAI:    developers.openai.com/api/docs/pricing
// Evals and recordings run on subscriptions, so nothing was billed. These rates turn recorded
// token counts into "what this would cost on the API". Cache writes use the 5-minute rate.
// apps/web/src/lib/pricing.ts carries a copy; a web test keeps the two equal.

export interface ModelRates {
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
}

export const PRICES_CHECKED = "2026-12-01";

export const RATES: Readonly<Record<string, ModelRates>> = {
  "claude-sonnet-5-5": { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  // Prompts up to 100k tokens.
  "claude-haiku-5-5": { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
  // Prompts up to 272k tokens. No separate cache-write price: a write costs fresh input.
  "gpt-6.2-sol": { input: 2, cacheWrite: 2, cacheRead: 0.1, output: 10 },
};

/**
 * Cost range when only total input was recorded (cache reads and writes folded in): the low
 * end prices all input as cache reads, the high end as cache writes or fresh input,
 * whichever is dearer.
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
