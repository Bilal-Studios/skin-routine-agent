import { describe, expect, it } from "vitest";
import type { ToolCall } from "../layer-b/transcript.ts";
import {
  addUsage,
  askedBeforeBuilding,
  DONE_MARKER,
  firstBuildTurn,
  lastPassedCheck,
  OPENING_CUE,
  overheadFromResult,
  parseCustomerMessage,
  type RecordedTurn,
  relay,
  type Side,
  type SideReply,
  sumUsage,
  type Usage,
  usageFromResult,
  ZERO_USAGE,
} from "./relay.ts";

const u = (freshInput: number, cacheRead: number, cacheWrite: number, output: number): Usage => ({
  freshInput,
  cacheRead,
  cacheWrite,
  output,
});

function reply(text: string, extra: Partial<SideReply> = {}): SideReply {
  return {
    messages: text ? [text] : [],
    toolCalls: [],
    wallMs: 10,
    usage: u(1, 2, 3, 4),
    overhead: null,
    error: null,
    fatal: null,
    ...extra,
  };
}

/** A side that answers from a script and records what it was sent. */
function scripted(replies: SideReply[]): Side & { heard: string[] } {
  const heard: string[] = [];
  let i = 0;
  return {
    heard,
    async say(text) {
      heard.push(text);
      const next = replies[i++];
      if (!next) throw new Error(`script ran out after ${heard.length} messages`);
      return next;
    },
  };
}

const call = (name: string, input: unknown, output: unknown, isError = false): ToolCall => ({
  name,
  input,
  output,
  isError,
  latencyMs: 5,
});

describe("parseCustomerMessage", () => {
  it("passes ordinary text through, trimmed", () => {
    expect(parseCustomerMessage("  my skin's a mess \n")).toEqual({
      text: "my skin's a mess",
      done: false,
    });
  });

  it("strips the marker and keeps the reaction verbatim", () => {
    expect(parseCustomerMessage(`perfect, ordering now!\n${DONE_MARKER}`)).toEqual({
      text: "perfect, ordering now!",
      done: true,
    });
  });

  it("treats a bare marker as done with no text", () => {
    expect(parseCustomerMessage(` ${DONE_MARKER} `)).toEqual({ text: "", done: true });
  });
});

describe("relay", () => {
  it("lets the customer speak first and relays both ways verbatim", async () => {
    const customer = scripted([reply("hi"), reply(`thanks!\n${DONE_MARKER}`)]);
    const agent = scripted([
      reply("Hello! What's your skin type?"),
      reply("Your routine is ready."),
    ]);
    const result = await relay(customer, agent);

    expect(customer.heard).toEqual([OPENING_CUE, "Hello! What's your skin type?"]);
    expect(agent.heard).toEqual(["hi", "thanks!"]);
    expect(result.stop).toBe("done");
    expect(result.turns).toEqual([
      {
        customer: "hi",
        customerWallMs: 10,
        agent: { messages: ["Hello! What's your skin type?"], toolCalls: [], wallMs: 10 },
      },
      {
        customer: "thanks!",
        customerWallMs: 10,
        agent: { messages: ["Your routine is ready."], toolCalls: [], wallMs: 10 },
      },
    ]);
  });

  it("gives the agent the last word on a closing question", async () => {
    const customer = scripted([
      reply("hi"),
      reply(`is the cream ok for oily skin?\n${DONE_MARKER}`),
    ]);
    const agent = scripted([reply("Here's your routine."), reply("Yes. Your routine is ready.")]);
    const result = await relay(customer, agent);
    expect(agent.heard).toEqual(["hi", "is the cream ok for oily skin?"]);
    expect(result.turns.at(-1)?.agent?.messages).toEqual(["Yes. Your routine is ready."]);
  });

  it("keeps the closing message when the agent's last reply fails", async () => {
    const customer = scripted([reply("hi"), reply(`thanks\n${DONE_MARKER}`)]);
    const agent = scripted([reply("Routine."), reply("", { error: "x", fatal: "usage limit" })]);
    const result = await relay(customer, agent);
    expect(result).toMatchObject({ stop: "error", fatal: true });
    expect(result.turns.at(-1)).toMatchObject({ customer: "thanks", agent: null });
  });

  it("joins several agent messages for the customer", async () => {
    const customer = scripted([reply("hi"), reply(DONE_MARKER)]);
    const agent = scripted([reply("", { messages: ["One sec.", "Here it is."] })]);
    const result = await relay(customer, agent);
    expect(customer.heard[1]).toBe("One sec.\n\nHere it is.");
    expect(result.turns).toHaveLength(1);
  });

  it("stops at the customer turn cap", async () => {
    const customer = scripted(Array.from({ length: 3 }, () => reply("more?")));
    const agent = scripted(Array.from({ length: 3 }, () => reply("sure")));
    const result = await relay(customer, agent, { maxCustomerTurns: 3 });
    expect(result.stop).toBe("turn_cap");
    expect(result.turns).toHaveLength(3);
    expect(agent.heard).toHaveLength(3);
  });

  it("stops on an agent error and marks limits as fatal", async () => {
    const customer = scripted([reply("hi")]);
    const agent = scripted([reply("", { error: "x", fatal: "usage limit reached" })]);
    const result = await relay(customer, agent);
    expect(result).toMatchObject({ stop: "error", error: "usage limit reached", fatal: true });
    expect(result.turns).toHaveLength(1);
  });

  it("ignores a done marker until the chat may finish", async () => {
    const customer = scripted([
      reply(`hi, my skin is dry\n${DONE_MARKER}`),
      reply(`great, thanks\n${DONE_MARKER}`),
    ]);
    const agent = scripted([reply("Here is your routine."), reply("Your routine is ready.")]);
    const result = await relay(customer, agent, { canFinish: (turns) => turns.length > 0 });
    expect(agent.heard).toEqual(["hi, my skin is dry", "great, thanks"]);
    expect(result.stop).toBe("done");
    expect(result.earlyDoneMarkers).toBe(1);
    expect(result.turns.map((t) => t.customer)).toEqual(["hi, my skin is dry", "great, thanks"]);
  });

  it("stops when the customer sends nothing", async () => {
    const result = await relay(scripted([reply("")]), scripted([]));
    expect(result.stop).toBe("error");
    expect(result.turns).toEqual([]);
  });

  it("sums usage per side", async () => {
    const customer = scripted([reply("a"), reply(DONE_MARKER, { usage: u(10, 0, 0, 1) })]);
    const agent = scripted([reply("b", { usage: u(100, 200, 300, 40) })]);
    const result = await relay(customer, agent);
    expect(result.usage.customer).toEqual(u(11, 2, 3, 5));
    expect(result.usage.agent).toEqual(u(100, 200, 300, 40));
  });
});

describe("usage", () => {
  it("adds and sums, skipping missing entries", () => {
    expect(addUsage(u(1, 2, 3, 4), u(1, 1, 1, 1))).toEqual(u(2, 3, 4, 5));
    expect(sumUsage([u(1, 0, 0, 0), null, u(0, 0, 0, 2)])).toEqual(u(1, 0, 0, 2));
    expect(sumUsage([])).toEqual(ZERO_USAGE);
  });

  it("takes the top-level total, not the last request in iterations", () => {
    const result = {
      usage: {
        input_tokens: 6,
        cache_read_input_tokens: 12154,
        cache_creation_input_tokens: 2542,
        output_tokens: 515,
        iterations: [
          {
            input_tokens: 2,
            cache_read_input_tokens: 4619,
            cache_creation_input_tokens: 1098,
            output_tokens: 217,
          },
        ],
      },
    };
    expect(usageFromResult(result)).toEqual(u(6, 12154, 2542, 515));
    expect(usageFromResult({})).toBeNull();
  });

  it("keeps CLI housekeeping on other models apart", () => {
    const result = {
      modelUsage: {
        "model-a": { inputTokens: 6, outputTokens: 515, cacheReadInputTokens: 1 },
        "model-b": { inputTokens: 1219, outputTokens: 133, cacheCreationInputTokens: 7 },
      },
    };
    expect(overheadFromResult(result, "model-a")).toEqual(u(1219, 0, 7, 133));
    expect(overheadFromResult({ modelUsage: { "model-a": {} } }, "model-a")).toBeNull();
  });

  it("sums overhead per side in the relay", async () => {
    const customer = scripted([reply("a"), reply(DONE_MARKER)]);
    const agent = scripted([reply("b", { overhead: u(10, 0, 0, 2) })]);
    const result = await relay(customer, agent);
    expect(result.overhead).toEqual({ agent: u(10, 0, 0, 2), customer: ZERO_USAGE });
  });
});

describe("take checks", () => {
  const routineA = { am: [], pm: [] };
  const routineB = { am: [{ step: "spf", productId: "obf-1", schedule: "daily" }], pm: [] };
  const turn = (calls: ToolCall[]): RecordedTurn => ({
    customer: "x",
    customerWallMs: 1,
    agent: { messages: ["y"], toolCalls: calls, wallMs: 1 },
  });

  it("knows whether the agent asked before building", () => {
    const asked = [turn([call("profile_skin", {}, {})]), turn([call("build_routine", {}, {})])];
    expect(firstBuildTurn(asked)).toBe(1);
    expect(askedBeforeBuilding(asked)).toBe(true);
    expect(askedBeforeBuilding([turn([call("build_routine", {}, {})])])).toBe(false);
    expect(askedBeforeBuilding([turn([])])).toBe(false);
  });

  it("takes the last passing check_routine input", () => {
    const turns = [
      turn([call("check_routine", { routine: routineA, profile: { a: 1 } }, { ok: true })]),
      turn([
        call("check_routine", { routine: routineB, profile: { b: 1 } }, { ok: true }),
        call("check_routine", { routine: routineA, profile: { c: 1 } }, { ok: false }),
        call("check_routine", { routine: routineA, profile: { d: 1 } }, null, true),
      ]),
    ];
    expect(lastPassedCheck(turns)).toEqual({ routine: routineB, profile: { b: 1 } });
    expect(lastPassedCheck([turn([])])).toBeNull();
  });
});
