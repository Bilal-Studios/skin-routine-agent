import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { TOOL_NAMES } from "@skin-routine-agent/mcp-server";
import { MCP_SERVER, parseClaudeStream, STDIO_ENTRY } from "../layer-b/routes.ts";
import { BLOCKED_ENV, childEnv, jsonLines, runCli, type SpawnResult } from "../layer-b/spawn.ts";
import { overheadFromResult, type Side, type SideReply, usageFromResult } from "./relay.ts";

// The two `claude -p` sessions of a recording. Both run headless on the Claude Code
// subscription login, each in its own empty directory outside the repo, resumed per turn.
//
// - agent: the four MCP tools over stdio, nothing else, and agent/system-prompt.md.
// - customer: no tools and no MCP servers at all, and the persona card as system prompt.

/** Per-side facts read from the CLI's own events, kept as evidence in the recording. */
export interface SideMeta {
  /** Model ids the CLI reported (init event and per-model usage), in first-seen order. */
  models: string[];
  /** The CLI's own report of where its credentials came from; "none" means the login. */
  apiKeySources: string[];
}

export interface ClaudeSide extends Side {
  meta: SideMeta;
}

/** Child env for a side: pay-per-token credentials removed, and verified removed. */
export function subscriptionEnv(): NodeJS.ProcessEnv {
  const env = childEnv();
  const leaked = BLOCKED_ENV.filter((key) => env[key] !== undefined);
  if (leaked.length > 0) throw new Error(`refusing to run with ${leaked.join(", ")} set`);
  return env;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function pushUnique(list: string[], value: unknown): void {
  if (typeof value === "string" && value && !list.includes(value)) list.push(value);
}

/** Reads one run into a reply, and updates the side's evidence. */
export function toReply(
  run: SpawnResult,
  prompt: string,
  meta: SideMeta,
  model: string,
): { reply: SideReply; sessionId: string | null } {
  const parsed = parseClaudeStream(run, prompt);
  let usage: SideReply["usage"] = null;
  let overhead: SideReply["overhead"] = null;
  for (const { event } of jsonLines(run.lines)) {
    if (event.type === "system" && event.subtype === "init") {
      pushUnique(meta.models, event.model);
      pushUnique(meta.apiKeySources, event.apiKeySource);
    } else if (event.type === "result") {
      usage = usageFromResult(event);
      overhead = overheadFromResult(event, model);
      for (const model of Object.keys(record(event.modelUsage))) pushUnique(meta.models, model);
    }
  }
  const keySource = meta.apiKeySources.find((s) => s !== "none");
  const fatal =
    (keySource
      ? `the CLI reported an API key source (${keySource}); refusing to continue`
      : null) ?? (parsed.stop ? `${parsed.stop.kind}: ${parsed.stop.message}` : null);
  return {
    reply: {
      messages: parsed.turn.messages,
      toolCalls: parsed.turn.toolCalls.map((c) => ({
        ...c,
        latencyMs: c.latencyMs === null ? null : Math.round(c.latencyMs),
      })),
      wallMs: Math.round(parsed.turn.wallMs),
      usage,
      overhead,
      error: parsed.turn.error,
      fatal,
    },
    sessionId: parsed.sessionId,
  };
}

interface SideOptions {
  model: string;
  systemPrompt: string;
  cwd: string;
  timeoutMs: number;
}

function makeSide(options: SideOptions, toolArgs: (cwd: string) => string[]): ClaudeSide {
  const meta: SideMeta = { models: [], apiKeySources: [] };
  let sessionId: string | null = null;
  return {
    meta,
    async say(text) {
      const args = [
        "-p",
        text,
        "--model",
        options.model,
        "--output-format",
        "stream-json",
        "--verbose",
        "--setting-sources",
        "",
        "--system-prompt",
        options.systemPrompt,
        ...toolArgs(options.cwd),
        ...(sessionId ? ["--resume", sessionId] : []),
      ];
      const run = await runCli("claude", args, {
        cwd: options.cwd,
        env: subscriptionEnv(),
        timeoutMs: options.timeoutMs,
      });
      const { reply, sessionId: next } = toReply(run, text, meta, options.model);
      sessionId = next ?? sessionId;
      return reply;
    },
  };
}

/** The skincare agent: the four MCP tools and nothing else. */
export function agentSide(options: SideOptions): ClaudeSide {
  writeFileSync(
    join(options.cwd, "mcp.json"),
    JSON.stringify({
      mcpServers: { [MCP_SERVER]: { command: process.execPath, args: [STDIO_ENTRY] } },
    }),
  );
  return makeSide(options, (cwd) => [
    "--mcp-config",
    join(cwd, "mcp.json"),
    "--strict-mcp-config",
    "--tools",
    "",
    "--allowedTools",
    ...TOOL_NAMES.map((t) => `mcp__${MCP_SERVER}__${t}`),
  ]);
}

/** The simulated customer: no built-in tools and no MCP servers. */
export function customerSide(options: SideOptions): ClaudeSide {
  return makeSide(options, () => ["--strict-mcp-config", "--tools", ""]);
}
