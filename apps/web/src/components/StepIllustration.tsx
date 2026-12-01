"use client";

import type { Category } from "@skin-routine-agent/core";
import { useEffect, useRef, useState } from "react";

export interface StepIllustrationProps {
  step: Category;
  alt: string;
  basePath: string;
  /** True when `/steps/<step>.png` was detected on disk at build time. */
  hasBuildImage: boolean;
}

function StepSvg({ step }: { step: Category }) {
  if (step === "cleanser") {
    return (
      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
        <path
          d="M18 5.5c4.6 6.2 8.5 10.6 8.5 15.2a8.5 8.5 0 1 1-17 0c0-4.6 3.9-9 8.5-15.2Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 22.2a3.8 3.8 0 0 0 3.5 3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (step === "serum") {
    return (
      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
        <path
          d="M15.5 6.5h5v4.5l1.5 2v14a2.5 2.5 0 0 1-2.5 2.5h-3a2.5 2.5 0 0 1-2.5-2.5V13l1.5-2V6.5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M14 17.5h8M16.5 6.5V5a1.5 1.5 0 0 1 3 0v1.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (step === "exfoliant") {
    return (
      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
        <path
          d="M18 6.5 20.6 14l7.4 2.6-7.4 2.6L18 26.5l-2.6-7.3L8 16.6 15.4 14 18 6.5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="26.5" cy="25.5" r="2" fill="currentColor" />
        <circle cx="10" cy="10" r="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (step === "moisturiser") {
    return (
      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
        <rect
          x="8.5"
          y="14"
          width="19"
          height="13.5"
          rx="4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        <path
          d="M11 14v-2.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V14M13 20.5h10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  // spf
  return (
    <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
      <circle cx="18" cy="18" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M18 6.5v3M18 26.5v3M6.5 18h3M26.5 18h3M9.9 9.9l2.1 2.1M24 24l2.1 2.1M26.1 9.9 24 12M12 24l-2.1 2.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * 72px round step illustration. References `/steps/<step>.png` (with `basePath`) and falls back
 * seamlessly to a token-coloured inline SVG circle when the PNG is missing.
 */
export function StepIllustration({ step, alt, basePath, hasBuildImage }: StepIllustrationProps) {
  const src = `${basePath}/steps/${step}.png`;
  const [loaded, setLoaded] = useState(hasBuildImage);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, []);

  return (
    <span className="step-visual" data-step={step}>
      <span className="step-svg-fallback" aria-hidden={loaded && !failed ? true : undefined}>
        <StepSvg step={step} />
        {!loaded || failed ? <span className="sr-only">{alt}</span> : null}
      </span>
      {!failed ? (
        // biome-ignore lint/performance/noImgElement: optional static step PNG with automatic inline SVG fallback when missing
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          width={72}
          height={72}
          loading="lazy"
          className={loaded ? "step-img step-img-loaded" : "step-img"}
          aria-hidden={loaded ? undefined : true}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setFailed(true);
            setLoaded(false);
          }}
        />
      ) : null}
    </span>
  );
}
