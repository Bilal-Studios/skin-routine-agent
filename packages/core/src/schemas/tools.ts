import { z } from "zod";
import { Active, Category, Product } from "./product.ts";
import { BudgetEur, Concern, MissingField, SkinProfile, SkinType } from "./profile.ts";
import { Explanation, Routine, RoutineSteps, Violation } from "./routine.ts";

// Inputs and outputs of the four tools in PLAN.md §4. The MCP server (M2) generates its
// JSON Schemas from these with z.toJSONSchema.

/** Structured answers to the three short questions. Each one overrides the free text. */
export const ProfileAnswers = z.object({
  skinType: SkinType.optional(),
  sensitive: z.boolean().optional(),
  newToActives: z.boolean().optional(),
  pregnant: z.boolean().optional(),
  concerns: z.array(Concern).optional(),
  /** Allergies or ingredients to avoid. An empty array means "none". */
  allergies: z.array(z.string().min(2).max(60)).max(20).optional(),
  budgetEur: BudgetEur.optional(),
});
export type ProfileAnswers = z.infer<typeof ProfileAnswers>;

const ProfileText = z.string().min(1).max(2000);

/**
 * Free text, answers, or both. Written as a union (not a refinement) so the generated JSON
 * Schema also requires one of the two: `anyOf` with `required: ["text"]` or `["answers"]`,
 * under a root `type: "object"`.
 */
export const ProfileSkinInput = z
  .union([
    z.object({ text: ProfileText, answers: ProfileAnswers.optional() }),
    z.object({ text: ProfileText.optional(), answers: ProfileAnswers }),
  ])
  // MCP requires `type: "object"` at the root of a tool input schema.
  .meta({ type: "object" });
export type ProfileSkinInput = z.infer<typeof ProfileSkinInput>;

export const ProfileSkinOutput = z.object({
  profile: SkinProfile,
  /** Fields that fell back to a default. Ask the user about these, and only these. */
  missing: z.array(MissingField),
});
export type ProfileSkinOutput = z.infer<typeof ProfileSkinOutput>;

export const SearchProductsInput = z.object({
  category: Category.optional(),
  concerns: z.array(Concern).optional(),
  /** Ingredients or groups to exclude, same vocabulary as `SkinProfile.avoid`. */
  exclude: z.array(z.string().min(2).max(60)).max(20).optional(),
  excludeActives: z.array(Active).optional(),
  maxPriceEur: z.number().positive().optional(),
  limit: z.number().int().min(1).max(50).optional(),
});
export type SearchProductsInput = z.infer<typeof SearchProductsInput>;

export const SearchProductsOutput = z.object({
  products: z.array(Product),
});
export type SearchProductsOutput = z.infer<typeof SearchProductsOutput>;

/**
 * The budget is `profile.budgetEur` and nothing else, so build_routine and check_routine
 * always judge R6 against the same number. To change the budget, change the profile.
 */
export const BuildRoutineInput = z.strictObject({
  profile: SkinProfile,
  /** Catalogue IDs the user asked for. Included only when every rule still passes. */
  requestedProductIds: z.array(z.string().min(1).max(40)).max(10).optional(),
});
export type BuildRoutineInput = z.infer<typeof BuildRoutineInput>;

/**
 * build_routine's result, tagged by `status` so a client can't mistake a failure for a
 * routine:
 * - `ok`: a routine that passes R1–R8.
 * - `over_budget`: the cheapest safe routine, which passes every rule except R6. Shown
 *   only with its budget warning.
 * - `unavailable`: no routine, because a required safety rule (anything but R6) still fails
 *   after repair, e.g. no SPF 30+ fits the user's allergies. `violations` says which.
 */
export const BuildRoutineOutput = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    routine: Routine,
    violations: z.array(Violation).max(0),
    effectiveBudgetEur: BudgetEur.nullable(),
  }),
  z.object({
    status: z.literal("over_budget"),
    routine: Routine,
    /** Only R6 violations. */
    violations: z.array(Violation.extend({ ruleId: z.literal("R6") })).min(1),
    effectiveBudgetEur: BudgetEur,
    message: z.string().min(1),
  }),
  z.object({
    status: z.literal("unavailable"),
    routine: z.null(),
    violations: z.array(Violation).min(1),
    effectiveBudgetEur: BudgetEur.nullable(),
    reason: z.string().min(1),
    explanations: z.array(Explanation),
  }),
]);
export type BuildRoutineOutput = z.infer<typeof BuildRoutineOutput>;

export const CheckRoutineInput = z.object({
  routine: RoutineSteps,
  profile: SkinProfile,
});
export type CheckRoutineInput = z.infer<typeof CheckRoutineInput>;

export const CheckRoutineOutput = z.object({
  ok: z.boolean(),
  violations: z.array(Violation),
});
export type CheckRoutineOutput = z.infer<typeof CheckRoutineOutput>;
