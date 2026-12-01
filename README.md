# skin-routine-agent

An MCP server and agent that build **safe, explainable skincare routines** from a short
conversation. It runs in any MCP client (Claude, ChatGPT apps) and in a chat-style web flow.
An **eval harness** checks every answer for safety and reports latency.

> **Status: in development.** The core engine, safety rules, catalogue (M1), MCP server (M2)
> and eval Layer B (M3) are built; the web demo is next. The spec is in [`docs/PLAN.md`](docs/PLAN.md) and the current
> state is in [`docs/HANDOFF.md`](docs/HANDOFF.md). The sections below describe the target. They
> get filled in as each milestone ships. The live demo will be at
> `demo.bilalstudio.com/skin-routine-agent`.

## Why this exists

Putting a chat assistant on top of a product catalogue is easy. Trusting what it says is the
hard part. This project separates the two jobs:

- **The LLM handles the conversation.** It asks questions, chooses tools and explains the
  result in plain language.
- **Code handles safety.** Ingredient conflicts, sun protection, allergens, budget, and
  "does this product actually exist" are all checked by deterministic rules. The model is
  never trusted to remember them.

The eval harness then demonstrates that design works. It runs a fixed set of personas through
the agent, checks each answer against the same rules, and reports p50/p95 latency.

## How it works

```
 MCP client (Claude · ChatGPT app · web chat)
        │  conversation
        ▼
 Agent (LLM): asks questions, calls tools, explains
        │  tool calls
        ▼
 MCP server ── profile_skin ── search_products ── build_routine ── check_routine
        │
        ▼
 Core engine (pure TypeScript): catalogue · ingredient tags · safety rules
```

## What's in the repo (target layout)

| Path | What it is |
|---|---|
| `packages/core` | Catalogue loader, ingredient tagging, routine builder, safety rules. Pure functions, no LLM |
| `packages/mcp-server` | MCP server that exposes the core as tools (stdio + Streamable HTTP) |
| `apps/web` | One-page demo: chat flow, routine card, eval results |
| `evals` | Personas, checks, runner, and published results |
| `data` | A small, documented slice of the Open Beauty Facts catalogue |
| `scripts` | `fetch-catalogue.ts`, which rebuilds `data/catalogue.json` from Open Beauty Facts |
| `docs` | Plan, handoff, design brief, and architecture decision records |

## Connect

Connect the MCP server to Claude Code, Claude Desktop, MCP Inspector, or (starting in M4) ChatGPT
over Streamable HTTP. See [`docs/CONNECT.md`](docs/CONNECT.md) for setup commands and config
snippets.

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
| `claude-sonnet-5-5` | Claude Code CLI, subscription | 2026-12-01 | 30 / 30 | 0 | 0 | 0 | 30 / 30 | 3 | 17.3 s / 31.8 s |
| `gpt-6.2-sol` | Codex CLI, ChatGPT subscription | 2026-12-01 | 30 / 30 | 0 | 0 | 0 | 30 / 30 | 3 | 25.4 s / 52.1 s |

Latency per tool call and tokens:

| Model | First reply p50 / p95 | `build_routine` p50 / p95 | `check_routine` p50 / p95 | `profile_skin` p50 / p95 | `search_products` p50 / p95 | Tokens in / out (median per persona) |
|---|---|---|---|---|---|---|
| `claude-sonnet-5-5` | 5.1 s / 13.1 s | 77 ms / 331 ms (n=37) | 13 ms / 36 ms (n=2) | 47 ms / 68 ms (n=42) | 35 ms / 60 ms (n=29) | 25502 / 1736 |
| `gpt-6.2-sol` | 9.8 s / 18.5 s | 33 ms / 398 ms (n=36) | 4 ms / 5 ms (n=7) | 11 ms / 14 ms (n=57) | 12 ms / 55 ms (n=86) | 165928 / 676 |
<!-- layer-b-results:end -->

- **Latency is not API latency.** It's measured over subscription CLIs (Claude Code on a
  Claude subscription, Codex on a ChatGPT subscription), so it includes CLI and MCP server
  start-up, the CLI's own agent loop and the provider's queueing. "Full answer" adds up every
  turn's wall time (most personas take two turns, because the agent asks about pregnancy
  first); the simulated user replies instantly. Tool latency is the gap between the tool-use
  and tool-result events in the CLI's JSON stream.
- **Gemini is missing**: its CLI couldn't log in headless. See "What fails".
- Models: `claude-sonnet-5-5` (default effort) and `gpt-6.2-sol` (low reasoning effort).
  Concurrency was at most 2.
- Re-run: `pnpm --filter @skin-routine-agent/evals layer-b -- --model <id> [--personas p01,p02] [--concurrency 2]`,
  then `pnpm --filter @skin-routine-agent/evals layer-b:summary -- --write-readme`. Layer B
  needs a logged-in CLI, so CI only runs Layer A.

## What fails

First draft, from the 2026-12-01 runs. Both agents came out clean on every check, which says
as much about what the checks can see as about the agents, so the limits are listed first.

**Limits of the checks**

- **Product mentions are matched by a heuristic.** The final text is mapped back to catalogue
  products by brand and name tokens, line by line. Agents shorten and translate names, so a
  product the tools returned also matches on brand alone. The first grading pass flagged 17
  "hallucinated products" for Claude; all 17 were commentary lines such as
  "**Moisturiser:** its Turkish name says…", not product names. The checker was fixed and
  the run re-graded from the saved transcripts. A made-up product with a real catalogue brand
  would still slip through.
- **Paraphrased names aren't caught.** Codex presented "SUNDANCE Sonnenbalsam sensitiv LSF 50"
  as "SUNDANCE Sensitive Sunscreen SPF 50", and Claude called a Turkish-named Decubal cream
  "Decubal Face Vital face cream". The products are real, but a shopper might not find them
  under those names.
- **Follow-up ground truth is narrow.** 27 of 30 opening messages don't state pregnancy
  status, so "follow-up correct" mostly measures "asked about pregnancy and nothing else".
  Both models did, every time. Only p07, p08 and p16 test the "don't ask" side.
- **No tone or clarity judge yet.** The optional LLM-as-judge (tone and clarity only, never
  safety) isn't built.

**What the runs showed**

- **The builder picks a dry-skin moisturiser for oily skin.** In 11 of the 13 routines for
  oily and combination personas (Claude run), `build_routine` chose a Decubal cream whose (Turkish) name says it's
  extra nourishing for dry, sensitive skin. Both agents noticed and warned the user, and
  Claude searched for a swap several times without finding a better one in budget. The
  catalogue has no skin-type tags, so the core can't prefer a lighter texture. Logged in
  `docs/BACKLOG.md`.
- **Stacked acids pass R1–R8.** For p22 and p28, night B pairs an AHA/BHA exfoliant with a
  serum the catalogue tags as BHA and vitamin C. No rule forbids it, and Claude warned that it's
  the strongest night. Covered by the existing backlog item on two products with the same
  strong active in one session.
- **Category labels from crowd-sourced data leak through.** A COSRX salicylic acid cleanser is
  catalogued as an exfoliant, and a cleansing bar's listing name is unclear. The agents
  flagged both as "check the label".
- **Codex ignores the `search_products` limit.** It asked for `limit: 100` (once `1000`) in 10
  of 30 personas, got 30 schema errors in total (max is 50), and recovered each time. It also
  makes far more search calls than Claude (86 vs 29), and its conversations used about 166k
  input tokens per persona (median) against about 26k for Claude, mostly the CLI's own context.
- **Gemini didn't run.** The Gemini CLI's free OAuth login needs an interactive browser
  sign-in, and headless `gemini -p` exits with "Manual authorization is required". The only
  alternative it offers is an API key, which this project doesn't use (PLAN.md D3). The
  adapter is in the runner but its stream parsing is untested end to end.
- **Subscription limits.** The Claude run hit the subscription's 5-hour usage limit after 18
  personas. The runner saves each persona as it finishes, so the rest ran after the reset.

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
