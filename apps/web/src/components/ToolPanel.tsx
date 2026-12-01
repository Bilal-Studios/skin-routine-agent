"use client";

import { useState } from "react";
import { count } from "../lib/format.ts";
import type { ToolStatus } from "../lib/playback.ts";
import type { ToolCallView } from "../lib/scenarios-view.ts";
import { fill, theme } from "../theme.ts";

const copy = theme.copy.demo;

export interface ToolPanelProps {
  toolCalls: ToolCallView[];
  toolStates: ToolStatus[];
  totalToolMs: number | null;
  fullAnswerMs: number | null;
  /** Reset key (scenario ID) so expanded cards collapse cleanly on scenario switch. */
  scenarioId: string;
}

function StatusIcon({ state }: { state: ToolStatus }) {
  if (state === "running") {
    return <span className="tool-spinner" aria-hidden="true" />;
  }
  if (state === "done") {
    return (
      <svg
        className="tool-icon tool-icon-ok"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M3.5 8.5 6.5 11.5 12.5 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (state === "error") {
    return (
      <svg
        className="tool-icon tool-icon-error"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return <span className="tool-dot" aria-hidden="true" />;
}

function formatFooter(
  callsCount: number,
  totalToolMs: number | null,
  fullAnswerMs: number | null,
): string {
  const totalSec = fullAnswerMs !== null ? (fullAnswerMs / 1000).toFixed(1) : null;
  if (totalToolMs !== null && totalSec !== null) {
    return fill(copy.toolFooter, {
      calls: count(callsCount),
      toolMs: count(totalToolMs),
      totalSec,
    });
  }
  if (totalSec !== null) {
    return fill(copy.toolFooterNoToolsMs, {
      calls: count(callsCount),
      totalSec,
    });
  }
  return `${count(callsCount)} calls`;
}

function JsonDrawer({ call }: { call: ToolCallView }) {
  return (
    <div className="tool-json">
      <div className="tool-json-block">
        <p className="tool-json-label mono">{copy.toolInputLabel}</p>
        <pre className="tool-pre">
          <code>{call.inputJson}</code>
        </pre>
        {call.inputTruncated ? <p className="caption muted">{copy.toolTruncated}</p> : null}
      </div>
      <div className="tool-json-block">
        <p className="tool-json-label mono">{copy.toolOutputLabel}</p>
        <pre className="tool-pre">
          <code>{call.outputJson}</code>
        </pre>
        {call.outputTruncated ? <p className="caption muted">{copy.toolTruncated}</p> : null}
      </div>
    </div>
  );
}

export function ToolPanel({
  toolCalls,
  toolStates,
  totalToolMs,
  fullAnswerMs,
  scenarioId,
}: ToolPanelProps) {
  const [expanded, setExpanded] = useState<{ scenarioId: string; id: string } | null>(null);
  const activeId = expanded?.scenarioId === scenarioId ? expanded.id : null;
  const activeCall = activeId ? (toolCalls.find((c) => c.id === activeId) ?? null) : null;

  function toggle(id: string, state: ToolStatus) {
    if (state !== "done" && state !== "error") return;
    setExpanded((prev) =>
      prev?.scenarioId === scenarioId && prev.id === id ? null : { scenarioId, id },
    );
  }

  const footerText = formatFooter(toolCalls.length, totalToolMs, fullAnswerMs);

  return (
    <aside className="tool-panel" aria-labelledby="tool-panel-title">
      <div className="tool-panel-head">
        <h3 id="tool-panel-title" className="tool-panel-title">
          {copy.toolCalls}
        </h3>
        <span className="mono caption muted">{toolCalls.length}</span>
      </div>

      {/* Desktop vertical cards */}
      <ol className="tool-list">
        {toolCalls.map((call, i) => {
          const state: ToolStatus = toolStates[i] ?? "queued";
          const canInspect = state === "done" || state === "error";
          const isOpen = canInspect && activeId === call.id;
          const panelId = `json-${call.id}`;

          return (
            <li key={call.id} className="tool-card" data-state={state}>
              <button
                type="button"
                className="tool-card-btn"
                disabled={!canInspect}
                aria-expanded={canInspect ? isOpen : undefined}
                aria-controls={canInspect ? panelId : undefined}
                onClick={() => toggle(call.id, state)}
              >
                <span className="tool-card-top">
                  <span className="tool-card-name">
                    <StatusIcon state={state} />
                    <code className="tool-name">{call.tool}</code>
                  </span>
                  <span className="tool-card-status mono">
                    {state === "done" && call.latencyMs !== null
                      ? `${call.latencyMs} ms`
                      : state === "done"
                        ? copy.toolState.done
                        : state === "running"
                          ? copy.toolState.running
                          : state === "error"
                            ? copy.toolState.error
                            : copy.toolState.queued}
                  </span>
                </span>
                <span className="tool-card-purpose">
                  {state === "error" && call.errorMessage ? call.errorMessage : call.purpose}
                </span>
              </button>
              {isOpen ? (
                <div id={panelId} className="tool-card-drawer">
                  <JsonDrawer call={call} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      {/* Mobile (<960px) horizontal pill strip */}
      <div className="tool-strip-wrap">
        <ol className="tool-strip" aria-label={copy.toolCalls}>
          {toolCalls.map((call, i) => {
            const state: ToolStatus = toolStates[i] ?? "queued";
            const canInspect = state === "done" || state === "error";
            const isOpen = canInspect && activeId === call.id;
            return (
              <li key={call.id} className="tool-pill-item">
                <button
                  type="button"
                  className="tool-pill"
                  data-state={state}
                  data-open={isOpen ? "true" : undefined}
                  disabled={!canInspect}
                  aria-expanded={canInspect ? isOpen : undefined}
                  onClick={() => toggle(call.id, state)}
                >
                  <StatusIcon state={state} />
                  <code className="tool-pill-name">{call.tool}</code>
                  {state === "done" && call.latencyMs !== null ? (
                    <span className="mono tool-pill-ms">{`${call.latencyMs}ms`}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ol>
        {activeCall ? (
          <div className="tool-strip-drawer">
            <div className="tool-strip-drawer-head">
              <code className="mono">{activeCall.tool}</code>
              <button type="button" className="tool-close-btn" onClick={() => setExpanded(null)}>
                {copy.toolCollapseLabel}
              </button>
            </div>
            <JsonDrawer call={activeCall} />
          </div>
        ) : null}
      </div>

      <p className="tool-panel-footer mono caption">{footerText}</p>
    </aside>
  );
}
