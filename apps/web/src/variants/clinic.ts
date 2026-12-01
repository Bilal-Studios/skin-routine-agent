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
    title: "Pre-visit skincare routines checked by code",
    description:
      "Patients describe their skin before an appointment. Deterministic rules check every draft routine for ingredient conflicts, allergens, sunscreen and budget before clinician review.",
    ogAlt:
      "“Clinic Routine Intake” and “Pre-visit skincare routines checked by code” beside a diagram of a routine check producing morning and evening steps.",
  },
  color: {
    light: {
      page: "#F6F8FA",
      surface: "#FFFFFF",
      inset: "#EDF1F5",
      text: "#18222C",
      muted: "#4F5D6B",
      accent: "#1B4D7E",
      accentSoft: "#E1EEF9",
      onAccent: "#F6F8FA",
      focus: "#1B4D7E",
      lineStrong: "#6D7B88",
      line: "#D9E1E8",
    },
    dark: {
      page: "#121820",
      surface: "#18212B",
      inset: "#202C39",
      text: "#EFF4F8",
      muted: "#A6B6C6",
      accent: "#88C2F5",
      accentSoft: "#1F354B",
      onAccent: "#121820",
      focus: "#88C2F5",
      lineStrong: "#7E92A6",
      line: "#314152",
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
    section: {
      ...generic.copy.section,
      demo: "Recorded intake",
      routine: "Pre-visit routine draft",
      architecture: "How the safety boundary works",
      connect: "Connect from clinic tools",
    },
    demo: {
      ...generic.copy.demo,
      roleUser: "Patient",
      roleClaude: "Intake assistant",
      roleSummary: "Intake assistant · Summary",
    },
    routine: {
      ...generic.copy.routine,
      passed: "Safety checks passed",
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
