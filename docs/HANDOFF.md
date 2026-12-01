# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- M0 (PR #1) and M1 (PR #2) are merged to `main`.
- M2 "MCP server" is implemented on branch `m2-mcp-server` and open as a PR for review:
  - `packages/mcp-server` depends on `@modelcontextprotocol/sdk` `1.32.2` (pinned),
    `@skin-routine-agent/core` (`workspace:*`), and `zod` `4.6.7`.
  - Exposes `profile_skin`, `search_products`, `build_routine`, and `check_routine` via a
    shared `createServer()` factory over stdio (`src/stdio.ts` + `bin`) and stateless
    Streamable HTTP (`src/http.ts`, CLI binds to `127.0.0.1` / `HOST` and `PORT` default `3333`
    at `/mcp`, validating `Origin` against localhost and `MCP_ALLOWED_ORIGINS` with 403 for
    unapproved origins, exporting both Node `createMcpHttpHandler` and Web Standard
    `handleMcpWebRequest` for M4).
  - Input and output JSON Schemas come directly from core zod schemas via `z.toJSONSchema`
    with root `type: "object"`, return `structuredContent` alongside a short text summary plus
    a serialized `structuredContent` JSON text block, state `build_routine` `status:
    "unavailable"` plainly with no routine, map invalid inputs on known tools to MCP tool errors
    (`isError: true`), and throw `McpError(ErrorCode.InvalidParams)` for unknown tool names.
  - Verified with vitest (in-memory, stdio, and Streamable HTTP suites) and MCP Inspector
    CLI (`@modelcontextprotocol/inspector@2.17.0 --cli`, outputs saved in
    `packages/mcp-server/inspector/`).
  - Client setup documented in `docs/CONNECT.md` (linked from `README.md`). Real Claude
    transcript recorded at `docs/transcripts/2026-12-01-claude-stdio.md` (and `.json`); live
    ChatGPT check is deferred to M4 when the HTTPS endpoint is deployed.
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

## Next step: M2 PR #3 re-review and merge, then M3 Evals Layer B (lead: Claude Opus 5.5, review: GPT-6.2 Sol)

All 7 M2 review findings are fixed on `m2-mcp-server` and the real Claude transcript is recorded
at `docs/transcripts/2026-12-01-claude-stdio.md`. Re-review and merge PR #3 once CI is green, then
branch `m3-evals-layer-b` and follow `PLAN.md` §7 and §9.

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
