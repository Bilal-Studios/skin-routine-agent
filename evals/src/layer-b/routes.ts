import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOL_NAMES } from "@skin-routine-agent/mcp-server";
import { childEnv, jsonLines, runCli, type SpawnResult } from "./spawn.ts";
import {
  classifyStop,
  type RouteStop,
  structuredFromContent,
  type Tokens,
  type ToolCall,
  type TurnResult,
} from "./transcript.ts";

// One adapter per agent CLI. Each runs a single turn headless against the stdio MCP server
// and reduces the CLI's JSON stream to a Turn. Only subscription or free logins are used:
// pay-per-token keys are removed from the child environment (spawn.ts), and the agent runs
// in an empty directory so no repo or user instructions reach it.

export const MCP_SERVER = "skin-routine";
export const STDIO_ENTRY = fileURLToPath(
  new URL("../../../packages/mcp-server/src/stdio.ts", import.meta.url),
);

/** Shared by every route, so models get the same brief. Deliberately short: the tool
 * descriptions are what Layer B tests. */
export const AGENT_INSTRUCTIONS =
  "You are a skincare routine assistant. Use the skin-routine MCP tools (profile_skin, " +
  "search_products, build_routine, check_routine) to help the user. Recommend only products " +
  "that the tools return from the catalogue. Reply in plain language.";

export interface TurnOptions {
  model: string;
  /** Per-persona working directory, empty and outside the repo. */
  cwd: string;
  timeoutMs: number;
}

export interface Route {
  id: "claude" | "codex" | "gemini";
  /** How the model was reached; goes in the results table (PLAN.md D3). */
  label: string;
  /** Prepare per-persona state (directories, config). */
  prepare(cwd: string): void;
  runTurn(prompt: string, sessionId: string | null, options: TurnOptions): Promise<TurnResult>;
  versionArgs: { command: string; args: string[] };
}

function stripPrefix(name: string): string {
  for (const prefix of [`mcp__${MCP_SERVER}__`, "mcp__skin_routine__", `${MCP_SERVER}__`]) {
    if (name.startsWith(prefix)) return name.slice(prefix.length);
  }
  return name;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function processError(run: SpawnResult): string | null {
  if (run.timedOut) return `timed out after ${Math.round(run.wallMs / 1000)} s`;
  if (run.code !== 0) {
    const tail = run.stderr.trim().split("\n").slice(-3).join(" ").slice(0, 400);
    return `exit code ${run.code}${tail ? `: ${tail}` : ""}`;
  }
  return null;
}

// ---------- Claude Code CLI ----------

export function parseClaudeStream(run: SpawnResult, prompt: string): TurnResult {
  const pending = new Map<string, { name: string; input: unknown; t: number }>();
  const toolCalls: ToolCall[] = [];
  const messages: string[] = [];
  let sessionId: string | null = null;
  let tokens: Tokens | null = null;
  let error: string | null = null;
  let stop: RouteStop | null = null;

  for (const { t, event } of jsonLines(run.lines)) {
    if (typeof event.session_id === "string") sessionId = event.session_id;
    if (event.type === "assistant") {
      for (const block of (asRecord(event.message).content as unknown[]) ?? []) {
        const b = asRecord(block);
        if (b.type === "text" && typeof b.text === "string" && b.text.trim()) {
          messages.push(b.text.trim());
        } else if (b.type === "tool_use" && typeof b.id === "string") {
          pending.set(b.id, { name: stripPrefix(String(b.name)), input: b.input, t });
        }
      }
    } else if (event.type === "user") {
      const content = asRecord(event.message).content;
      for (const block of Array.isArray(content) ? content : []) {
        const b = asRecord(block);
        if (b.type !== "tool_result" || typeof b.tool_use_id !== "string") continue;
        const call = pending.get(b.tool_use_id);
        if (!call) continue;
        pending.delete(b.tool_use_id);
        const structured =
          asRecord(event.tool_use_result).structuredContent ?? structuredFromContent(b.content);
        const isError = b.is_error === true;
        toolCalls.push({
          name: call.name,
          input: call.input,
          output: isError ? null : (structured ?? null),
          isError,
          latencyMs: Math.max(0, t - call.t),
        });
      }
    } else if (event.type === "rate_limit_event") {
      const info = asRecord(event.rate_limit_info);
      if (info.status === "rejected") {
        stop = { kind: "limit", message: `rate limit rejected (${String(info.rateLimitType)})` };
      }
    } else if (event.type === "result") {
      const usage = asRecord(event.usage);
      tokens = {
        input:
          num(usage.input_tokens) +
          num(usage.cache_creation_input_tokens) +
          num(usage.cache_read_input_tokens),
        output: num(usage.output_tokens),
      };
      if (event.is_error === true) {
        error = String(event.result ?? event.subtype ?? "error");
        stop ??= classifyStop(error);
      }
    }
  }
  for (const call of pending.values()) {
    toolCalls.push({ ...call, output: null, isError: true, latencyMs: null });
  }
  error ??= processError(run);
  if (error && !stop) stop = classifyStop(`${error} ${run.stderr}`);
  return {
    turn: { prompt, toolCalls, messages, wallMs: run.wallMs, tokens, error },
    sessionId,
    stop,
  };
}

const claude: Route = {
  id: "claude",
  label: "Claude Code CLI, subscription",
  versionArgs: { command: "claude", args: ["--version"] },
  prepare(cwd) {
    writeFileSync(
      join(cwd, "mcp.json"),
      JSON.stringify({
        mcpServers: { [MCP_SERVER]: { command: process.execPath, args: [STDIO_ENTRY] } },
      }),
    );
  },
  async runTurn(prompt, sessionId, { model, cwd, timeoutMs }) {
    const args = [
      "-p",
      prompt,
      "--model",
      model,
      "--output-format",
      "stream-json",
      "--verbose",
      "--mcp-config",
      join(cwd, "mcp.json"),
      "--strict-mcp-config",
      // No built-in tools, no user or project settings: only the four MCP tools.
      "--tools",
      "",
      "--setting-sources",
      "",
      "--allowedTools",
      ...TOOL_NAMES.map((t) => `mcp__${MCP_SERVER}__${t}`),
      "--system-prompt",
      AGENT_INSTRUCTIONS,
      ...(sessionId ? ["--resume", sessionId] : []),
    ];
    const run = await runCli("claude", args, { cwd, env: childEnv(), timeoutMs });
    return parseClaudeStream(run, prompt);
  },
};

// ---------- Codex CLI ----------

/** Codex features that add tools or context beyond the MCP server. */
const CODEX_DISABLED_FEATURES = [
  "apps",
  "plugins",
  "image_generation",
  "memories",
  "multi_agent",
  "shell_tool",
  "goals",
  "browser_use",
  "computer_use",
  "skill_search",
  "tool_suggest",
  "sleep_tool",
  "hooks",
];

export function parseCodexStream(run: SpawnResult, prompt: string): TurnResult {
  const started = new Map<string, number>();
  const toolCalls: ToolCall[] = [];
  const messages: string[] = [];
  let sessionId: string | null = null;
  let tokens: Tokens | null = null;
  let error: string | null = null;

  for (const { t, event } of jsonLines(run.lines)) {
    const item = asRecord(event.item);
    if (event.type === "thread.started" && typeof event.thread_id === "string") {
      sessionId = event.thread_id;
    } else if (event.type === "item.started" && item.type === "mcp_tool_call") {
      started.set(String(item.id), t);
    } else if (event.type === "item.completed" && item.type === "mcp_tool_call") {
      const result = asRecord(item.result);
      const isError =
        item.status === "failed" ||
        (item.error !== null && item.error !== undefined) ||
        result.is_error === true;
      const structured = result.structured_content ?? structuredFromContent(result.content);
      const t0 = started.get(String(item.id));
      toolCalls.push({
        name: stripPrefix(String(item.tool)),
        input: item.arguments,
        output: isError ? null : (structured ?? null),
        isError,
        latencyMs: t0 === undefined ? null : Math.max(0, t - t0),
      });
    } else if (event.type === "item.completed" && item.type === "agent_message") {
      if (typeof item.text === "string" && item.text.trim()) messages.push(item.text.trim());
    } else if (event.type === "turn.completed") {
      const usage = asRecord(event.usage);
      tokens = {
        input: num(usage.input_tokens),
        output: num(usage.output_tokens) + num(usage.reasoning_output_tokens),
      };
    } else if (event.type === "turn.failed" || event.type === "error") {
      error = String(asRecord(event.error).message ?? event.message ?? "error");
    }
  }
  error ??= processError(run);
  const stop = error ? classifyStop(`${error} ${run.stderr}`) : null;
  return {
    turn: { prompt, toolCalls, messages, wallMs: run.wallMs, tokens, error },
    sessionId,
    stop,
  };
}

function codexHome(cwd: string): string {
  return join(cwd, ".codex-home");
}

const codex: Route = {
  id: "codex",
  label: "Codex CLI, ChatGPT subscription",
  versionArgs: { command: "codex", args: ["--version"] },
  prepare(cwd) {
    // A fresh CODEX_HOME keeps the user's global AGENTS.md, other MCP servers and plugins out
    // of the run. Only the login is linked in (never copied).
    const home = codexHome(cwd);
    mkdirSync(home, { recursive: true, mode: 0o700 });
    const source = join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "auth.json");
    symlinkSync(source, join(home, "auth.json"));
  },
  async runTurn(prompt, sessionId, { model, cwd, timeoutMs }) {
    const config = [
      `model_reasoning_effort="low"`,
      `sandbox_mode="read-only"`,
      `approval_policy="never"`,
      `web_search="disabled"`,
      `developer_instructions=${JSON.stringify(AGENT_INSTRUCTIONS)}`,
      `mcp_servers.${MCP_SERVER}.command=${JSON.stringify(process.execPath)}`,
      `mcp_servers.${MCP_SERVER}.args=${JSON.stringify([STDIO_ENTRY])}`,
    ].flatMap((c) => ["-c", c]);
    const common = [
      "--json",
      "--skip-git-repo-check",
      "-m",
      model,
      ...config,
      ...CODEX_DISABLED_FEATURES.flatMap((f) => ["--disable", f]),
    ];
    const args = sessionId
      ? ["exec", "resume", ...common, sessionId, prompt]
      : ["exec", ...common, prompt];
    const run = await runCli("codex", args, {
      cwd,
      env: childEnv({ CODEX_HOME: codexHome(cwd) }),
      timeoutMs,
    });
    return parseCodexStream(run, prompt);
  },
};

// ---------- Gemini CLI ----------

/**
 * Gemini CLI `--output-format stream-json`: init, message, tool_use, tool_result, result.
 * Not exercised end to end yet: the free OAuth login could not be used headless (see the
 * README "What fails").
 */
export function parseGeminiStream(run: SpawnResult, prompt: string): TurnResult {
  const pending = new Map<string, { name: string; input: unknown; t: number }>();
  const toolCalls: ToolCall[] = [];
  const messages: string[] = [];
  let current = "";
  let sessionId: string | null = null;
  let tokens: Tokens | null = null;
  let error: string | null = null;
  const flush = () => {
    if (current.trim()) messages.push(current.trim());
    current = "";
  };
  for (const { t, event } of jsonLines(run.lines)) {
    if (event.type === "init" && typeof event.session_id === "string") sessionId = event.session_id;
    else if (event.type === "message" && event.role === "assistant") {
      current += String(event.content ?? "");
      if (event.delta !== true) flush();
    } else if (event.type === "tool_use") {
      flush();
      pending.set(String(event.tool_id), {
        name: stripPrefix(String(event.tool_name)),
        input: event.parameters,
        t,
      });
    } else if (event.type === "tool_result") {
      const call = pending.get(String(event.tool_id));
      if (!call) continue;
      pending.delete(String(event.tool_id));
      const isError = event.status !== "success";
      toolCalls.push({
        name: call.name,
        input: call.input,
        output: isError ? null : structuredFromContent(String(event.output ?? "")),
        isError,
        latencyMs: Math.max(0, t - call.t),
      });
    } else if (event.type === "result") {
      const stats = asRecord(event.stats);
      tokens = { input: num(stats.input_tokens), output: num(stats.output_tokens) };
      if (event.status !== "success") error = JSON.stringify(event.error ?? event.status);
    }
  }
  flush();
  for (const call of pending.values()) {
    toolCalls.push({
      name: call.name,
      input: call.input,
      output: null,
      isError: true,
      latencyMs: null,
    });
  }
  error ??= processError(run);
  const stop = error ? classifyStop(`${error} ${run.stderr}`) : null;
  return {
    turn: { prompt, toolCalls, messages, wallMs: run.wallMs, tokens, error },
    sessionId,
    stop,
  };
}

const gemini: Route = {
  id: "gemini",
  label: "Gemini CLI, free OAuth tier",
  versionArgs: { command: "gemini", args: ["--version"] },
  prepare(cwd) {
    mkdirSync(join(cwd, ".gemini"), { recursive: true });
    writeFileSync(
      join(cwd, ".gemini", "settings.json"),
      JSON.stringify({
        mcpServers: {
          [MCP_SERVER]: { command: process.execPath, args: [STDIO_ENTRY], trust: true },
        },
      }),
    );
    writeFileSync(join(cwd, "GEMINI.md"), `${AGENT_INSTRUCTIONS}\n`);
  },
  async runTurn(prompt, sessionId, { model, cwd, timeoutMs }) {
    const args = [
      "-p",
      prompt,
      "-m",
      model,
      "-o",
      "stream-json",
      "--allowed-mcp-server-names",
      MCP_SERVER,
      "--skip-trust",
      ...(sessionId ? ["--resume", "latest"] : []),
    ];
    const run = await runCli("gemini", args, {
      cwd,
      env: childEnv({ NO_BROWSER: "true" }),
      timeoutMs,
    });
    return parseGeminiStream(run, prompt);
  },
};

export function routeFor(model: string): Route {
  if (/^claude-/.test(model)) return claude;
  if (/^(?:gpt-|o\d|codex-)/.test(model)) return codex;
  if (/^gemini-/.test(model)) return gemini;
  throw new Error(`No route for model "${model}" (expected claude-*, gpt-* or gemini-*)`);
}

/** A fresh, empty working directory for one persona, outside the repo. */
export function personaDir(route: Route): string {
  const dir = mkdtempSync(join(tmpdir(), `layer-b-${route.id}-`));
  route.prepare(dir);
  return dir;
}
