/** View model for the eval section. Safe to import from client components. */

/** Latency tools shown in the table, in order. */
export const LATENCY_TOOLS = [
  "profile_skin",
  "search_products",
  "build_routine",
  "check_routine",
] as const;

export interface Pair {
  p50: number | null;
  p95: number | null;
}

export interface RuleRow {
  id: string;
  passed: number | null;
  eligible: number | null;
}

export interface EvalReport {
  file: string;
  model: string;
  date: string;
  clean: number;
  total: number;
  rules: RuleRow[];
  fullAnswer: Pair;
  tools: Record<(typeof LATENCY_TOOLS)[number], Pair>;
}

export type EvalLoad =
  | { status: "empty" }
  | { status: "error" }
  | { status: "ok"; reports: EvalReport[]; partial: boolean };
