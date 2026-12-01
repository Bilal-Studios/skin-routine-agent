import type { Category, PmSchedule } from "@skin-routine-agent/core";

/** View model types shared between build-time scenario loaders and client components. */

export interface ToolCallView {
  id: string;
  turnIndex: number;
  tool: string;
  purpose: string;
  /** Recorded latency in ms, or null if not recorded. */
  latencyMs: number | null;
  isError: boolean;
  errorMessage: string | null;
  inputJson: string;
  inputTruncated: boolean;
  outputJson: string;
  outputTruncated: boolean;
}

export interface ConversationTurnView {
  user: string;
  /** Tool call indices (into `ScenarioView.toolCalls`) executed during this turn. */
  toolCallIndices: number[];
  /** Assistant messages emitted in this turn (usually 1; occasionally 2 when a mid-turn note is shown). */
  assistant: string[];
  wallMs: number | null;
}

export interface RichStepView {
  step: Category;
  categoryLabel: string;
  productId: string;
  productName: string;
  brand: string;
  priceEur: number;
  href: string;
  schedule: PmSchedule;
  scheduleLabel: string;
  activeBadges: string[];
  howToUse: string;
  activeTips: string[];
}

export interface WeekDayStepDot {
  step: Category;
  label: string;
  isAlternating: boolean;
}

export interface WeekDayView {
  dayIndex: number;
  dayLabel: string;
  night: "night_a" | "night_b";
  amSteps: WeekDayStepDot[];
  pmSteps: WeekDayStepDot[];
}

export interface ChoiceExplanationView {
  kind: "pick" | "why_not" | "schedule" | "repair" | "budget";
  ruleId: string | null;
  text: string;
  muted: boolean;
}

export type RichRoutineView =
  | {
      status: "passed" | "over_budget" | "unchecked";
      totalEur: number;
      budgetEur: number | null;
      warnings: string[];
      am: RichStepView[];
      pm: RichStepView[];
      hasAlternatingNights: boolean;
      week: WeekDayView[];
      choices: ChoiceExplanationView[];
    }
  | { status: "failed"; reasons: string[] }
  | { status: "empty" }
  | { status: "invalid" };

/** The skin profile the agent last checked against, trimmed for display. */
export interface ScenarioProfileView {
  skinType: "dry" | "oily" | "combination" | "normal";
  sensitive: boolean;
  newToActives: boolean;
  pregnant: boolean;
  avoid: string[];
  budgetEur: number | null;
}

/** Who the customer in a recorded conversation is. All personas are fictional. */
export interface ScenarioPersonaView {
  id: string;
  /** Display name, e.g. "Maya". */
  name: string;
  /** One line on their situation. */
  situation: string;
}

/** Tokens one side of a recorded conversation used, in API terms, for its own model. */
export interface SideTokenUsageView {
  /** Exact model id the CLI reported, e.g. `claude-sonnet-5-5`. */
  model: string;
  freshInput: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

export interface ScenarioTokenUsageView {
  agent: SideTokenUsageView;
  customer: SideTokenUsageView;
}

export interface ScenarioView {
  id: string;
  personaId: string;
  /** Set for recorded agent ↔ simulated-customer conversations; null for eval transcripts. */
  persona: ScenarioPersonaView | null;
  /** Token usage per side; null when the recording has none. */
  tokenUsage: ScenarioTokenUsageView | null;
  /** Provenance line, e.g. "Real agent · simulated customer · recorded 2026-12-01". */
  recordingLabel: string | null;
  label: string;
  description: string;
  budgetEur: number | null;
  /** Null when the recording never produced a parsed profile. */
  profile: ScenarioProfileView | null;
  clientLabel: string;
  date: string;
  fullAnswerMs: number | null;
  totalToolMs: number | null;
  turns: ConversationTurnView[];
  toolCalls: ToolCallView[];
  routine: RichRoutineView;
}

export interface DemoBundle {
  scenarios: ScenarioView[];
  /** Which `/steps/<step>.png` files existed on disk at build time. */
  availableStepImages: Record<Category, boolean>;
  /** Configured Next.js basePath (e.g. `/skin-routine-agent` or `""`). */
  basePath: string;
}
