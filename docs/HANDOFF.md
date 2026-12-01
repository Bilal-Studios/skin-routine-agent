# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- M0–M3 are merged to `main` (PRs #1–#4). M3 results (2026-12-01, re-graded offline):
  Claude 25/30 clean (0 safety or budget violations; 5 shortened product names flagged),
  Codex 30/30 clean, Gemini not run (headless login). See README "Results" and "What fails".
- M4 "Web demo" is open as a PR on `m4-web-demo`, rebased onto M3. It was built in a
  temporary git worktree in parallel with M3; remove that worktree after the PR merges.
  - `apps/web`: Next.js 16.4.6 App Router, `basePath: "/skin-routine-agent"`. The page is
    static (prerendered from the transcript, the catalogue and `evals/results/*.json`); only
    `/mcp` is a dynamic Node.js route. All brandable values are in `apps/web/src/theme.ts`.
  - Per-rule counts are derived from each report's persona records (every rule runs on every
    persona that ended with a routine).
  - After the ChatGPT live check passes, set `chatGptLiveCheck: "passed"` in `theme.ts`.
- Approved scope: M0–M5 (`PLAN.md` §9 names the lead and reviewer per milestone). The
  orchestrator merges once CI is green and review findings are fixed; spending money still
  needs Bilal.
- Decisions D1–D4 are settled (`PLAN.md` §11).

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

## Next step: review and merge M4, deploy (orchestrator)

1. Review the M4 PR, fix findings, merge.
2. Deploy: a Vercel project with root directory `apps/web` (pnpm workspace install from the
   repo root). Its URLs live under `/skin-routine-agent`, so `demo.bilalstudio.com` must
   either point at this project or rewrite `/skin-routine-agent/:path*` to it. Then run the
   ChatGPT live check against `https://demo.bilalstudio.com/skin-routine-agent/mcp`.
3. Remove the temporary M4 worktree. Then M5 (see `PLAN.md` §9).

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
- 2026-12-01 · Claude · Built M4 web demo and hosted `/mcp` route in a temporary worktree (`m4-web-demo`); screenshots in `docs/screenshots/m4/`; PR opened.
