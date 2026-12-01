import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EvalResults } from "../src/components/EvalResults.tsx";
import { loadEvals, parseReport } from "../src/lib/evals.ts";
import { readCatalogue, repoRoot } from "../src/lib/repo.ts";
import { buildDemoView, joinSequence } from "../src/lib/transcript.ts";
import { theme } from "../src/theme.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.join(here, "fixtures");

describe("eval loader", () => {
  it("parses the M3 runner's report shape", () => {
    const load = loadEvals(path.join(fixtures, "evals"));
    expect(load.status).toBe("ok");
    if (load.status !== "ok") return;
    expect(load.partial).toBe(false);
    const [report] = load.reports;
    expect(report).toMatchObject({ model: "claude-sonnet-5-5", date: "2026-12-01" });
    expect(report?.clean).toBe(2);
    expect(report?.total).toBe(3);
    expect(report?.rules.find((r) => r.id === "R4")).toEqual({ id: "R4", passed: 2, eligible: 3 });
    expect(report?.rules.find((r) => r.id === "R1")).toEqual({ id: "R1", passed: 3, eligible: 3 });
    expect(report?.fullAnswer).toEqual({ p50: 17281, p95: 31830 });
    expect(report?.tools.check_routine).toEqual({ p50: 13, p95: 36 });
  });

  it("keeps missing metrics unknown instead of inferring them", () => {
    const report = parseReport("2026-11-30-some-model.json", {
      summary: { personas: 4, clean: 4 },
    });
    expect(report).toMatchObject({ model: "some-model", date: "2026-11-30" });
    expect(report?.rules.every((r) => r.passed === null && r.eligible === null)).toBe(true);
    expect(report?.fullAnswer).toEqual({ p50: null, p95: null });
  });

  it("reports empty, error and invalid inputs separately", () => {
    expect(loadEvals(path.join(fixtures, "does-not-exist"))).toEqual({ status: "empty" });
    expect(loadEvals(path.join(fixtures, "evals-bad"))).toEqual({ status: "error" });
    expect(parseReport("x.json", { summary: { personas: 2, clean: 5 } })).toBeNull();
    expect(parseReport("x.json", { summary: { personas: -1, clean: 0 } })).toBeNull();
  });

  it("keeps rule counts unknown when a persona record lacks grading evidence or a valid routine", () => {
    const validRoutine = {
      am: [{ step: "spf", productId: "obf-0810035921382", schedule: "daily" }],
      pm: [{ step: "cleanser", productId: "obf-0772618061000", schedule: "daily" }],
    };

    // Missing both violation arrays must never produce passes.
    const missingArrays = parseReport("2026-12-01-incomplete.json", {
      summary: { personas: 1, clean: 1 },
      personas: [{ error: null, finalRoutine: validRoutine }],
    });
    expect(missingArrays).not.toBeNull();
    expect(missingArrays?.rules.every((r) => r.passed === null && r.eligible === null)).toBe(true);

    // Missing one violation array must also keep counts unknown.
    const missingBudget = parseReport("2026-12-01-missing-budget.json", {
      summary: { personas: 1, clean: 1 },
      personas: [{ error: null, finalRoutine: validRoutine, safetyViolations: [] }],
    });
    expect(missingBudget?.rules.every((r) => r.passed === null && r.eligible === null)).toBe(true);

    // Unvalidated routine shape must not produce passes even with empty violation arrays.
    const invalidRoutine = parseReport("2026-12-01-bad-routine.json", {
      summary: { personas: 1, clean: 1 },
      personas: [
        {
          error: null,
          finalRoutine: { broken: true },
          safetyViolations: [],
          budgetViolations: [],
        },
      ],
    });
    expect(invalidRoutine?.rules.every((r) => r.passed === null && r.eligible === null)).toBe(true);

    // One incomplete record among complete records makes derived counts unknown.
    const mixed = parseReport("2026-12-01-mixed.json", {
      summary: { personas: 2, clean: 2 },
      personas: [
        { error: null, finalRoutine: validRoutine, safetyViolations: [], budgetViolations: [] },
        { error: null, finalRoutine: validRoutine },
      ],
    });
    expect(mixed?.rules.every((r) => r.passed === null && r.eligible === null)).toBe(true);

    // Rendered table shows "—" and the short note when rule counts are unknown.
    if (missingArrays) {
      const html = renderToStaticMarkup(
        createElement(EvalResults, { reports: [missingArrays], partial: false }),
      );
      expect(html).toContain(theme.copy.evals.missing);
      expect(html).toContain(theme.copy.evals.rulesUnknownNote);
    }
  });

  it("clamps explicit rule counts to the report's persona total", () => {
    const report = parseReport("2026-12-01-explicit.json", {
      summary: {
        personas: 10,
        clean: 9,
        rules: {
          R1: { passed: 15, eligible: 15 },
          R2: { passed: 8, eligible: 12 },
          R3: { passed: 14 },
          R4: { passed: 9, eligible: 5 },
          R5: { passed: 7, eligible: 8 },
        },
      },
    });
    expect(report).not.toBeNull();
    expect(report?.rules.find((r) => r.id === "R1")).toEqual({
      id: "R1",
      passed: 10,
      eligible: 10,
    });
    expect(report?.rules.find((r) => r.id === "R2")).toEqual({ id: "R2", passed: 8, eligible: 10 });
    expect(report?.rules.find((r) => r.id === "R3")).toEqual({
      id: "R3",
      passed: 10,
      eligible: null,
    });
    expect(report?.rules.find((r) => r.id === "R4")).toEqual({
      id: "R4",
      passed: null,
      eligible: null,
    });
    expect(report?.rules.find((r) => r.id === "R5")).toEqual({ id: "R5", passed: 7, eligible: 8 });
  });

  it("loads the real eval reports with Claude 25/30, Codex 30/30 and R1–R8 30/30", () => {
    const load = loadEvals();
    expect(load.status).toBe("ok");
    if (load.status !== "ok") return;
    expect(load.partial).toBe(false);
    const claude = load.reports.find((r) => r.model.includes("claude"));
    const codex = load.reports.find((r) => r.model.includes("gpt"));
    expect(claude).toMatchObject({ clean: 25, total: 30 });
    expect(codex).toMatchObject({ clean: 30, total: 30 });
    for (const report of [claude, codex]) {
      expect(report?.rules).toHaveLength(8);
      expect(report?.rules.every((r) => r.passed === 30 && r.eligible === 30)).toBe(true);
    }
    if (claude) {
      const html = renderToStaticMarkup(
        createElement(EvalResults, { reports: [claude], partial: false }),
      );
      expect(html).not.toContain(theme.copy.evals.rulesUnknownNote);
    }
  });
});

describe("transcript loader", () => {
  const raw = JSON.parse(
    readFileSync(path.join(repoRoot(), "docs/transcripts/2026-12-01-claude-stdio.json"), "utf8"),
  ) as unknown;

  it("builds the final checked routine from the recorded run", () => {
    const view = buildDemoView(raw, readCatalogue());
    expect(view.status).toBe("ok");
    if (view.status !== "ok") return;
    expect(view.chips).toHaveLength(8);
    expect(view.chips.every((c) => c.timingMs === null && !c.error)).toBe(true);
    expect(view.midMessage).toMatch(/^Your first routine passed/);
    const routine = view.routine;
    expect(routine.status).toBe("passed");
    if (routine.status !== "passed") return;
    expect(routine.totalEur).toBe(46.46);
    expect(routine.budgetEur).toBe(60);
    expect(routine.pm.map((s) => s.label)).toEqual([
      "CeraVe Cleanser",
      "The Derma Co. 1% Salicylic Acid",
      "Decubal Face Vital cream",
    ]);
    expect(routine.nights).toEqual({
      a: "Cleanser, BHA, moisturiser",
      b: "Cleanser and moisturiser",
    });
  });

  it("does not send search results or tool IDs to the page", () => {
    const json = JSON.stringify(buildDemoView(raw, readCatalogue()));
    expect(json).not.toContain("toolu_");
    expect(json).not.toContain('"inci"');
  });

  it("flags empty and malformed recordings", () => {
    expect(buildDemoView(null, readCatalogue())).toEqual({ status: "empty" });
    expect(buildDemoView({ steps: 3 }, readCatalogue())).toEqual({ status: "invalid" });
  });

  it("joins night sequences readably", () => {
    expect(joinSequence(["cleanser", "moisturiser"])).toBe("Cleanser and moisturiser");
    expect(joinSequence([])).toBe("");
  });
});
