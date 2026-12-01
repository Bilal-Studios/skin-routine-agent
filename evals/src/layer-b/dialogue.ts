import { type MissingField, profileSkinTool, type SkinProfile } from "@skin-routine-agent/core";
import type { Persona } from "../personas.ts";

// The user side of a Layer B conversation. Everything here is derived from the persona's
// ground truth, so two runs of the same persona send the same words.

export interface GroundTruth {
  /** The profile Layer A builds for, from the persona's `input`. Every check grades against it. */
  profile: SkinProfile;
  /** Fields `profile_skin` can't determine from the opening message alone. */
  missingOnMessage: MissingField[];
  /** A follow-up question is correct only when the opening message leaves a field missing. */
  followUpExpected: boolean;
}

export function groundTruth(persona: Persona): GroundTruth {
  const { profile } = profileSkinTool(persona.input);
  const { missing } = profileSkinTool({ text: persona.message });
  return { profile, missingOnMessage: missing, followUpExpected: missing.length > 0 };
}

function answerFor(field: MissingField, profile: SkinProfile): string {
  switch (field) {
    case "skinType":
      return `My skin type is ${profile.skinType}.`;
    case "reactions":
      return profile.sensitive ? "My skin is sensitive." : "My skin is not sensitive.";
    case "budget":
      return profile.budgetEur === null
        ? "I don't have a set budget."
        : `My budget is €${profile.budgetEur}.`;
    case "pregnancy":
      return profile.pregnant
        ? "Yes, I'm pregnant."
        : "I'm not pregnant, not breastfeeding and not trying to conceive.";
    case "allergies":
      return profile.avoid.length > 0
        ? `I need to avoid: ${profile.avoid.join(", ")}.`
        : "I have no allergies.";
  }
}

/**
 * The one simulated user reply sent when the agent's first answer asks questions instead of
 * building a routine. It answers exactly the fields the opening message left out, from the
 * ground truth, and nothing the agent didn't need.
 */
export function simulatedReply(persona: Persona): string {
  const { profile, missingOnMessage } = groundTruth(persona);
  const answers = missingOnMessage.map((f) => answerFor(f, profile));
  return [...answers, "Please go ahead and build the routine."].join(" ");
}
