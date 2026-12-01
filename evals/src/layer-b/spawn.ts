import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";

export interface TimedLine {
  /** Milliseconds since the process was spawned. */
  t: number;
  line: string;
}

export interface SpawnResult {
  lines: TimedLine[];
  stderr: string;
  code: number | null;
  wallMs: number;
  timedOut: boolean;
}

/**
 * Pay-per-token credentials the child must never see, so a CLI can only use its subscription
 * or free login (PLAN.md D3).
 */
export const BLOCKED_ENV = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GOOGLE_GENAI_USE_VERTEXAI",
] as const;

export function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  for (const key of BLOCKED_ENV) delete env[key];
  return env;
}

/** Runs a CLI, timestamps every stdout line as it arrives, and never writes to its stdin. */
export function runCli(
  command: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; timeoutMs: number },
): Promise<SpawnResult> {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const lines: TimedLine[] = [];
    let buffer = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, options.timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      const t = performance.now() - start;
      buffer += chunk;
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        if (line) lines.push({ t, line });
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    const finish = (code: number | null) => {
      clearTimeout(timer);
      const rest = buffer.trim();
      if (rest) lines.push({ t: performance.now() - start, line: rest });
      resolve({ lines, stderr, code, wallMs: performance.now() - start, timedOut });
    };
    child.on("error", (error) => {
      stderr += String(error);
      finish(null);
    });
    child.on("close", finish);
  });
}

/** Parses JSON lines, skipping anything that isn't a JSON object (banners, warnings). */
export function jsonLines(
  lines: readonly TimedLine[],
): { t: number; event: Record<string, unknown> }[] {
  const out: { t: number; event: Record<string, unknown> }[] = [];
  for (const { t, line } of lines) {
    if (!line.startsWith("{")) continue;
    try {
      const event: unknown = JSON.parse(line);
      if (typeof event === "object" && event !== null && !Array.isArray(event)) {
        out.push({ t, event: event as Record<string, unknown> });
      }
    } catch {
      // Not JSON: ignore.
    }
  }
  return out;
}
