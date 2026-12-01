# Video script: skin-routine-agent (2-minute reviewer walkthrough)

- **Target length:** 2:00 (~290 words at ~145 wpm)
- **Audience:** Technical reviewer or engineering hiring manager
- **Tone:** Plain English, matter-of-fact, no hype
- **Live demo URL:** `https://demo.bilalstudio.com/skin-routine-agent`
- **Hosted MCP endpoint:** `https://demo.bilalstudio.com/skin-routine-agent/mcp`

## Script

| Time | On-screen | Voiceover |
|---|---|---|
| 0:00 – 0:15 | Open `https://demo.bilalstudio.com/skin-routine-agent` at 1280×800. Hold on the hero headline: *"Skincare routines checked by code."* | Putting a chat assistant on top of a product catalogue is easy. Trusting what it recommends is the hard part. `skin-routine-agent` is a public MCP server and web demo built around one split: the LLM handles the conversation, and deterministic TypeScript code handles safety. |
| 0:15 – 0:30 | Scroll down briefly to the **How it works** architecture strip (`Client → Agent → MCP server → Core rules`). Highlight `packages/core` and the four tools. | The model asks follow-up questions, calls four read-only MCP tools—`profile_skin`, `search_products`, `build_routine`, and `check_routine`—and explains the result. It never decides on its own whether a routine is safe, within budget, or even made of real products. |
| 0:30 – 0:55 | Scroll back up to **Recorded demo** and click **Replay**. Let all 8 tool-call chips step through as the **Checked routine** card populates on the right (`€46.46 of €60`, AM/PM steps, Night A / Night B, and *Why not*). | Here is a recorded Claude Code run for someone with combination, fragrance-sensitive skin and a 60-euro budget. You can watch each tool call step through. The first routine passed safety checks, but Claude spotted a garbled ingredient list on the initial BHA pick, searched for alternatives, and ran `check_routine` again. The final routine is 46.46 euros—prices are synthetic—with one BHA on alternate nights and clear "why not" notes. |
| 0:55 – 1:15 | Scroll to **Eval results → Safety rules** table showing `R1`–`R8`. | Every routine is checked against eight deterministic rules in `packages/core`: `R1` stops retinoid and acid or benzoyl peroxide conflicts, `R2` requires SPF 30+ in the morning, `R3` blocks retinoids and high-strength salicylic acid during pregnancy or breastfeeding, `R4` filters allergens including INCI aliases like parfum and essential oils, `R5` limits sensitive or new users to one alternate-night active, `R6` enforces budget, `R7` rejects invented product IDs, and `R8` blocks duplicate steps. |
| 1:15 – 1:35 | Stay on **Eval results**. Switch the run selector between `claude-sonnet-5-5` and `gpt-6.2-sol`, showing clean counts and the latency table. | Layer A tests the deterministic builder in CI across 30 personas: 30/30 clean. Layer B runs real agents end to end through MCP on the same 30 personas. On 2026-12-01, `gpt-6.2-sol` finished 30/30 clean with 0 safety or budget violations and 25.4 s / 52.1 s full-answer p50/p95. `claude-sonnet-5-5` finished 25/30 clean—also 0 safety or budget violations, 17.3 s / 31.8 s p50/p95—with 5 shorthand product names flagged by the stricter mention checker. Those timings are subscription CLI runs, not API latency. |
| 1:35 – 1:50 | Scroll to **What fails** and briefly show the README *What fails* section. | We also document what breaks: the builder picks a rich dry-skin Decubal cream for oily skin in 11 of 13 Claude routines because Open Beauty Facts lacks skin-type texture tags; Codex hit 30 schema errors asking for `limit: 100` or `1000` against a max of 50; and Gemini didn't run because its CLI blocks headless OAuth login. |
| 1:50 – 2:00 | Scroll to **Connect the MCP server** at the bottom of the page. Highlight the stdio command and the hosted `/mcp` URL. | To try it yourself, connect locally over stdio in Claude Code or Claude Desktop with Node 24+, or point a Streamable HTTP client at `demo.bilalstudio.com/skin-routine-agent/mcp`—verified in Claude Code over Streamable HTTP, with ChatGPT awaiting a live check. Code and eval data are on GitHub. |

## Shot list

| # | Shot | Capture source | Notes |
|---|---|---|---|
| 1 | Hero & page overview | `demo.bilalstudio.com/skin-routine-agent` (1280×800, light theme) | Static hold 3 s so headline and subhead are readable. |
| 2 | Architecture strip | Same tab, scrolled to `#arch-title` | Pan slowly across the four boxes: Client → Agent → MCP server → Core rules. |
| 3 | Transcript replay | Same tab, scrolled to `#demo-title` | Click **Replay**, capture full chip sequence through completion (`~4 s`). Keep routine card visible on the right. |
| 4 | Routine card detail | Same tab, scrolled slightly to frame `#routine-title` | Show €46.46 synthetic total, AM/PM steps, Night A / Night B, and *Why not* notes. |
| 5 | Safety rules R1–R8 | Same tab, scrolled to `#evals-title` | Keep `Safety rules` table centered; highlight 30/30 across R1–R8. |
| 6 | Eval run toggle & latency | Same tab, `#eval-run` dropdown | Toggle `claude-sonnet-5-5` (25/30) and `gpt-6.2-sol` (30/30) and show p50/p95 latency table. |
| 7 | What fails | Same tab (`#failures-title`) + brief cut to `README.md` *What fails* | Keep text crisp at 110–125% zoom if recording the README in a browser. |
| 8 | Connect footer | Same tab, scrolled to `#connect-title` | Frame both the Claude stdio command and the hosted `/skin-routine-agent/mcp` endpoint; show ODbL attribution and non-medical disclaimer. |
