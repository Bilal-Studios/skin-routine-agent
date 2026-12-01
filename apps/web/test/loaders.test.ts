import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadEvals, parseReport } from "../src/lib/evals.ts";
import { readCatalogue, repoRoot } from "../src/lib/repo.ts";
import { buildDemoView, joinSequence } from "../src/lib/transcript.ts";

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
