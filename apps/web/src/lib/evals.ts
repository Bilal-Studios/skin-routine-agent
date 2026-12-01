import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Violation as CoreViolation, RoutineSteps, RULE_IDS } from "@skin-routine-agent/core";
import { z } from "zod";
import type { EvalLoad, EvalReport, Pair, RuleRow } from "./evals-view.ts";
import { repoRoot } from "./repo.ts";

export type { EvalLoad, EvalReport, Pair, RuleRow };

const Count = z.number().int().nonnegative();
const Ms = z.number().nonnegative().finite();

const Stat = z.object({
  p50: Ms.nullable().optional(),
  p95: Ms.nullable().optional(),
});

const RuleCount = z.object({ passed: Count, eligible: Count.optional() });

const Violations = z.array(CoreViolation);

/** The M3 runner's report (`evals/results/*.json`). Only the fields the page reads. */
const Report = z
  .object({
    date: z.iso.date().optional(),
    model: z.string().min(1).optional(),
    summary: z.object({
      personas: Count,
      clean: Count,
      /** Explicit per-rule counts, if a future runner reports them. */
      rules: z.record(z.string(), RuleCount).optional(),
      latencyMs: z
        .object({
          fullAnswer: Stat.optional(),
          perTool: z.record(z.string(), Stat).optional(),
        })
        .optional(),
    }),
    personas: z
      .array(
        z.object({
          error: z.string().nullable().optional(),
          outcome: z.string().optional(),
          finalRoutine: z.unknown().optional(),
          safetyViolations: z.unknown().optional(),
          budgetViolations: z.unknown().optional(),
        }),
      )
      .optional(),
  })
  .refine((r) => r.summary.clean <= r.summary.personas, "clean exceeds personas");

const FILE_NAME = /^(\d{4}-\d{2}-\d{2})-(.+)\.json$/;

function pair(stat: z.infer<typeof Stat> | undefined): Pair {
  return { p50: stat?.p50 ?? null, p95: stat?.p95 ?? null };
}

interface GradedPersona {
  safetyViolations: z.infer<typeof Violations>;
  budgetViolations: z.infer<typeof Violations>;
}

/**
 * Validate persona records before deriving per-rule counts.
 * Returns null if persona records are absent, incomplete, or lack a validated routine
 * and recorded violation arrays — missing evidence stays unknown instead of passing.
 */
function gradedPersonas(report: z.infer<typeof Report>): GradedPersona[] | null {
  const records = report.personas;
  if (!records || records.length !== report.summary.personas) return null;

  const graded: GradedPersona[] = [];
  for (const p of records) {
    if ((p.error ?? null) !== null) continue;
    if (p.finalRoutine === undefined) return null;
    if (p.finalRoutine === null) {
      if (p.outcome === "routine") return null;
      continue;
    }
    if (!RoutineSteps.safeParse(p.finalRoutine).success) return null;
    const safety = Violations.safeParse(p.safetyViolations);
    const budget = Violations.safeParse(p.budgetViolations);
    if (!safety.success || !budget.success) return null;
    graded.push({ safetyViolations: safety.data, budgetViolations: budget.data });
  }
  return graded;
}

/**
 * Per-rule counts. Explicit counts win and are clamped to the report's persona total.
 * Otherwise counts are derived only when every non-error routine persona has a validated
 * `finalRoutine` and both recorded violation arrays (`safetyViolations`, `budgetViolations`);
 * missing evidence leaves the counts unknown.
 */
function ruleRows(report: z.infer<typeof Report>): RuleRow[] {
  const explicit = report.summary.rules;
  const total = report.summary.personas;
  const graded = gradedPersonas(report);

  return RULE_IDS.map((id) => {
    const given = explicit?.[id];
    if (given) {
      if (given.eligible !== undefined && given.passed > given.eligible) {
        return { id, passed: null, eligible: null };
      }
      const eligible = given.eligible !== undefined ? Math.min(given.eligible, total) : null;
      const passed = Math.min(given.passed, eligible ?? total);
      return { id, passed, eligible };
    }
    if (!graded) return { id, passed: null, eligible: null };
    const failed = graded.filter((p) =>
      [...p.safetyViolations, ...p.budgetViolations].some(
        (v) => v.ruleId === id && v.severity === "error",
      ),
    ).length;
    return { id, passed: graded.length - failed, eligible: graded.length };
  });
}

/** Validate one report and adapt it to the page's view model. Null if unusable. */
export function parseReport(file: string, json: unknown): EvalReport | null {
  const parsed = Report.safeParse(json);
  if (!parsed.success) return null;
  const r = parsed.data;
  const fromName = FILE_NAME.exec(file);
  const date = r.date ?? fromName?.[1];
  const model = r.model ?? fromName?.[2];
  if (!date || !model) return null;
  const perTool = r.summary.latencyMs?.perTool ?? {};
  return {
    file,
    model,
    date,
    clean: r.summary.clean,
    total: r.summary.personas,
    rules: ruleRows(r),
    fullAnswer: pair(r.summary.latencyMs?.fullAnswer),
    tools: {
      profile_skin: pair(perTool.profile_skin),
      search_products: pair(perTool.search_products),
      build_routine: pair(perTool.build_routine),
      check_routine: pair(perTool.check_routine),
    },
  };
}

/** Newest date first, then model name, then file name. */
export function sortReports(reports: EvalReport[]): EvalReport[] {
  return [...reports].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.model.localeCompare(b.model) ||
      a.file.localeCompare(b.file),
  );
}

/** Read every `evals/results/*.json` at build time. */
export function loadEvals(dir: string = path.join(repoRoot(), "evals/results")): EvalLoad {
  let files: string[];
  try {
    files = readdirSync(/*turbopackIgnore: true*/ dir)
      .filter((f) => f.endsWith(".json"))
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { status: "empty" };
    return { status: "error" };
  }
  if (files.length === 0) return { status: "empty" };
  const reports: EvalReport[] = [];
  for (const file of files) {
    try {
      const report = parseReport(
        file,
        JSON.parse(readFileSync(/*turbopackIgnore: true*/ path.join(dir, file), "utf8")),
      );
      if (report) reports.push(report);
    } catch {
      // Unreadable or malformed file: counted below as a partial failure.
    }
  }
  if (reports.length === 0) return { status: "error" };
  return { status: "ok", reports: sortReports(reports), partial: reports.length < files.length };
}
