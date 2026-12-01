# Backlog

Ideas that are out of scope for the current milestone. Move one into `PLAN.md` only by
decision.

- WhatsApp Business API channel (needs a Meta business account and a phone number).
- Multi-language answers (RO, DE, FR) with the same engine.
- Ingredient explainer tool (`explain_ingredient`).
- Routine progression over weeks (introducing actives gradually).
- Rule for two products with the same strong active in one session (e.g. two retinoids on
  night A). Not covered by R1–R8, so `check_routine` doesn't flag it.
- Concentration-aware R3: parse stated percentages so rinse-off and low-strength BHA can be
  told apart from high-strength leave-on products.
- Budget repair that prefers keeping products the user asked for and swaps builder picks
  first.
- Benzoyl peroxide products in the catalogue (Open Beauty Facts has none that pass the
  filters; see `data/README.md`).
- Skin-type fit for base products: tag moisturisers and cleansers by texture or intended skin
  type so the builder stops picking a rich dry-skin cream for oily skin (seen in 11 of 13
  oily/combination routines in the first Layer B run).
- `search_products` `limit`: Codex repeatedly asks for 100 or 1000 and gets a schema error
  (max 50). Consider clamping instead of rejecting, or stating the maximum in the description.
- Layer B: LLM-as-judge for tone and clarity (`--judge`, via a subscription CLI, never for
  safety), and a stricter hallucination check that doesn't accept a known brand alone.
- Layer B on Gemini: needs a headless-capable free login for the Gemini CLI.
- M5 variants: regenerate the OG image per variant from the theme (rendered by the image model from a prompt built from theme tokens), and generate `apps/web/src/app/fonts.ts` from the theme's font choices (`next/font` needs literal options).
