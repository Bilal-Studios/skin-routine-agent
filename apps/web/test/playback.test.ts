import { describe, expect, it } from "vitest";
import {
  assistantRevealMs,
  buildPlaybackTimeline,
  composerTypeMs,
  evaluatePlayback,
  nextStepMs,
  revealMarkdownWords,
  scaledToolMs,
} from "../src/lib/playback.ts";
import type { ScenarioView } from "../src/lib/scenarios-view.ts";

const sampleScenario: Pick<ScenarioView, "turns" | "toolCalls"> = {
  turns: [
    {
      user: "Oily skin with breakouts. Budget €40.",
      toolCallIndices: [0],
      assistant: ["Are you **pregnant or breastfeeding**?"],
      wallMs: 5000,
    },
    {
      user: "No, not pregnant. Please build it.",
      toolCallIndices: [1, 2],
      assistant: ["Checking for a lighter moisturiser.", "Here is your **checked routine**."],
      wallMs: 12000,
    },
  ],
  toolCalls: [
    {
      id: "tc-0",
      turnIndex: 0,
      tool: "profile_skin",
      purpose: "Reads your skin profile",
      latencyMs: 40,
      isError: false,
      errorMessage: null,
      inputJson: "{}",
      inputTruncated: false,
      outputJson: "{}",
      outputTruncated: false,
    },
    {
      id: "tc-1",
      turnIndex: 1,
      tool: "build_routine",
      purpose: "Builds the routine",
      latencyMs: 120,
      isError: false,
      errorMessage: null,
      inputJson: "{}",
      inputTruncated: false,
      outputJson: "{}",
      outputTruncated: false,
    },
    {
      id: "tc-2",
      turnIndex: 1,
      tool: "search_products",
      purpose: "Searches the catalogue",
      latencyMs: 380,
      isError: true,
      errorMessage: "Catalogue lookup error",
      inputJson: "{}",
      inputTruncated: false,
      outputJson: "{}",
      outputTruncated: false,
    },
  ],
};

describe("playback timeline builder", () => {
  it("clamps composer typing, scaled tool durations and assistant reveals to spec bounds", () => {
    expect(composerTypeMs("Hi")).toBeGreaterThanOrEqual(320);
    expect(composerTypeMs("x".repeat(500))).toBe(1500);

    expect(scaledToolMs(10)).toBe(400);
    expect(scaledToolMs(100)).toBe(600);
    expect(scaledToolMs(500)).toBe(1500);
    expect(scaledToolMs(null)).toBe(600);

    expect(assistantRevealMs("Short reply.")).toBeGreaterThanOrEqual(350);
    expect(assistantRevealMs("word ".repeat(300))).toBe(1200);
  });

  it("orders user typing, tool runs, mid-turn notes and assistant replies monotonically", () => {
    const timeline = buildPlaybackTimeline(sampleScenario);
    expect(timeline.events.map((e) => e.kind)).toEqual([
      "user_type",
      "tool_run",
      "assistant_reveal",
      "user_type",
      "tool_run",
      "assistant_reveal",
      "tool_run",
      "assistant_reveal",
    ]);

    for (let i = 0; i < timeline.events.length; i++) {
      const ev = timeline.events[i];
      const prev = timeline.events[i - 1];
      expect(ev).toBeDefined();
      if (!ev) continue;
      expect(ev.endMs).toBeGreaterThan(ev.startMs);
      if (prev) {
        expect(ev.startMs).toBeGreaterThanOrEqual(prev.endMs);
      }
    }
    expect(timeline.totalMs).toBe(timeline.events.at(-1)?.endMs);
  });

  it("evaluates typing composer, running tool + typing dots, error state, and final state", () => {
    const timeline = buildPlaybackTimeline(sampleScenario);

    // Mid-way through first user typing: composer has partial text, no sent messages yet.
    const firstUser = timeline.events[0];
    expect(firstUser?.kind).toBe("user_type");
    if (firstUser) {
      const midType = evaluatePlayback(timeline, (firstUser.startMs + firstUser.endMs) / 2);
      expect(midType.composerText.length).toBeGreaterThan(0);
      expect(midType.composerText.length).toBeLessThan(sampleScenario.turns[0]?.user.length ?? 0);
      expect(midType.messages).toHaveLength(0);
      expect(midType.showTypingDots).toBe(false);
    }

    // Mid-way through first tool run: user message is sent, tool 0 is running, typing dots visible.
    const firstTool = timeline.events[1];
    expect(firstTool?.kind).toBe("tool_run");
    if (firstTool) {
      const midTool = evaluatePlayback(timeline, (firstTool.startMs + firstTool.endMs) / 2);
      expect(midTool.composerText).toBe("");
      expect(midTool.messages).toHaveLength(1);
      expect(midTool.showTypingDots).toBe(true);
      expect(midTool.runningToolIndex).toBe(0);
      expect(midTool.toolStates).toEqual(["running", "queued", "queued"]);
      expect(midTool.completed).toBe(false);
    }

    // At the end: all messages visible, tools done/error, completed true.
    const final = evaluatePlayback(timeline, timeline.totalMs);
    expect(final.completed).toBe(true);
    expect(final.showTypingDots).toBe(false);
    expect(final.composerText).toBe("");
    expect(final.messages).toHaveLength(5);
    expect(final.toolStates).toEqual(["done", "done", "error"]);
  });

  it("supports reduced motion with instant step jumps and balanced bold markdown reveals", () => {
    const timeline = buildPlaybackTimeline(sampleScenario);
    const firstUser = timeline.events[0];
    expect(firstUser).toBeDefined();
    if (!firstUser) return;
    const mid = evaluatePlayback(timeline, (firstUser.startMs + firstUser.endMs) / 2, {
      reducedMotion: true,
    });
    expect(mid.composerText).toBe("");
    expect(mid.messages).toHaveLength(1);

    // Stepping advances cleanly through every event boundary.
    let cursor = 0;
    let steps = 0;
    while (cursor < timeline.totalMs) {
      cursor = nextStepMs(timeline, cursor);
      steps++;
    }
    expect(steps).toBe(timeline.events.length);

    // Partial bold reveal balances unmatched `**`.
    const partial = revealMarkdownWords("Hello **bold words here** end", 0.5);
    expect((partial.match(/\*\*/g)?.length ?? 0) % 2).toBe(0);
  });
});
