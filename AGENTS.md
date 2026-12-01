# Agent instructions

These rules apply to every coding agent working in this repo (Claude, Codex, Gemini) and to
humans too.

## Start and end of a session

1. Read `docs/HANDOFF.md` and the relevant section of `docs/PLAN.md` before touching code.
2. Work only on the milestone named in "Next step". Put new ideas in `docs/BACKLOG.md`.
3. Before you stop, update `docs/HANDOFF.md`: State, Next step, and one Log line.

## This repo is public and read by reviewers

- Commits: Conventional Commits (`feat(core): add R1 retinoid conflict rule`). One logical
  change per commit. No "wip", no "fix stuff".
- PRs: one per milestone. Include what changed, why, how it was tested, screenshots for UI,
  and eval numbers when behaviour changes.
- Credit the agent that wrote a commit with one trailer, and only that agent:
  - `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  - `Co-authored-by: Codex <noreply@openai.com>`
  - `Co-authored-by: Gemini <176961590+gemini-code-assist[bot]@users.noreply.github.com>`
- Never commit secrets, `.env` files, local machine paths, or anything from `internal/`.
- Don't mention specific companies, employers or job applications in tracked files.

## Engineering rules

- TypeScript strict. No `any` without a comment explaining why.
- Safety logic lives in `packages/core` as pure, tested functions. The LLM never decides
  whether a routine is safe.
- Every safety rule has an ID (R1…), a test, and a one-line rationale.
- Validate all tool inputs and outputs with the zod schemas in `packages/core`.
- `pnpm typecheck && pnpm lint && pnpm test` must pass before a PR is opened.
- Don't add a dependency without saying why in the PR.

## Money and publishing

- **No pay-per-token API keys.** LLM calls (evals, transcripts) use free models or Bilal's
  existing subscriptions only.

- No LLM eval runs that cost money, no paid services, and no changes to repo visibility or
  settings without explicit approval from Bilal. Quote the expected cost first.
- Merges and the demo deploy follow `docs/PLAN.md` §10.

## Orchestration

- One writing agent at a time, in the main checkout, on the milestone branch.
- Run long commands in the foreground. Don't start background processes or delegate to other
  agents; the orchestrator does that.
- Reviewers read the PR diff and comment. They don't push to the branch.
- No extra git worktrees unless the handoff explicitly asks for one.
