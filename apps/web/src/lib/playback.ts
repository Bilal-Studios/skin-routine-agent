import type { ScenarioView } from "./scenarios-view.ts";

/**
 * Pure playback timeline builder and evaluator for the live demo chat + tool panel.
 *
 * Every visual state (composer typing text, visible messages, typing indicator dots,
 * per-tool queued/running/done/error status, and routine completion) is derived purely
 * from `(timeline, currentMs, reducedMotion)`.
 */

export type PlaybackEvent =
  | {
      kind: "user_type";
      id: string;
      turnIndex: number;
      text: string;
      startMs: number;
      endMs: number;
    }
  | {
      kind: "tool_run";
      id: string;
      turnIndex: number;
      callIndex: number;
      tool: string;
      isError: boolean;
      startMs: number;
      endMs: number;
    }
  | {
      kind: "assistant_reveal";
      id: string;
      turnIndex: number;
      messageIndex: number;
      text: string;
      startMs: number;
      endMs: number;
    };

export interface PlaybackTimeline {
  events: PlaybackEvent[];
  toolCount: number;
  toolErrors: boolean[];
  totalMs: number;
}

export type ToolStatus = "queued" | "running" | "done" | "error";

export interface VisibleMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  streaming: boolean;
}

export interface PlaybackSnapshot {
  composerText: string;
  messages: VisibleMessage[];
  showTypingDots: boolean;
  toolStates: ToolStatus[];
  runningToolIndex: number | null;
  completed: boolean;
}

const CHARS_PER_SEC = 35;
const USER_TYPE_MIN_MS = 320;
const USER_TYPE_MAX_MS = 1500;
const TOOL_MIN_MS = 400;
const TOOL_MAX_MS = 1500;
const TOOL_DEFAULT_MS = 600;
const TOOL_SCALE = 6;
const ASSISTANT_MIN_MS = 350;
const ASSISTANT_MAX_MS = 1200;
const ASSISTANT_MS_PER_WORD = 14;
const PAUSE_AFTER_SEND_MS = 180;
const PAUSE_BETWEEN_TOOLS_MS = 120;
const PAUSE_BEFORE_REPLY_MS = 140;
const PAUSE_BETWEEN_TURNS_MS = 450;

/** Composer typing duration: ~35 chars/s, capped at 1.5 s. */
export function composerTypeMs(text: string): number {
  const raw = Math.round((text.length / CHARS_PER_SEC) * 1000);
  return Math.min(USER_TYPE_MAX_MS, Math.max(USER_TYPE_MIN_MS, raw));
}

/** Scaled tool running duration: real ms scaled, clamped to [400 ms, 1500 ms]. */
export function scaledToolMs(recordedMs: number | null): number {
  if (recordedMs === null || !Number.isFinite(recordedMs)) return TOOL_DEFAULT_MS;
  return Math.min(TOOL_MAX_MS, Math.max(TOOL_MIN_MS, Math.round(recordedMs * TOOL_SCALE)));
}

/** Assistant message word-reveal duration: quick reveal capped at 1.2 s per message. */
export function assistantRevealMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(ASSISTANT_MAX_MS, Math.max(ASSISTANT_MIN_MS, words * ASSISTANT_MS_PER_WORD));
}

/**
 * Reveal a proportion (0..1) of an assistant message by word chunks while keeping `**`
 * bold markers balanced so Markdown never flashes raw asterisks mid-stream.
 */
export function revealMarkdownWords(text: string, progress: number): string {
  if (progress >= 1) return text;
  if (progress <= 0) return "";
  const tokens = text.match(/\S+\s*/g);
  if (!tokens || tokens.length === 0) return text;
  const count = Math.max(1, Math.ceil(tokens.length * progress));
  let slice = tokens.slice(0, count).join("").trimEnd();
  const boldMarkers = slice.match(/\*\*/g)?.length ?? 0;
  if (boldMarkers % 2 === 1) {
    slice += "**";
  }
  return slice;
}

/**
 * Build an ordered playback timeline for a recorded conversation:
 *   user message (typed in composer) -> tool calls in sequence (with typing dots) -> assistant reply -> next turn.
 * When a turn has a mid-turn assistant note alongside multiple tool calls, the mid-turn note
 * appears before the final tool call of that turn.
 */
export function buildPlaybackTimeline(
  scenario: Pick<ScenarioView, "turns" | "toolCalls">,
): PlaybackTimeline {
  const events: PlaybackEvent[] = [];
  let cursor = 0;

  for (let ti = 0; ti < scenario.turns.length; ti++) {
    const turn = scenario.turns[ti];
    if (!turn) continue;

    if (ti > 0) cursor += PAUSE_BETWEEN_TURNS_MS;

    // 1. User types into composer, then sends at endMs.
    const typeDur = composerTypeMs(turn.user);
    events.push({
      kind: "user_type",
      id: `t${ti}-user`,
      turnIndex: ti,
      text: turn.user,
      startMs: cursor,
      endMs: cursor + typeDur,
    });
    cursor += typeDur + PAUSE_AFTER_SEND_MS;

    // 2. Tool calls (and optional mid-turn assistant message before the last tool call).
    const hasMidAssistant = turn.assistant.length > 1 && turn.toolCallIndices.length > 1;
    const preTools = hasMidAssistant ? turn.toolCallIndices.slice(0, -1) : turn.toolCallIndices;
    const postTools = hasMidAssistant ? turn.toolCallIndices.slice(-1) : [];

    const pushTool = (callIndex: number) => {
      const tc = scenario.toolCalls[callIndex];
      if (!tc) return;
      const dur = scaledToolMs(tc.latencyMs);
      events.push({
        kind: "tool_run",
        id: `t${ti}-tool-${callIndex}`,
        turnIndex: ti,
        callIndex,
        tool: tc.tool,
        isError: tc.isError,
        startMs: cursor,
        endMs: cursor + dur,
      });
      cursor += dur + PAUSE_BETWEEN_TOOLS_MS;
    };

    for (const idx of preTools) pushTool(idx);

    if (hasMidAssistant) {
      for (let ai = 0; ai < turn.assistant.length - 1; ai++) {
        const msg = turn.assistant[ai];
        if (!msg) continue;
        const dur = assistantRevealMs(msg);
        events.push({
          kind: "assistant_reveal",
          id: `t${ti}-asst-${ai}`,
          turnIndex: ti,
          messageIndex: ai,
          text: msg,
          startMs: cursor,
          endMs: cursor + dur,
        });
        cursor += dur + PAUSE_BEFORE_REPLY_MS;
      }
      for (const idx of postTools) pushTool(idx);
    }

    // 3. Final assistant reply of the turn.
    const finalIndices = hasMidAssistant
      ? [turn.assistant.length - 1]
      : turn.assistant.map((_, i) => i);

    if (finalIndices.length > 0 && turn.toolCallIndices.length > 0) {
      cursor += PAUSE_BEFORE_REPLY_MS;
    }

    for (const ai of finalIndices) {
      const msg = turn.assistant[ai];
      if (!msg) continue;
      const dur = assistantRevealMs(msg);
      events.push({
        kind: "assistant_reveal",
        id: `t${ti}-asst-${ai}`,
        turnIndex: ti,
        messageIndex: ai,
        text: msg,
        startMs: cursor,
        endMs: cursor + dur,
      });
      cursor += dur;
    }
  }

  return {
    events,
    toolCount: scenario.toolCalls.length,
    toolErrors: scenario.toolCalls.map((tc) => tc.isError),
    totalMs: cursor,
  };
}

/**
 * Derive the complete chat + tool panel visual state at a given timestamp `currentMs`.
 * Under `reducedMotion`, typing and word-chunk streaming are skipped (each event snaps cleanly).
 */
export function evaluatePlayback(
  timeline: PlaybackTimeline,
  currentMs: number,
  options?: { reducedMotion?: boolean },
): PlaybackSnapshot {
  const reduced = options?.reducedMotion ?? false;
  const clamped = Math.max(0, Math.min(currentMs, timeline.totalMs));
  const messages: VisibleMessage[] = [];
  const toolStates: ToolStatus[] = Array.from({ length: timeline.toolCount }, () => "queued");
  let composerText = "";
  let runningToolIndex: number | null = null;
  let showTypingDots = false;

  for (const ev of timeline.events) {
    if (ev.kind === "user_type") {
      if (clamped >= ev.endMs) {
        messages.push({ id: ev.id, role: "user", text: ev.text, streaming: false });
      } else if (clamped >= ev.startMs && !reduced) {
        const progress = (clamped - ev.startMs) / Math.max(1, ev.endMs - ev.startMs);
        const chars = Math.max(1, Math.ceil(ev.text.length * progress));
        composerText = ev.text.slice(0, chars);
      } else if (clamped > ev.startMs && reduced) {
        messages.push({ id: ev.id, role: "user", text: ev.text, streaming: false });
      }
    } else if (ev.kind === "tool_run") {
      if (clamped >= ev.endMs) {
        toolStates[ev.callIndex] = ev.isError ? "error" : "done";
      } else if (clamped >= ev.startMs) {
        toolStates[ev.callIndex] = "running";
        runningToolIndex = ev.callIndex;
        showTypingDots = true;
      }
    } else if (ev.kind === "assistant_reveal") {
      if (clamped >= ev.endMs) {
        messages.push({ id: ev.id, role: "assistant", text: ev.text, streaming: false });
      } else if (clamped >= ev.startMs) {
        const progress = reduced ? 1 : (clamped - ev.startMs) / Math.max(1, ev.endMs - ev.startMs);
        messages.push({
          id: ev.id,
          role: "assistant",
          text: revealMarkdownWords(ev.text, progress),
          streaming: !reduced,
        });
      }
    }
  }

  // Keep the typing indicator alive briefly between consecutive tools or right before a reply starts.
  if (!showTypingDots && clamped > 0 && clamped < timeline.totalMs) {
    const prevEvent = [...timeline.events].reverse().find((ev) => ev.endMs <= clamped);
    const nextEvent = timeline.events.find((ev) => ev.startMs > clamped);
    if (
      prevEvent &&
      nextEvent &&
      (prevEvent.kind === "user_type" || prevEvent.kind === "tool_run") &&
      (nextEvent.kind === "tool_run" || nextEvent.kind === "assistant_reveal")
    ) {
      showTypingDots = true;
    }
  }

  return {
    composerText,
    messages,
    showTypingDots,
    toolStates,
    runningToolIndex,
    completed: clamped >= timeline.totalMs,
  };
}

/** Next event completion timestamp after `currentMs` (used for instant stepping under reduced motion). */
export function nextStepMs(timeline: PlaybackTimeline, currentMs: number): number {
  for (const ev of timeline.events) {
    if (ev.endMs > currentMs + 1) return ev.endMs;
  }
  return timeline.totalMs;
}
