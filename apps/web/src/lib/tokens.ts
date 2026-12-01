import { theme } from "../theme.ts";

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function colorVars(mode: "light" | "dark"): string {
  const palette = theme.color[mode];
  const entries = Object.entries(palette)
    .map(([role, value]) => `--color-${kebab(role)}:${value};`)
    .join("");
  const liveEffects =
    mode === "dark"
      ? `--shadow-live:0 0 0 1px ${palette.live},0 0 24px -4px ${palette.live};--live-border-width:1px;--hero-glow-bg:radial-gradient(62% 58% at 50% 0%,${palette.heroGlow} 0%,rgba(0,0,0,0) 72%);`
      : `--shadow-live:0 0 0 1px ${palette.live};--live-border-width:2px;--hero-glow-bg:none;`;
  return `${entries}${liveEffects}`;
}

/**
 * Theme tokens as CSS custom properties. Components and inline SVG use the same roles.
 * Default mode is dark (per spec); Auto follows OS `prefers-color-scheme`, while explicit
 * Light/Dark overrides stay pinned via `data-theme`.
 */
export function tokenCss(): string {
  const px = (n: number) => `${n / 16}rem`;
  const scale = Object.entries(theme.type.scale)
    .map(
      ([name, [size, line, weight, track]]) =>
        `--type-${kebab(name)}-size:${px(size)};--type-${kebab(name)}-line:${px(line)};--type-${kebab(name)}-weight:${weight};--type-${kebab(name)}-track:${track}em;`,
    )
    .join("");
  const space = Object.entries(theme.space)
    .map(([name, v]) => `--space-${kebab(name)}:${px(v)};`)
    .join("");
  const radius = Object.entries(theme.radius)
    .map(([name, v]) => `--radius-${kebab(name)}:${v}px;`)
    .join("");
  const layout = Object.entries(theme.layout)
    .map(([name, v]) => `--layout-${kebab(name)}:${v}px;`)
    .join("");
  const m = theme.motion;
  const motion = `--motion-ease:${m.ease};--motion-chip-fade:${m.chipFadeMs}ms;`;
  const fonts = [
    `--font-display:var(--font-display-face),${theme.type.display.fallback};`,
    `--font-sans:var(--font-sans-face),${theme.type.sans.fallback};`,
    `--font-mono:var(--font-mono-face),${theme.type.mono.fallback};`,
  ].join("");
  const base = `${scale}${space}${radius}${layout}${motion}${fonts}`;
  const light = colorVars("light");
  const dark = colorVars("dark");
  if (theme.color.defaultMode === "light") {
    return [
      `:root{${base}${light}color-scheme:light;}`,
      `@media (prefers-color-scheme: dark){:root[data-theme="auto"]{${dark}color-scheme:dark;}}`,
      `:root[data-theme="dark"]{${dark}color-scheme:dark;}`,
    ].join("\n");
  }
  return [
    `:root{${base}${dark}color-scheme:dark;}`,
    `:root[data-theme="light"]{${light}color-scheme:light;}`,
    `@media (prefers-color-scheme: light){:root[data-theme="auto"]{${light}color-scheme:light;}}`,
  ].join("\n");
}

export const THEME_STORAGE_KEY = "skin-routine-agent-theme";

/** Runs before first paint: applies a stored explicit theme ("auto", "light", or "dark"). */
export const themeScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark"||t==="auto")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
