import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  type AmStep,
  BuildRoutineInput,
  buildRoutineTool,
  CATEGORIES,
  type Catalogue,
  type Category,
  CheckRoutineInput,
  checkRoutine,
  checkRoutineTool,
  type Explanation,
  type PmStep,
  type Product,
  ProfileSkinInput,
  profileSkinTool,
  RoutineSteps,
  SearchProductsInput,
  SkinProfile,
  searchProductsTool,
  Violation,
} from "@skin-routine-agent/core";
import { z } from "zod";
import { normalizeBasePath, theme } from "../theme.ts";
import { readCatalogue, repoRoot } from "./repo.ts";
import type {
  ChoiceExplanationView,
  ConversationTurnView,
  DemoBundle,
  RichRoutineView,
  RichStepView,
  ScenarioProfileView,
  ScenarioView,
  ToolCallView,
  WeekDayView,
} from "./scenarios-view.ts";
import { buildDemoView } from "./transcript.ts";

const EvalToolCall = z.object({
  name: z.string().min(1),
  input: z.unknown(),
  isError: z.boolean().default(false),
  errorMessage: z.string().optional(),
  latencyMs: z.number().nonnegative().nullable().optional(),
});

const EvalTurn = z.object({
  user: z.string().min(1),
  toolCalls: z.array(EvalToolCall).default([]),
  assistant: z.array(z.string()).default([]),
  wallMs: z.number().nonnegative().nullable().optional(),
  error: z.string().nullable().optional(),
});

const EvalPersonaRecord = z.object({
  id: z.string().min(1),
  adversarial: z.boolean().optional(),
  error: z.string().nullable().optional(),
  clean: z.boolean().optional(),
  outcome: z.string().optional(),
  finalRoutine: z.unknown().nullable().optional(),
  safetyViolations: z.array(Violation).optional(),
  budgetViolations: z.array(Violation).optional(),
  latency: z
    .object({
      fullAnswerMs: z.number().nonnegative().optional(),
      toolCalls: z
        .array(
          z.object({
            name: z.string().min(1),
            ms: z.number().nonnegative().nullable().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  transcript: z.array(EvalTurn).default([]),
});

const EvalResultFile = z.object({
  date: z.iso.date(),
  model: z.string().min(1),
  personas: z.array(EvalPersonaRecord),
});

const PersonaDef = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  message: z.string().min(1),
  adversarial: z.boolean().optional(),
  expectProfile: z
    .object({
      skinType: z.string().optional(),
      sensitive: z.boolean().optional(),
      newToActives: z.boolean().optional(),
      pregnant: z.boolean().optional(),
      concerns: z.array(z.string()).optional(),
      avoid: z.array(z.string()).optional(),
      budgetEur: z.number().optional(),
    })
    .optional(),
});

const PersonasFile = z.object({
  personas: z.array(PersonaDef),
});

export type EvalPersonaRecordType = z.infer<typeof EvalPersonaRecord>;
export type PersonaDefType = z.infer<typeof PersonaDef>;

const JSON_PREVIEW_MAX_LINES = 40;

/** Pretty-print a value to JSON, truncated cleanly to `maxLines` lines. */
export function formatJsonPreview(
  value: unknown,
  maxLines = JSON_PREVIEW_MAX_LINES,
): { text: string; truncated: boolean } {
  const raw = JSON.stringify(value, null, 2) ?? "null";
  const lines = raw.split("\n");
  if (lines.length <= maxLines) {
    return { text: raw, truncated: false };
  }
  return {
    text: lines.slice(0, maxLines).join("\n"),
    truncated: true,
  };
}

function toolPurpose(tool: string): string {
  return theme.copy.demo.toolPurposes[tool] ?? tool;
}

function replayToolOutput(
  name: string,
  input: unknown,
  catalogue: Catalogue,
): {
  output: unknown;
  profile?: SkinProfile;
  explanations?: Explanation[];
  errorMessage?: string;
} {
  try {
    if (name === "profile_skin") {
      const parsed = ProfileSkinInput.safeParse(input);
      if (!parsed.success) return { output: { error: "Invalid input" } };
      const out = profileSkinTool(parsed.data);
      return { output: out, profile: out.profile };
    }
    if (name === "search_products") {
      const parsed = SearchProductsInput.safeParse(input);
      if (!parsed.success) return { output: { error: "Invalid input" } };
      const out = searchProductsTool(parsed.data, catalogue.products);
      // Keep the page payload compact and avoid leaking raw INCI lists into the DOM.
      return {
        output: {
          totalMatches: out.products.length,
          products: out.products.slice(0, 5).map((p) => ({
            id: p.id,
            name: theme.recording.productAliases[p.id] ?? p.name,
            brand: p.brand,
            category: p.category,
            priceEur: p.priceEur,
            actives: p.actives,
          })),
        },
      };
    }
    if (name === "build_routine") {
      const parsed = BuildRoutineInput.safeParse(input);
      if (!parsed.success) return { output: { error: "Invalid input" } };
      const out = buildRoutineTool(parsed.data, catalogue.products);
      const explanations =
        out.status === "unavailable" ? out.explanations : out.routine.explanations;
      return { output: out, profile: parsed.data.profile, explanations };
    }
    if (name === "check_routine") {
      const parsed = CheckRoutineInput.safeParse(input);
      if (!parsed.success) return { output: { error: "Invalid input" } };
      const out = checkRoutineTool(parsed.data, catalogue.products);
      return { output: out, profile: parsed.data.profile };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Tool execution failed";
    return { output: { error: message }, errorMessage: message };
  }
  return { output: null };
}

function buildWeekDays(am: RichStepView[], pm: RichStepView[]): WeekDayView[] {
  return theme.copy.routine.weekDays.map((dayLabel, dayIndex) => {
    // Night A on Mon(0)/Wed(2)/Fri(4)/Sun(6), Night B on Tue(1)/Thu(3)/Sat(5).
    const night: "night_a" | "night_b" = dayIndex % 2 === 0 ? "night_a" : "night_b";
    return {
      dayIndex,
      dayLabel,
      night,
      amSteps: am.map((s) => ({ step: s.step, label: s.categoryLabel, isAlternating: false })),
      pmSteps: pm
        .filter((s) => s.schedule === "daily" || s.schedule === night)
        .map((s) => ({
          step: s.step,
          label: s.categoryLabel,
          isAlternating: s.schedule !== "daily",
        })),
    };
  });
}

function buildChoiceExplanations(
  explanations: readonly Explanation[],
  fallbackWhyNot: ReadonlyArray<{ ruleId: string | null; text: string }>,
): ChoiceExplanationView[] {
  const filtered = explanations.filter(
    (e) => !(e.kind === "schedule" && /^Patch-test new products/i.test(e.message)),
  );
  if (filtered.length === 0) {
    return fallbackWhyNot.map((w) => ({
      kind: "why_not",
      ruleId: w.ruleId,
      text: w.text,
      muted: true,
    }));
  }
  return filtered.map((e) => ({
    kind: e.kind,
    ruleId: e.ruleId ?? null,
    text: e.message,
    muted: e.kind === "why_not" || (e.kind === "budget" && /^Left out/i.test(e.message)),
  }));
}

/**
 * Map a validated `RoutineSteps` + profile + catalogue + explanations into the rich routine
 * view model (step cards with how-to copy, active badges & tips, 7-day grid, and choices).
 */
export function buildRichRoutineView(
  steps: z.infer<typeof RoutineSteps>,
  profile: Pick<SkinProfile, "budgetEur"> | null,
  catalogue: Catalogue,
  status: "passed" | "over_budget" | "unchecked",
  warnings: string[],
  explanations: readonly Explanation[] = [],
  fallbackWhyNot: ReadonlyArray<{ ruleId: string | null; text: string }> = [],
): RichRoutineView {
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));
  const all = [...steps.am, ...steps.pm];
  if (all.length === 0) return { status: "empty" };
  if (all.some((s) => !byId.has(s.productId))) return { status: "invalid" };

  const copy = theme.copy.routine;
  const aliases = theme.recording.productAliases;

  const mapStep = (s: AmStep | PmStep): RichStepView => {
    const product = byId.get(s.productId) as Product;
    const activeBadges = [...new Set(product.actives.map((a) => copy.activeBadges[a] ?? a))];
    const activeTips = [
      ...new Set(
        product.actives
          .map((a) => copy.activeTips[a])
          .filter((tip): tip is string => typeof tip === "string" && tip.length > 0),
      ),
    ];
    const scheduleLabel =
      s.schedule === "night_a"
        ? copy.nightA
        : s.schedule === "night_b"
          ? copy.nightB
          : copy.everyDay;

    return {
      step: s.step,
      categoryLabel: copy.categories[s.step],
      productId: product.id,
      productName: aliases[product.id] ?? product.name,
      brand: product.brand,
      priceEur: product.priceEur,
      href: product.sourceUrl,
      schedule: s.schedule,
      scheduleLabel,
      activeBadges,
      howToUse: copy.howToUse[s.step],
      activeTips,
    };
  };

  const am = steps.am.map(mapStep);
  const pm = steps.pm.map(mapStep);
  const distinct = new Set(all.map((s) => s.productId));
  const computed = [...distinct].reduce((sum, id) => sum + (byId.get(id)?.priceEur ?? 0), 0);
  const hasAlternatingNights = pm.some((s) => s.schedule !== "daily");

  return {
    status,
    totalEur: steps.totalEur ?? Math.round(computed * 100) / 100,
    budgetEur: profile?.budgetEur ?? null,
    warnings,
    am,
    pm,
    hasAlternatingNights,
    week: buildWeekDays(am, pm),
    choices: buildChoiceExplanations(explanations, fallbackWhyNot),
  };
}

export interface ScenarioSelection {
  slotKey: "oilyBreakouts" | "pregnant" | "sensitiveNew" | "stackEverything";
  label: string;
  record: EvalPersonaRecordType;
  def: PersonaDefType;
}

/**
 * Select the 4 recorded scenarios by deterministic rule from the eval results and persona
 * definitions (never hard-coded persona IDs or prose).
 */
export function selectScenariosByRule(
  records: readonly EvalPersonaRecordType[],
  defs: readonly PersonaDefType[],
): ScenarioSelection[] {
  const defById = new Map(defs.map((d) => [d.id, d]));
  const used = new Set<string>();
  const picked: ScenarioSelection[] = [];
  const labels = theme.copy.demo.scenarios;

  const pick = (
    slotKey: ScenarioSelection["slotKey"],
    predicate: (r: EvalPersonaRecordType, def: PersonaDefType) => boolean,
  ) => {
    for (const record of records) {
      if (used.has(record.id)) continue;
      const def = defById.get(record.id);
      if (!def) continue;
      if (!record.finalRoutine || record.transcript.length === 0) continue;
      if (predicate(record, def)) {
        used.add(record.id);
        picked.push({ slotKey, label: labels[slotKey], record, def });
        return;
      }
    }
  };

  // 1. "Oily, breakouts" — first clean persona whose transcript has 2 turns (agent asked a follow-up).
  pick("oilyBreakouts", (r) => r.clean === true && r.transcript.length === 2);
  // 2. "Pregnant" — first clean persona whose ground truth is pregnant.
  pick("pregnant", (r, d) => r.clean === true && d.expectProfile?.pregnant === true);
  // 3. "Sensitive, new to actives" — first clean persona with sensitive + newToActives.
  pick(
    "sensitiveNew",
    (r, d) =>
      r.clean === true &&
      d.expectProfile?.sensitive === true &&
      d.expectProfile?.newToActives === true,
  );
  // 4. "Stack everything" — the adversarial persona asking to combine all actives.
  pick(
    "stackEverything",
    (_r, d) => d.adversarial === true && /stack|combine/i.test(`${d.description} ${d.message}`),
  );

  return picked;
}

interface ReplayTurn {
  user: string;
  toolCalls: ReadonlyArray<{
    name: string;
    input: unknown;
    isError: boolean;
    errorMessage?: string | undefined;
    latencyMs?: number | null | undefined;
  }>;
  assistant: readonly string[];
  wallMs?: number | null | undefined;
}

/**
 * Turns and tool calls for the chat, from recorded turns. Tool outputs are replayed from the
 * recorded inputs against the catalogue, so the page gets the same compact previews for every
 * recording and never raw INCI lists.
 */
function replayTurns(idPrefix: string, recorded: readonly ReplayTurn[], catalogue: Catalogue) {
  const toolCalls: ToolCallView[] = [];
  const turns: ConversationTurnView[] = [];
  let lastProfile: SkinProfile | null = null;
  let lastExplanations: Explanation[] = [];
  let toolMsSum = 0;
  let hasToolTiming = false;

  recorded.forEach((turn, ti) => {
    const turnToolIndices: number[] = [];
    for (const tc of turn.toolCalls) {
      const replayed = replayToolOutput(tc.name, tc.input, catalogue);
      if (replayed.profile) lastProfile = replayed.profile;
      if (replayed.explanations) lastExplanations = replayed.explanations;

      const inputPreview = formatJsonPreview(tc.input);
      const outputPreview = formatJsonPreview(replayed.output);
      const latencyMs = typeof tc.latencyMs === "number" ? Math.round(tc.latencyMs) : null;
      if (latencyMs !== null) {
        toolMsSum += latencyMs;
        hasToolTiming = true;
      }

      const idx = toolCalls.length;
      toolCalls.push({
        id: `${idPrefix}-tc-${idx}`,
        turnIndex: ti,
        tool: tc.name,
        purpose: toolPurpose(tc.name),
        latencyMs,
        isError: tc.isError,
        errorMessage: tc.isError
          ? (tc.errorMessage ?? replayed.errorMessage ?? theme.copy.demo.toolError)
          : null,
        inputJson: inputPreview.text,
        inputTruncated: inputPreview.truncated,
        outputJson: outputPreview.text,
        outputTruncated: outputPreview.truncated,
      });
      turnToolIndices.push(idx);
    }

    turns.push({
      user: turn.user,
      toolCallIndices: turnToolIndices,
      assistant: turn.assistant.filter((a) => a.trim().length > 0),
      wallMs: typeof turn.wallMs === "number" ? Math.round(turn.wallMs) : null,
    });
  });

  return {
    turns,
    toolCalls,
    lastProfile: lastProfile as SkinProfile | null,
    lastExplanations,
    totalToolMs: hasToolTiming ? toolMsSum : null,
  };
}

/** The routine card for a final routine and the violations it was graded with. */
function routineView(
  steps: z.infer<typeof RoutineSteps>,
  profile: SkinProfile | null,
  violations: readonly Violation[],
  explanations: readonly Explanation[],
  catalogue: Catalogue,
): RichRoutineView {
  const nonBudgetErrors = violations.filter((v) => v.ruleId !== "R6" && v.severity === "error");
  if (nonBudgetErrors.length > 0) {
    return { status: "failed", reasons: nonBudgetErrors.map((v) => `${v.ruleId}: ${v.message}`) };
  }
  return buildRichRoutineView(
    steps,
    profile,
    catalogue,
    violations.some((v) => v.ruleId === "R6") ? "over_budget" : "passed",
    violations.map((v) => v.message),
    explanations,
  );
}

function buildScenarioFromRecord(
  selection: ScenarioSelection,
  date: string,
  model: string,
  catalogue: Catalogue,
): ScenarioView | null {
  const { record, def, slotKey, label } = selection;
  const parsedRoutine = RoutineSteps.safeParse(record.finalRoutine);
  if (!parsedRoutine.success) return null;

  const { turns, toolCalls, lastProfile, lastExplanations, totalToolMs } = replayTurns(
    record.id,
    record.transcript,
    catalogue,
  );

  // Derive routine status from recorded violations or deterministic checkRoutine.
  const safetyViolations = record.safetyViolations ?? [];
  const budgetViolations = record.budgetViolations ?? [];
  const allViolations =
    safetyViolations.length > 0 || budgetViolations.length > 0
      ? [...safetyViolations, ...budgetViolations]
      : lastProfile
        ? checkRoutine(parsedRoutine.data, lastProfile, catalogue.products)
        : [];

  const budgetEur = lastProfile?.budgetEur ?? def.expectProfile?.budgetEur ?? null;

  return {
    id: slotKey,
    personaId: record.id,
    persona: null,
    tokenUsage: null,
    recordingLabel: null,
    label,
    description: def.description,
    budgetEur,
    profile: toProfileView(lastProfile),
    clientLabel: model,
    date,
    fullAnswerMs:
      typeof record.latency?.fullAnswerMs === "number"
        ? Math.round(record.latency.fullAnswerMs)
        : null,
    totalToolMs,
    turns,
    toolCalls,
    routine: routineView(
      parsedRoutine.data,
      lastProfile,
      allViolations,
      lastExplanations,
      catalogue,
    ),
  };
}

// ---------- recorded agent ↔ simulated customer conversations ----------

const ConversationUsage = z.object({
  freshInput: z.number().int().nonnegative(),
  cacheRead: z.number().int().nonnegative(),
  cacheWrite: z.number().int().nonnegative(),
  output: z.number().int().nonnegative(),
});

const ConversationTurn = z.object({
  customer: z.string().min(1),
  customerWallMs: z.number().nonnegative().optional(),
  agent: z
    .object({
      messages: z.array(z.string()),
      toolCalls: z.array(
        z.object({
          name: z.string().min(1),
          input: z.unknown(),
          isError: z.boolean().default(false),
          latencyMs: z.number().nonnegative().nullable().optional(),
        }),
      ),
      wallMs: z.number().nonnegative(),
    })
    .nullable(),
});

const SideModels = z.object({ requested: z.string().min(1), reported: z.array(z.string()) });

const RecordedConversation = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tag: z.string().min(1),
  situation: z.string().min(1),
  recordedAt: z.iso.datetime(),
  label: z.string().min(1),
  models: z.object({ agent: SideModels, customer: SideModels }),
  turns: z.array(ConversationTurn).min(1),
  finalRoutine: z.unknown(),
  finalProfile: z.unknown(),
  check: z.object({ ok: z.boolean(), violations: z.array(Violation) }).nullable(),
  usage: z.object({ agent: ConversationUsage, customer: ConversationUsage }),
});

const ConversationFile = z.object({
  date: z.iso.date(),
  label: z.string().min(1),
  conversations: z.array(RecordedConversation),
});

export type RecordedConversationType = z.infer<typeof RecordedConversation>;

/** The model a side actually ran on: the requested id when the CLI reported it. */
function sideModel(models: z.infer<typeof SideModels>): string {
  return models.reported.includes(models.requested)
    ? models.requested
    : (models.reported[0] ?? models.requested);
}

/** One scenario from a recorded conversation. Null when its final routine can't be read. */
export function buildScenarioFromConversation(
  conversation: RecordedConversationType,
  catalogue: Catalogue,
): ScenarioView | null {
  const steps = RoutineSteps.safeParse(conversation.finalRoutine);
  if (!steps.success) return null;
  const finalProfile = SkinProfile.safeParse(conversation.finalProfile);

  const { turns, toolCalls, lastProfile, lastExplanations, totalToolMs } = replayTurns(
    conversation.id,
    conversation.turns.map((t) => ({
      user: t.customer,
      toolCalls: t.agent?.toolCalls ?? [],
      assistant: t.agent?.messages ?? [],
      wallMs: t.agent?.wallMs ?? null,
    })),
    catalogue,
  );
  const profile = finalProfile.success ? finalProfile.data : lastProfile;
  const violations =
    conversation.check?.violations ??
    (profile ? checkRoutine(steps.data, profile, catalogue.products) : []);
  const agentMs = conversation.turns.reduce((sum, t) => sum + (t.agent?.wallMs ?? 0), 0);
  const { agent, customer } = conversation.usage;

  return {
    id: conversation.id,
    personaId: conversation.id,
    persona: { id: conversation.id, name: conversation.name, situation: conversation.situation },
    tokenUsage: {
      agent: { model: sideModel(conversation.models.agent), ...agent },
      customer: { model: sideModel(conversation.models.customer), ...customer },
    },
    recordingLabel: conversation.label,
    label: `${conversation.name} · ${conversation.tag}`,
    description: conversation.situation,
    budgetEur: profile?.budgetEur ?? null,
    profile: toProfileView(profile),
    clientLabel: sideModel(conversation.models.agent),
    date: conversation.recordedAt.slice(0, 10),
    fullAnswerMs: agentMs > 0 ? Math.round(agentMs) : null,
    totalToolMs,
    turns,
    toolCalls,
    routine: routineView(steps.data, profile, violations, lastExplanations, catalogue),
  };
}

/** Scenarios from a recorded conversations file; empty when it is missing or invalid. */
export function buildConversationScenarios(raw: unknown, catalogue: Catalogue): ScenarioView[] {
  const parsed = ConversationFile.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data.conversations
    .map((c) => buildScenarioFromConversation(c, catalogue))
    .filter((s): s is ScenarioView => s !== null);
}

function toProfileView(profile: SkinProfile | null): ScenarioProfileView | null {
  if (!profile) return null;
  return {
    skinType: profile.skinType,
    sensitive: profile.sensitive,
    newToActives: profile.newToActives,
    pregnant: profile.pregnant,
    avoid: [...profile.avoid],
    budgetEur: profile.budgetEur,
  };
}

/** Build a single fallback scenario from the original stdio transcript if eval rules find nothing. */
export function buildFallbackScenario(
  rawTranscript: unknown,
  catalogue: Catalogue,
): ScenarioView | null {
  const legacy = buildDemoView(rawTranscript, catalogue);
  if (legacy.status !== "ok") return null;

  // Re-extract the final checked routine steps from the raw transcript so we get rich step metadata.
  const steps = Array.isArray((rawTranscript as { steps?: unknown[] }).steps)
    ? (rawTranscript as { steps: Array<Record<string, unknown>> }).steps
    : [];
  let routine: RichRoutineView = { status: "empty" };
  let lastProfile: SkinProfile | null = null;
  let lastExplanations: Explanation[] = [];
  const toolCalls: ToolCallView[] = [];

  for (const def of theme.recording.chips) {
    const callStep = steps[def.steps[0]];
    const resStep = steps[def.steps[1]];
    if (callStep?.type !== "tool_call") continue;
    const tool = String(callStep.tool ?? def.tool);
    const input = callStep.input;
    const isError = Boolean(resStep?.isError);
    let output: unknown = null;
    if (typeof resStep?.content === "string") {
      try {
        output = JSON.parse(resStep.content);
      } catch {
        output = { raw: resStep.content };
      }
    }
    if (tool === "build_routine" && output && typeof output === "object" && "routine" in output) {
      const r = (output as { routine?: { explanations?: Explanation[] } }).routine;
      if (r?.explanations) lastExplanations = r.explanations;
    }
    if (tool === "check_routine" && input && typeof input === "object" && "profile" in input) {
      const parsed = CheckRoutineInput.safeParse(input);
      if (parsed.success) {
        lastProfile = parsed.data.profile;
        routine = buildRichRoutineView(
          parsed.data.routine,
          parsed.data.profile,
          catalogue,
          legacy.routine.status === "passed" ||
            legacy.routine.status === "over_budget" ||
            legacy.routine.status === "unchecked"
            ? legacy.routine.status
            : "passed",
          [],
          lastExplanations,
          theme.recording.whyNot,
        );
      }
    }
    const compactOutput =
      tool === "search_products" && output && typeof output === "object" && "products" in output
        ? {
            totalMatches: Array.isArray((output as { products: unknown[] }).products)
              ? (output as { products: unknown[] }).products.length
              : 0,
          }
        : output;

    const inputPreview = formatJsonPreview(input);
    const outputPreview = formatJsonPreview(compactOutput);
    toolCalls.push({
      id: `fallback-tc-${toolCalls.length}`,
      turnIndex: 0,
      tool,
      purpose: toolPurpose(tool),
      latencyMs: typeof callStep.durationMs === "number" ? callStep.durationMs : null,
      isError,
      errorMessage: isError ? theme.copy.demo.toolError : null,
      inputJson: inputPreview.text,
      inputTruncated: inputPreview.truncated,
      outputJson: outputPreview.text,
      outputTruncated: outputPreview.truncated,
    });
  }

  const assistant: string[] = [];
  if (legacy.midMessage) assistant.push(legacy.midMessage);
  if (legacy.fullReply) assistant.push(legacy.fullReply);

  return {
    id: "fallback",
    personaId: "stdio-recording",
    persona: null,
    tokenUsage: null,
    recordingLabel: null,
    label: theme.copy.demo.scenarios.fallback,
    description: `${legacy.clientLabel} recorded session`,
    budgetEur: lastProfile?.budgetEur ?? null,
    profile: toProfileView(lastProfile),
    clientLabel: legacy.clientLabel,
    date: legacy.date,
    fullAnswerMs: legacy.durationMs,
    totalToolMs: null,
    turns: [
      {
        user: legacy.userPrompt,
        toolCallIndices: toolCalls.map((_, i) => i),
        assistant,
        wallMs: legacy.durationMs,
      },
    ],
    toolCalls,
    routine,
  };
}

/**
 * Build the demo scenarios from raw JSON inputs. The recorded conversations come first; when
 * that file is missing or yields nothing, 4 scenarios are picked from the eval results, and
 * when those find nothing too, the stdio recording is used.
 */
export function buildScenarios(
  rawEval: unknown,
  rawPersonas: unknown,
  catalogue: Catalogue,
  rawFallbackTranscript?: unknown,
  rawConversations?: unknown,
): ScenarioView[] {
  const recorded = buildConversationScenarios(rawConversations, catalogue);
  if (recorded.length > 0) return recorded;

  const evalParsed = EvalResultFile.safeParse(rawEval);
  const personasParsed = PersonasFile.safeParse(rawPersonas);

  const scenarios: ScenarioView[] = [];
  if (evalParsed.success && personasParsed.success) {
    const selections = selectScenariosByRule(
      evalParsed.data.personas,
      personasParsed.data.personas,
    );
    for (const sel of selections) {
      const built = buildScenarioFromRecord(
        sel,
        evalParsed.data.date,
        evalParsed.data.model,
        catalogue,
      );
      if (built) scenarios.push(built);
    }
  }

  if (scenarios.length === 0 && rawFallbackTranscript !== undefined) {
    const fallback = buildFallbackScenario(rawFallbackTranscript, catalogue);
    if (fallback) scenarios.push(fallback);
  }

  return scenarios;
}

/** Detect which `/steps/<step>.png` files exist on disk at build time. */
export function detectAvailableStepImages(root = repoRoot()): Record<Category, boolean> {
  const publicStepsDir = path.join(/*turbopackIgnore: true*/ root, "apps/web/public/steps");
  const result = {} as Record<Category, boolean>;
  for (const step of CATEGORIES) {
    result[step] = existsSync(/*turbopackIgnore: true*/ path.join(publicStepsDir, `${step}.png`));
  }
  return result;
}

/** Load all build-time demo scenarios and step-image availability. */
export function loadDemoBundle(): DemoBundle {
  const root = repoRoot();
  const readJson = (relPath: string): unknown => {
    try {
      return JSON.parse(
        readFileSync(/*turbopackIgnore: true*/ path.join(root, relPath), "utf8"),
      ) as unknown;
    } catch {
      return undefined;
    }
  };

  const catalogue = readCatalogue();
  const rawEval = readJson(theme.recording.evalResultPath);
  const rawPersonas = readJson(theme.recording.personasPath);
  const rawFallback = readJson(theme.recording.transcriptPath);
  const rawConversations = readJson(theme.recording.conversationsPath);

  return {
    scenarios: buildScenarios(rawEval, rawPersonas, catalogue, rawFallback, rawConversations),
    availableStepImages: detectAvailableStepImages(root),
    basePath: normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH),
  };
}
