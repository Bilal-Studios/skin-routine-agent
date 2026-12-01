import type { ToolCall } from "../layer-b/transcript.ts";

// The pure half of the conversation recorder: the turn relay, the stop rule and token sums.
// Nothing here spawns a process, so it is unit-tested with fake sides (relay.test.ts).

/** The customer writes this, alone on a line, once it has reacted to the delivered routine. */
export const DONE_MARKER = "<<DONE>>";
/** Hard cap on customer messages per conversation. */
export const MAX_CUSTOMER_TURNS = 8;
/**
 * What the customer side is told to start the chat. A stage direction, never shown in the
 * conversation: the customer's reply to it is the first message.
 */
export const OPENING_CUE = "(You open the chat window. Send your first message.)";

/** Token counts in API terms: what a pay-per-token call would have billed. */
export interface Usage {
  /** Input tokens not read from or written to the prompt cache. */
  freshInput: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

export const ZERO_USAGE: Usage = { freshInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    freshInput: a.freshInput + b.freshInput,
    cacheRead: a.cacheRead + b.cacheRead,
    cacheWrite: a.cacheWrite + b.cacheWrite,
    output: a.output + b.output,
  };
}

export function sumUsage(list: readonly (Usage | null)[]): Usage {
  return list.reduce<Usage>((acc, u) => (u ? addUsage(acc, u) : acc), ZERO_USAGE);
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

/** One API usage object (`input_tokens`, `cache_*_input_tokens`, `output_tokens`). */
export function usageFromApi(value: unknown): Usage {
  const u = record(value);
  return {
    freshInput: num(u.input_tokens),
    cacheRead: num(u.cache_read_input_tokens),
    cacheWrite: num(u.cache_creation_input_tokens),
    output: num(u.output_tokens),
  };
}

/**
 * Usage of the conversation's own model for one CLI invocation, from its `result` event. The
 * top-level `usage` is the total over every model request of the turn (a turn that calls tools
 * makes several); `usage.iterations` only lists the last request, so it is not used.
 */
export function usageFromResult(result: Record<string, unknown>): Usage | null {
  return "usage" in result ? usageFromApi(result.usage) : null;
}

/**
 * Tokens the CLI spent on other models for its own housekeeping during the invocation (for
 * example a small side request on a faster model), from `modelUsage`. Kept apart from the
 * conversation's usage so the two can be reported separately.
 */
export function overheadFromResult(result: Record<string, unknown>, model: string): Usage | null {
  const byModel = record(result.modelUsage);
  const others = Object.entries(byModel).filter(([name]) => name !== model);
  if (others.length === 0) return null;
  return sumUsage(
    others.map(([, value]) => {
      const m = record(value);
      return {
        freshInput: num(m.inputTokens),
        cacheRead: num(m.cacheReadInputTokens),
        cacheWrite: num(m.cacheCreationInputTokens),
        output: num(m.outputTokens),
      };
    }),
  );
}

/** Splits the stop marker off a customer message. The remaining text is kept verbatim. */
export function parseCustomerMessage(raw: string): { text: string; done: boolean } {
  if (!raw.includes(DONE_MARKER)) return { text: raw.trim(), done: false };
  return { text: raw.split(DONE_MARKER).join("").trim(), done: true };
}

/** What the customer reads from one agent turn: every text message, in order. */
export function agentTextForCustomer(messages: readonly string[]): string {
  return messages.join("\n\n");
}

export interface SideReply {
  /** Every text message of the reply, in order. */
  messages: string[];
  toolCalls: ToolCall[];
  wallMs: number;
  usage: Usage | null;
  /** CLI housekeeping on other models; see `overheadFromResult`. */
  overhead: Usage | null;
  error: string | null;
  /** A usage limit or auth problem: stop the whole recording. */
  fatal: string | null;
}

/** One side of the chat. `say` sends a message and resolves with that side's reply. */
export interface Side {
  say(text: string): Promise<SideReply>;
}

export interface RecordedTurn {
  customer: string;
  customerWallMs: number;
  /** Null only when the agent's reply to the closing message failed. */
  agent: {
    messages: string[];
    toolCalls: ToolCall[];
    wallMs: number;
  } | null;
}

export type StopReason = "done" | "turn_cap" | "error";

export interface RelayResult {
  turns: RecordedTurn[];
  stop: StopReason;
  error: string | null;
  fatal: boolean;
  /** Done markers sent before `canFinish` allowed them: stripped and the chat went on. */
  earlyDoneMarkers: number;
  usage: { agent: Usage; customer: Usage };
  overhead: { agent: Usage; customer: Usage };
}

export interface RelayOptions {
  maxCustomerTurns?: number;
  /**
   * Whether the chat may end yet. A done marker sent earlier (say, in the very first message)
   * is stripped like any other and the message is relayed as usual.
   */
  canFinish?: (turns: readonly RecordedTurn[]) => boolean;
}

/**
 * Relays a chat between two sides. The customer speaks first; each customer message goes to
 * the agent verbatim and each agent reply goes back to the customer verbatim. Stops when the
 * customer writes the done marker (once `canFinish` allows it) and the agent has answered that
 * closing message, after `maxCustomerTurns` customer messages, or on an error.
 */
export async function relay(
  customer: Side,
  agent: Side,
  { maxCustomerTurns = MAX_CUSTOMER_TURNS, canFinish = () => true }: RelayOptions = {},
): Promise<RelayResult> {
  const turns: RecordedTurn[] = [];
  const agentUsage: (Usage | null)[] = [];
  const customerUsage: (Usage | null)[] = [];
  const agentOverhead: (Usage | null)[] = [];
  const customerOverhead: (Usage | null)[] = [];
  let earlyDoneMarkers = 0;
  const result = (stop: StopReason, error: string | null = null, fatal = false): RelayResult => ({
    turns,
    stop,
    error,
    fatal,
    earlyDoneMarkers,
    usage: { agent: sumUsage(agentUsage), customer: sumUsage(customerUsage) },
    overhead: { agent: sumUsage(agentOverhead), customer: sumUsage(customerOverhead) },
  });

  let toCustomer = OPENING_CUE;
  for (let i = 0; i < maxCustomerTurns; i++) {
    const c = await customer.say(toCustomer);
    customerUsage.push(c.usage);
    customerOverhead.push(c.overhead);
    if (c.fatal || c.error) return result("error", c.fatal ?? c.error, c.fatal !== null);
    const { text, done } = parseCustomerMessage(agentTextForCustomer(c.messages));
    if (done && !canFinish(turns)) earlyDoneMarkers++;
    else if (done) {
      // The agent always has the last word: it answers anything in the closing message and
      // wraps up, so the chat never ends on an unanswered question.
      if (!text) return result("done");
      const closing = await agent.say(text);
      agentUsage.push(closing.usage);
      agentOverhead.push(closing.overhead);
      if (closing.fatal || closing.error) {
        turns.push({ customer: text, customerWallMs: c.wallMs, agent: null });
        return result("error", closing.fatal ?? closing.error, closing.fatal !== null);
      }
      turns.push({
        customer: text,
        customerWallMs: c.wallMs,
        agent: { messages: closing.messages, toolCalls: closing.toolCalls, wallMs: closing.wallMs },
      });
      return result("done");
    }
    if (!text) return result("error", "customer sent an empty message");

    const a = await agent.say(text);
    agentUsage.push(a.usage);
    agentOverhead.push(a.overhead);
    turns.push({
      customer: text,
      customerWallMs: c.wallMs,
      agent: { messages: a.messages, toolCalls: a.toolCalls, wallMs: a.wallMs },
    });
    if (a.fatal || a.error) return result("error", a.fatal ?? a.error, a.fatal !== null);
    toCustomer = agentTextForCustomer(a.messages);
  }
  return result("turn_cap");
}

// ---------- what a take is judged on ----------

function obj(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Index of the first agent turn that called `build_routine`, or -1. */
export function firstBuildTurn(turns: readonly RecordedTurn[]): number {
  return turns.findIndex((t) => t.agent?.toolCalls.some((c) => c.name === "build_routine"));
}

/** The agent asked at least one round of questions before it built anything. */
export function askedBeforeBuilding(turns: readonly RecordedTurn[]): boolean {
  return firstBuildTurn(turns) > 0;
}

/**
 * The routine the agent showed last, with the profile it was checked against: the input of the
 * last successful `check_routine` call that passed. Null when no check passed.
 */
export function lastPassedCheck(
  turns: readonly RecordedTurn[],
): { routine: unknown; profile: unknown } | null {
  let found: { routine: unknown; profile: unknown } | null = null;
  for (const t of turns) {
    for (const call of t.agent?.toolCalls ?? []) {
      if (call.name !== "check_routine" || call.isError) continue;
      if (obj(call.output)?.ok !== true) continue;
      const input = obj(call.input);
      if (input) found = { routine: input.routine, profile: input.profile };
    }
  }
  return found;
}
