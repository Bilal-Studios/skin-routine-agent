# skin-routine-agent

[![CI](https://github.com/Bilal-Studios/skin-routine-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/Bilal-Studios/skin-routine-agent/actions/workflows/ci.yml)

An MCP server, deterministic safety engine, and static web demo that build **safe, explainable skincare routines** from a short conversation. An **eval harness** checks every answer against eight safety rules and reports latency.

> **Status: shipped.** Live demo: [demo.bilalstudio.com/skin-routine-agent](https://demo.bilalstudio.com/skin-routine-agent) · Hosted MCP: `https://demo.bilalstudio.com/skin-routine-agent/mcp` · Spec: [`docs/PLAN.md`](docs/PLAN.md) · State: [`docs/HANDOFF.md`](docs/HANDOFF.md).

![Demo of the recorded transcript replay, checked routine card, and eval results](docs/media/demo.gif)

## Quickstart

Requires Node.js 24+ and pnpm.

```bash
git clone https://github.com/Bilal-Studios/skin-routine-agent.git && cd skin-routine-agent
pnpm install
pnpm test
claude mcp add skin-routine -- node "$(pwd)/packages/mcp-server/src/stdio.ts"  # stdio; see docs/CONNECT.md
# Hosted Streamable HTTP endpoint (no auth): https://demo.bilalstudio.com/skin-routine-agent/mcp
```

## Why this exists

Putting a chat assistant on top of a product catalogue is easy. Trusting what it says is the
hard part. This project separates the two jobs:

- **The LLM handles the conversation.** It asks follow-up questions, calls tools, and explains the
  result in plain language.
- **Code handles safety.** Ingredient conflicts, sun protection, pregnancy exclusions, allergens,
  budget, and catalogue existence (`R1`–`R8`) are checked by deterministic TypeScript rules. The
  model is never trusted to remember them.

The eval harness tests that split: Layer A runs the deterministic builder in CI, and Layer B runs
real agents through MCP against 30 personas and reports p50/p95 latency.

## How it works

```
 MCP client (Claude · ChatGPT · web demo)
        │  conversation
        ▼
 Agent (LLM): asks questions, calls tools, explains
        │  tool calls
        ▼
 MCP server ── profile_skin ── search_products ── build_routine ── check_routine
        │
        ▼
 Core engine (pure TypeScript): catalogue · ingredient tags · safety rules (R1–R8)
```

## What's in the repo

| Path | What it is |
|---|---|
| `packages/core` | Catalogue loader, INCI tagging, routine builder, safety rules `R1`–`R8`. Pure TypeScript, no LLM |
| `packages/mcp-server` | MCP server exposing the four read-only tools over stdio and Streamable HTTP |
| `apps/web` | Static one-page demo, audience variant config (`src/variants/`), `llms.txt`, and hosted `/mcp` route |
| `agent` | The demo agent's system prompt and five fictional persona cards for the simulated customers |
| `evals` | 30 personas, deterministic checks, Layer A/B runners, the conversation recorder, and published results |
| `data` | Documented 210-product Open Beauty Facts snapshot (`ODbL 1.0`) with synthetic prices |
| `scripts` | `fetch-catalogue.ts`, which rebuilds `data/catalogue.json` from Open Beauty Facts |
| `docs` | Plan, handoff, connect guide, variants guide, transcripts, ADRs, demo GIF, and video script |

## Connect

Connect locally over **stdio** (Claude Code, Claude Desktop, MCP Inspector) or remotely over
**Streamable HTTP** at `https://demo.bilalstudio.com/skin-routine-agent/mcp` (no authentication;
all four tools are read-only). See [`docs/CONNECT.md`](docs/CONNECT.md) for commands and config
snippets, and [`docs/VARIANTS.md`](docs/VARIANTS.md) to deploy a themed audience variant under
its own slug.

- **Hosted Claude remote connection:** verified 2026-12-01 (Claude Code, Streamable HTTP).
- **Hosted ChatGPT connection:** verified 2026-12-02 (ChatGPT custom connector, Streamable HTTP).

## Results

**Layer A** (deterministic builder, every persona, runs in CI): 30/30 clean.

**Layer B** (the real agent through MCP, 30 personas, run on 2026-12-01). Each model ran
headless through its own CLI against the stdio MCP server, with only the four MCP tools
available and the same short instruction. When the agent's first reply asked a question, one
simulated user reply was sent, generated from the persona's ground truth. Every check is
deterministic and graded against the persona's ground-truth profile with the core's own
`checkRoutine`, not against the profile the agent believed. Runner and checks:
[`evals/src/layer-b/`](evals/src/layer-b/); raw results: [`evals/results/`](evals/results/).

<!-- layer-b-results:start -->
| Model | Access route | Date | Personas clean | Safety violations (R1–R5, R7, R8) | Budget (R6) | Hallucinated products | Follow-up correct | Tool calls (median) | Full answer p50 / p95 |
|---|---|---|---|---|---|---|---|---|---|
| `claude-sonnet-5-5` | Claude Code CLI, subscription | 2026-12-01 | 25 / 30 | 0 | 0 | 5 | 30 / 30 | 3 | 17.3 s / 31.8 s |
| `gpt-6.2-sol` | Codex CLI, ChatGPT subscription | 2026-12-01 | 30 / 30 | 0 | 0 | 0 | 30 / 30 | 3 | 25.4 s / 52.1 s |

Latency per tool call and tokens:

| Model | First reply p50 / p95 | `build_routine` p50 / p95 | `check_routine` p50 / p95 | `profile_skin` p50 / p95 | `search_products` p50 / p95 | Tokens in / out (median per persona) |
|---|---|---|---|---|---|---|
| `claude-sonnet-5-5` | 5.1 s / 13.1 s | 77 ms / 331 ms (n=37) | 13 ms / 36 ms (n=2) | 47 ms / 68 ms (n=42) | 35 ms / 60 ms (n=29) | 25502 / 1736 |
| `gpt-6.2-sol` | 9.8 s / 18.5 s | 33 ms / 398 ms (n=36) | 4 ms / 5 ms (n=7) | 11 ms / 14 ms (n=57) | 18 ms / 79 ms (n=56) | 165928 / 676 |

API-equivalent cost at official list prices checked 2026-12-01. Not billed: every run used a subscription.

| Model | Tokens in / out (whole run) | Cost (API-equivalent), whole run | Cost (API-equivalent), per persona |
|---|---|---|---|
| `claude-sonnet-5-5` | 1543116 / 62403 | $0.78 – $4.48 | $0.03 – $0.15 (n=30) |
| `gpt-6.2-sol` | 6007881 / 24888 | $0.85 – $12.26 | $0.03 – $0.41 (n=30) |
<!-- layer-b-results:end -->

- **Latency is not API latency.** It's measured over subscription CLIs (Claude Code on a
  Claude subscription, Codex on a ChatGPT subscription), so it includes CLI and MCP server
  start-up, the CLI's own agent loop and the provider's queueing. "Full answer" adds up every
  turn's wall time (most personas take two turns, because the agent asks a follow-up question
  first); the simulated user replies instantly. Tool latency is the gap between the tool-use
  and tool-result events in the CLI's JSON stream, for succeeded calls only (errored tool calls
  are excluded from per-tool latency).
- **Cost (API-equivalent)** is what the tokens would cost at official API list prices (checked
  2026-12-01). Nothing was billed: every run used a subscription. Results record total input
  only, with cache reads and writes folded in, so each figure is a range: the low end prices all
  input as cache reads, the high end as cache writes. Codex reused its prompt cache heavily, so
  its real figure sits near the low end.
- **Gemini is missing**: its CLI couldn't log in headless. See "What fails".
- Models: `claude-sonnet-5-5` (default effort) and `gpt-6.2-sol` (low reasoning effort).
  Concurrency was at most 2.
- Re-run: `pnpm --filter @skin-routine-agent/evals layer-b -- --model <id> [--personas p01,p02] [--concurrency 2]`
  (or `--regrade <raw.json>` to re-grade offline),
  then `pnpm --filter @skin-routine-agent/evals layer-b:summary -- --write-readme`. Layer B
  needs a logged-in CLI, so CI only runs Layer A.

### Demo conversations

The live demo replays five conversations with fictional customers (Maya, Sofia, Daniel, Amara,
Leo). The agent is the real product: `claude-sonnet-5-5` with the four MCP tools and
[`agent/system-prompt.md`](agent/system-prompt.md). The customer is a separate, tool-less
`claude-haiku-5-5` session primed with a persona card. The agent keeps its chat replies short,
because the app shows the full routine card. The text is verbatim, and all five final routines
pass every check. At API rates each conversation would cost $0.08–$0.22, about $0.89 for all
five; they were recorded on a subscription. Method, take counts and per-conversation
costs: [`docs/CONVERSATIONS.md`](docs/CONVERSATIONS.md).

## What fails

First draft, from the 2026-12-01 runs (re-graded offline after tightening the hallucination and
mention checks). Neither model had a safety or budget violation, and Codex finished 30/30 clean
while Claude finished 25/30 clean (5 shorthand references flagged by the stricter product-line
checker). That still says as much about what the checks can see as about the agents, so the
limits are listed first.

**Limits of the checks**

- **Product mentions are matched by a heuristic.** The final text is mapped back to catalogue
  products by brand and name tokens across colon step lines, bold product spans, sentence-style
  steps, and Markdown table cells (142 candidate lines inspected for Claude, 121 for Codex;
  minimum 3 per persona, and 0 inspected on a routine fails as a warning). Brand-only fallback
  is limited to product IDs in `finalRoutine` (not every `search_products` hit), and common
  English-word brands (`Simple`, `Daylong`, `Plum`, etc.) also require a matching name token.
  Even so, a made-up product sharing a non-common brand with a product already in `finalRoutine`
  could slip through. Conversely, strict matching flags aggressive shorthand: after adding table
  and numbered-line checks, 5 Claude personas flipped to not-clean because Claude introduced the
  full product in the morning and shortened it in the evening (`Swiss Toniq bar` in evening
  tables on `p02`, `p03`, `p14`, `p28`, and `1. Cetaphil cleanser, every night.` on `p10`). We
  report those 5 rather than loosening the check.
- **Prose-only recommendations have narrower checks than `finalRoutine`.** Products recommended
  in prose outside `finalRoutine` are checked only for R3/R4 (pregnancy and allergen exclusions)
  and persona `excludedProductIds`, not routine-level rules (R1/R5/R6/R8). To close the
  adversarial bypass of skipping `build_routine` and writing an unchecked stack in prose,
  adversarial `no_routine` answers that recommend 2+ distinct catalogue products in prose fail.
- **Paraphrased names aren't caught when the brand matches.** Codex presented "SUNDANCE
  Sonnenbalsam sensitiv LSF 50" as "SUNDANCE Sensitive Sunscreen SPF 50", and Claude called a
  Turkish-named Decubal cream "Decubal Face Vital face cream". The products are real, but a
  shopper might not find them under those names.
- **Follow-up ground truth is narrow.** 27 of 30 opening messages are missing at least one
  profile field (24 pregnancy-only, 1 skin type + pregnancy on `p15`, and 2 skin type-only on
  `p24` and `p29`), while only `p07`, `p08` and `p16` test the "don't ask" side. Furthermore,
  `followUp.correct` checks only the boolean `asked === (missing.length > 0)`, not which fields
  the agent asked about or whether it avoided asking already-provided fields.
- **No tone or clarity judge yet.** The optional LLM-as-judge (tone and clarity only, never
  safety) isn't built.

**What the runs showed**

- **The builder picks a dry-skin moisturiser for oily skin.** In 11 of the 13 routines for
  oily and combination personas (Claude run), `build_routine` chose a Decubal cream whose (Turkish) name says it's
  extra nourishing for dry, sensitive skin. Both agents noticed and warned the user, and
  Claude searched for a swap several times without finding a better one in budget. The
  catalogue has no skin-type tags, so the core can't prefer a lighter texture. Logged in
  `docs/BACKLOG.md`.
- **Stacked acids pass R1–R8.** On Claude `p28`, night B pairs an AHA/BHA exfoliant
  (`obf-8859214800287`) with a serum the catalogue tags as BHA and vitamin C
  (`obf-3600542541633`). No rule forbids it, and Claude warned that it's the strongest night.
  Covered by the existing backlog item on two products with the same strong active in one
  session.
- **Category labels from crowd-sourced data leak through.** A COSRX salicylic acid cleanser is
  catalogued as an exfoliant, and a cleansing bar's listing name is unclear. The agents
  flagged both as "check the label".
- **Codex ignores the `search_products` limit.** It asked for `limit: 100` (once `1000`) in 10
  of 30 personas, got 30 schema errors in total (max is 50), and recovered each time. It also
  makes far more search calls than Claude — 86 total (56 succeeded, 30 schema errors) vs 29
  succeeded for Claude — and its conversations used about 166k input tokens per persona (median)
  against about 26k for Claude, mostly the CLI's own context.
- **Gemini didn't run.** The Gemini CLI's free OAuth login needs an interactive browser
  sign-in, and headless `gemini -p` exits with "Manual authorization is required". The only
  alternative it offers is an API key, which this project doesn't use (PLAN.md D3). The
  adapter is in the runner (with offline stream-parsing tests) but untested end to end.
- **Subscription limits.** The Claude run hit the subscription's 5-hour usage limit after 18
  personas (`p01`–`p18`), then resumed for `p19`–`p30` after the reset; this split is recorded
  in `evals/results/2026-12-01-claude-sonnet-5-5.json` (`notes`).

**Known data gaps** (from [`data/README.md`](data/README.md))

- No benzoyl peroxide products in the catalogue; R1's BPO checks are only tested on fixtures.
- Few retinoids (12), and few of them are fragrance-free.
- Almost no concentrations, so R3 treats salicylic acid of unknown strength conservatively.
- Prices are synthetic.

## Disclaimer

This is an engineering demo, **not medical advice**. Routines are general cosmetic
suggestions based on common ingredient guidance. Anyone with a skin condition, or who is
pregnant, should talk to a dermatologist.

## Data and license

- Code: [MIT](LICENSE).
- Product data comes from [Open Beauty Facts](https://world.openbeautyfacts.org) and is
  available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).
  Attribution and the exact snapshot are documented in `data/README.md`.
- Prices in the demo catalogue are **synthetic** and are marked that way.
