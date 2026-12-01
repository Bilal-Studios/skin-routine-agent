# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- The repository exists with the README, LICENSE (MIT), plan, design brief, ADRs and agent
  instructions. **No code yet.**
- Approved scope: M0 and M1 from [`PLAN.md`](PLAN.md). M2 onwards needs a go-ahead after M1.
- Decisions D1–D4 are settled (`PLAN.md` §11): Vercel, `demo.bilalstudio.com/skin-routine-agent`,
  recorded transcripts only, evals only on free models or existing subscriptions.

## Orchestrator: start here

You're coordinating the build, not necessarily writing all of it. Per milestone:

1. Read `AGENTS.md`, this file, and the milestone's row in `PLAN.md` §9.
2. Start the lead agent (provider named in §9) on the milestone branch with a brief that
   quotes the "done when" criteria. One writer at a time, in this checkout.
3. When the lead opens the PR, start the reviewer (read-only, comments on the PR diff).
4. Lead fixes review findings. Small ones you can fix yourself.
5. Ask Bilal to merge. Update this file. Move to the next milestone only after the merge.

Budget: 2–5 agent runs per milestone, sequential. No extra worktrees unless one is
unavoidable, then remove it after merge. Never deploy, spend money, or merge without Bilal.

## Next step: M0 Scaffold (lead: Claude)

1. Branch `m0-scaffold`.
2. pnpm workspace with `packages/core`, `packages/mcp-server`, `apps/web` (empty Next.js
   app is fine to defer to M4: a placeholder `package.json` only), and `evals`.
3. Root `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), Biome config, vitest.
4. GitHub Actions workflow `ci.yml`: install → typecheck → lint → test.
5. One trivial test in `packages/core` so CI goes green.
6. Pin exact versions. List them in the PR description.
7. Open the PR `M0: scaffold workspace, tooling and CI` and stop. Bilal merges.

Then **M1 Core engine** (lead: Claude, review: Codex), following `PLAN.md` §4–§7.

## Constraints that apply to every session

- Read [`../AGENTS.md`](../AGENTS.md) first.
- One writer at a time, one checkout, a feature branch per milestone.
- Nothing is deployed, published, or paid for without Bilal's explicit approval.
- `internal/` is gitignored and holds private notes. Never copy its contents into tracked files.

## Log

- 2026-12-01 · Claude · Created the repo, plan, handoff, design brief, ADR-0001 and ADR-0002.
- 2026-12-01 · Claude · Recorded decisions D1–D4 and added the orchestrator section. Build not started.
