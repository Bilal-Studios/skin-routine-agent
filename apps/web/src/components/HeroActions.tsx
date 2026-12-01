"use client";

import { theme } from "../theme.ts";
import { WATCH_DEMO_EVENT } from "./LiveDemo.tsx";

const { hero } = theme.copy;

export function HeroActions() {
  function onWatch() {
    const target = document.getElementById("demo");
    if (target) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
    window.dispatchEvent(new CustomEvent(WATCH_DEMO_EVENT));
  }

  return (
    <div className="hero-actions">
      <button type="button" className="button button-primary" onClick={onWatch}>
        {hero.primaryCta}
      </button>
      <a href="#connect-title" className="button button-secondary">
        {hero.secondaryCta}
      </a>
    </div>
  );
}
