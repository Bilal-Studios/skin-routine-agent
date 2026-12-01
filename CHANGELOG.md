# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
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
