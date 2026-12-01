import { z } from "zod";

export const SKIN_TYPES = ["dry", "oily", "combination", "normal"] as const;
export const SkinType = z.enum(SKIN_TYPES);
export type SkinType = z.infer<typeof SkinType>;

export const CONCERNS = [
  "acne",
  "hyperpigmentation",
  "aging",
  "dullness",
  "texture",
  "redness",
  "dryness",
] as const;
export const Concern = z.enum(CONCERNS);
export type Concern = z.infer<typeof Concern>;

/** Budget limits accepted by the tools, in EUR, for one purchase of every product. */
export const BUDGET_MIN_EUR = 1;
export const BUDGET_MAX_EUR = 2000;
export const BudgetEur = z.number().min(BUDGET_MIN_EUR).max(BUDGET_MAX_EUR);

export const SkinProfile = z.object({
  skinType: SkinType,
  /** Reactive skin: stinging, redness, rosacea, or the user says "sensitive". */
  sensitive: z.boolean(),
  /** Never used retinoids or acids before. Treated like sensitive skin by R5. */
  newToActives: z.boolean(),
  /** Pregnant, breastfeeding or trying to conceive. */
  pregnant: z.boolean(),
  concerns: z.array(Concern),
  /**
   * Ingredients or groups to exclude (R4), lowercase. Known groups ("fragrance",
   * "essential oils", "alcohol", "retinoid", ...) expand to aliases; anything else is matched
   * against INCI names.
   */
  avoid: z.array(z.string().min(2).max(60)).max(20),
  /** Total for buying every product once. Null means no stated budget. */
  budgetEur: BudgetEur.nullable(),
});
export type SkinProfile = z.infer<typeof SkinProfile>;

/**
 * Fields `profile_skin` could not determine. The agent asks about these only.
 * - `pregnancy`: pregnancy/breastfeeding status wasn't stated; R3 assumes "no" until asked.
 * - `allergies`: an allergy was mentioned but couldn't be turned into ingredient names.
 */
export const MISSING_FIELDS = [
  "skinType",
  "reactions",
  "budget",
  "pregnancy",
  "allergies",
] as const;
export const MissingField = z.enum(MISSING_FIELDS);
export type MissingField = z.infer<typeof MissingField>;
