# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- M0 is done: pnpm workspace, strict TypeScript, Biome, vitest and CI (PR #1). No product code yet.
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

## Next step: M1 Core engine (lead: Claude Opus 5.5, review: GPT-6.2 Sol)

Branch `m1-core-engine`. Follow `PLAN.md` §4–§7. Done when: catalogue snapshot + tagging,
rules R1–R8 with tests, `build_routine` repairs violations, eval Layer A 30/30 clean in CI.

## Constraints that apply to every session

- Read [`../AGENTS.md`](../AGENTS.md) first.
- One writer at a time, one checkout, a feature branch per milestone.
- Nothing is deployed, published, or paid for without Bilal's explicit approval.
- `internal/` is gitignored and holds private notes. Never copy its contents into tracked files.

## Log

- 2026-12-01 · Claude · Created the repo, plan, handoff, design brief, ADR-0001 and ADR-0002.
- 2026-12-01 · Claude · Recorded decisions D1–D4 and added the orchestrator section. Build not started.
- 2026-12-01 · Claude · M0 scaffold merged (PR #1). Agent roster and merge approval recorded in `PLAN.md`.
