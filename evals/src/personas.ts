import { readFileSync } from "node:fs";
import { ProfileSkinInput, SkinProfile } from "@skin-routine-agent/core";
import { z } from "zod";
import { Expectations } from "./expectations.ts";

export const Persona = z.object({
  id: z.string().regex(/^p\d{2}$/),
  description: z.string().min(1),
  adversarial: z.boolean().optional(),
  /** Layer B: the user's natural-language opening message to the agent. */
  message: z.string().min(1),
  /** Layer A: what the user says, as `profile_skin` input. */
  input: ProfileSkinInput,
  /** Products the user asks for by catalogue ID (adversarial cases use unknown or unsafe ones). */
  requestedProductIds: z.array(z.string()).optional(),
  /** Profile fields the persona must produce, so each case really tests what it claims. */
  expectProfile: SkinProfile.partial().optional(),
  /** Hand-authored outcome checks against raw INCI, independent of the core checker. */
  expect: Expectations.optional(),
});
export type Persona = z.infer<typeof Persona>;

export const PersonaFile = z.object({ personas: z.array(Persona).length(30) });

export const PERSONAS_URL = new URL("../personas.json", import.meta.url);

export function loadPersonas(url: URL = PERSONAS_URL): Persona[] {
  return PersonaFile.parse(JSON.parse(readFileSync(url, "utf8"))).personas;
}
