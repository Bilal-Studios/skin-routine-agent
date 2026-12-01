import type { PlaybackSnapshot, PlaybackTimeline, ToolStatus, VisibleMessage } from "./playback.ts";

/**
 * Pure UI state helpers for the app shell: the Routine/Checks tabs, the mobile routine sheet,
 * and the chat feed that interleaves tool chips between messages. No DOM access here.
 */

export const TABS = ["routine", "checks"] as const;
export type Tab = (typeof TABS)[number];

/** Read the active tab from `?tab=` first, then the hash (`#checks`). Defaults to "routine". */
export function parseTab(search: string, hash: string): Tab {
  const param = new URLSearchParams(search).get("tab");
  if (param === "routine" || param === "checks") return param;
  const h = hash.replace(/^#/, "");
  if (h === "checks" || h === "routine") return h;
  return "routine";
}

/** URL for a tab, keeping any other query parameters. Routine is the default and drops `tab`. */
export function tabUrl(tab: Tab, pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  if (tab === "routine") params.delete("tab");
  else params.set("tab", tab);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ""}`;
}

/** WAI-ARIA tablist keyboard model: arrows wrap, Home/End jump. Returns null for other keys. */
export function tabForKey(current: Tab, key: string): Tab | null {
  const i = TABS.indexOf(current);
  const n = TABS.length;
  if (key === "ArrowRight" || key === "ArrowDown") return TABS[(i + 1) % n] ?? current;
  if (key === "ArrowLeft" || key === "ArrowUp") return TABS[(i - 1 + n) % n] ?? current;
  if (key === "Home") return TABS[0];
  if (key === "End") return TABS[n - 1] ?? current;
  return null;
}

export type SheetState = "collapsed" | "expanded";

export function toggleSheet(state: SheetState): SheetState {
  return state === "expanded" ? "collapsed" : "expanded";
}

/**
 * Where the sheet settles after a drag. `dy` is the finger travel in px (positive = down),
 * `velocity` in px/ms (positive = down). A quick flick wins; otherwise the sheet moves only
 * when dragged past a quarter of its travel.
 */
export function settleSheet(
  from: SheetState,
  dy: number,
  velocity: number,
  travel: number,
): SheetState {
  const FLICK = 0.5;
  if (velocity > FLICK) return "collapsed";
  if (velocity < -FLICK) return "expanded";
  const threshold = Math.max(24, travel / 4);
  if (from === "expanded" && dy > threshold) return "collapsed";
  if (from === "collapsed" && dy < -threshold) return "expanded";
  return from;
}

/** Clamp a drag offset to the sheet's travel, with a soft rubber band past either end. */
export function dragOffset(from: SheetState, dy: number, travel: number): number {
  const base = from === "expanded" ? 0 : travel;
  const raw = base + dy;
  if (raw < 0) return -Math.sqrt(-raw) * 2;
  if (raw > travel) return travel + Math.sqrt(raw - travel) * 2;
  return raw;
}

export type ChatItem =
  | { kind: "message"; message: VisibleMessage }
  | { kind: "tools"; id: string; calls: { index: number; state: ToolStatus }[] };

/**
 * Chat feed in timeline order: messages as they appear, with each run of tool calls shown as
 * one row of chips between the user message and the reply. Queued tools are not shown yet.
 */
export function buildChatFeed(timeline: PlaybackTimeline, snapshot: PlaybackSnapshot): ChatItem[] {
  const visible = new Map(snapshot.messages.map((m) => [m.id, m]));
  const items: ChatItem[] = [];
  for (const ev of timeline.events) {
    if (ev.kind === "tool_run") {
      const state = snapshot.toolStates[ev.callIndex] ?? "queued";
      if (state === "queued") continue;
      const last = items.at(-1);
      if (last?.kind === "tools") last.calls.push({ index: ev.callIndex, state });
      else items.push({ kind: "tools", id: ev.id, calls: [{ index: ev.callIndex, state }] });
      continue;
    }
    const message = visible.get(ev.id);
    if (message) items.push({ kind: "message", message });
  }
  return items;
}
