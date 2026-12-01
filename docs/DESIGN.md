# Design brief: web demo (M4)

## Purpose

A reviewer opens the link and understands the project in **30 seconds** without reading the
README. One page, no navigation.

## Page, top to bottom

1. **One-line headline + subhead.** What it is and why it's trustworthy ("LLM for the
   conversation, code for safety").
2. **The demo.** A chat panel next to the routine card it produces. Default content is a
   recorded real transcript (see PLAN D2). Visible tool-call chips (`profile_skin`,
   `build_routine`, …) with their latency in ms.
3. **Routine card.** AM and PM steps, an alternate-night schedule, total cost (labelled
   synthetic), and "why not" notes, e.g. "Skipped retinol: sensitive + new to actives".
4. **Architecture strip.** Client → agent → MCP server → core rules, as a simple diagram.
5. **Eval results.** Pass/fail per rule across 30 personas, plus a p50/p95 latency table.
   Generated from `evals/results/`, never typed by hand.
6. **"What fails".** 2–3 real failures and what was changed.
7. **Footer.** GitHub link, how to connect the MCP server in Claude/ChatGPT, disclaimer,
   data attribution (ODbL).

## Look

- Neutral and product-like by default: light and dark themes, one accent colour, a clean
  sans for UI, a mono for tool names and numbers.
- **All brand-able values are tokens** (accent colour, logo, product name, copy strings) in
  one theme/config file. Audience variants (M5) change only that file.
- Must work at 390 px phone width with no horizontal scroll.
- Motion is minimal: chips appear in sequence as the transcript replays. Respect
  `prefers-reduced-motion`.

## Process

1. GPT-6.2 Sol produced two layout directions from this brief and picked one: "Side-by-side
   review" (a compact replay next to the routine it produced, then ruled sections). Its pick
   was used, with a written spec covering tokens, copy, states, replay timing and a 390 px
   checklist.
2. Claude built it in `apps/web`. Every brandable value lives in `apps/web/src/theme.ts`.
3. Screenshots at 1280 px and 390 px, light and dark, are in `docs/screenshots/m6/` (the
   redesign: intro overlay, chat sidebar with inline tool chips, routine hero, Checks tab).
