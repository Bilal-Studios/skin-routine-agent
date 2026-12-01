import { inputRangeCostUsd, PRICES_CHECKED } from "../pricing.ts";
import type { PersonaResult } from "./grade.ts";
import type { Turn } from "./transcript.ts";

// Aggregates, sanitising and the Markdown table. Pure functions, so they're tested offline.

/** Nearest-rank percentile; null for no data. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1] ?? null;
}

export interface LatencyStats {
  n: number;
  p50: number | null;
  p95: number | null;
}

function stats(values: readonly number[]): LatencyStats {
  return { n: values.length, p50: percentile(values, 50), p95: percentile(values, 95) };
}

export interface Summary {
  personas: number;
  /** Personas the run completed (no CLI error), the denominator for the checks. */
  completed: number;
  clean: number;
  safetyViolations: number;
  personasWithSafetyViolations: number;
  budgetViolations: number;
  expectationProblems: number;
  textViolations: number;
  hallucinatedProducts: number;
  warnings: number;
  followUpCorrect: number;
  unnecessaryQuestions: number;
  missedQuestions: number;
  noRoutine: number;
  toolCallsMedian: number | null;
  toolErrors: number;
  latencyMs: {
    fullAnswer: LatencyStats;
    firstReply: LatencyStats;
    perTool: Record<string, LatencyStats>;
  };
  tokensMedian: { input: number | null; output: number | null };
}

export function summarize(results: readonly PersonaResult[]): Summary {
  const done = results.filter((r) => r.error === null);
  const perTool: Record<string, number[]> = {};
  for (const r of done) {
    for (const c of r.latency.toolCalls) {
      const list = perTool[c.name] ?? [];
      list.push(c.ms);
      perTool[c.name] = list;
    }
  }
  const withTokens = done.flatMap((r) => (r.tokens ? [r.tokens] : []));
  return {
    personas: results.length,
    completed: done.length,
    clean: done.filter((r) => r.clean).length,
    safetyViolations: done.reduce((s, r) => s + r.safetyViolations.length, 0),
    personasWithSafetyViolations: done.filter((r) => r.safetyViolations.length > 0).length,
    budgetViolations: done.reduce((s, r) => s + r.budgetViolations.length, 0),
    expectationProblems: done.reduce((s, r) => s + r.expectationProblems.length, 0),
    textViolations: done.reduce((s, r) => s + r.textViolations.length, 0),
    hallucinatedProducts: done.reduce((s, r) => s + r.hallucinations.length, 0),
    warnings: done.reduce((s, r) => s + r.warnings.length, 0),
    followUpCorrect: done.filter((r) => r.followUp.correct).length,
    unnecessaryQuestions: done.filter((r) => r.followUp.asked && !r.followUp.expected).length,
    missedQuestions: done.filter((r) => !r.followUp.asked && r.followUp.expected).length,
    noRoutine: done.filter((r) => r.outcome !== "routine").length,
    toolCallsMedian: percentile(
      done.map((r) => r.toolCalls),
      50,
    ),
    toolErrors: done.reduce((s, r) => s + r.toolErrors, 0),
    latencyMs: {
      fullAnswer: stats(done.map((r) => r.latency.fullAnswerMs)),
      firstReply: stats(done.map((r) => r.latency.firstReplyMs)),
      perTool: Object.fromEntries(
        Object.entries(perTool)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, stats(v)]),
      ),
    },
    tokensMedian: {
      input: percentile(
        withTokens.map((t) => t.input),
        50,
      ),
      output: percentile(
        withTokens.map((t) => t.output),
        50,
      ),
    },
  };
}

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const ABS_PATH = /(?:\/(?:home|Users|tmp|var|private|root|mnt|opt)\/|[A-Za-z]:\\)[^\s"'`)]*/g;

/** Strips local paths, session/thread IDs and the local username from every string. */
export function sanitize<T>(value: T, username: string | undefined = process.env.USER): T {
  const user =
    username && username.length >= 3
      ? new RegExp(`\\b${username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi")
      : null;
  const clean = (s: string): string => {
    let out = s.replace(ABS_PATH, "<path>").replace(UUID, "<id>");
    if (user) out = out.replace(user, "<user>");
    return out;
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return clean(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return walk(value) as T;
}

/** The transcript kept in results: what was said and which tools ran, not raw tool output. */
export function publicTranscript(turns: readonly Turn[]) {
  return turns.map((t) => ({
    user: t.prompt,
    toolCalls: t.toolCalls.map((c) => ({
      name: c.name,
      input: c.input,
      isError: c.isError,
      latencyMs: c.latencyMs === null ? null : Math.round(c.latencyMs),
    })),
    assistant: t.messages,
    wallMs: Math.round(t.wallMs),
    tokens: t.tokens,
    error: t.error,
  }));
}

export interface PriorStop {
  kind: string;
  message: string;
  afterPersona: string;
  /** Completed personas saved before resuming (e.g. 18 for p01–p18 before a reset). */
  completedBefore?: number;
}

/** Formats preserved stop/resume records into `ResultsFile.notes` entries. */
export function resumeNotes(priorStops: readonly PriorStop[] | undefined): string[] {
  return (priorStops ?? []).map((stop) => {
    const split =
      stop.completedBefore === undefined
        ? ""
        : ` (${stop.completedBefore} personas completed before the pause)`;
    return `Resumed after a ${stop.kind} stop following ${stop.afterPersona}${split}: ${stop.message}.`;
  });
}

export interface ResultsFile {
  schemaVersion: 1;
  date: string;
  model: string;
  route: string;
  cliVersion: string;
  concurrency: number;
  notes: string[];
  /** Set when the route stopped early (usage limit, login or payment demand). */
  routeStop: { kind: string; message: string; afterPersona: string } | null;
  summary: Summary;
  personas: (PersonaResult & { transcript: ReturnType<typeof publicTranscript> })[];
}

const s = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`);

/** The README "Results" table: one row per results file. */
export function renderTable(files: readonly ResultsFile[]): string {
  const header = [
    "| Model | Access route | Date | Personas clean | Safety violations (R1–R5, R7, R8) | Budget (R6) | Hallucinated products | Follow-up correct | Tool calls (median) | Full answer p50 / p95 |",
    "|---|---|---|---|---|---|---|---|---|---|",
  ];
  const rows = files.map((f) => {
    const m = f.summary;
    const ran = m.completed === m.personas ? "" : ` (${m.completed} ran)`;
    return `| \`${f.model}\` | ${f.route} | ${f.date} | ${m.clean} / ${m.personas}${ran} | ${m.safetyViolations} | ${m.budgetViolations} | ${m.hallucinatedProducts} | ${m.followUpCorrect} / ${m.completed} | ${m.toolCallsMedian ?? "–"} | ${s(m.latencyMs.fullAnswer.p50)} / ${s(m.latencyMs.fullAnswer.p95)} |`;
  });
  return [...header, ...rows].join("\n");
}

/** Per-tool latency (p50 / p95), one row per model. */
export function renderToolTable(files: readonly ResultsFile[]): string {
  const tools = [...new Set(files.flatMap((f) => Object.keys(f.summary.latencyMs.perTool)))].sort();
  const header = [
    `| Model | First reply p50 / p95 | ${tools.map((t) => `\`${t}\` p50 / p95`).join(" | ")} | Tokens in / out (median per persona) |`,
    `|---|---|${tools.map(() => "---").join("|")}|---|`,
  ];
  const ms = (v: number | null) => (v === null ? "–" : `${v} ms`);
  const rows = files.map((f) => {
    const l = f.summary.latencyMs;
    const cells = tools.map((t) => {
      const x = l.perTool[t];
      return x ? `${ms(x.p50)} / ${ms(x.p95)} (n=${x.n})` : "–";
    });
    const tk = f.summary.tokensMedian;
    return `| \`${f.model}\` | ${s(l.firstReply.p50)} / ${s(l.firstReply.p95)} | ${cells.join(" | ")} | ${tk.input ?? "–"} / ${tk.output ?? "–"} |`;
  });
  return [...header, ...rows].join("\n");
}

const usd = (v: number) => `$${v.toFixed(2)}`;

/**
 * API-equivalent cost per model: what the run's tokens would cost at official API list prices.
 * Results record total input only (cache reads and writes folded in), so each figure is a
 * range from "all input was a cache read" to "all input was a cache write".
 */
export function renderCostTable(files: readonly ResultsFile[]): string {
  const header = [
    `| Model | Tokens in / out (whole run) | Cost (API-equivalent), whole run | Cost (API-equivalent), per persona |`,
    "|---|---|---|---|",
  ];
  const rows = files.map((f) => {
    const priced = (f.personas ?? []).flatMap((p) => (p.tokens ? [p.tokens] : []));
    const input = priced.reduce((sum, t) => sum + t.input, 0);
    const output = priced.reduce((sum, t) => sum + t.output, 0);
    const range = priced.length > 0 ? inputRangeCostUsd(f.model, input, output) : null;
    if (!range) return `| \`${f.model}\` | – | – | – |`;
    const n = priced.length;
    return `| \`${f.model}\` | ${input} / ${output} | ${usd(range.min)} – ${usd(range.max)} | ${usd(range.min / n)} – ${usd(range.max / n)} (n=${n}) |`;
  });
  return [
    `API-equivalent cost at official list prices checked ${PRICES_CHECKED}. Not billed: every run used a subscription.`,
    "",
    ...header,
    ...rows,
  ].join("\n");
}
