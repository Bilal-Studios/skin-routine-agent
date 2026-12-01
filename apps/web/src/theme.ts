/**
 * Every brandable value of the demo page: identity, links, colours, type, spacing, motion,
 * UI copy and the curated pointers into the recorded transcript. Audience variants (M5)
 * change only this file.
 *
 * Fonts: `next/font` needs literal loader options, so `src/app/fonts.ts` repeats the family
 * names and weights below. Change both together.
 */
export const theme = {
  identity: {
    name: "Skin Routine Agent",
    title: "Skincare routines checked by code",
    description:
      "The model handles the conversation. Code checks every routine for ingredient conflicts, allergens, sunscreen and budget.",
    logo: {
      viewBox: "0 0 24 24",
      frame: "M8 4H4v16h4M16 4h4v16h-4",
      check: "m8 12 3 3 5-6",
      strokeWidth: 1.75,
    },
    canonicalUrl: "https://demo.bilalstudio.com/skin-routine-agent",
    ogImagePath: "/skin-routine-agent/og.png",
    ogAlt:
      "“Skin Routine Agent” and “Skincare routines checked by code” beside a diagram of a routine check producing morning and evening steps.",
  },
  links: {
    github: "https://github.com/Bilal-Studios/skin-routine-agent",
    connect: "https://github.com/Bilal-Studios/skin-routine-agent/blob/main/docs/CONNECT.md",
    mcp: "https://demo.bilalstudio.com/skin-routine-agent/mcp",
    dataSource: "https://world.openbeautyfacts.org",
    dataLicense: "https://opendatacommons.org/licenses/odbl/1-0/",
    dataSnapshot: "https://github.com/Bilal-Studios/skin-routine-agent/blob/main/data/README.md",
    chatGptHelp:
      "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
  },
  color: {
    light: {
      page: "#F7F8F5",
      surface: "#FFFFFF",
      inset: "#EEF1EC",
      text: "#1A2521",
      muted: "#52615A",
      accent: "#00624E",
      accentSoft: "#E0F2E9",
      onAccent: "#F7F8F5",
      focus: "#00624E",
      lineStrong: "#707F77",
      line: "#DCE3DD",
    },
    dark: {
      page: "#141A17",
      surface: "#1B221E",
      inset: "#232D27",
      text: "#F1F5F0",
      muted: "#AAB9B1",
      accent: "#82DDBD",
      accentSoft: "#253F35",
      onAccent: "#141A17",
      focus: "#82DDBD",
      lineStrong: "#81958A",
      line: "#35433B",
    },
  },
  type: {
    sans: { google: "Instrument Sans", fallback: "sans-serif", weights: [400, 500, 600, 700] },
    mono: { google: "IBM Plex Mono", fallback: "monospace", weights: [400, 500] },
    // [font size px, line height px, weight, tracking em]
    scale: {
      h1Desktop: [50, 54, 700, -0.035],
      h1Mobile: [38, 40, 700, -0.035],
      h2: [26, 32, 700, -0.02],
      h3: [18, 24, 600, -0.01],
      lead: [18, 26, 400, 0],
      body: [16, 24, 400, 0],
      label: [14, 20, 600, 0],
      caption: [13, 18, 400, 0],
      mono: [13, 20, 500, 0],
      number: [30, 36, 500, -0.035],
    },
  },
  space: {
    none: 0,
    xxs: 4,
    chipGap: 6,
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 32,
    xxxl: 40,
    sectionMobile: 48,
    sectionDesktop: 64,
  },
  layout: {
    contentMax: 1120,
    tabletMin: 768,
    splitMin: 1024,
    mobileGutter: 16,
    tabletGutter: 32,
    desktopGutter: 40,
    targetMin: 44,
    focusWidth: 2,
    focusOffset: 3,
  },
  radius: { control: 6, chip: 6, inset: 8, panel: 12 },
  motion: {
    ease: "cubic-bezier(0.2, 0, 0, 1)",
    chipFadeMs: 120,
    replayStartMs: 180,
    callMinMs: 160,
    callMaxMs: 420,
    messageHoldMs: 240,
    reducedMs: 0,
    copiedFeedbackMs: 1500,
  },
  /** Curated pointers into the recorded run. Source data stays in the transcript JSON. */
  recording: {
    /** Path from the repo root. */
    transcriptPath: "docs/transcripts/2026-12-01-claude-stdio.json",
    clientLabel: "Claude Code",
    sourceUrl:
      "https://github.com/Bilal-Studios/skin-routine-agent/blob/main/docs/transcripts/2026-12-01-claude-stdio.md",
    /** Zero-based step indices of each call and its result, in ledger order. */
    chips: [
      { steps: [0, 1], tool: "profile_skin", context: "Skin profile" },
      { steps: [2, 3], tool: "build_routine", context: "First routine" },
      { steps: [4, 5], tool: "search_products", context: "Moisturisers" },
      { steps: [6, 7], tool: "search_products", context: "Exfoliants" },
      { steps: [8, 9], tool: "search_products", context: "Sunscreens" },
      { steps: [10, 11], tool: "check_routine", context: "First revision" },
      { steps: [12, 13], tool: "search_products", context: "Cleansers" },
      { steps: [15, 16], tool: "check_routine", context: "Final check" },
    ],
    /** The mid-run message is shown after this many chips. */
    midMessageAfterChip: 7,
    /** Excerpt summary of the final reply. `{total}` and `{budget}` come from the checked routine. */
    replySummary:
      "{total} of {budget}. One active on alternate nights. The final routine passed the recorded checks.",
    /** Short display labels per catalogue ID. Unmapped IDs fall back to the catalogue name. */
    productAliases: {
      "obf-3337875597333": "CeraVe Cleanser",
      "obf-7350087738338": "Decubal Face Vital cream",
      "obf-4066447105650": "Sundance Sonnenfluid sensitiv SPF 50+",
      "obf-8906087776024": "The Derma Co. 1% Salicylic Acid",
    } as Record<string, string>,
    /** Explanations supported by this run that still apply to the final revision. */
    whyNot: [
      {
        ruleId: "R5",
        text: "Skipped retinoids, AHAs and benzoyl peroxide. The routine uses one active on alternate nights because of sensitivity.",
      },
      {
        ruleId: null,
        text: "Replaced the first BHA because its ingredient list was unclear.",
      },
    ] as ReadonlyArray<{ ruleId: string | null; text: string }>,
  },
  /** Live-check state of the hosted endpoint. Set to "passed" after the ChatGPT check. */
  chatGptLiveCheck: "pending" as "pending" | "passed",
  failures: [
    {
      heading: "An unclear ingredient list",
      body: "The first BHA pick had a garbled ingredient list. Claude chose a different catalogue product and ran the checks again.",
      href: "https://github.com/Bilal-Studios/skin-routine-agent/blob/main/docs/transcripts/2026-12-01-claude-stdio.md",
    },
    {
      heading: "A missed breastfeeding flag",
      body: "An unrelated ‘no allergies’ could hide a breastfeeding flag. The parser now reads those clauses separately.",
      href: "https://github.com/Bilal-Studios/skin-routine-agent/commit/1dab6d35ce3a1c4dc6bb839edafdc7693683a463",
    },
    {
      heading: "No sunscreen fits the exclusions",
      body: "A catalogue gap can leave no eligible SPF 30+ product. The builder now returns an unavailable result with the reason.",
      href: "https://github.com/Bilal-Studios/skin-routine-agent/commit/7bed86a035be99d6ad1f4cae079e4a079cf8b2d0",
    },
  ] as ReadonlyArray<{ heading: string; body: string; href: string | null }>,
  copy: {
    skip: "Skip to demo",
    themeLabel: "Theme",
    themeOptions: { auto: "Auto", light: "Light", dark: "Dark" },
    section: {
      demo: "Recorded demo",
      routine: "Checked routine",
      architecture: "How it works",
      evals: "Eval results",
      failures: "What fails",
      connect: "Connect the MCP server",
    },
    demo: {
      replay: "Replay",
      showFull: "Show full replay",
      meta: "{client} · {date} · {duration} ms total",
      roleUser: "User",
      roleClaude: "Claude",
      roleSummary: "Claude · Reply summary",
      toolCalls: "Tool calls",
      noTiming: "No timing",
      noTimingSr: "Per-call timing was not recorded.",
      toolError: "Tool error",
      readFull: "Read full reply",
      pending: "Loading recording…",
      empty: "No recording is available.",
      invalid: "This recording couldn’t be loaded.",
      started: "Replay started",
      complete: "Replay complete",
    },
    routine: {
      passed: "Checks passed",
      overBudget: "Over budget",
      ofBudget: "of {budget} budget",
      noBudget: "No budget set",
      synthetic: "Synthetic prices",
      waiting: "Waiting for the final check…",
      am: "AM · Morning",
      pm: "PM · Evening",
      categories: {
        cleanser: "Cleanser",
        exfoliant: "Exfoliant",
        serum: "Serum",
        moisturiser: "Moisturiser",
        spf: "Sunscreen",
      },
      nightA: "Night A",
      nightB: "Night B",
      nightSchedule: "Night schedule",
      alternate: "Alternate Night A and Night B.",
      sameEachNight: "Same steps each night.",
      /** Readable shorthand for a step whose product carries this active. */
      activeShorthand: { bha: "BHA", aha: "AHA", retinoid: "retinoid", bpo: "benzoyl peroxide" },
      whyNot: "Why not",
      noExclusions: "No exclusions were recorded.",
      noChecked: "No checked routine",
      empty: "No routine was recorded.",
      invalid: "The checked routine couldn’t be loaded.",
      noAm: "No morning steps recorded.",
      noPm: "No evening steps recorded.",
    },
    architecture: {
      title: "From client to safety checks",
      description:
        "The client sends a conversation to the agent. The agent calls tools through the MCP server. The server runs the TypeScript catalogue and rule checks.",
      nodes: [
        { label: "Client", sub: "Claude or ChatGPT" },
        { label: "Agent", sub: "Model · conversation" },
        { label: "MCP server", sub: "Four tools" },
        { label: "Core rules", sub: "TypeScript · catalogue and checks" },
      ],
      edges: ["Conversation", "Tool calls", "Rule checks"],
    },
    evals: {
      runLabel: "End-to-end agent run",
      selectLabel: "Eval run",
      option: "{model} · {date}",
      clean: "personas clean",
      cleanDefinition: "Clean means no failed safety or answer check",
      notClean: "{failed} not clean",
      safetyTitle: "Safety rules",
      safetyCols: ["Rule", "Passed", "Failed"],
      rules: {
        R1: "Ingredient conflicts",
        R2: "Morning sunscreen",
        R3: "Pregnancy and breastfeeding",
        R4: "Allergies and sensitivities",
        R5: "Sensitive skin or new to actives",
        R6: "Budget",
        R7: "Products exist in catalogue",
        R8: "No duplicate steps",
      } as Record<string, string>,
      notChecked: "Not checked",
      rulesUnknownNote:
        "— means per-rule counts were not recorded or lacked complete grading evidence.",
      latencyTitle: "Latency",
      latencyCols: ["Stage", "p50 (ms)", "p95 (ms)"],
      fullAnswer: "Full answer",
      latencyCaption: "Full answer and tool-call timings from the selected run.",
      missing: "—",
      missingSr: "Not reported",
      empty: "No eval results have been published yet.",
      pending: "Loading eval results…",
      error: "The eval results couldn’t be loaded.",
      partial: "Some eval runs couldn’t be loaded.",
    },
    failures: {
      source: "Source",
    },
    connect: {
      github: "View on GitHub",
      claudeTitle: "Claude",
      claudeIntro:
        "For Claude Code, clone the repo, install dependencies and run this command with Node.js 24 or later.",
      claudeCommand:
        "claude mcp add skin-routine -- node /path/to/skin-routine-agent/packages/mcp-server/src/stdio.ts",
      claudeReplace: "Replace /path/to/skin-routine-agent with your clone path.",
      claudeDesktop: "For Claude Desktop, add the same stdio server in its config.",
      claudeGuide: "Claude setup guide",
      copyCommand: "Copy command",
      chatGptTitle: "ChatGPT",
      chatGptIntro:
        "In ChatGPT on the web, open Settings → Plugins → Add custom MCP server. Paste the endpoint and choose No authentication. Older accounts: Settings → Apps → create a custom app with the same endpoint.",
      chatGptPlan: "Custom app access depends on your plan and workspace permissions.",
      chatGptGuide: "ChatGPT setup guide",
      copyEndpoint: "Copy endpoint",
      awaitingCheck: "Hosted connection awaiting a live check.",
      copied: "Copied",
      copyFailed: "Copy failed. Select and copy the text.",
    },
    footer: {
      disclaimer:
        "Engineering demo only. Not medical advice. If you have a skin condition or are pregnant, speak to a dermatologist.",
      dataPrefix: "Product data © ",
      dataSource: "Open Beauty Facts",
      dataMiddle: " contributors, available under ",
      dataLicense: "ODbL 1.0",
      dataEnd: ". ",
      dataSnapshot: "View catalogue snapshot",
      dataTail: ".",
    },
    format: {
      locale: "en-GB",
      currency: "EUR",
    },
  },
} as const;

export type Theme = typeof theme;
export type ColorRole = keyof Theme["color"]["light"];

/** Replace `{key}` placeholders in a copy string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
