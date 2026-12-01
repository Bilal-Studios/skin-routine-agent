"use client";

import { useEffect, useRef, useState } from "react";
import type { ToolStatus } from "../lib/playback.ts";
import type { ToolCallView } from "../lib/scenarios-view.ts";
import { theme } from "../theme.ts";

const copy = theme.copy.demo;
const app = theme.copy.app;

function StatusIcon({ state }: { state: ToolStatus }) {
  if (state === "running") return <span className="chip-spinner" aria-hidden="true" />;
  if (state === "error") {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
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
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface ToolChipRowProps {
  calls: { index: number; state: ToolStatus }[];
  toolCalls: ToolCallView[];
  scenarioId: string;
}

/**
 * One run of tool calls shown inline in the chat. Each chip glows while running, then shows a
 * check and its recorded latency. A finished chip opens a small popover with the plain-English
 * purpose and the truncated input/output JSON.
 */
export function ToolChipRow({ calls, toolCalls, scenarioId }: ToolChipRowProps) {
  const [open, setOpen] = useState<number | null>(null);
  const chipRefs = useRef(new Map<number, HTMLButtonElement>());
  const popoverId = `tool-pop-${scenarioId}-${calls[0]?.index ?? 0}`;
  const openCall = open !== null ? toolCalls[open] : undefined;

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const chip = chipRefs.current.get(open);
      setOpen(null);
      chip?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="chips">
      <ul className="chip-list">
        {calls.map(({ index, state }) => {
          const call = toolCalls[index];
          if (!call) return null;
          const canOpen = state === "done" || state === "error";
          const isOpen = open === index;
          return (
            <li key={call.id}>
              <button
                ref={(el) => {
                  if (el) chipRefs.current.set(index, el);
                  else chipRefs.current.delete(index);
                }}
                type="button"
                className="chip"
                data-state={state}
                disabled={!canOpen}
                aria-expanded={canOpen ? isOpen : undefined}
                aria-controls={canOpen && isOpen ? popoverId : undefined}
                aria-label={`${call.tool}, ${
                  state === "running"
                    ? copy.toolState.running
                    : state === "error"
                      ? copy.toolState.error
                      : call.latencyMs !== null
                        ? `${call.latencyMs} ms`
                        : copy.toolState.done
                }. ${app.toolDetails}`}
                onClick={() => setOpen(isOpen ? null : index)}
              >
                <StatusIcon state={state} />
                <code>{call.tool}</code>
                {state === "done" && call.latencyMs !== null ? (
                  <span className="chip-ms">{`${call.latencyMs} ms`}</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {openCall ? (
        <section id={popoverId} className="popover" aria-label={openCall.tool}>
          <div className="popover-head">
            <code className="mono">{openCall.tool}</code>
            <button
              type="button"
              className="popover-close"
              onClick={() => {
                const chip = open !== null ? chipRefs.current.get(open) : undefined;
                setOpen(null);
                chip?.focus();
              }}
            >
              {app.closeDetails}
            </button>
          </div>
          <p className="popover-purpose">
            {openCall.isError && openCall.errorMessage ? openCall.errorMessage : openCall.purpose}
          </p>
          <p className="popover-label mono">{copy.toolInputLabel}</p>
          <pre className="popover-pre">
            <code>{openCall.inputJson}</code>
          </pre>
          {openCall.inputTruncated ? <p className="caption muted">{copy.toolTruncated}</p> : null}
          <p className="popover-label mono">{copy.toolOutputLabel}</p>
          <pre className="popover-pre">
            <code>{openCall.outputJson}</code>
          </pre>
          {openCall.outputTruncated ? <p className="caption muted">{copy.toolTruncated}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
