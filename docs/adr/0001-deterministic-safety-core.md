# ADR-0001: Safety is decided by deterministic code, not by the LLM

Date: 2026-12-01 · Status: accepted

## Context

An LLM can produce a plausible skincare routine, but it can't guarantee that it never pairs a
retinoid with an AHA, forgets sunscreen, ignores a stated allergy, or invents a product.
Prompting reduces these failures without eliminating them, and you can't test a prompt the way
you test a function.

## Decision

- All safety and correctness constraints (rules R1–R8 in `PLAN.md`) are pure TypeScript
  functions in `packages/core`.
- `build_routine` runs `check_routine` and repairs violations before returning, so the agent
  only ever receives routines that already pass.
- The LLM's job is the conversation: collecting the profile, choosing tools, explaining the
  result.
- The eval harness reuses the same `check_routine` to grade end-to-end agent answers.

## Consequences

- Safety behaviour is unit-tested and regression-tested in CI.
- New rules mean code changes and a review, not prompt edits.
- The LLM can still word an explanation badly or mention a product that isn't in the routine.
  The end-to-end evals check for exactly this, and the "What fails" section documents it.
