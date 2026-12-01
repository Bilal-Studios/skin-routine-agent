# Plan

Owner: Bilal Alsaadi · Created: 2026-12-01 · Status: shipped 2026-12-01 · Decisions D1–D4 settled 2026-12-01

## 1. Goal

Ship a small, finished, public project that shows four things:

1. **MCP and agents.** A real MCP server that works in Claude and ChatGPT apps.
2. **Production thinking.** Deterministic safety rules, an eval harness, latency numbers,
   and an honest "what fails" section.
3. **Product and design.** A clean one-page demo that someone can click through in
   30 seconds.
4. **Clear writing.** README, ADRs, and PRs that explain decisions.

The project is generic. Variants for a specific audience (a theme, copy, a catalogue slice)
are applied through configuration at the end (M5) and never change the core.

## 2. Non-goals (v1)

- **No image or selfie analysis.** Face images are biometric and health-adjacent data (GDPR
  special category). It's also a different problem: computer vision, not agents. Input is
  text only.
- No diagnosis and no medical claims. See the disclaimer in the README.
- No accounts, no stored user data. Conversations aren't persisted server-side.
- No real prices or affiliate links.

## 3. User flow

1. The user describes their skin in free text, or answers 3 short questions (skin type,
   reactions/allergies, budget).
2. The agent calls `profile_skin` and gets back a structured profile plus any missing fields.
   It asks follow-up questions only for those missing fields.
3. The agent calls `build_routine`. The core picks products, orders the steps and schedules
   actives (AM/PM, alternate nights).
4. `check_routine` runs automatically inside `build_routine` and can also be called on its
   own. It returns violations, and the builder repairs them before answering.
5. The agent explains the routine and states any "why not" decisions, e.g. "Skipped retinol
   because you're sensitive and new to actives."

## 4. MCP tools (contract)

All inputs and outputs are validated with zod schemas exported from `packages/core`. JSON
Schemas are generated from them for the MCP tool definitions.

| Tool | Input | Output | Notes |
|---|---|---|---|
| `profile_skin` | free text and/or answers | `SkinProfile` + `missing[]` | Deterministic keyword/rule mapping first. The LLM fills the gaps through the conversation, not inside the tool |
| `search_products` | category, concerns, exclusions, max price | `Product[]` (IDs from the catalogue only) | Pure filter and rank over the local catalogue |
| `build_routine` | `SkinProfile`, budget | `Routine` (AM/PM steps, schedule, total, `explanations[]`) | Calls `check_routine` and repairs violations |
| `check_routine` | `Routine`, `SkinProfile` | `Violation[]` with rule ID, severity, message | The safety core. The eval harness uses the same function |

The MCP server exposes these over **stdio** (local Claude/Claude Code) and **Streamable HTTP**
(hosted, for ChatGPT apps and remote clients).

## 5. Safety rules (v1)

Conservative and limited to well-established guidance. Each rule has an ID, a test, and a
one-line rationale in `packages/core/src/rules/`.

| ID | Rule |
|---|---|
| R1 | No retinoid in the same routine as AHA/BHA or benzoyl peroxide. Alternate nights instead |
| R2 | The AM routine must end with SPF 30+ |
| R3 | Pregnancy or breastfeeding flag → no retinoids and no high-strength salicylic acid |
| R4 | Allergies and sensitivities (e.g. fragrance) → exclude matching INCI ingredients, including aliases (parfum, essential oils) |
| R5 | Sensitive or new to actives → at most one active, introduced on alternate nights |
| R6 | Total cost ≤ the stated budget |
| R7 | Every product ID exists in the catalogue (no invented products) |
| R8 | At most one product per step type in a routine (no duplicate cleansers) |

## 6. Data

- A curated slice of **Open Beauty Facts** with 150–250 products across cleanser, serum,
  moisturiser, SPF and exfoliant. The INCI ingredient lists are tagged by a script into
  `actives` (retinoid, AHA, BHA, BPO, vitamin C, niacinamide) and `flags` (fragrance, alcohol
  denat, essential oils).
- A reproducible snapshot: `scripts/fetch-catalogue.ts` writes `data/catalogue.json` and
  `data/README.md` records the source, date, license (ODbL) and attribution.
- Prices are **synthetic**: deterministic per product, and labelled as such in the UI.
- The catalogue is swappable through config (M5 variants).

## 7. Evals

- `evals/personas.json` holds 30 personas: a spread of skin types, sensitivity, allergies,
  pregnancy, budgets from €20 to €150, and 5 adversarial cases (contradictory input, asking
  for a product that doesn't exist, asking to "stack everything").
- **Layer A, deterministic** (free, runs in CI): the core builder against all personas,
  checked with R1–R8. It must be 100% clean.
- **Layer B, end-to-end agent** (runs manually, on free models or existing subscriptions only; see D3): the real agent through MCP
  against the same personas. Checks: R1–R8 on the final routine, every product mentioned in the
  text exists, follow-up questions asked only when a field is missing, tool-call count.
  **LLM-as-judge is used only for tone and clarity**, never for safety.
- Latency: p50/p95 for each tool call and for the full answer, per model.
- Output: `evals/results/<date>-<model>.json` and a Markdown table copied into the README.
- Any regression in Layer A fails CI. Layer B is re-run whenever prompts or tool descriptions
  change, and the results go in the PR.

## 8. Stack

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) everywhere | One language across core, server, web and evals. Most target roles are TS/React |
| Repo | pnpm workspaces | Small monorepo without extra tooling |
| MCP | Official `@modelcontextprotocol/sdk` | Standard; works with Claude and ChatGPT apps |
| Schemas | zod → JSON Schema | One source of truth for validation and tool definitions |
| Web | Next.js (App Router) on Vercel | Fast to ship; hosts the HTTP MCP endpoint too |
| Tests | vitest | Fast; fine for both unit tests and eval Layer A |
| Lint/format | Biome | One tool, zero config bloat |
| CI | GitHub Actions: typecheck, lint, test, eval Layer A | Green badge on the README |

Pin exact dependency versions at scaffold time and record them in the M0 PR.

## 9. Milestones

Each milestone is **one PR to `main`**: a clear title, a description of what changed and why,
screenshots for UI, and eval numbers where relevant. The commit history is part of what gets
read.

| # | Milestone | Done when | Lead agent | Reviewer |
|---|---|---|---|---|
| M0 | Scaffold | Workspaces, TS strict, Biome, vitest, CI green on an empty test | Claude Opus 5.5 | Orchestrator |
| M1 | Core engine | Catalogue snapshot + tagging, rules R1–R8 with tests, `build_routine` repairs violations, Layer A 30/30 clean | Claude Opus 5.5 | GPT-6.2 Sol (Codex) |
| M2 | MCP server | 4 tools over stdio + HTTP, tested with MCP Inspector, Claude transcript saved; ChatGPT live check deferred to M4 (needs the HTTPS endpoint) | Gemini 4 Neon | GPT-6.2 Sol (Codex) |
| M3 | Evals Layer B | Runner, latency stats, results table in README, "What fails" first draft | Claude Opus 5.5 | GPT-6.2 Sol (Codex) |
| M4 | Web demo | One page per `docs/DESIGN.md`: chat flow (recorded transcripts), routine card, eval results; deployed to Vercel at `demo.bilalstudio.com/skin-routine-agent`; ChatGPT live check | GPT-6.2 Sol (design guidance) → Gemini 4 Neon (build); images rendered by GPT-6 Luna from prompts written by the lead | GPT-6.2 Sol (Codex) |
| M5 | Ship and variants | README final, GIF, 2-min video script, theme/copy config for audience variants | Claude Opus 5.5 | GPT-6.2 Sol (Codex) |

Claude (Opus 5.5) orchestrates every milestone: it writes the briefs, starts the lead and the
reviewer, verifies the result itself (tests, CI, git log) and merges.

## 10. Orchestration rules

- **At most one agent writes at a time.** Milestones are sequential. Reviews are read-only.
- **One checkout.** Work happens on a feature branch (`m1-core-engine` etc.) in the main
  folder. No extra worktrees unless two agents really must overlap, and then at most one,
  removed right after merge.
- **2–5 agent runs in total per milestone:** lead implements → reviewer reviews the PR
  diff → lead fixes → merge.
- Every agent starts by reading `AGENTS.md`, then `docs/HANDOFF.md`, and ends by updating
  `docs/HANDOFF.md` (state, next step, open questions).
- The orchestrator merges a milestone PR once CI is green and the review findings are fixed,
  and deploys the M4 demo. Bilal approved this for M0–M5 on 2026-12-01.
- Bilal approves anything that spends money (LLM eval runs over the free tier, hosting
  upgrades, paid services).

## 11. Decisions (settled 2026-12-01)

| # | Decision | Answer |
|---|---|---|
| D1 | Hosting | **Vercel.** The demo page and the HTTP MCP endpoint are both public |
| D2 | Live chat or recorded | **Recorded real transcripts** only. No server-side LLM key, no per-message cost. The page also explains how to connect the MCP server in Claude/ChatGPT |
| D3 | Models for eval Layer B | **Only free models or subscriptions Bilal already has** (e.g. Claude via the Agent SDK on the existing subscription, Codex on its subscription, free-tier Gemini). No pay-per-token API keys. The results table names the model and the access route, because latency over a subscription isn't API latency |
| D4 | Domain | **`demo.bilalstudio.com/<slug>`**, generic slug `skin-routine-agent`. Audience variants (M5) get their own slug. The CNAME is added when M4 deploys |

## 12. Risks

- **Ingredient tagging errors** cause false safety results. Mitigation: alias tables with
  tests, and a manual spot-check of 30 products logged in the M1 PR.
- **ChatGPT app integration specifics change.** Mitigation: Claude is the primary client;
  ChatGPT live check is deferred to M4 (once the HTTPS endpoint is deployed) and documented with
  whatever caveats apply then.
- **Scope creep.** Mitigation: the non-goals list. New ideas go in `docs/BACKLOG.md`,
  not into the current milestone.
