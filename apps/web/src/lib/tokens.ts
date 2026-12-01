import { theme } from "../theme.ts";

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function colorVars(mode: "light" | "dark"): string {
  return Object.entries(theme.color[mode])
    .map(([role, value]) => `--color-${kebab(role)}:${value};`)
    .join("");
}

/** Theme tokens as CSS custom properties. Components and inline SVG use the same roles. */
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
  const fonts = `--font-sans:var(--font-sans-face),${theme.type.sans.fallback};--font-mono:var(--font-mono-face),${theme.type.mono.fallback};`;
  const base = `${scale}${space}${radius}${layout}${motion}${fonts}`;
  const light = colorVars("light");
  const dark = colorVars("dark");
  return [
    `:root{${base}${light}color-scheme:light;}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}color-scheme:dark;}}`,
    `:root[data-theme="dark"]{${dark}color-scheme:dark;}`,
  ].join("\n");
}

export const THEME_STORAGE_KEY = "skin-routine-agent-theme";

/** Runs before first paint: applies a stored explicit theme. Auto follows the OS. */
export const themeScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
