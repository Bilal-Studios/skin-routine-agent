# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- M0 is merged (PR #1). M1 "Core engine" is implemented on branch `m1-core-engine` and open
  as a PR for review: zod schemas, INCI tagging, rules R1–R8 with `checkRoutine`,
  `profileSkin`, `searchProducts`, `buildRoutine` with repair, a 210-product Open Beauty
  Facts snapshot, and eval Layer A (30/30 clean, runs in CI via `pnpm test`).
- The four tools are ready to wire up as `profileSkinTool`, `searchProductsTool`,
  `buildRoutineTool` and `checkRoutineTool` in `packages/core/src/tools.ts`. They validate
  input and output with zod and default to `data/catalogue.json`. Tool schemas convert with
  `z.toJSONSchema` (tested).
- Sources use `.ts` import specifiers and run under plain Node (`node file.ts`); no TS loader.
- Known data gaps (no benzoyl peroxide products, few concentrations) and the conservative
  R3 salicylic acid policy are in `data/README.md`.
- `build_routine` returns a `status` union (`ok` / `over_budget` / `unavailable`); the M2
  server should pass it through as-is and never show an `unavailable` result as a routine.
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

## Next step: M2 MCP server (lead: Gemini 4 Neon, review: GPT-6.2 Sol)

First merge the M1 PR once its review (GPT-6.2 Sol) is addressed. Then branch
`m2-mcp-server`. Follow `PLAN.md` §4 and ADR-0002. Done when: the 4 tools work over stdio and
Streamable HTTP, are tested with MCP Inspector, are ready to connect from Claude and ChatGPT,
and a transcript is saved. Use the tool wrappers in `packages/core/src/tools.ts` and generate
tool JSON Schemas with `z.toJSONSchema`; don't re-implement any logic in the server.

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
