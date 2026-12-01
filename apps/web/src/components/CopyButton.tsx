"use client";

import { useEffect, useRef, useState } from "react";
import { theme } from "../theme.ts";
import { announce } from "./announce.ts";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<"ready" | "copied" | "failed">("ready");
  const timer = useRef<number | undefined>(undefined);
  const { copied, copyFailed } = theme.copy.connect;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
      announce(copied);
      timer.current = window.setTimeout(() => setState("ready"), theme.motion.copiedFeedbackMs);
    } catch {
      setState("failed");
      announce(copyFailed);
    }
  }

  return (
    <div className="copy-row">
      <button type="button" className="button" onClick={copy}>
        {state === "copied" ? copied : label}
      </button>
      {state === "failed" ? <p className="caption copy-failed">{copyFailed}</p> : null}
    </div>
  );
}
