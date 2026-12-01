import { describe, expect, it } from "vitest";
import {
  buildChatFeed,
  dragOffset,
  parseTab,
  settleSheet,
  tabForKey,
  tabUrl,
  toggleSheet,
} from "../src/lib/app-state.ts";
import { buildPlaybackTimeline, evaluatePlayback } from "../src/lib/playback.ts";
import type { ScenarioView, ToolCallView } from "../src/lib/scenarios-view.ts";

describe("tab state", () => {
  it("defaults to routine", () => {
    expect(parseTab("", "")).toBe("routine");
    expect(parseTab("?tab=nope", "#nope")).toBe("routine");
  });

  it("reads ?tab= before the hash", () => {
    expect(parseTab("?tab=checks", "")).toBe("checks");
    expect(parseTab("", "#checks")).toBe("checks");
    expect(parseTab("?tab=routine", "#checks")).toBe("routine");
  });

  it("builds deep links and keeps other params", () => {
    expect(tabUrl("checks", "/skin-routine-agent", "")).toBe("/skin-routine-agent?tab=checks");
    expect(tabUrl("routine", "/skin-routine-agent", "?tab=checks&x=1")).toBe(
      "/skin-routine-agent?x=1",
    );
  });

  it("follows the tablist keyboard model", () => {
    expect(tabForKey("routine", "ArrowRight")).toBe("checks");
    expect(tabForKey("checks", "ArrowRight")).toBe("routine");
    expect(tabForKey("routine", "ArrowLeft")).toBe("checks");
    expect(tabForKey("checks", "Home")).toBe("routine");
    expect(tabForKey("routine", "End")).toBe("checks");
    expect(tabForKey("routine", "Enter")).toBeNull();
  });
});

describe("routine sheet", () => {
  it("toggles between collapsed and expanded", () => {
    expect(toggleSheet("collapsed")).toBe("expanded");
    expect(toggleSheet("expanded")).toBe("collapsed");
  });

  it("settles by flick speed first", () => {
    expect(settleSheet("collapsed", -5, -0.9, 600)).toBe("expanded");
    expect(settleSheet("expanded", 5, 0.9, 600)).toBe("collapsed");
  });

  it("settles by distance past a quarter of the travel", () => {
    expect(settleSheet("collapsed", -100, 0, 600)).toBe("collapsed");
    expect(settleSheet("collapsed", -200, 0, 600)).toBe("expanded");
    expect(settleSheet("expanded", 200, 0, 600)).toBe("collapsed");
    expect(settleSheet("expanded", 40, 0, 600)).toBe("expanded");
  });

  it("tracks the finger inside the travel and rubber-bands outside it", () => {
    expect(dragOffset("collapsed", -100, 600)).toBe(500);
    expect(dragOffset("expanded", 120, 600)).toBe(120);
    const past = dragOffset("expanded", -100, 600);
    expect(past).toBeLessThan(0);
    expect(past).toBeGreaterThan(-100);
  });
});

function call(id: string, tool: string): ToolCallView {
  return {
    id,
    turnIndex: 0,
    tool,
    purpose: "",
    latencyMs: 20,
    isError: false,
    errorMessage: null,
    inputJson: "{}",
    inputTruncated: false,
    outputJson: "{}",
    outputTruncated: false,
  };
}

describe("chat feed", () => {
  const scenario: Pick<ScenarioView, "turns" | "toolCalls"> = {
    turns: [
      { user: "Oily skin.", toolCallIndices: [0, 1], assistant: ["Here it is."], wallMs: null },
    ],
    toolCalls: [call("a", "profile_skin"), call("b", "build_routine")],
  };
  const timeline = buildPlaybackTimeline(scenario);

  it("puts the tool chips between the user message and the reply", () => {
    const feed = buildChatFeed(timeline, evaluatePlayback(timeline, timeline.totalMs));
    expect(feed.map((i) => i.kind)).toEqual(["message", "tools", "message"]);
    const tools = feed[1];
    expect(tools?.kind === "tools" && tools.calls.map((c) => c.state)).toEqual(["done", "done"]);
  });

  it("hides queued tools and shows the running one", () => {
    const first = timeline.events.find((e) => e.kind === "tool_run");
    if (!first) throw new Error("no tool event");
    const feed = buildChatFeed(timeline, evaluatePlayback(timeline, first.startMs + 1));
    const tools = feed.find((i) => i.kind === "tools");
    expect(tools?.kind === "tools" && tools.calls).toEqual([{ index: 0, state: "running" }]);
  });
});
