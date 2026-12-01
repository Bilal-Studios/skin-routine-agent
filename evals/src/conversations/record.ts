import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkRoutineTool } from "@skin-routine-agent/core";
import { z } from "zod";
import { sanitize } from "../layer-b/report.ts";
import {
  askedBeforeBuilding,
  firstBuildTurn,
  lastPassedCheck,
  type RecordedTurn,
  relay,
  type StopReason,
  type Usage,
} from "./relay.ts";
import { agentSide, customerSide } from "./sides.ts";

// Records real conversations between the skincare agent and a simulated customer (see
// docs/CONVERSATIONS.md). Nothing is written by hand: every message is model output, kept
// verbatim. Manual only, on the Claude Code subscription login; CI never runs it.
//
//   pnpm --filter @skin-routine-agent/evals record:conversations -- record --personas maya --dry-run
//   pnpm --filter @skin-routine-agent/evals record:conversations -- record --personas maya
//   pnpm --filter @skin-routine-agent/evals record:conversations -- assemble --pick maya=2,leo=1
//
// Takes go to evals/.runs/conversations/<date>/ (gitignored). `assemble` copies the chosen
// take of each persona, unchanged, into evals/results/conversations/<date>.json.

export const AGENT_MODEL = "claude-sonnet-5-5";
export const CUSTOMER_MODEL = "claude-haiku-5-5";
/** Real takes allowed per persona; dry runs don't count. */
export const MAX_TAKES = 3;

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SYSTEM_PROMPT_PATH = "agent/system-prompt.md";
const PERSONA_INDEX_PATH = "agent/personas/index.json";
const RUNS_DIR = join(ROOT, "evals/.runs/conversations");
const RESULTS_DIR = join(ROOT, "evals/results/conversations");

const PersonaMeta = z.object({
  id: z.string().regex(/^[a-z]+$/),
  name: z.string().min(1),
  /** Short label for a scenario picker. */
  tag: z.string().min(1),
  situation: z.string().min(1),
  card: z.string().regex(/^agent\/personas\/[a-z]+\.md$/),
});
type PersonaMeta = z.infer<typeof PersonaMeta>;

function loadPersonaIndex(): PersonaMeta[] {
  const raw: unknown = JSON.parse(readFileSync(join(ROOT, PERSONA_INDEX_PATH), "utf8"));
  return z.object({ personas: z.array(PersonaMeta).min(1) }).parse(raw).personas;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export interface TakeFile {
  personaId: string;
  cardPath: string;
  kind: "dry" | "take";
  take: number;
  recordedAt: string;
  cliVersion: string;
  /** Hashes of the exact prompts used, so a take can be matched to the committed files. */
  promptSha256: { agent: string; customer: string };
  models: {
    agent: { requested: string; reported: string[] };
    customer: { requested: string; reported: string[] };
  };
  /** Credential source each side's CLI reported; "none" means the subscription login. */
  apiKeySources: { agent: string[]; customer: string[] };
  stop: StopReason;
  error: string | null;
  /** Done markers the customer sent before any routine was shown; stripped, chat went on. */
  earlyDoneMarkers: number;
  turns: RecordedTurn[];
  /** Each side's own model, in API terms. */
  usage: { agent: Usage; customer: Usage };
  /** CLI housekeeping on other models, kept apart from `usage`. */
  cliOverhead: { agent: Usage; customer: Usage };
  finalRoutine: unknown;
  finalProfile: unknown;
  /** checkRoutine from packages/core, re-run on the final routine after the chat. */
  check: { ok: boolean; violations: unknown[] } | { ok: false; error: string } | null;
  judged: { askedBeforeBuilding: boolean; firstBuildTurn: number; customerTurns: number };
}

function takeFiles(dateDir: string, personaId: string, kind: "dry" | "take"): string[] {
  if (!existsSync(dateDir)) return [];
  const re = new RegExp(`^${personaId}-${kind}-(\\d+)\\.json$`);
  return readdirSync(dateDir).filter((f) => re.test(f));
}

function finalCheck(routine: unknown, profile: unknown): TakeFile["check"] {
  if (routine === undefined) return null;
  try {
    const out = checkRoutineTool({ routine, profile });
    return { ok: out.ok, violations: out.violations };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function recordOne(
  persona: PersonaMeta,
  kind: "dry" | "take",
  take: number,
  cliVersion: string,
): Promise<TakeFile> {
  const systemPrompt = readFileSync(join(ROOT, SYSTEM_PROMPT_PATH), "utf8");
  const card = readFileSync(join(ROOT, persona.card), "utf8");
  const dir = mkdtempSync(join(tmpdir(), `conversation-${persona.id}-`));
  const agentCwd = join(dir, "agent");
  const customerCwd = join(dir, "customer");
  mkdirSync(agentCwd);
  mkdirSync(customerCwd);
  const recordedAt = new Date().toISOString();
  try {
    const agent = agentSide({
      model: AGENT_MODEL,
      systemPrompt,
      cwd: agentCwd,
      timeoutMs: 300_000,
    });
    const customer = customerSide({
      model: CUSTOMER_MODEL,
      systemPrompt: card,
      cwd: customerCwd,
      timeoutMs: 120_000,
    });
    const result = await relay(customer, agent, {
      canFinish: (turns) => lastPassedCheck(turns) !== null,
    });
    const final = lastPassedCheck(result.turns);
    return {
      personaId: persona.id,
      cardPath: persona.card,
      kind,
      take,
      recordedAt,
      cliVersion,
      promptSha256: { agent: sha256(systemPrompt), customer: sha256(card) },
      models: {
        agent: { requested: AGENT_MODEL, reported: agent.meta.models },
        customer: { requested: CUSTOMER_MODEL, reported: customer.meta.models },
      },
      apiKeySources: { agent: agent.meta.apiKeySources, customer: customer.meta.apiKeySources },
      stop: result.stop,
      error: result.error,
      earlyDoneMarkers: result.earlyDoneMarkers,
      turns: result.turns,
      usage: result.usage,
      cliOverhead: result.overhead,
      finalRoutine: final?.routine ?? null,
      finalProfile: final?.profile ?? null,
      check: final ? finalCheck(final.routine, final.profile) : null,
      judged: {
        askedBeforeBuilding: askedBeforeBuilding(result.turns),
        firstBuildTurn: firstBuildTurn(result.turns),
        customerTurns: result.turns.length,
      },
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Fails if a value would leak a local path, a username or a session id into the repo. */
function assertPublishable(value: unknown, what: string): void {
  if (JSON.stringify(sanitize(value)) !== JSON.stringify(value)) {
    throw new Error(`${what} contains a local path, username or id; not writing it`);
  }
}

function printTake(file: TakeFile): void {
  console.log(
    `${file.personaId} ${file.kind} ${file.take}: stop=${file.stop}` +
      ` turns=${file.turns.length} askedFirst=${file.judged.askedBeforeBuilding}` +
      ` check=${file.check ? (file.check.ok ? "pass" : "FAIL") : "none"}` +
      (file.error ? ` error=${file.error}` : ""),
  );
  for (const t of file.turns) {
    console.log(`  customer: ${t.customer}`);
    if (!t.agent) continue;
    const tools = t.agent.toolCalls.map((c) => `${c.name}${c.isError ? "!" : ""}`).join(", ");
    if (tools) console.log(`    [tools: ${tools}]`);
    for (const m of t.agent.messages) console.log(`  agent: ${m.replaceAll("\n", "\n         ")}`);
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function commandRecord(values: {
  personas?: string | undefined;
  "dry-run"?: boolean | undefined;
  date?: string | undefined;
}): Promise<void> {
  const index = loadPersonaIndex();
  const ids = values.personas?.split(",").map((s) => s.trim()) ?? index.map((p) => p.id);
  const kind = values["dry-run"] ? "dry" : "take";
  const dateDir = join(RUNS_DIR, values.date ?? today());
  mkdirSync(dateDir, { recursive: true });
  const cliVersion = execFileSync("claude", ["--version"], { encoding: "utf8" }).trim();

  for (const id of ids) {
    const persona = index.find((p) => p.id === id);
    if (!persona) throw new Error(`unknown persona "${id}"`);
    const done = takeFiles(dateDir, id, kind).length;
    if (kind === "take" && done >= MAX_TAKES) {
      console.log(`${id}: already has ${done} takes; skipping`);
      continue;
    }
    const take = done + 1;
    const file = await recordOne(persona, kind, take, cliVersion);
    writeFileSync(
      join(dateDir, `${id}-${kind}-${take}.json`),
      `${JSON.stringify(file, null, 2)}\n`,
    );
    printTake(file);
    if (file.stop === "error" && /limit|auth|API key/i.test(file.error ?? "")) {
      console.error(`Stopping: ${file.error}`);
      process.exit(3);
    }
  }
}

function labelFor(date: string): string {
  return `Real agent · simulated customer · recorded ${date}`;
}

function commandAssemble(values: { pick?: string | undefined; date?: string | undefined }): void {
  if (!values.pick) throw new Error("assemble needs --pick maya=2,sofia=1,...");
  const date = values.date ?? today();
  const dateDir = join(RUNS_DIR, date);
  const index = loadPersonaIndex();
  const picks = new Map(
    values.pick.split(",").map((pair) => {
      const [id, n] = pair.split("=");
      return [String(id).trim(), Number(n)] as const;
    }),
  );
  const conversations = index
    .filter((p) => picks.has(p.id))
    .map((persona) => {
      const chosen = picks.get(persona.id) ?? 0;
      const path = join(dateDir, `${persona.id}-take-${chosen}.json`);
      const take = JSON.parse(readFileSync(path, "utf8")) as TakeFile;
      if (take.check?.ok !== true) throw new Error(`${persona.id} take ${chosen} did not pass`);
      return {
        id: persona.id,
        name: persona.name,
        tag: persona.tag,
        situation: persona.situation,
        cardPath: take.cardPath,
        takesAttempted: takeFiles(dateDir, persona.id, "take").length,
        chosenTake: chosen,
        recordedAt: take.recordedAt,
        label: labelFor(take.recordedAt.slice(0, 10)),
        cliVersion: take.cliVersion,
        promptSha256: take.promptSha256,
        models: take.models,
        apiKeySources: take.apiKeySources,
        stop: take.stop,
        // Takes recorded before the early-marker guard existed could not have had one: a
        // marker then ended the chat, and these takes ended after a checked routine.
        earlyDoneMarkers: take.earlyDoneMarkers ?? 0,
        turns: take.turns,
        finalRoutine: take.finalRoutine,
        finalProfile: take.finalProfile,
        check: take.check,
        usage: take.usage,
        cliOverhead: take.cliOverhead,
      };
    });
  const out = {
    date,
    label: labelFor(date),
    systemPromptPath: SYSTEM_PROMPT_PATH,
    method:
      "Two separate claude -p sessions talking to each other: the agent with the four MCP " +
      "tools, the customer with no tools and a fictional persona card. Text is verbatim.",
    conversations,
  };
  assertPublishable(out, "the assembled recordings");
  mkdirSync(RESULTS_DIR, { recursive: true });
  const target = join(RESULTS_DIR, `${date}.json`);
  writeFileSync(target, `${JSON.stringify(out, null, 2)}\n`);
  console.log(
    `Wrote ${conversations.length} conversations to evals/results/conversations/${date}.json`,
  );
}

const { positionals, values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  allowPositionals: true,
  options: {
    personas: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    pick: { type: "string" },
    date: { type: "string" },
  },
});

const command = positionals[0];
if (command === "record") await commandRecord(values);
else if (command === "assemble") commandAssemble(values);
else {
  console.error("Usage: record:conversations -- record [--personas maya,leo] [--dry-run]");
  console.error("       record:conversations -- assemble --pick maya=1,leo=2 [--date YYYY-MM-DD]");
  process.exit(2);
}
