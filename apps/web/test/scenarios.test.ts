import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../src/lib/markdown.tsx";
import { readCatalogue, repoRoot } from "../src/lib/repo.ts";
import {
  buildRichRoutineView,
  buildScenarios,
  formatJsonPreview,
  loadDemoBundle,
} from "../src/lib/scenarios.ts";
import { theme } from "../src/theme.ts";

describe("scenario selector and routine view model", () => {
  it("picks 4 distinct personas by rule from the real eval results", () => {
    const bundle = loadDemoBundle();
    expect(bundle.scenarios).toHaveLength(4);

    const personaIds = bundle.scenarios.map((s) => s.personaId);
    expect(new Set(personaIds).size).toBe(4);
    expect(personaIds).toEqual(["p01", "p07", "p15", "p28"]);

    expect(bundle.scenarios.map((s) => s.label)).toEqual([
      "Oily, breakouts",
      "Pregnant",
      "Sensitive, new to actives",
      "Stack everything",
    ]);

    // First scenario has a 2-turn follow-up conversation and real per-call latency.
    const oily = bundle.scenarios[0];
    expect(oily?.turns).toHaveLength(2);
    expect(oily?.toolCalls.length).toBeGreaterThanOrEqual(4);
    expect(oily?.toolCalls.every((tc) => typeof tc.latencyMs === "number")).toBe(true);
    expect(oily?.fullAnswerMs).toBeGreaterThan(0);

    // Sensitive + new to actives has R5 choice explanations.
    const sensitive = bundle.scenarios[2];
    expect(sensitive?.routine.status).toBe("passed");
    if (sensitive?.routine.status === "passed") {
      expect(sensitive.routine.choices.some((c) => c.ruleId === "R5")).toBe(true);
      expect(sensitive.routine.hasAlternatingNights).toBe(true);
    }

    // Pregnant has R3 choice explanations.
    const pregnant = bundle.scenarios[1];
    expect(pregnant?.routine.status).toBe("passed");
    if (pregnant?.routine.status === "passed") {
      expect(pregnant.routine.choices.some((c) => c.ruleId === "R3")).toBe(true);
    }

    // No raw INCI lists or raw tool IDs leak into the bundle.
    const serialized = JSON.stringify(bundle);
    expect(serialized).not.toContain('"inci"');
    expect(serialized).not.toContain("toolu_");
  });

  it("falls back to the original stdio transcript when eval rules find nothing", () => {
    const fallbackRaw = JSON.parse(
      readFileSync(path.join(repoRoot(), theme.recording.transcriptPath), "utf8"),
    ) as unknown;
    const scenarios = buildScenarios(
      { invalid: true },
      { invalid: true },
      readCatalogue(),
      fallbackRaw,
    );
    expect(scenarios).toHaveLength(1);
    expect(scenarios[0]?.id).toBe("fallback");
    expect(scenarios[0]?.routine.status).toBe("passed");
  });

  it("maps a finalRoutine to step cards with how-to copy, active tips and 7-day schedule", () => {
    const catalogue = readCatalogue();
    const view = buildRichRoutineView(
      {
        am: [
          { step: "cleanser", productId: "obf-0772618061000", schedule: "daily" },
          { step: "serum", productId: "obf-8859228800679", schedule: "daily" },
          { step: "moisturiser", productId: "obf-7350087738338", schedule: "daily" },
          { step: "spf", productId: "obf-0810035921382", schedule: "daily" },
        ],
        pm: [
          { step: "cleanser", productId: "obf-0772618061000", schedule: "daily" },
          { step: "serum", productId: "obf-8858229093523", schedule: "night_a" },
          { step: "exfoliant", productId: "obf-8859214800287", schedule: "night_b" },
          { step: "moisturiser", productId: "obf-7350087738338", schedule: "daily" },
        ],
      },
      { budgetEur: 120 },
      catalogue,
      "passed",
      [],
      [
        {
          kind: "why_not",
          ruleId: "R1",
          message: "Separated retinoid and acids onto alternate nights.",
        },
      ],
    );

    expect(view.status).toBe("passed");
    if (view.status !== "passed") return;

    expect(view.am[0]?.howToUse).toBe(theme.copy.routine.howToUse.cleanser);
    expect(view.am[3]?.howToUse).toBe(theme.copy.routine.howToUse.spf);
    expect(view.am[1]?.activeBadges).toContain("Vitamin C");
    expect(view.am[1]?.activeTips).toContain(theme.copy.routine.activeTips.vitamin_c);

    // Retinoid on Night A, AHA/BHA exfoliant on Night B (deduplicated tip!).
    const retinolStep = view.pm.find((s) => s.schedule === "night_a");
    expect(retinolStep?.scheduleLabel).toBe("Night A");
    expect(retinolStep?.activeTips).toContain(theme.copy.routine.activeTips.retinoid);

    const acidStep = view.pm.find((s) => s.schedule === "night_b");
    expect(acidStep?.scheduleLabel).toBe("Night B");
    expect(acidStep?.activeTips).toEqual([theme.copy.routine.activeTips.aha]);

    // 7-day grid: Mon(0)/Wed(2)/Fri(4)/Sun(6) = night_a, Tue(1)/Thu(3)/Sat(5) = night_b.
    expect(view.week).toHaveLength(7);
    expect(view.week.map((d) => d.night)).toEqual([
      "night_a",
      "night_b",
      "night_a",
      "night_b",
      "night_a",
      "night_b",
      "night_a",
    ]);
    expect(view.week[0]?.pmSteps.some((s) => s.step === "serum")).toBe(true);
    expect(view.week[0]?.pmSteps.some((s) => s.step === "exfoliant")).toBe(false);
    expect(view.week[1]?.pmSteps.some((s) => s.step === "exfoliant")).toBe(true);
    expect(view.week[1]?.pmSteps.some((s) => s.step === "serum")).toBe(false);

    // Why-not choice is flagged as muted with its ruleId.
    expect(view.choices[0]).toMatchObject({ ruleId: "R1", muted: true });
  });

  it("truncates pretty JSON previews to 40 lines", () => {
    const big = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, i]));
    const preview = formatJsonPreview(big, 40);
    expect(preview.truncated).toBe(true);
    expect(preview.text.split("\n")).toHaveLength(40);

    const small = formatJsonPreview({ ok: true }, 40);
    expect(small.truncated).toBe(false);
  });

  it("renders ordered lists, bold, tables and escapes raw HTML safely in Markdown", () => {
    const md = [
      "**Morning**",
      "1. **Cleanser:** Gentle wash",
      "2. <script>alert(1)</script> Safe text",
      "",
      "| Step | Night A |",
      "|---|---|",
      "| 1 | Cleanser |",
    ].join("\n");
    const html = renderToStaticMarkup(createElement(Markdown, { source: md }));
    expect(html).toContain("<ol");
    expect(html).toContain("<strong>Cleanser:</strong>");
    expect(html).toContain("<table");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
