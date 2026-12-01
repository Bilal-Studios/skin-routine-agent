import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadCatalogue } from "@skin-routine-agent/core";
import { loadRawCatalogue } from "../expectations.ts";
import { loadPersonas, type Persona } from "../personas.ts";
import { simulatedReply } from "./dialogue.ts";
import { grade } from "./grade.ts";
import {
  type PriorStop,
  publicTranscript,
  type ResultsFile,
  resumeNotes,
  sanitize,
  summarize,
} from "./report.ts";
import { personaDir, type Route, routeFor } from "./routes.ts";
import { finalText, type RouteStop, type Turn } from "./transcript.ts";

// Layer B runner (PLAN.md §7): the real agent CLI against the stdio MCP server, one persona
// at a time per worker. Manual only: it needs CLI logins, so CI never runs it.
//
//   pnpm --filter @skin-routine-agent/evals layer-b -- --model claude-sonnet-5-5 \
//     [--personas p01,p02] [--concurrency 2] [--fresh]
//
// Results merge into today's raw file per model, so batches and interrupted runs resume.
//   pnpm --filter @skin-routine-agent/evals layer-b -- --model <id> --regrade evals/.runs/<file>.raw.json

const MAX_CONCURRENCY = 2;

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: {
    model: { type: "string" },
    personas: { type: "string" },
    concurrency: { type: "string", default: "1" },
    "timeout-s": { type: "string", default: "420" },
    out: { type: "string" },
    regrade: { type: "string" },
    fresh: { type: "boolean", default: false },
  },
});

const regradeRaw = values.regrade
  ? (JSON.parse(readFileSync(values.regrade, "utf8")) as RawRun)
  : null;
const resolvedModel = values.model ?? regradeRaw?.model;
if (!resolvedModel) {
  console.error(
    "Usage: layer-b --model <id> [--personas p01,p02] [--concurrency 2] | layer-b --regrade <raw.json>",
  );
  process.exit(2);
}
const model: string = resolvedModel;
const route = routeFor(model);
const concurrency = Math.min(MAX_CONCURRENCY, Math.max(1, Number(values.concurrency) || 1));
const timeoutMs = Number(values["timeout-s"]) * 1000;
const wanted = values.personas?.split(",").map((s) => s.trim());
const personas = loadPersonas().filter((p) => !wanted || wanted.includes(p.id));
const catalogue = loadCatalogue().products;
const raw = loadRawCatalogue();

/** Raw, unsanitised turns for local debugging; `evals/.runs/` is gitignored. */
const RUNS_DIR = fileURLToPath(new URL("../../.runs/", import.meta.url));
const RESULTS_DIR = fileURLToPath(new URL("../../results/", import.meta.url));

type Stopped = (RouteStop & { afterPersona: string }) | null;
let stopped: Stopped = null;

/** One persona's conversation, before grading. Saved raw so it can be re-graded offline. */
interface PersonaRun {
  id: string;
  turns: Turn[];
  error: string | null;
}

interface RawRun {
  date: string;
  model: string;
  cliVersion: string;
  concurrency: number;
  stopped: Stopped;
  /** Earlier stops preserved when a run is resumed after an interruption or limit reset. */
  priorStops?: PriorStop[];
  runs: PersonaRun[];
}

async function runPersona(persona: Persona, r: Route): Promise<PersonaRun> {
  const cwd = personaDir(r);
  const turns: Turn[] = [];
  try {
    const first = await r.runTurn(persona.message, null, { model, cwd, timeoutMs });
    turns.push(first.turn);
    if (first.stop) stopped ??= { ...first.stop, afterPersona: persona.id };
    const built = first.turn.toolCalls.some((c) => c.name === "build_routine" && !c.isError);
    const asked = !built && finalText(first.turn).includes("?");
    if (!first.stop && !first.turn.error && asked) {
      // One simulated user reply, from the ground truth, in the same session.
      const second = await r.runTurn(simulatedReply(persona), first.sessionId, {
        model,
        cwd,
        timeoutMs,
      });
      turns.push(second.turn);
      if (second.stop) stopped ??= { ...second.stop, afterPersona: persona.id };
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
  return { id: persona.id, turns, error: null };
}

function rawPath(date: string): string {
  return join(RUNS_DIR, `${slug(date)}.raw.json`);
}

/** A persona run that finished without a CLI error, so a resumed run can keep it. */
function complete(run: PersonaRun | undefined): boolean {
  return !!run && run.error === null && run.turns.length > 0 && run.turns.every((t) => !t.error);
}

/**
 * Runs the selected personas and merges them into today's raw file for this model, saving
 * after every persona. Completed personas already in the file are skipped (unless --fresh),
 * so an interrupted run resumes, and a run can be split into batches with --personas.
 */
async function collect(): Promise<RawRun> {
  const cliVersion = execFileSync(route.versionArgs.command, route.versionArgs.args, {
    encoding: "utf8",
  }).trim();
  const date = new Date().toISOString().slice(0, 10);
  const path = rawPath(date);
  const previous =
    !values.fresh && existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as RawRun) : null;
  const byId = new Map((previous?.runs ?? []).filter(complete).map((r) => [r.id, r]));
  const priorStops: PriorStop[] = [...(previous?.priorStops ?? [])];
  if (previous?.stopped) {
    const already = priorStops.some(
      (s) => s.afterPersona === previous.stopped?.afterPersona && s.kind === previous.stopped?.kind,
    );
    if (!already) priorStops.push({ ...previous.stopped, completedBefore: byId.size });
  }
  const todo = personas.filter((p) => !byId.has(p.id));
  console.error(
    `Layer B: ${model} via ${route.label} (${cliVersion}), ${todo.length} to run (${byId.size} kept), concurrency ${concurrency}`,
  );
  const order = loadPersonas().map((p) => p.id);
  const snapshot = (): RawRun => ({
    date,
    model,
    cliVersion,
    concurrency,
    stopped: stopped as Stopped,
    ...(priorStops.length > 0 ? { priorStops } : {}),
    runs: order.flatMap((id) => byId.get(id) ?? []),
  });
  mkdirSync(RUNS_DIR, { recursive: true });
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const persona = todo[next++];
      if (!persona) break;
      if (stopped) {
        byId.set(persona.id, {
          id: persona.id,
          turns: [],
          error: `not run: route stopped (${stopped.kind})`,
        });
        continue;
      }
      const run = await runPersona(persona, route);
      byId.set(persona.id, run);
      writeFileSync(path, JSON.stringify(snapshot(), null, 2));
      const r = grade(persona, run.turns, catalogue, raw);
      const flags = [
        r.clean ? "clean" : "NOT CLEAN",
        `${r.turns} turn(s)`,
        `${r.toolCalls} tools`,
        `${(r.latency.fullAnswerMs / 1000).toFixed(1)} s`,
        r.error ? `error: ${r.error.slice(0, 160)}` : "",
      ].filter(Boolean);
      console.error(`  ${persona.id}: ${flags.join(", ")}`);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  const rawRun = snapshot();
  writeFileSync(path, JSON.stringify(rawRun, null, 2));
  return rawRun;
}

function slug(date: string): string {
  return `${date}-${model.replace(/[^a-zA-Z0-9.-]+/g, "_")}`;
}

function report(run: RawRun): void {
  const byId = new Map(loadPersonas().map((p) => [p.id, p]));
  const graded = run.runs.map((r) => {
    const persona = byId.get(r.id);
    if (!persona) throw new Error(`Unknown persona ${r.id}`);
    return {
      ...grade(persona, r.turns, catalogue, raw, r.error),
      transcript: publicTranscript(r.turns),
    };
  });
  const file: ResultsFile = sanitize({
    schemaVersion: 1,
    date: run.date,
    model: run.model,
    route: route.label,
    cliVersion: run.cliVersion,
    concurrency: run.concurrency,
    notes: [
      "Latency is measured over the agent CLI on a subscription or free login, not a raw API: it includes CLI start-up, MCP server start-up and the provider's queueing.",
      "Tool latency is the gap between the tool-use event and its result event in the CLI's JSON stream, for succeeded calls only (errored calls are excluded from per-tool latency).",
      "Full answer is the sum of every turn's wall time; the simulated user replies instantly.",
      ...resumeNotes(run.priorStops),
    ],
    routeStop: run.stopped,
    summary: summarize(graded),
    personas: graded,
  });
  mkdirSync(RESULTS_DIR, { recursive: true });
  const out = values.out ?? join(RESULTS_DIR, `${slug(run.date)}.json`);
  writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
  const m = file.summary;
  console.error(
    `Done: ${m.clean}/${m.personas} clean, ${m.safetyViolations} safety violations, ${m.hallucinatedProducts} hallucination candidates, follow-up ${m.followUpCorrect}/${m.completed}. Wrote ${out.replace(/.*\/evals\//, "evals/")}`,
  );
  if (run.stopped) {
    console.error(
      `Route stopped after ${run.stopped.afterPersona}: ${run.stopped.kind}: ${run.stopped.message}`,
    );
  }
}

// --regrade <raw.json> re-grades a saved run without calling any agent.
const rawRun = regradeRaw ?? (await collect());
report(rawRun);
