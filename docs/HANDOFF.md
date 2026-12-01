# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- M0–M2 are merged to `main` (PRs #1–#3).
- M3 "Evals Layer B" is implemented on branch `m3-evals-layer-b` and open as a PR for review:
  - Runner in `evals/src/layer-b/` (`pnpm --filter @skin-routine-agent/evals layer-b -- --model <id>`):
    spawns the agent CLI headless against `packages/mcp-server/src/stdio.ts` in an empty
    temp directory, with only the four MCP tools, the same short instruction, and
    pay-per-token keys removed from the environment. Claude: `claude -p` with
    `--strict-mcp-config`, `--tools ""`, `--setting-sources ""`, `--resume`. Codex:
    `codex exec --json` with a fresh `CODEX_HOME` (only the login linked in) so no global
    instructions, plugins or other MCP servers load, `exec resume` for turn two. Gemini:
    adapter written but untested (headless login fails).
  - One simulated reply, generated from the ground truth; a test checks message + reply
    resolves to the Layer A profile for all 30 personas.
  - Raw runs are saved per persona in the gitignored `evals/.runs/`, so a run resumes after
    an interruption, and `--regrade <raw.json>` re-grades without calling a model.
  - Results 2026-12-01 (re-graded offline after fixing all 8 PR #4 review findings): Claude
    25/30 clean (0 safety/budget violations; 5 shorthand references flagged by the stricter
    table/step checker on `p02`, `p03`, `p10`, `p14`, `p28`), Codex 30/30 clean (121 candidate
    product lines inspected; `search_products` latency excludes 30 schema-error calls: 18 ms /
    79 ms, n=56). Gemini did not run (auth). README tables and "What fails" updated.

## Orchestrator: start here

You're coordinating the build, not necessarily writing all of it. Per milestone:

1. Read `AGENTS.md`, this file, and the milestone's row in `PLAN.md` §9.
2. Start the lead agent named in §9 on the milestone branch with a brief that quotes the
   "done when" criteria. One writer at a time, in this checkout. Run Gemini leads in the
   foreground and verify their claims (tests, git log) before accepting them.
3. When the lead opens the PR, start the reviewer (read-only, comments on the PR diff).
4. Lead fixes review findings. Small ones you can fix yourself.
5. Merge when CI is green. Update this file. Then start the next milestone.

Budget: 2–5 agent runs per milestone, sequential. No extra worktrees unless one is
unavoidable, then remove it after merge. Never spend money without Bilal.

## Next step: M3 PR review and merge, then M4 Web demo

Review the M3 PR (reviewer: GPT-6.2 Sol), fix findings, merge when CI is green. Then M4 on
branch `m4-web-demo`, per `PLAN.md` §9 and `docs/DESIGN.md`:

1. Design guidance by GPT-6.2 Sol.
2. Build by Gemini 4 Neon: one page with the chat flow (recorded transcripts; the Layer B
   results files hold usable transcripts), the routine card and the eval results.
3. Images rendered by GPT-6 Luna from prompts the lead writes, reviewed by GPT-6.2 Sol.
4. Deploy to Vercel at `demo.bilalstudio.com/skin-routine-agent`, including the HTTP MCP route
   (see the note below), and do the ChatGPT live check.

### M4 implementation note (Next.js MCP route)

When mounting `handleMcpWebRequest` in the M4 Next.js App Router route:
- Use one-argument wrappers (e.g. `(request: Request) => handleMcpWebRequest(request)`) rather than
  re-exporting `handleMcpWebRequest` directly, because Next.js passes route context as the second
  argument where `handleMcpWebRequest` expects `McpWebRequestOptions`.
- Run the route in the Node.js runtime (`export const runtime = "nodejs"`).
- Export wrappers for `GET` and `DELETE` (alongside `POST` and `OPTIONS`) so the explicit `405`
  responses are kept.
- Bundle `data/catalogue.json` into the deployed function (the default catalogue loader reads it
  from disk).

## Constraints that apply to every session

- Read [`../AGENTS.md`](../AGENTS.md) first.
- One writer at a time, one checkout, a feature branch per milestone.
- Nothing is deployed, published, or paid for without Bilal's explicit approval.
- `internal/` is gitignored and holds private notes. Never copy its contents into tracked files.

## Log

- 2026-12-01 · Claude · Created the repo, plan, handoff, design brief, ADR-0001 and ADR-0002.
- 2026-12-01 · Claude · Recorded decisions D1–D4 and added the orchestrator section. Build not started.
- 2026-12-01 · Claude · M0 scaffold merged (PR #1). Agent roster and merge approval recorded in `PLAN.md`.
- 2026-12-01 · Claude · M1 core engine, catalogue snapshot and rules R1–R8 built; Layer A 30/30; PR opened for review.
- 2026-12-01 · Claude · Fixed the 10 M1 review findings (R3/R4/R5 gaps, typed unavailable result, one budget, JSON Schema, Layer A expectations). Layer A 30/30.
- 2026-12-01 · Gemini 4 Neon · Implemented M2 MCP server (stdio + stateless Streamable HTTP, 4 core tools, vitest suites, MCP Inspector 2.17.0 outputs, `docs/CONNECT.md`); PR opened for review.
- 2026-12-01 · Gemini 4 Neon · Fixed all 7 M2 PR #3 review findings (HTTP loopback binding and Origin validation, serialized structuredContent text block, McpError on unknown tool, updated tool descriptions, M4 Next.js handoff note, and docs deferring ChatGPT live check to M4).
- 2026-12-01 · Claude · M3 Layer B runner, latency stats, first results (Claude 30/30, Codex 30/30, Gemini blocked by headless login) and "What fails" draft; PR opened for review.
- 2026-12-01 · Gemini 4 Neon · Fixed all 8 M3 PR #4 review findings (hallucination check across bold/sentence/table lines + inspected-line warnings, in-routine-only brand fallback + common-word brand guard, multi-product `findMentions`, excluding errored calls from per-tool latency, Gemini truncation flush + offline unit tests, adversarial `no_routine` multi-product prose failure, stop/resume metadata preservation, and offline regrade + README fixes). Regrade: Claude 25/30 clean (5 shorthand candidates), Codex 30/30 clean.
