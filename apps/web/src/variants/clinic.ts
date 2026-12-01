import { generic } from "./generic.ts";
import type { Theme } from "./schema.ts";

/**
 * Example audience variant: a generic dermatology clinic front-desk intake framing.
 * Changes only theme tokens and copy; the core rules, catalogue and MCP tools stay identical.
 */
export const clinic: Theme = {
  ...generic,
  identity: {
    ...generic.identity,
    name: "Clinic Routine Intake",
    title: "Pre-visit skincare routines, checked by code",
    description:
      "Patients describe their skin before an appointment. Deterministic rules check every draft routine for ingredient conflicts, allergens, sunscreen and budget before clinician review.",
    ogAlt:
      "“Clinic Routine Intake” and “Pre-visit skincare routines, checked by code” beside a live intake chat, tool panel and morning/evening routine draft.",
  },
  color: {
    defaultMode: "dark",
    dark: {
      page: "#080D14",
      surface: "#0F161F",
      inset: "#17212C",
      text: "#EFF4F8",
      muted: "#A6B6C6",
      accent: "#7CC4FA",
      accentFill: "#7CC4FA",
      accent2: "#38BDF8",
      accentSoft: "rgba(124,196,250,0.14)",
      onAccent: "#080D14",
      live: "#7CC4FA",
      ok: "#34D399",
      okSoft: "rgba(52,211,153,0.14)",
      danger: "#FB7185",
      dangerSoft: "rgba(251,113,133,0.16)",
      userBubbleBg: "#7CC4FA",
      userBubbleInk: "#080D14",
      focus: "#7CC4FA",
      lineStrong: "#3A4E64",
      line: "#223040",
      heroGlow: "rgba(124,196,250,0.13)",
    },
    light: {
      page: "#F6F9FC",
      surface: "#FFFFFF",
      inset: "#EDF2F7",
      text: "#14202B",
      muted: "#475569",
      accent: "#154978",
      accentFill: "#154978",
      accent2: "#0EA5E9",
      accentSoft: "#E6F1FA",
      onAccent: "#FFFFFF",
      live: "#0284C7",
      ok: "#146C43",
      okSoft: "#E6F5ED",
      danger: "#B42318",
      dangerSoft: "#FDECEC",
      userBubbleBg: "#14202B",
      userBubbleInk: "#FFFFFF",
      focus: "#154978",
      lineStrong: "#64748B",
      line: "#D7E1EC",
      heroGlow: "rgba(0,0,0,0)",
    },
  },
  recording: {
    ...generic.recording,
    replySummary:
      "{total} of {budget}. One active on alternate nights. Ready for clinician review; passed all recorded safety checks.",
  },
  copy: {
    ...generic.copy,
    skip: "Skip to intake demo",
    hero: {
      primaryCta: "Watch an intake",
      secondaryCta: "Connect clinic tools",
    },
    section: {
      ...generic.copy.section,
      demo: "Recorded intake",
      routine: "Pre-visit routine draft",
      architecture: "How the safety boundary works",
      connect: "Connect from clinic tools",
    },
    demo: {
      ...generic.copy.demo,
      windowTitle: "Clinic Routine Intake · recorded session",
      roleUser: "Patient",
      roleClaude: "Intake assistant",
      roleSummary: "Intake assistant · Summary",
    },
    routine: {
      ...generic.copy.routine,
      passed: "All 8 safety checks passed",
      whyChoicesTitle: "Clinician notes · Why these choices",
      whyNot: "Clinician notes · Why not",
    },
    architecture: {
      title: "From patient intake to safety checks",
      description:
        "The front-desk client sends intake notes to the assistant. The assistant calls read-only MCP tools backed by deterministic TypeScript safety rules.",
      nodes: [
        { label: "Front desk", sub: "Claude or ChatGPT" },
        { label: "Intake agent", sub: "Model · patient chat" },
        { label: "MCP server", sub: "Four read-only tools" },
        { label: "Safety core", sub: "TypeScript · rules R1–R8" },
      ],
      edges: ["Intake chat", "Tool calls", "Rule checks"],
    },
    footer: {
      ...generic.copy.footer,
      disclaimer:
        "Pre-visit intake demo only. Not medical advice or a prescription. A dermatologist reviews any skin condition, pregnancy or medication before recommending products.",
    },
  },
};
