"use client";

import type { ScenarioView } from "../lib/scenarios-view.ts";
import { theme } from "../theme.ts";

const app = theme.copy.app;

/** Path to a persona's portrait, or null for scenarios without a persona. */
export function personaAvatarSrc(basePath: string, scenario: ScenarioView): string | null {
  return scenario.persona ? `${basePath}/avatars/${scenario.persona.id}.webp` : null;
}

interface PersonaRailProps {
  scenarios: ScenarioView[];
  selectedIndex: number;
  basePath: string;
  onSelect: (index: number) => void;
  /** "inline" is the compact row inside the chat header on phones; it has no note. */
  variant?: "rail" | "inline";
}

/**
 * The recorded conversations as a row of round portraits: a vertical rail beside the chat on
 * wide screens, a compact row inside the chat header on phones.
 */
export function PersonaRail({
  scenarios,
  selectedIndex,
  basePath,
  onSelect,
  variant = "rail",
}: PersonaRailProps) {
  return (
    <nav className={`persona-rail persona-rail-${variant}`} aria-label={app.scenarioPicker}>
      <ul className="persona-list">
        {scenarios.map((s, i) => {
          const src = personaAvatarSrc(basePath, s);
          const name = s.persona?.name ?? s.label;
          const active = i === selectedIndex;
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={active}
                className="persona"
                data-active={active ? "true" : undefined}
                onClick={() => onSelect(i)}
              >
                <span className="persona-face">
                  {src ? (
                    // biome-ignore lint/performance/noImgElement: 192px static portrait, already sized; next/image adds nothing here
                    <img src={src} alt="" width={96} height={96} loading="lazy" decoding="async" />
                  ) : (
                    <span className="persona-initial" aria-hidden="true">
                      {name.slice(0, 1)}
                    </span>
                  )}
                </span>
                <span className="persona-tip">
                  <span className="persona-name">{name}</span>
                  <span className="persona-tag">
                    {s.persona ? s.label.split(" · ")[1] : s.description}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {variant === "rail" ? <p className="persona-note caption">{app.personasNote}</p> : null}
    </nav>
  );
}
