import { readFileSync } from "node:fs";
import path from "node:path";
import {
  type AmStep,
  BuildRoutineInput,
  BuildRoutineOutput,
  type Catalogue,
  type Category,
  CheckRoutineInput,
  CheckRoutineOutput,
  type PmStep,
  type Product,
  ProfileSkinInput,
  ProfileSkinOutput,
  type RoutineSteps,
  SearchProductsInput,
  SearchProductsOutput,
  type SkinProfile,
  type Violation,
} from "@skin-routine-agent/core";
import { z } from "zod";
import { theme } from "../theme.ts";
import { readCatalogue, repoRoot } from "./repo.ts";

/** Recorded transcript file. Unknown fields are ignored. */
const Step = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tool_call"),
    id: z.string().min(1),
    tool: z.string().min(1),
    input: z.unknown(),
    durationMs: z.number().int().nonnegative().optional(),
  }),
  z.object({
    type: z.literal("tool_result"),
    id: z.string().min(1),
    isError: z.boolean(),
    content: z.string(),
  }),
  z.object({ type: z.literal("assistant_text"), text: z.string() }),
]);

const TranscriptFile = z.object({
  date: z.iso.date(),
  userPrompt: z.string().min(1),
  durationMs: z.number().int().nonnegative().optional(),
  steps: z.array(Step),
});

const TOOL_SCHEMAS: Record<string, { input: z.ZodType; output: z.ZodType }> = {
  profile_skin: { input: ProfileSkinInput, output: ProfileSkinOutput },
  search_products: { input: SearchProductsInput, output: SearchProductsOutput },
  build_routine: { input: BuildRoutineInput, output: BuildRoutineOutput },
  check_routine: { input: CheckRoutineInput, output: CheckRoutineOutput },
};

export interface ChipView {
  tool: string;
  context: string;
  /** Verified per-call milliseconds, or null when the recording has none. */
  timingMs: number | null;
  error: boolean;
}

export interface StepView {
  category: string;
  label: string;
  href: string;
  night: string | null;
}

export type RoutineView =
  | {
      status: "passed" | "over_budget" | "unchecked";
      totalEur: number;
      budgetEur: number | null;
      warnings: string[];
      am: StepView[];
      pm: StepView[];
      /** Null when every PM step is daily. */
      nights: { a: string; b: string } | null;
      whyNot: ReadonlyArray<{ ruleId: string | null; text: string }>;
    }
  | { status: "failed"; reasons: string[] }
  | { status: "empty" }
  | { status: "invalid" };

export type DemoView =
  | {
      status: "ok";
      clientLabel: string;
      date: string;
      durationMs: number | null;
      userPrompt: string;
      chips: ChipView[];
      midMessage: string | null;
      midAfter: number;
      fullReply: string | null;
      routine: RoutineView;
    }
  | { status: "empty" }
  | { status: "invalid" };

type Profile = SkinProfile;

function categoryLabel(category: Category): string {
  return theme.copy.routine.categories[category];
}

function shorthand(product: Product | undefined, category: string): string {
  const map: Record<string, string> = theme.copy.routine.activeShorthand;
  const active = product?.actives.find((a) => a in map);
  return active ? (map[active] ?? category) : category.toLowerCase();
}

/** "Cleanser and moisturiser", "Cleanser, BHA, moisturiser". */
export function joinSequence(items: readonly string[]): string {
  const [first, ...rest] = items;
  if (first === undefined) return "";
  const head = first.charAt(0).toUpperCase() + first.slice(1);
  if (rest.length === 0) return head;
  if (rest.length === 1) return `${head} and ${rest[0]}`;
  return [head, ...rest].join(", ");
}

function nightSequence(
  pm: readonly PmStep[],
  night: "night_a" | "night_b",
  byId: ReadonlyMap<string, Product>,
): string {
  return joinSequence(
    pm
      .filter((s) => s.schedule === "daily" || s.schedule === night)
      .map((s) => shorthand(byId.get(s.productId), categoryLabel(s.step))),
  );
}

/** Adapt validated routine steps to the card's view data. Null if a product is unknown. */
export function routineView(
  steps: RoutineSteps,
  profile: Profile,
  catalogue: Catalogue,
  status: "passed" | "over_budget" | "unchecked",
  warnings: string[],
): RoutineView {
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));
  const aliases = theme.recording.productAliases;
  const all = [...steps.am, ...steps.pm];
  if (all.some((s) => !byId.has(s.productId))) return { status: "invalid" };
  const view = (s: AmStep | PmStep): StepView => {
    const product = byId.get(s.productId) as Product;
    return {
      category: categoryLabel(s.step),
      label: aliases[s.productId] ?? product.name,
      href: product.sourceUrl,
      night:
        s.schedule === "night_a"
          ? theme.copy.routine.nightA
          : s.schedule === "night_b"
            ? theme.copy.routine.nightB
            : null,
    };
  };
  const distinct = new Set(all.map((s) => s.productId));
  const computed = [...distinct].reduce((sum, id) => sum + (byId.get(id)?.priceEur ?? 0), 0);
  const allDaily = steps.pm.every((s) => s.schedule === "daily");
  return {
    status,
    totalEur: steps.totalEur ?? Math.round(computed * 100) / 100,
    budgetEur: profile.budgetEur ?? null,
    warnings,
    am: steps.am.map(view),
    pm: steps.pm.map(view),
    nights: allDaily
      ? null
      : {
          a: nightSequence(steps.pm, "night_a", byId),
          b: nightSequence(steps.pm, "night_b", byId),
        },
    whyNot: theme.recording.whyNot,
  };
}

function messages(violations: readonly Violation[]): string[] {
  return violations.map((v) => `${v.ruleId}: ${v.message}`);
}

/**
 * Build the demo's view model from a recorded transcript. Pairs calls and results by ID,
 * validates every input and decoded result with the core schemas, and keeps only what the
 * page shows: no search results, ingredient lists or tool IDs reach the browser.
 */
export function buildDemoView(raw: unknown, catalogue: Catalogue): DemoView {
  if (raw === null || raw === undefined) return { status: "empty" };
  const parsed = TranscriptFile.safeParse(raw);
  if (!parsed.success) return { status: "invalid" };
  const file = parsed.data;
  if (file.steps.length === 0) return { status: "empty" };

  const results = new Map<string, { isError: boolean; content: string }>();
  for (const s of file.steps) if (s.type === "tool_result") results.set(s.id, s);

  const decoded = new Map<number, { input: unknown; output: unknown; isError: boolean }>();
  const chips: ChipView[] = [];
  for (const def of theme.recording.chips) {
    const [callIndex, resultIndex] = def.steps;
    const call = file.steps[callIndex];
    const result = file.steps[resultIndex];
    if (call?.type !== "tool_call" || call.tool !== def.tool) return { status: "invalid" };
    if (result?.type !== "tool_result" || result.id !== call.id) return { status: "invalid" };
    const schemas = TOOL_SCHEMAS[call.tool];
    if (!schemas) return { status: "invalid" };
    const input = schemas.input.safeParse(call.input);
    if (!input.success) return { status: "invalid" };
    let output: unknown = null;
    if (!result.isError) {
      let json: unknown;
      try {
        json = JSON.parse(result.content);
      } catch {
        return { status: "invalid" };
      }
      const out = schemas.output.safeParse(json);
      if (!out.success) return { status: "invalid" };
      output = out.data;
    }
    decoded.set(chips.length, { input: input.data, output, isError: result.isError });
    chips.push({
      tool: call.tool,
      context: def.context,
      timingMs: call.durationMs ?? null,
      error: result.isError,
    });
  }

  const texts = file.steps.flatMap((s) => (s.type === "assistant_text" ? [s.text] : []));
  const lastIndex = chips.length - 1;
  const last = decoded.get(lastIndex);
  const lastTool = chips[lastIndex]?.tool;

  let routine: RoutineView = { status: "empty" };
  if (last && !last.isError && lastTool === "check_routine") {
    const input = last.input as CheckRoutineInput;
    const output = last.output as CheckRoutineOutput;
    const budget = output.violations.filter((v) => v.ruleId === "R6");
    const other = output.violations.filter((v) => v.ruleId !== "R6");
    if (!output.ok || other.some((v) => v.severity === "error")) {
      routine = { status: "failed", reasons: messages(output.violations) };
    } else if (output.violations.length === 0) {
      routine = routineView(input.routine, input.profile, catalogue, "passed", []);
    } else {
      routine = routineView(
        input.routine,
        input.profile,
        catalogue,
        budget.length > 0 ? "over_budget" : "unchecked",
        output.violations.map((v) => v.message),
      );
    }
  } else if (last && !last.isError && lastTool === "build_routine") {
    const input = last.input as BuildRoutineInput;
    const output = last.output as BuildRoutineOutput;
    if (output.status === "unavailable") {
      routine = { status: "failed", reasons: [output.reason] };
    } else {
      routine = routineView(
        output.routine,
        input.profile,
        catalogue,
        output.status === "ok" ? "unchecked" : "over_budget",
        output.status === "over_budget" ? [output.message] : [],
      );
    }
  } else if (last?.isError) {
    routine = { status: "invalid" };
  }

  return {
    status: "ok",
    clientLabel: theme.recording.clientLabel,
    date: file.date,
    durationMs: file.durationMs ?? null,
    userPrompt: file.userPrompt,
    chips,
    midMessage: texts.length > 1 ? (texts[0] ?? null) : null,
    midAfter: theme.recording.midMessageAfterChip,
    fullReply: texts.at(-1) ?? null,
    routine,
  };
}

/** Read the transcript named in the theme at build time. */
export function loadDemoView(): DemoView {
  let raw: unknown;
  try {
    raw = JSON.parse(
      readFileSync(
        /*turbopackIgnore: true*/ path.join(repoRoot(), theme.recording.transcriptPath),
        "utf8",
      ),
    ) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { status: "empty" };
    return { status: "invalid" };
  }
  try {
    return buildDemoView(raw, readCatalogue());
  } catch {
    return { status: "invalid" };
  }
}
