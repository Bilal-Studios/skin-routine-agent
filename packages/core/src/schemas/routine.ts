import { z } from "zod";
import { Category } from "./product.ts";

export const RULE_IDS = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8"] as const;
export const RuleId = z.enum(RULE_IDS);
export type RuleId = z.infer<typeof RuleId>;

/**
 * When a PM step is used. `night_a` and `night_b` alternate, so two products on different
 * nights are never applied together.
 */
export const PM_SCHEDULES = ["daily", "night_a", "night_b"] as const;
export const PmSchedule = z.enum(PM_SCHEDULES);
export type PmSchedule = z.infer<typeof PmSchedule>;

export const AmStep = z.object({
  step: Category,
  productId: z.string().min(1),
  schedule: z.literal("daily"),
});
export type AmStep = z.infer<typeof AmStep>;

export const PmStep = z.object({
  step: Category,
  productId: z.string().min(1),
  schedule: PmSchedule,
});
export type PmStep = z.infer<typeof PmStep>;

export const EXPLANATION_KINDS = ["pick", "why_not", "schedule", "repair", "budget"] as const;
export const Explanation = z.object({
  kind: z.enum(EXPLANATION_KINDS),
  message: z.string().min(1),
  productId: z.string().optional(),
  ruleId: RuleId.optional(),
});
export type Explanation = z.infer<typeof Explanation>;

/** The steps alone: what `check_routine` needs, e.g. a routine proposed by a user or model. */
export const RoutineSteps = z.object({
  am: z.array(AmStep),
  pm: z.array(PmStep),
  /** Optional stated total. If present, R6 also checks it matches the catalogue prices. */
  totalEur: z.number().nonnegative().optional(),
});
export type RoutineSteps = z.infer<typeof RoutineSteps>;

export const Routine = z.object({
  am: z.array(AmStep),
  pm: z.array(PmStep),
  /** Cost of buying every distinct product once, from synthetic catalogue prices. */
  totalEur: z.number().nonnegative(),
  currency: z.literal("EUR"),
  pricesSynthetic: z.literal(true),
  explanations: z.array(Explanation),
});
export type Routine = z.infer<typeof Routine>;

export const Severity = z.enum(["error", "warning"]);
export type Severity = z.infer<typeof Severity>;

export const Violation = z.object({
  ruleId: RuleId,
  severity: Severity,
  message: z.string().min(1),
  /** Products involved, so a repair step or a UI can point at them. */
  productIds: z.array(z.string()),
});
export type Violation = z.infer<typeof Violation>;
