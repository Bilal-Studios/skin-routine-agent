# Recorded demo conversations

The live demo replays five conversations between the real agent and a simulated customer.
None of the chat text was written by hand. This page explains how they were made and what to
trust about them.

## How they're recorded

Two separate `claude -p` sessions take turns, relayed by
[`evals/src/conversations/record.ts`](../evals/src/conversations/record.ts):

| Side | Model | Tools | System prompt |
|---|---|---|---|
| Agent (the product) | `claude-sonnet-5-5` | the four MCP tools only | [`agent/system-prompt.md`](../agent/system-prompt.md) |
| Customer (simulated) | `claude-haiku-5-5` | none | a persona card in [`agent/personas/`](../agent/personas/) |

- The customer speaks first. A recording ends when the agent has shown a checked routine and
  the customer has reacted, or after 8 customer turns.
- Each persona card is a fictional person: the facts, a vague opening line, and the rule to
  reveal facts only when asked. The agent never sees the card. For example, Amara calls her
  skin dry, but her card says her forehead and nose get shiny. The agent's prompt tells it, in
  general terms, to ask about contradictions; it is not told about Amara.
- The recorder saves the text verbatim, every tool call with its input and latency, wall
  time per turn, and token usage per side (fresh input, cache read, cache write, output). The
  final routine is checked again with `checkRoutine` from `packages/core`.
- It runs on a subscription login. It strips pay-per-token API keys from the environment and
  records the CLI's key source.

Re-record: `pnpm --filter @skin-routine-agent/evals record:conversations`.

## What was tuned, and the takes

The agent prompt and persona cards were adjusted after one dry run per persona. That's how
the prompt got the rule to check a self-reported skin type and the short "why". After that,
each persona got up to 3 takes. We kept one per persona and never edited its text.

| Persona | Situation | Takes | Agent turns | Final routine |
|---|---|---|---|---|
| Maya | Oily, breakouts | 1 | 4 | passes all checks |
| Sofia | Pregnant, anti-aging | 1 | 5 | passes all checks |
| Daniel | Sensitive, razor irritation | 1 | 4 | passes all checks |
| Amara | Dry, or is it? | 3 | 4 | passes all checks |
| Leo | Stack every active | 1 | 4 | passes all checks |

Amara needed 3 takes: in an earlier one her card made her dodge a direct question about shine,
so the card was fixed. During the takes a simulated customer also sent the done marker in its
first message; the relay now ignores a marker that comes before a checked routine. Discarded
takes and dry runs stay in the gitignored `evals/.runs/`. Results: [`evals/results/conversations/`](../evals/results/conversations/).

## API-equivalent cost

Recorded on a subscription, so nothing was billed. Priced at official API list prices checked
on 2026-12-01: Sonnet 5.5 at $2 input, $2.50 cache write (5-minute), $0.10 cache read and $10
output per million tokens; Haiku 5.5 at $0.10, $0.125, $0.01 and $0.50.

| Persona | Agent input / output tokens | Agent | Customer | Total |
|---|---|---|---|---|
| Maya | 78,602 / 2,265 | $0.094 | $0.0006 | $0.09 |
| Sofia | 230,086 / 4,042 | $0.145 | $0.0013 | $0.15 |
| Daniel | 68,569 / 2,622 | $0.062 | $0.0008 | $0.06 |
| Amara | 70,300 / 2,381 | $0.085 | $0.0007 | $0.09 |
| Leo | 119,360 / 2,672 | $0.209 | $0.0007 | $0.21 |

All five together come to about $0.60. Most of the agent's input is the CLI's own system prompt
and tool definitions, written to and read from the prompt cache. A direct API integration with
a smaller prompt would cost less. The CLI also makes a few small housekeeping calls on
`claude-haiku-5-5`. Those are recorded apart, as `cliOverhead`, and left out above; they add
less than $0.001 per conversation.

## The personas are illustrative

Maya, Sofia, Daniel, Amara and Leo are fictional. Their portraits were generated for this demo
and don't show real people.
