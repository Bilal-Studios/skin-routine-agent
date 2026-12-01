"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { euro } from "../lib/format.ts";
import { Markdown } from "../lib/markdown.tsx";
import { buildPlaybackTimeline, evaluatePlayback, nextStepMs } from "../lib/playback.ts";
import type { ScenarioView } from "../lib/scenarios-view.ts";
import { fill, theme } from "../theme.ts";
import { announce } from "./announce.ts";
import { ToolPanel } from "./ToolPanel.tsx";

const copy = theme.copy.demo;

export const WATCH_DEMO_EVENT = "sra:watch-demo";

export interface LiveDemoProps {
  scenarios: ScenarioView[];
  selectedIndex: number;
  onSelectScenario: (index: number) => void;
  onPlaybackComplete: () => void;
  onPlaybackActiveChange?: (active: boolean) => void;
}

export function LiveDemo({
  scenarios,
  selectedIndex,
  onSelectScenario,
  onPlaybackComplete,
  onPlaybackActiveChange,
}: LiveDemoProps) {
  const scenario = scenarios[selectedIndex] ?? scenarios[0];
  const timeline = useMemo(() => (scenario ? buildPlaybackTimeline(scenario) : null), [scenario]);

  // Default to the final state so SSR, no-JS, and reduced-motion visitors see the full conversation.
  const [currentMs, setCurrentMs] = useState<number>(() => timeline?.totalMs ?? 0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  // Sync reduced-motion media query.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const stopLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lastFrameRef.current = null;
  }, []);

  // Reset cleanly whenever the selected scenario changes.
  useEffect(() => {
    stopLoops();
    setPlaying(false);
    setCurrentMs(timeline?.totalMs ?? 0);
    onPlaybackActiveChange?.(false);
  }, [timeline, stopLoops, onPlaybackActiveChange]);

  const startFromBeginning = useCallback(() => {
    if (!timeline) return;
    stopLoops();
    setCurrentMs(0);
    setPlaying(true);
    onPlaybackActiveChange?.(true);
    announce(copy.started);
  }, [timeline, stopLoops, onPlaybackActiveChange]);

  // Hero "Watch a conversation" button triggers playback via custom event.
  useEffect(() => {
    const onWatch = () => {
      startFromBeginning();
    };
    window.addEventListener(WATCH_DEMO_EVENT, onWatch);
    return () => window.removeEventListener(WATCH_DEMO_EVENT, onWatch);
  }, [startFromBeginning]);

  // Playback loop (rAF for normal motion, clean discrete jumps for reduced motion).
  useEffect(() => {
    if (!playing || !timeline) {
      stopLoops();
      return;
    }

    if (reducedMotion) {
      timerRef.current = window.setTimeout(
        () => {
          setCurrentMs((prev) => {
            const next = nextStepMs(timeline, prev);
            if (next >= timeline.totalMs) {
              setPlaying(false);
              onPlaybackActiveChange?.(false);
              onPlaybackComplete();
              announce(copy.complete);
              return timeline.totalMs;
            }
            return next;
          });
        },
        Math.round(450 / speed),
      );
      return () => stopLoops();
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = Math.min(100, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;

      let finished = false;
      setCurrentMs((prev) => {
        const next = prev + delta * speed;
        if (next >= timeline.totalMs) {
          finished = true;
          return timeline.totalMs;
        }
        return next;
      });

      if (finished) {
        stopLoops();
        setPlaying(false);
        onPlaybackActiveChange?.(false);
        onPlaybackComplete();
        announce(copy.complete);
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => stopLoops();
  }, [
    playing,
    speed,
    reducedMotion,
    timeline,
    stopLoops,
    onPlaybackComplete,
    onPlaybackActiveChange,
  ]);

  const snapshot = useMemo(() => {
    if (!timeline) return null;
    return evaluatePlayback(timeline, currentMs, { reducedMotion });
  }, [timeline, currentMs, reducedMotion]);

  // Auto-scroll the chat list container (without scrolling the page) during playback.
  const scrollSignal =
    (snapshot?.messages.length ?? 0) * 10000 +
    (snapshot?.messages.at(-1)?.text.length ?? 0) +
    (snapshot?.showTypingDots ? 1 : 0);
  useEffect(() => {
    if (!playing || scrollSignal < 0) return;
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [playing, scrollSignal]);

  if (!scenario || !timeline || !snapshot) {
    return (
      <section className="demo-section" aria-labelledby="demo-title">
        <h2 id="demo-title" tabIndex={-1}>
          {theme.copy.section.demo}
        </h2>
        <p className="muted">{copy.empty}</p>
      </section>
    );
  }

  function handlePlayPause() {
    if (!timeline) return;
    if (playing) {
      stopLoops();
      setPlaying(false);
      announce(copy.paused);
      return;
    }
    if (currentMs >= timeline.totalMs) {
      startFromBeginning();
      return;
    }
    setPlaying(true);
    onPlaybackActiveChange?.(true);
    announce(copy.started);
  }

  function handleRestart() {
    startFromBeginning();
  }

  function handleSkip() {
    if (!timeline) return;
    stopLoops();
    setPlaying(false);
    setCurrentMs(timeline.totalMs);
    onPlaybackActiveChange?.(false);
    onPlaybackComplete();
    announce(copy.complete);
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }

  function handleScenarioPick(index: number) {
    if (index === selectedIndex) return;
    stopLoops();
    setPlaying(false);
    onSelectScenario(index);
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }

  const caption =
    scenario.budgetEur !== null
      ? fill(copy.scenarioCaption, {
          description: scenario.description,
          budget: euro(scenario.budgetEur),
        })
      : fill(copy.scenarioCaptionNoBudget, { description: scenario.description });

  const progressPct =
    timeline.totalMs > 0 ? Math.min(100, Math.round((currentMs / timeline.totalMs) * 100)) : 100;

  return (
    <section id="demo" className="demo-section" aria-labelledby="demo-title">
      <div className="demo-top">
        <h2 id="demo-title" tabIndex={-1}>
          {theme.copy.section.demo}
        </h2>
        {scenarios.length > 1 ? (
          <fieldset className="scenario-picker">
            <legend className="sr-only">{copy.scenarioLabel}</legend>
            {scenarios.map((item, i) => (
              <button
                key={item.id}
                type="button"
                className="scenario-tab"
                aria-pressed={i === selectedIndex}
                onClick={() => handleScenarioPick(i)}
              >
                {item.label}
              </button>
            ))}
          </fieldset>
        ) : null}
        <p className="caption muted scenario-caption">{caption}</p>
      </div>

      <div className="app-window" data-playing={playing ? "true" : "false"}>
        <div className="window-bar">
          <span className="window-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <p className="window-title mono">{copy.windowTitle}</p>
          <span className="window-progress mono" aria-hidden="true">
            {`${progressPct}%`}
          </span>
        </div>

        <div className="window-body">
          <div className="chat-pane">
            <div
              ref={listRef}
              className="chat-messages"
              role="log"
              aria-live="off"
              aria-label={copy.windowTitle}
            >
              {snapshot.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "user" ? "chat-row chat-row-user" : "chat-row chat-row-assistant"
                  }
                >
                  {msg.role === "assistant" ? (
                    <span className="chat-avatar mono" aria-hidden="true">
                      {copy.avatarLabel}
                    </span>
                  ) : null}
                  <div
                    className={
                      msg.role === "user"
                        ? "chat-bubble chat-bubble-user"
                        : "chat-bubble chat-bubble-assistant"
                    }
                  >
                    <span className="sr-only">
                      {msg.role === "user" ? `${copy.roleUser}: ` : `${copy.roleClaude}: `}
                    </span>
                    {msg.role === "user" ? (
                      <p>{msg.text}</p>
                    ) : (
                      <div className="chat-md">
                        <Markdown source={msg.text} tableClass="chat-table" />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {snapshot.showTypingDots ? (
                <div className="chat-row chat-row-assistant" data-typing="true">
                  <span className="chat-avatar mono" aria-hidden="true">
                    {copy.avatarLabel}
                  </span>
                  <div
                    className="chat-bubble chat-bubble-assistant chat-bubble-typing"
                    role="status"
                    aria-label={copy.typingLabel}
                  >
                    <span className="typing-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="chat-composer" aria-hidden="true">
              <div className="composer-input">
                {snapshot.composerText ? (
                  <span className="composer-typed">
                    {snapshot.composerText}
                    <span className="composer-caret" />
                  </span>
                ) : (
                  <span className="composer-placeholder">{copy.composerPlaceholder}</span>
                )}
              </div>
              <span
                className={
                  snapshot.composerText ? "composer-send composer-send-active" : "composer-send"
                }
              >
                <svg
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M8 12.5V3.5M4 7.5 8 3.5l4 4" />
                </svg>
              </span>
            </div>
          </div>

          <ToolPanel
            toolCalls={scenario.toolCalls}
            toolStates={snapshot.toolStates}
            totalToolMs={scenario.totalToolMs}
            fullAnswerMs={scenario.fullAnswerMs}
            scenarioId={scenario.id}
          />
        </div>
      </div>

      <div className="demo-controls">
        <div className="demo-controls-group">
          <button type="button" className="button button-primary" onClick={handlePlayPause}>
            {playing ? copy.pause : copy.play}
          </button>
          <button type="button" className="button" onClick={handleRestart}>
            {copy.restart}
          </button>
        </div>
        <div className="demo-controls-group">
          <fieldset className="speed-toggle">
            <legend className="sr-only">{copy.speedLabel}</legend>
            <button
              type="button"
              className="speed-btn mono"
              aria-pressed={speed === 1}
              onClick={() => setSpeed(1)}
            >
              1×
            </button>
            <button
              type="button"
              className="speed-btn mono"
              aria-pressed={speed === 2}
              onClick={() => setSpeed(2)}
            >
              2×
            </button>
          </fieldset>
          <button
            type="button"
            className="button"
            disabled={snapshot.completed && !playing}
            onClick={handleSkip}
          >
            {copy.skipToResult}
          </button>
        </div>
      </div>
    </section>
  );
}
