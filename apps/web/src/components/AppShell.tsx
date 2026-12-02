"use client";

import type { Category } from "@skin-routine-agent/core";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  dragOffset,
  parseTab,
  type SheetState,
  settleSheet,
  type Tab,
  tabForKey,
  tabUrl,
  toggleSheet,
} from "../lib/app-state.ts";
import { euro } from "../lib/format.ts";
import type { ScenarioView } from "../lib/scenarios-view.ts";
import { fill, theme } from "../theme.ts";
import { LiveDemo, WATCH_DEMO_EVENT } from "./LiveDemo.tsx";
import { PersonaRail } from "./PersonaRail.tsx";
import { RoutineSection, StatusBadge } from "./RoutineSection.tsx";
import { ThemeSelect } from "./ThemeSelect.tsx";

const app = theme.copy.app;
const { identity } = theme;

export interface AppShellProps {
  scenarios: ScenarioView[];
  availableStepImages: Record<Category, boolean>;
  basePath: string;
  heroSrc: string | null;
  /** Server-rendered Checks tab content. */
  checks: ReactNode;
}

const MOBILE_QUERY = "(max-width: 1023.98px)";

function Logo() {
  const { logo } = identity;
  return (
    <svg
      className="logo"
      viewBox={logo.viewBox}
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
    >
      <path d={logo.frame} strokeWidth={logo.strokeWidth} />
      <path d={logo.check} strokeWidth={logo.strokeWidth} />
    </svg>
  );
}

export function AppShell({
  scenarios,
  availableStepImages,
  basePath,
  heroSrc,
  checks,
}: AppShellProps) {
  const [tab, setTab] = useState<Tab>("routine");
  const [hydrated, setHydrated] = useState(false);
  // The intro overlay only exists with JS: no-JS visitors get the full static page.
  const [intro, setIntro] = useState(false);
  const introButton = useRef<HTMLButtonElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [ready, setReady] = useState(true);
  const [sheet, setSheet] = useState<SheetState>("collapsed");
  const [mobile, setMobile] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);

  const tabRefs = useRef<Record<Tab, HTMLAnchorElement | null>>({ routine: null, checks: null });
  const sheetRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    startY: number;
    lastY: number;
    lastT: number;
    velocity: number;
    travel: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);

  const scenario = scenarios[selectedIndex] ?? scenarios[0];

  // Read the deep-linked tab after hydration and follow back/forward navigation.
  useEffect(() => {
    const sync = () => setTab(parseTab(window.location.search, window.location.hash));
    sync();
    setHydrated(true);
    if (parseTab(window.location.search, window.location.hash) === "routine") setIntro(true);
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    setMobile(mq.matches);
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const selectTab = useCallback((next: Tab, focus = false) => {
    setTab(next);
    const url = tabUrl(next, window.location.pathname, window.location.search);
    window.history.replaceState(null, "", url);
    // Each tab is its own page: start it at the top instead of mid-way down the previous one.
    window.scrollTo({ top: 0 });
    if (focus) tabRefs.current[next]?.focus();
  }, []);

  function onTabKey(e: KeyboardEvent<HTMLAnchorElement>) {
    const next = tabForKey(tab, e.key);
    if (!next) return;
    e.preventDefault();
    selectTab(next, true);
  }

  function onScenario(index: number) {
    setSelectedIndex(index);
    // The new recording plays from the start, so show the chat rather than the finished sheet.
    setSheet("collapsed");
  }

  useEffect(() => {
    if (!intro) return;
    introButton.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setIntro(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [intro]);

  function onIntroPlay() {
    setIntro(false);
    setSheet("collapsed");
    window.dispatchEvent(new CustomEvent(WATCH_DEMO_EVENT));
  }

  function onRestart() {
    if (tab !== "routine") selectTab("routine");
    setSheet("collapsed");
    window.dispatchEvent(new CustomEvent(WATCH_DEMO_EVENT));
  }

  // Sheet drag: the handle tracks the finger 1:1, then settles by distance or flick speed.
  function onSheetPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (!mobile || e.button !== 0) return;
    const el = sheetRef.current;
    if (!el) return;
    const peek = e.currentTarget.getBoundingClientRect().height;
    drag.current = {
      startY: e.clientY,
      lastY: e.clientY,
      lastT: e.timeStamp,
      velocity: 0,
      travel: Math.max(1, el.getBoundingClientRect().height - peek),
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onSheetPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dy) < 6) return;
    d.moved = true;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.velocity = (e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    setDragY(dragOffset(sheet, dy, d.travel));
  }

  function onSheetPointerUp(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    suppressClick.current = true;
    setDragY(null);
    setSheet(settleSheet(sheet, e.clientY - d.startY, d.velocity, d.travel));
  }

  function onSheetClick() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    setSheet(toggleSheet);
  }

  // Escape collapses the expanded sheet on mobile.
  useEffect(() => {
    if (!mobile || sheet !== "expanded") return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setSheet("collapsed");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobile, sheet]);

  const routine = scenario?.routine;
  const checked = routine && "totalEur" in routine ? routine : null;
  const peekValue = checked
    ? checked.budgetEur !== null
      ? `${euro(checked.totalEur)} ${fill(app.ofBudget, { budget: euro(checked.budgetEur) })}`
      : euro(checked.totalEur)
    : null;
  const sheetCollapsed = mobile && sheet === "collapsed";

  const tabs: { id: Tab; label: string }[] = [
    { id: "routine", label: app.tabRoutine },
    { id: "checks", label: app.tabChecks },
  ];

  return (
    <div
      className="app"
      data-tab={tab}
      data-hydrated={hydrated ? "true" : undefined}
      data-intro={intro ? "true" : undefined}
    >
      {intro ? (
        <div className="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
          <div className="intro-card">
            <h2 id="intro-title" className="intro-title">
              {app.introTitle}
            </h2>
            <p className="intro-body">{app.introBody}</p>
            <button ref={introButton} type="button" className="intro-play" onClick={onIntroPlay}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
                <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
              </svg>
              {app.introPlay}
            </button>
            <button type="button" className="intro-skip" onClick={() => setIntro(false)}>
              {app.introSkip}
            </button>
          </div>
        </div>
      ) : null}
      <header className="topbar" inert={intro || undefined}>
        <div className="topbar-inner">
          <h1 className="brand">
            <Logo />
            <span>{identity.name}</span>
          </h1>
          <div className="tabs" role="tablist" aria-label={app.tabsLabel}>
            {tabs.map((t) => (
              <a
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                id={`tab-${t.id}`}
                href={`#${t.id}`}
                role="tab"
                aria-selected={tab === t.id}
                aria-controls={t.id}
                tabIndex={tab === t.id ? 0 : -1}
                className="tab"
                onClick={(e) => {
                  e.preventDefault();
                  selectTab(t.id);
                }}
                onKeyDown={onTabKey}
              >
                {t.label}
              </a>
            ))}
          </div>
          <div className="topbar-actions">
            <button type="button" className="restart" onClick={onRestart}>
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
                <path
                  d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4.5 3.5v3h3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{theme.copy.demo.restart}</span>
            </button>
            <ThemeSelect />
          </div>
        </div>
      </header>

      <main id="main" className="app-main" inert={intro || undefined}>
        <section
          id="routine"
          className="panel panel-routine"
          role="tabpanel"
          aria-labelledby="tab-routine"
          hidden={hydrated ? tab !== "routine" : undefined}
          tabIndex={-1}
        >
          {scenarios.length > 1 ? (
            <PersonaRail
              scenarios={scenarios}
              selectedIndex={selectedIndex}
              basePath={basePath}
              onSelect={onScenario}
            />
          ) : null}
          <LiveDemo
            scenario={scenario}
            basePath={basePath}
            onReadyChange={setReady}
            picker={
              scenarios.length > 1 ? (
                <PersonaRail
                  scenarios={scenarios}
                  selectedIndex={selectedIndex}
                  basePath={basePath}
                  onSelect={onScenario}
                  variant="inline"
                />
              ) : null
            }
          />
          <div
            ref={sheetRef}
            className="stage"
            data-sheet={sheet}
            data-dragging={dragY !== null ? "true" : undefined}
            style={mobile && dragY !== null ? { transform: `translateY(${dragY}px)` } : undefined}
          >
            <button
              type="button"
              className="sheet-handle"
              aria-expanded={sheet === "expanded"}
              aria-controls="sheet-body"
              onClick={onSheetClick}
              onPointerDown={onSheetPointerDown}
              onPointerMove={onSheetPointerMove}
              onPointerUp={onSheetPointerUp}
              onPointerCancel={onSheetPointerUp}
            >
              <span className="grabber" aria-hidden="true" />
              <span className="sheet-peek">
                <span className="sheet-peek-title">{app.yourRoutine}</span>
                {ready && peekValue ? <span className="sheet-peek-value">{peekValue}</span> : null}
              </span>
              {ready && checked ? <StatusBadge status={checked.status} /> : null}
              <span className="sr-only">
                {sheet === "expanded" ? app.sheetHide : app.sheetShow}
              </span>
            </button>
            <div id="sheet-body" className="sheet-body" inert={sheetCollapsed || undefined}>
              {scenario ? (
                <RoutineSection
                  key={scenario.id}
                  routine={scenario.routine}
                  profile={scenario.profile}
                  availableStepImages={availableStepImages}
                  basePath={basePath}
                  ready={ready}
                  heroSrc={heroSrc}
                />
              ) : null}
            </div>
          </div>
        </section>

        <section
          id="checks"
          className="panel panel-checks"
          role="tabpanel"
          aria-labelledby="tab-checks"
          hidden={hydrated ? tab !== "checks" : undefined}
          tabIndex={-1}
        >
          {checks}
        </section>
      </main>
    </div>
  );
}
