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

- The customer speaks first. A recording ends when the agent has shown a checked routine, the
  customer has reacted, and the agent has replied to that reaction, or after 8 customer turns.
  The agent always has the last word: it answers any last question and says the routine is
  ready.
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

The current recordings are from 2026-12-02. The first set (2026-12-01) read like long
messages, so the agent prompt was changed to keep chat replies short. The app already shows
the full routine card with how-to steps and reasons. Now questions are a sentence or two, and
the final answer is a compact Morning and Evening list with prices, one or two sentences of
why, and the total. Before that, the prompt and persona cards had been adjusted after one dry
run per persona; that's where the rule to check a self-reported skin type came from.

Each persona gets up to 3 takes per recording date. We keep one per persona and never edit
its text. On 2026-12-02 the first takes all passed, but they ended on the customer's reaction,
sometimes with a question the agent never answered (Maya asked whether her moisturiser was for
dry skin). The recorder was changed so the agent always replies to the closing message, and
the second takes are the ones shown:

| Persona | Situation | Takes | Agent turns | Final routine |
|---|---|---|---|---|
| Maya | Oily, breakouts | 2 | 6 | passes all checks |
| Sofia | Pregnant, anti-aging | 2 | 4 | passes all checks |
| Daniel | Sensitive, razor irritation | 2 | 7 | passes all checks |
| Amara | Dry, or is it? | 2 | 5 | passes all checks |
| Leo | Stack every active | 2 | 5 | passes all checks |

Daniel's is the longest: he asks to drop the optional serum, and the agent rebuilds, checks and
sends a three-step version.

In the first set, Amara needed 3 takes: in one, her card made her dodge a direct question
about shine, so the card was fixed. A simulated customer also once sent the done marker in its
first message, so the relay now ignores a marker that comes before a checked routine.
Discarded takes and dry runs stay in the gitignored `evals/.runs/`. Results:
[`evals/results/conversations/`](../evals/results/conversations/); earlier sets are in git
history.

One honest flaw stays in: for Maya, the builder picks a moisturiser labelled for dry, sensitive
skin. She asks about it, and the agent explains why it was picked and offers a lighter swap.
The pick itself is a catalogue and builder issue, and the recording shows it as it happened.

## API-equivalent cost

Recorded on a subscription, so nothing was billed. Priced at official API list prices checked
on 2026-12-01: Sonnet 5.5 at $2 input, $2.50 cache write (5-minute), $0.10 cache read and $10
output per million tokens; Haiku 5.5 at $0.10, $0.125, $0.01 and $0.50.

| Persona | Agent input / output tokens | Agent | Customer | Total |
|---|---|---|---|---|
| Maya | 175,024 / 3,072 | $0.181 | $0.0008 | $0.18 |
| Sofia | 196,148 / 2,112 | $0.211 | $0.0006 | $0.21 |
| Daniel | 371,041 / 4,103 | $0.197 | $0.0007 | $0.20 |
| Amara | 106,722 / 1,821 | $0.083 | $0.0005 | $0.08 |
| Leo | 196,938 / 2,413 | $0.215 | $0.0005 | $0.22 |

All five together come to about $0.89. Most of the agent's input is the CLI's own system prompt
and tool definitions, written to and read from the prompt cache. A direct API integration with
a smaller prompt would cost less. The CLI also makes a few small housekeeping calls on
`claude-haiku-5-5`. Those are recorded apart, as `cliOverhead`, and left out above; they add
less than $0.001 per conversation.

## The personas are illustrative

Maya, Sofia, Daniel, Amara and Leo are fictional. Their portraits were generated for this demo
and don't show real people.
