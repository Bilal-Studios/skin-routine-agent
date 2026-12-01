"use client";

import type { Category } from "@skin-routine-agent/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScenarioView } from "../lib/scenarios-view.ts";
import { LiveDemo } from "./LiveDemo.tsx";
import { RoutineSection } from "./RoutineSection.tsx";

export interface DemoExperienceProps {
  scenarios: ScenarioView[];
  availableStepImages: Record<Category, boolean>;
  basePath: string;
}

export function DemoExperience({ scenarios, availableStepImages, basePath }: DemoExperienceProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [highlighted, setHighlighted] = useState(false);
  const highlightTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    };
  }, []);

  const handlePlaybackComplete = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    setHighlighted(true);
    highlightTimer.current = window.setTimeout(() => {
      setHighlighted(false);
      highlightTimer.current = null;
    }, 1500);
  }, []);

  const handleSelectScenario = useCallback((index: number) => {
    if (highlightTimer.current !== null) {
      window.clearTimeout(highlightTimer.current);
      highlightTimer.current = null;
    }
    setHighlighted(false);
    setSelectedIndex(index);
  }, []);

  const active = scenarios[selectedIndex] ?? scenarios[0];

  return (
    <>
      <LiveDemo
        scenarios={scenarios}
        selectedIndex={selectedIndex}
        onSelectScenario={handleSelectScenario}
        onPlaybackComplete={handlePlaybackComplete}
      />
      {active ? (
        <RoutineSection
          routine={active.routine}
          scenarioLabel={active.label}
          availableStepImages={availableStepImages}
          basePath={basePath}
          highlighted={highlighted}
        />
      ) : null}
    </>
  );
}
