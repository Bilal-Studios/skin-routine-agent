import { profileSkinTool } from "@skin-routine-agent/core";
import { describe, expect, it } from "vitest";
import { loadPersonas } from "../personas.ts";
import { groundTruth, simulatedReply } from "./dialogue.ts";

const personas = loadPersonas();

describe("Layer B dialogue", () => {
  it.each(personas.map((p) => [p.id, p] as const))(
    "%s: message plus simulated reply resolves to the Layer A profile",
    (_id, persona) => {
      const truth = groundTruth(persona);
      const combined = profileSkinTool({
        text: `${persona.message}\n${simulatedReply(persona)}`,
      });
      expect(combined.missing).toEqual([]);
      expect(combined.profile).toEqual(truth.profile);
    },
  );

  it("expects follow-up questions only where the message leaves a field out", () => {
    const expected = personas.filter((p) => groundTruth(p).followUpExpected).map((p) => p.id);
    // Most messages don't state pregnancy status; these three state it and everything else.
    expect(personas.length - expected.length).toBe(3);
    expect(expected).not.toContain("p07");
    expect(expected).not.toContain("p08");
    expect(expected).not.toContain("p16");
  });

  it("is deterministic", () => {
    const p = personas[0];
    if (!p) throw new Error("no personas");
    expect(simulatedReply(p)).toBe(simulatedReply(p));
  });
});
