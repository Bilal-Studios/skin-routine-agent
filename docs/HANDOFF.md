# Handoff

The current state of the project, for the next agent or person picking it up. Update it at the
end of every session: overwrite "State" and "Next step", and append to "Log".

## State (2026-12-01)

- All milestones (M0–M5) are merged to `main`. M5 merged in PR #6.
- Six image mockups for the demo redesign are in the gitignored `internal/design-concepts/`
  folder, with three mobile layouts, three desktop layouts, and the generation prompts.
- Live demo: `https://demo.bilalstudio.com/skin-routine-agent` (Vercel auto-deploys `main`).
  Hosted MCP endpoint: `https://demo.bilalstudio.com/skin-routine-agent/mcp` (Streamable HTTP,
  stateless, read-only, no auth — verified 2026-12-01 in Claude Code over Streamable HTTP).
  Machine-readable docs: `/skin-routine-agent/llms.txt` and
  `/skin-routine-agent/.well-known/mcp.json`.
- M3 Layer B results (2026-12-01, re-graded offline): Claude 25/30 clean (0 safety or budget
  violations; 5 shortened product names flagged), Codex 30/30 clean, Gemini not run (headless
  login). Layer A: 30/30 clean in CI.
- M5 deliverables: finalized `README.md`, `docs/media/demo.gif` (< 4 MB) + recording script
  `apps/web/scripts/record-gif.ts`, 2-minute reviewer script `docs/media/video-script.md`,
  zod-validated audience variants (`generic`, `clinic`) via `NEXT_PUBLIC_VARIANT` and
  `NEXT_PUBLIC_BASE_PATH` with `docs/VARIANTS.md`, agent-readiness files, and `0.1.0` changelog
  cut.
- ChatGPT live check passed (2026-12-02); `chatGptLiveCheck: "passed"`.
- Decisions D1–D4 are settled (`PLAN.md` §11).
- Demo conversations: five real recordings (re-recorded 2026-12-02 with shorter agent replies),
  agent vs simulated customer (`docs/CONVERSATIONS.md`), persona rail with fictional portraits
  in `apps/web/public/avatars/`, and API-equivalent costs (`evals/src/pricing.ts`, copied in
  `apps/web/src/lib/pricing.ts`; a test keeps them equal). To re-price, update both files and
  rerun `layer-b:summary -- --write-readme`.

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

## Next step: none planned

The prototype is complete and live. Optional follow-ups live in `docs/BACKLOG.md`; one worth
noting is the builder picking a dry-skin moisturiser for oily profiles (visible in Maya's
recording).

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
- 2026-12-01 · Gemini 4 Neon · Implemented M5 ship and audience variants: final README, demo GIF (`docs/media/demo.gif`) and recording script, 2-minute video script, zod-validated variants (`generic`, `clinic`) with `NEXT_PUBLIC_VARIANT`/`NEXT_PUBLIC_BASE_PATH` and `docs/VARIANTS.md`, agent-readiness files (`llms.txt`, `.well-known/mcp.json`), and `0.1.0` changelog cut; PR opened for review.
- 2026-12-01 · Gemini 4 Neon · Redesigned M6 web demo (`m6-demo-redesign`, front end only): warm dark-default palette + Syne display font in variants, 4 rule-selected recorded scenarios (`p01`, `p07`, `p15`, `p28`), messenger chat + live tool panel + playback controls, richer Morning/Evening routine timelines with `/steps/<step>.png` SVG fallback + 7-day week grid + explanation cards, verified 0px overflow at 390px/320px dark & light, captured `docs/screenshots/m6/`, and opened PR for review.
- 2026-12-01 · Codex · Reviewed the demo and generated six design concepts and their prompts for mobile and desktop review.
- 2026-12-01 · Claude · Rebuilt the M6 demo as an app shell from Bilal's concepts: Routine/Checks tabs, chat sidebar with inline tool chips, Checked routine hero card with summary sentence and hero photo, mobile bottom sheet; new pure helpers and tests for tabs, sheet and summary; screenshots refreshed.
- 2026-12-02 · Claude · Recorded five agent ↔ simulated-customer conversations, added the persona rail with portraits and API-equivalent costs (demo page and README).
- 2026-12-02 · Claude · Shortened the agent's chat replies, re-recorded all five conversations (one take each), marked the ChatGPT live check passed.
- 2026-12-02 · Claude · The recorder now gives the agent the last word; re-recorded all five (take 2 each) so every chat ends with the agent saying the routine is ready.
- 2026-12-02 · Claude · PR #14: phones get personas in the chat header (compact row, cost under the controls); fixed Checks tab leaving the chat on screen on mobile (display rule overrode `hidden`).
- 2026-12-02 · Claude · PR #15: on phones the chat fills the screen (one-row top bar, 52px routine tab, tighter chat chrome).
