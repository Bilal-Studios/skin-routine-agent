import { z } from "zod";
import { Active, Category, Product } from "./product.ts";
import { BudgetEur, Concern, MissingField, SkinProfile, SkinType } from "./profile.ts";
import { Routine, RoutineSteps, Violation } from "./routine.ts";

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
 * Schema also requires one of the two: `anyOf` with `required: ["text"]` or `["answers"]`.
 */
export const ProfileSkinInput = z.union([
  z.object({ text: ProfileText, answers: ProfileAnswers.optional() }),
  z.object({ text: ProfileText.optional(), answers: ProfileAnswers }),
]);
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

export const BuildRoutineOutput = z.object({
  routine: Routine,
  /** Violations left after repair. Empty unless the budget cannot be met at all (R6). */
  violations: z.array(Violation),
  budgetMet: z.boolean(),
  /** The budget R6 was checked against: always `profile.budgetEur`. */
  effectiveBudgetEur: BudgetEur.nullable(),
});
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
