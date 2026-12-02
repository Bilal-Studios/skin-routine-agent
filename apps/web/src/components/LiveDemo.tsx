"use client";

import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildChatFeed } from "../lib/app-state.ts";
import { longDate } from "../lib/format.ts";
import { Markdown } from "../lib/markdown.tsx";
import { buildPlaybackTimeline, evaluatePlayback, nextStepMs } from "../lib/playback.ts";
import { conversationCostUsd, PRICES_CHECKED, usd } from "../lib/pricing.ts";
import type { ScenarioView } from "../lib/scenarios-view.ts";
import { fill, theme } from "../theme.ts";
import { announce } from "./announce.ts";
import { personaAvatarSrc } from "./PersonaRail.tsx";
import { ToolChipRow } from "./ToolChips.tsx";

const copy = theme.copy.demo;
const app = theme.copy.app;

/** Dispatched by the top-bar Restart button to replay the selected conversation. */
export const WATCH_DEMO_EVENT = "sra:watch-demo";

export interface LiveDemoProps {
  scenario: ScenarioView | undefined;
  basePath: string;
  /** Called with true once the recorded conversation has finished (the routine exists). */
  onReadyChange: (ready: boolean) => void;
  /** Persona picker shown in the chat header on phones. */
  picker?: ReactNode;
}

function UserAvatar({ src }: { src: string | null }) {
  if (src) {
    return (
      <span className="avatar avatar-photo" aria-hidden="true">
        {/* biome-ignore lint/performance/noImgElement: 192px static portrait, already sized; next/image adds nothing here */}
        <img src={src} alt="" width={64} height={64} decoding="async" />
      </span>
    );
  }
  return (
    <span className="avatar avatar-user" aria-hidden="true">
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
        <circle cx="10" cy="7" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M4 16.5c.9-3 3.2-4.5 6-4.5s5.1 1.5 6 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function AssistantAvatar({ basePath }: { basePath: string }) {
  return (
    <span className="avatar avatar-assistant avatar-photo" aria-hidden="true">
      {/* biome-ignore lint/performance/noImgElement: 192px static portrait, already sized; next/image adds nothing here */}
      <img src={`${basePath}/avatars/agent.webp`} alt="" width={64} height={64} decoding="async" />
    </span>
  );
}

export function LiveDemo({ scenario, basePath, onReadyChange, picker }: LiveDemoProps) {
  const timeline = useMemo(() => (scenario ? buildPlaybackTimeline(scenario) : null), [scenario]);
  const userAvatarSrc = scenario ? personaAvatarSrc(basePath, scenario) : null;
  const cost = scenario?.tokenUsage ? conversationCostUsd(scenario.tokenUsage) : null;

  // Default to the final state so SSR, no-JS, and reduced-motion visitors see the full conversation.
  const [currentMs, setCurrentMs] = useState<number>(() => timeline?.totalMs ?? 0);
  const currentMsRef = useRef(currentMs);
  currentMsRef.current = currentMs;
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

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

  const scrollToEnd = useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // First render shows the finished conversation (SSR, no-JS, behind the intro). Picking a
  // different recording afterwards plays it from the start instead of jumping to the result.
  const firstTimeline = useRef(true);
  useEffect(() => {
    stopLoops();
    if (firstTimeline.current || !timeline) {
      firstTimeline.current = false;
      setPlaying(false);
      setCurrentMs(timeline?.totalMs ?? 0);
      window.requestAnimationFrame(scrollToEnd);
      return;
    }
    setCurrentMs(0);
    setPlaying(true);
    announce(copy.started);
  }, [timeline, stopLoops, scrollToEnd]);

  const startFromBeginning = useCallback(() => {
    if (!timeline) return;
    stopLoops();
    setCurrentMs(0);
    setPlaying(true);
    announce(copy.started);
  }, [timeline, stopLoops]);

  useEffect(() => {
    const onWatch = () => startFromBeginning();
    window.addEventListener(WATCH_DEMO_EVENT, onWatch);
    return () => window.removeEventListener(WATCH_DEMO_EVENT, onWatch);
  }, [startFromBeginning]);

  const finish = useCallback(() => {
    setPlaying(false);
    announce(copy.complete);
  }, []);

  // Under reduced motion each step re-arms the timer from the current position.
  const stepFromMs = reducedMotion ? currentMs : 0;

  // Playback loop: rAF for normal motion, discrete jumps for reduced motion.
  useEffect(() => {
    if (!playing || !timeline) {
      stopLoops();
      return;
    }
    if (reducedMotion) {
      timerRef.current = window.setTimeout(
        () => {
          const next = nextStepMs(timeline, stepFromMs);
          if (next >= timeline.totalMs) {
            setCurrentMs(timeline.totalMs);
            finish();
          } else {
            setCurrentMs(next);
          }
        },
        Math.round(450 / speed),
      );
      return () => stopLoops();
    }
    // Track the position in a ref: React may run state updaters lazily, so the end check
    // must not depend on a value written inside one.
    let position = currentMsRef.current >= timeline.totalMs ? 0 : currentMsRef.current;
    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const delta = Math.min(100, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;
      position = Math.min(timeline.totalMs, position + delta * speed);
      setCurrentMs(position);
      if (position >= timeline.totalMs) {
        rafRef.current = null;
        lastFrameRef.current = null;
        finish();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => stopLoops();
  }, [playing, speed, reducedMotion, timeline, stopLoops, finish, stepFromMs]);

  const snapshot = useMemo(
    () => (timeline ? evaluatePlayback(timeline, currentMs, { reducedMotion }) : null),
    [timeline, currentMs, reducedMotion],
  );
  const feed = useMemo(
    () => (timeline && snapshot ? buildChatFeed(timeline, snapshot) : []),
    [timeline, snapshot],
  );

  const completed = snapshot?.completed ?? true;
  useEffect(() => {
    onReadyChange(completed);
  }, [completed, onReadyChange]);

  // Keep the newest message in view during playback, scrolling only the chat list.
  const scrollSignal =
    feed.length * 10000 +
    (snapshot?.messages.at(-1)?.text.length ?? 0) +
    (snapshot?.showTypingDots ? 1 : 0);
  useEffect(() => {
    if (!playing || scrollSignal < 0) return;
    scrollToEnd();
  }, [playing, scrollSignal, scrollToEnd]);

  if (!scenario || !timeline || !snapshot) {
    return (
      <aside className="convo" aria-labelledby="convo-title">
        <h2 id="convo-title" className="panel-title">
          {app.conversation}
        </h2>
        <p className="muted">{copy.empty}</p>
      </aside>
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
    announce(copy.started);
  }

  function handleSkip() {
    if (!timeline) return;
    stopLoops();
    setCurrentMs(timeline.totalMs);
    finish();
    window.requestAnimationFrame(scrollToEnd);
  }

  return (
    <aside className="convo" aria-labelledby="convo-title" data-playing={playing}>
      <div className="convo-head">
        {picker}
        <h2 id="convo-title" className={scenario.persona ? "sr-only" : "panel-title"}>
          {app.conversation}
        </h2>
        {scenario.persona ? (
          <div className="convo-who">
            {userAvatarSrc ? (
              // biome-ignore lint/performance/noImgElement: 192px static portrait, already sized; next/image adds nothing here
              <img className="convo-face" src={userAvatarSrc} alt="" width={96} height={96} />
            ) : null}
            <div className="convo-who-text">
              <p className="convo-name">{scenario.persona.name}</p>
              <p className="convo-sub caption">{scenario.persona.situation}</p>
            </div>
          </div>
        ) : (
          <p className="convo-sub caption">{scenario.description}</p>
        )}
        {scenario.recordingLabel || cost ? (
          <p className="convo-meta convo-meta-head caption">
            {scenario.recordingLabel ? <span>{scenario.recordingLabel}</span> : null}
            {cost ? (
              <span
                className="convo-cost mono"
                title={fill(app.apiCostTitle, { date: longDate(PRICES_CHECKED) })}
              >
                {fill(app.apiCost, { cost: usd(cost.total) })}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      <div ref={listRef} className="chat" role="log" aria-live="off" aria-label={app.conversation}>
        {feed.map((item) => {
          if (item.kind === "tools") {
            return (
              <ToolChipRow
                key={`${scenario.id}-${item.id}`}
                calls={item.calls}
                toolCalls={scenario.toolCalls}
                scenarioId={scenario.id}
              />
            );
          }
          const msg = item.message;
          const user = msg.role === "user";
          return (
            <div key={msg.id} className={user ? "msg msg-user" : "msg msg-assistant"}>
              {user ? <UserAvatar src={userAvatarSrc} /> : <AssistantAvatar basePath={basePath} />}
              <div className="bubble">
                <span className="sr-only">{`${user ? copy.roleUser : copy.roleClaude}: `}</span>
                {user ? (
                  <p>{msg.text}</p>
                ) : (
                  <div className="md">
                    <Markdown source={msg.text} tableClass="md-table" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {snapshot.showTypingDots ? (
          <div className="msg msg-assistant" data-typing="true">
            <AssistantAvatar basePath={basePath} />
            <div className="bubble bubble-typing" role="status" aria-label={copy.typingLabel}>
              <span className="typing-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="composer" aria-hidden="true">
        <div className="composer-field">
          {snapshot.composerText ? (
            <span className="composer-typed">
              {snapshot.composerText}
              <span className="composer-caret" />
            </span>
          ) : (
            <span className="composer-placeholder">{copy.composerPlaceholder}</span>
          )}
        </div>
        <span className="composer-send" data-active={snapshot.composerText ? "true" : undefined}>
          <svg
            viewBox="0 0 20 20"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M17 3 8.5 11.5M17 3l-5.5 14-3-5.5L3 8.5 17 3Z" />
          </svg>
        </span>
      </div>

      <fieldset className="playback">
        <legend className="sr-only">{app.playbackControls}</legend>
        <button type="button" className="ctl" onClick={handlePlayPause}>
          {playing ? (
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
              <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
              <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" fill="currentColor" />
            </svg>
          )}
          <span>{playing ? copy.pause : copy.play}</span>
        </button>
        <span className="ctl-sep" aria-hidden="true" />
        {([1, 2] as const).map((s) => (
          <Fragment key={s}>
            <button
              type="button"
              className="ctl ctl-speed mono"
              aria-pressed={speed === s}
              aria-label={`${copy.speedLabel} ${s}×`}
              onClick={() => setSpeed(s)}
            >
              {`${s}×`}
            </button>
          </Fragment>
        ))}
        <span className="ctl-sep" aria-hidden="true" />
        <button
          type="button"
          className="ctl"
          disabled={snapshot.completed && !playing}
          onClick={handleSkip}
        >
          {copy.skipToResult}
        </button>
      </fieldset>
      {scenario.recordingLabel || cost ? (
        <p className="convo-meta convo-meta-foot caption">
          {scenario.recordingLabel ? <span>{scenario.recordingLabel}</span> : null}
          {cost ? (
            <span
              className="convo-cost mono"
              title={fill(app.apiCostTitle, { date: longDate(PRICES_CHECKED) })}
            >
              {fill(app.apiCost, { cost: usd(cost.total) })}
            </span>
          ) : null}
        </p>
      ) : null}
    </aside>
  );
}
