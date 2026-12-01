"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { ChipView } from "../lib/transcript.ts";
import { theme } from "../theme.ts";
import { announce } from "./announce.ts";

export interface DemoReplayProps {
  meta: string;
  durationMs: number | null;
  userPrompt: string;
  chips: ChipView[];
  midMessage: string | null;
  midAfter: number;
  summary: string | null;
  /** Server-rendered full reply, or null when the recording has none. */
  fullReply: ReactNode;
  /** Server-rendered routine card body (below its heading). */
  routineBody: ReactNode;
}

const { motion } = theme;
const copy = theme.copy.demo;
const clamp = (v: number) => Math.min(motion.callMaxMs, Math.max(motion.callMinMs, v));

/** Hold per call: verified call timing, else the recorded total spread evenly, else 240 ms. */
export function holdMs(chip: ChipView, durationMs: number | null, count: number): number {
  if (chip.timingMs !== null) return clamp(chip.timingMs);
  if (durationMs !== null && count > 0) return clamp(durationMs / count);
  return motion.messageHoldMs;
}

function Chip({ chip, state }: { chip: ChipView; state: "hidden" | "shown" | "active" }) {
  return (
    <li className="chip" data-state={state} aria-hidden={state === "hidden" ? true : undefined}>
      <code className="chip-tool">{chip.tool}</code>
      <span className="chip-meta">
        {chip.context}
        {" · "}
        {chip.error ? (
          <>
            <span className="chip-error">{copy.toolError}</span>
            {" · "}
          </>
        ) : null}
        {chip.timingMs !== null ? (
          <span className="mono">{`${chip.timingMs} ms`}</span>
        ) : (
          <>
            <span aria-hidden="true">{copy.noTiming}</span>
            <span className="sr-only">{copy.noTimingSr}</span>
          </>
        )}
      </span>
    </li>
  );
}

export function DemoReplay(props: DemoReplayProps) {
  const { chips, midMessage, midAfter, durationMs } = props;
  const total = chips.length;
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(total);
  const [active, setActive] = useState<number | null>(null);
  const [midShown, setMidShown] = useState(true);
  const [finalShown, setFinalShown] = useState(true);
  const [routineMin, setRoutineMin] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const routineRef = useRef<HTMLDivElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  const complete = useCallback(
    (say: boolean) => {
      clearTimers();
      setShown(total);
      setActive(null);
      setMidShown(true);
      setFinalShown(true);
      setPlaying(false);
      setRoutineMin(null);
      if (say) announce(copy.complete);
    },
    [clearTimers, total],
  );

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!playing) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      if (query.matches) complete(true);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [playing, complete]);

  function onReplay() {
    if (playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      complete(true);
      return;
    }
    clearTimers();
    setRoutineMin(routineRef.current?.offsetHeight ?? null);
    if (detailsRef.current) detailsRef.current.open = false;
    setShown(0);
    setActive(null);
    setMidShown(false);
    setFinalShown(false);
    setPlaying(true);
    announce(copy.started);

    const at = (ms: number, fn: () => void) => {
      timers.current.push(window.setTimeout(fn, ms));
    };
    let t = motion.replayStartMs;
    chips.forEach((chip, i) => {
      at(t, () => {
        setShown(i + 1);
        setActive(i);
      });
      t += holdMs(chip, durationMs, total);
      if (midMessage !== null && i + 1 === midAfter && i < total - 1) {
        at(t, () => {
          setMidShown(true);
          setActive(null);
        });
        t += motion.messageHoldMs;
      }
    });
    at(t, () => complete(true));
  }

  const chipState = (i: number) => (i >= shown ? "hidden" : i === active ? "active" : "shown");
  const split = midMessage !== null ? Math.min(midAfter, total) : total;
  const first = chips.slice(0, split);
  const rest = chips.slice(split);
  const slot = (visible: boolean) => ({
    className: visible ? "slot" : "slot slot-hidden",
    "aria-hidden": visible ? undefined : true,
  });

  return (
    <div className="split">
      <section className="panel" aria-labelledby="demo-title">
        <div className="panel-head">
          <h2 id="demo-title" tabIndex={-1}>
            {theme.copy.section.demo}
          </h2>
          <button type="button" className="button" onClick={onReplay}>
            {playing ? copy.showFull : copy.replay}
          </button>
        </div>
        <p className="caption meta">{props.meta}</p>

        <div className="message">
          <p className="role">{copy.roleUser}</p>
          <p className="inset prompt">{props.userPrompt}</p>
        </div>

        <h3 className="label ledger-label" id="tool-calls-label">
          {copy.toolCalls}
        </h3>
        <ol className="ledger" aria-labelledby="tool-calls-label">
          {first.map((chip, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the ledger order is fixed
            <Chip key={i} chip={chip} state={chipState(i)} />
          ))}
        </ol>
        {midMessage !== null ? (
          <div {...slot(midShown)}>
            <div className="message">
              <p className="role">{copy.roleClaude}</p>
              <p>{midMessage}</p>
            </div>
          </div>
        ) : null}
        {rest.length > 0 ? (
          <ol className="ledger" start={split + 1} aria-labelledby="tool-calls-label">
            {rest.map((chip, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the ledger order is fixed
              <Chip key={i} chip={chip} state={chipState(split + i)} />
            ))}
          </ol>
        ) : null}

        <div {...slot(finalShown)}>
          {props.summary !== null ? (
            <div className="message">
              <p className="role">{copy.roleSummary}</p>
              <p>{props.summary}</p>
            </div>
          ) : null}
          {props.fullReply !== null ? (
            <details className="reply" ref={detailsRef}>
              <summary>{copy.readFull}</summary>
              <div className="reply-body">{props.fullReply}</div>
            </details>
          ) : null}
        </div>
      </section>

      <section className="panel routine" aria-labelledby="routine-title">
        <h2 id="routine-title">{theme.copy.section.routine}</h2>
        <div
          ref={routineRef}
          style={routineMin !== null ? { minBlockSize: `${routineMin}px` } : undefined}
        >
          {finalShown ? (
            props.routineBody
          ) : (
            <p className="muted waiting">{theme.copy.routine.waiting}</p>
          )}
        </div>
      </section>
    </div>
  );
}
