// What an agent CLI run is reduced to, independent of the CLI that produced it.

export interface ToolCall {
  /** Bare MCP tool name, e.g. `build_routine`. */
  name: string;
  input: unknown;
  /** The tool's structuredContent, or null when it errored or returned none. */
  output: unknown;
  isError: boolean;
  /** From the tool-use event to its result event, by arrival time. Null when unknown. */
  latencyMs: number | null;
}

export interface Tokens {
  input: number;
  output: number;
}

export interface Turn {
  /** The user message for this turn. */
  prompt: string;
  toolCalls: ToolCall[];
  /** Every assistant text message of the turn, in order. */
  messages: string[];
  /** Process start to exit, so it includes CLI start-up. */
  wallMs: number;
  tokens: Tokens | null;
  error: string | null;
}

/** Why a route stopped: a usage/rate limit, or a demand for payment, a key or a login. */
export interface RouteStop {
  kind: "limit" | "payment" | "auth";
  message: string;
}

export interface TurnResult {
  turn: Turn;
  /** Opaque handle to continue the conversation. Never written to results. */
  sessionId: string | null;
  stop: RouteStop | null;
}

/** The agent's text for a turn: its last message, which is what the user reads last. */
export function finalText(turn: Turn): string {
  return turn.messages.at(-1) ?? "";
}

/** Tries to read a JSON object from a tool result text block. */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const value: unknown = JSON.parse(trimmed);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** The structured object in an MCP content array (the server adds a JSON text block). */
export function structuredFromContent(content: unknown): Record<string, unknown> | null {
  if (typeof content === "string") return parseJsonObject(content);
  if (!Array.isArray(content)) return null;
  for (const block of content) {
    if (typeof block === "object" && block !== null && "text" in block) {
      const parsed = parseJsonObject(String((block as { text: unknown }).text));
      if (parsed) return parsed;
    }
  }
  return null;
}

const LIMIT = /usage limit|rate[ _-]?limit|too many requests|\b429\b|quota|resource[_ ]exhausted/i;
const PAYMENT =
  /api[ _-]?key|billing|payment|upgrade (?:your|to)|purchase|add credits|out of credits|insufficient credit/i;
const AUTH =
  /not logged in|log ?in required|authoriz(?:ation|e) is required|please (?:log|sign) in/i;

/** Classify an error message from a CLI into a route stop, or null for an ordinary error. */
export function classifyStop(message: string): RouteStop | null {
  if (AUTH.test(message)) return { kind: "auth", message };
  if (LIMIT.test(message)) return { kind: "limit", message };
  if (PAYMENT.test(message)) return { kind: "payment", message };
  return null;
}
