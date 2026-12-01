"use client";

import { type ChangeEvent, useEffect, useState } from "react";
import { THEME_STORAGE_KEY } from "../lib/tokens.ts";
import { theme } from "../theme.ts";

type Choice = "auto" | "light" | "dark";

export function ThemeSelect() {
  const [choice, setChoice] = useState<Choice>("auto");

  useEffect(() => {
    const applied = document.documentElement.getAttribute("data-theme");
    if (applied === "light" || applied === "dark") setChoice(applied);
  }, []);

  function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value as Choice;
    setChoice(next);
    const root = document.documentElement;
    if (next === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", next);
    try {
      if (next === "auto") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage unavailable: the choice still applies to this page.
    }
  }

  const { themeLabel, themeOptions } = theme.copy;
  return (
    <div className="theme-control">
      <label htmlFor="theme-select" className="theme-label">
        {themeLabel}
      </label>
      <select id="theme-select" className="select" value={choice} onChange={onChange}>
        <option value="auto">{themeOptions.auto}</option>
        <option value="light">{themeOptions.light}</option>
        <option value="dark">{themeOptions.dark}</option>
      </select>
    </div>
  );
}
