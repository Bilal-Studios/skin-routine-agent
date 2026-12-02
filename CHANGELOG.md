# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Real recorded demo conversations: the agent (`claude-sonnet-5-5`, the four MCP tools,
  `agent/system-prompt.md`) talks to a tool-less simulated customer (`claude-haiku-5-5`) primed
  with a fictional persona card. Five personas, verbatim text, take counts recorded, all final
  routines pass `checkRoutine`. Recorder in `evals/src/conversations/`; method in
  `docs/CONVERSATIONS.md`.
- Shorter agent replies: brief questions and a compact final routine. The agent always has the
  last word, answering any closing question and saying the routine is ready (re-recorded
  2026-12-02).
- The hosted ChatGPT connection is verified.
- Persona bubbles replace the scenario dropdown in the demo, with generated fictional portraits
  and an agent mark as chat avatars.
- API-equivalent cost at official list prices: per demo conversation in the page, and a cost
  range per eval run in the README results.

### Changed
- Display headings use Cairo instead of Syne: narrower at large sizes and with lining numerals,
  so headings and numbers read cleanly at every width.
- M6 web demo redesign (`apps/web` only; core engine, MCP server, evals and data unchanged):
  - Warm skincare palette tokens (`#FFD166` gold / `#FF9933` orange on `#04040F` dark default and
    `#FBF8F0` warm cream light) with WCAG AA contrast verification for both `generic` and `clinic`
    variants, plus Syne display headings via `next/font/google`.
  - Live messenger-style chat demo with build-time rule-based scenario picker across 4 recorded
    Claude eval transcripts (`p01`, `p07`, `p15`, `p28`, with stdio fallback), composer typing
    effect, typing indicator dots, safe React Markdown rendering (bold, ordered/unordered lists,
    tables, no raw HTML), Play/Pause/Restart/Speed (1×/2×)/Skip controls, and reduced-motion /
    no-JS fallbacks.
  - Live tool call panel (vertical cards on desktop `>= 960px`, horizontal pill strip on mobile)
    with queued/running/done/error states, recorded latencies, and expandable 40-line JSON
    input/output inspector.
  - Richer visual routine section bound to the active scenario: Morning/Evening timelines with
    72 px `/steps/<step>.png` illustrations and inline SVG fallbacks, active/schedule badges,
    static how-to-use copy and active tips, 7-day Week at a glance grid, and "Why these choices"
    explanation cards.
  - Restyled hero, architecture strip, eval results, what-fails, connect and footer; M6 desktop
    and mobile screenshots (including mid-playback) in `docs/screenshots/m6/`.
  - Rebuilt the demo as an app shell following the owner's concept: a top bar with Routine |
    Checks tabs (a keyboard tablist with `?tab=checks` / `#checks` deep links), a scenario picker,
    Restart and theme control; a 380 px Conversation sidebar with tool calls as inline chips
    (gold glow while running, check and latency when done, JSON popover on click) and a composer
    with Play/Pause, 1×/2× and Skip; and a "Checked routine" hero card with a profile-based summary
    sentence, a Skin type / Exclusions / Budget row, a faded product photo, Morning and Evening
    (Night A / Night B) cards with "How to use" disclosures, a total-cost budget bar, and Week at a
    glance and Why these choices below. The routine shows a skeleton until playback finishes.
  - Mobile (< 1024 px): chat on top with the routine in a draggable bottom sheet (tap, drag or
    keyboard; AM | PM tabs inside). The technical proof (architecture, rules, evals, failures,
    connect, footer) moved to the Checks tab. Without JavaScript both tabs render stacked.

## [0.1.0] - 2026-12-01

### Added
- M5 ship and audience variants:
  - Finalized `README.md` with CI badge, live demo URL, embedded demo GIF, 5-line quickstart,
    and hosted MCP verification statuses.
  - Recorded demo GIF (`docs/media/demo.gif`) and Playwright + ffmpeg recording script
    (`apps/web/scripts/record-gif.ts`).
  - Two-minute reviewer walkthrough video script and shot list (`docs/media/video-script.md`).
  - Zod-validated audience variant configuration (`apps/web/src/variants/schema.ts`,
    `generic.ts`, `clinic.ts`, `index.ts`), env-selected via `NEXT_PUBLIC_VARIANT` (default
    `generic`) and `NEXT_PUBLIC_BASE_PATH` (default `/skin-routine-agent`), with tests and
    deployment guide (`docs/VARIANTS.md`).
  - Agent-readiness layer for the hosted read-only demo: `apps/web/public/llms.txt`,
    `apps/web/public/.well-known/mcp.json`, `<link rel="alternate" type="text/markdown">`, and
    footer discovery links.
- M4 web demo in `apps/web` (Next.js 16.4.6 App Router, React 19.3.1), served under
  `basePath: "/skin-routine-agent"`: a prerendered page with the recorded Claude transcript
  replay, the checked routine card, the architecture strip, eval results read from
  `evals/results/*.json` at build time, "What fails", and connect instructions with the
  disclaimer and ODbL attribution. All brandable values live in `apps/web/src/theme.ts`.
- Hosted MCP endpoint at `/skin-routine-agent/mcp`, a Node.js route handler around
  `handleMcpWebRequest` with the catalogue bundled into the function.
- Web tests for the route (`tools/list` returns 4 tools), the eval loader and the transcript
  loader; CI now builds the web app. Screenshots in `docs/screenshots/m4/`.
- M3 eval Layer B in `evals/src/layer-b/`: runs each persona through a real agent CLI
  (Claude Code, Codex; Gemini adapter included) against the stdio MCP server, with one
  simulated user reply from the persona's ground truth. Deterministic checks: R1–R8 on the
  final routine against the ground-truth profile, raw-INCI expectations, products named in
  the text, follow-up correctness and tool-call count. Per-tool and full-answer latency
  p50/p95 and token counts. Pay-per-token keys are stripped from the child environment.
  Runs resume from a per-persona raw file; results are sanitised.
- `pnpm --filter @skin-routine-agent/evals layer-b` and `layer-b:summary` (renders the README
  tables).
- First Layer B results (2026-12-01) for `claude-sonnet-5-5` and `gpt-6.2-sol` in
  `evals/results/`, the README "Results" tables and a first "What fails" draft.
- A natural-language `message` for every persona.
- M2 MCP server in `packages/mcp-server` (`@modelcontextprotocol/sdk` 1.32.2): exposes
  `profile_skin`, `search_products`, `build_routine` and `check_routine` from
  `@skin-routine-agent/core` with JSON Schemas generated via `z.toJSONSchema` (root
  `type: "object"`), `structuredContent` plus plain-text summaries, and MCP tool errors
  (`isError: true`) on invalid input.
- Shared `createServer()` factory wired to a stdio entrypoint (`src/stdio.ts`, plus `bin`)
  and a stateless Streamable HTTP server (`src/http.ts`, default `PORT=3333` at `/mcp`,
  CORS enabled, with exported Node and Web Standard request handlers for M4 Vercel mounting).
- In-memory, stdio, and Streamable HTTP vitest suites, MCP Inspector CLI outputs in
  `packages/mcp-server/inspector/`, and client setup instructions in `docs/CONNECT.md`.
- M1 core engine in `packages/core`: zod schemas for the profile, product, routine,
  violations and the four tool contracts; INCI tagging with alias tables; safety rules
  R1–R8 with `checkRoutine`; `profileSkin`, `searchProducts`, and `buildRoutine` with
  violation repair and explanations; zod-validated tool wrappers.
- Catalogue snapshot of 210 Open Beauty Facts products (`data/catalogue.json`, ODbL) with
  synthetic prices, built by `pnpm catalogue:fetch`.
- 30 eval personas and eval Layer A, run in CI by `pnpm test` (30/30 clean), with
  hand-authored expectations checked against raw INCI.
- `build_routine` returns `status`: `ok`, `over_budget` (cheapest safe routine, R6 only) or
  `unavailable` (no routine when a safety rule can't be repaired). The profile's budget is
  the only budget. `profile_skin` reports unknown pregnancy status and unparsed allergies
  in `missing`.
- pnpm workspace (`packages/core`, `packages/mcp-server`, `apps/web`, `evals`), strict
  TypeScript, Biome, vitest and a GitHub Actions CI workflow.
- Project plan, handoff, design brief, agent instructions, ADR-0001 and ADR-0002.
- MIT license.

### Changed
- TypeScript imports use `.ts` specifiers (`rewriteRelativeImportExtensions`), so scripts
  and packages run under plain Node.
- Settled decisions D1–D4: Vercel hosting at `demo.bilalstudio.com/<slug>`, recorded
  transcripts only, evals on free models or existing subscriptions.
