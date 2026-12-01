import { describe, expect, it } from "vitest";
import {
  DEFAULT_BASE_PATH,
  normalizeBasePath,
  resolveVariant,
  selectVariant,
  ThemeSchema,
  VARIANTS,
} from "../src/variants/index.ts";

describe("audience variants", () => {
  it("validates every registered variant against ThemeSchema", () => {
    const entries = Object.entries(VARIANTS);
    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const [name, config] of entries) {
      const parsed = ThemeSchema.safeParse(config);
      expect(parsed.success, `variant "${name}" failed schema validation`).toBe(true);
    }
  });

  it("selects named variants with distinct branding and copy", () => {
    const generic = resolveVariant("generic");
    const clinic = resolveVariant("clinic");

    expect(generic.variant).toBe("generic");
    expect(clinic.variant).toBe("clinic");
    expect(clinic.theme.identity.name).not.toBe(generic.theme.identity.name);
    expect(clinic.theme.color.light.accent).not.toBe(generic.theme.color.light.accent);
    expect(clinic.theme.color.dark.accent).not.toBe(generic.theme.color.dark.accent);
    expect(clinic.theme.copy.demo.roleUser).toBe("Patient");
  });

  it("falls back to generic when the variant is missing or unknown", () => {
    const generic = selectVariant("generic");
    for (const name of [undefined, "", "unknown-variant", "__proto__", "constructor"]) {
      const resolved = resolveVariant(name);
      expect(resolved.variant).toBe("generic");
      expect(resolved.theme).toEqual(generic);
    }
  });

  it("rewrites canonical, OG, MCP and machine-doc URLs for custom basePath slugs", () => {
    expect(normalizeBasePath(undefined)).toBe(DEFAULT_BASE_PATH);
    expect(normalizeBasePath("")).toBe(DEFAULT_BASE_PATH);
    expect(normalizeBasePath("/")).toBe("");
    expect(normalizeBasePath("clinic-intake/")).toBe("/clinic-intake");

    const custom = selectVariant("clinic", "/clinic-intake");
    expect(custom.identity.canonicalUrl).toBe("https://demo.bilalstudio.com/clinic-intake");
    expect(custom.identity.ogImagePath).toBe("/clinic-intake/og.png");
    expect(custom.links.mcp).toBe("https://demo.bilalstudio.com/clinic-intake/mcp");
    expect(custom.links.llmsTxt).toBe("/clinic-intake/llms.txt");
    expect(custom.links.mcpDiscovery).toBe("/clinic-intake/.well-known/mcp.json");
  });

  it("rejects malformed variant configs", () => {
    const badColor = {
      ...VARIANTS.generic,
      color: {
        ...VARIANTS.generic.color,
        light: { ...VARIANTS.generic.color.light, accent: "teal" },
      },
    };
    expect(ThemeSchema.safeParse(badColor).success).toBe(false);

    const missingTitle = {
      ...VARIANTS.generic,
      identity: { ...VARIANTS.generic.identity, title: "" },
    };
    expect(ThemeSchema.safeParse(missingTitle).success).toBe(false);
  });
});
