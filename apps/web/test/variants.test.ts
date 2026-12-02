import { describe, expect, it } from "vitest";
import { tokenCss } from "../src/lib/tokens.ts";
import {
  DEFAULT_BASE_PATH,
  normalizeBasePath,
  resolveVariant,
  selectVariant,
  ThemeSchema,
  VARIANTS,
} from "../src/variants/index.ts";

function parseColor(value: string, baseHex = "#000000"): [number, number, number] {
  const hex = (h: string): [number, number, number] => {
    const n = Number.parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const m = value.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/);
  if (!m) return hex(value);
  const [r, g, b, a] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const [br, bg, bb] = hex(baseHex);
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a)];
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(fg: string, bg: string, bgBase?: string): number {
  const l1 = luminance(parseColor(fg, bgBase));
  const l2 = luminance(parseColor(bg, bgBase));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("audience variants", () => {
  it("validates every registered variant against ThemeSchema", () => {
    const entries = Object.entries(VARIANTS);
    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const [name, config] of entries) {
      const parsed = ThemeSchema.safeParse(config);
      expect(parsed.success, `variant "${name}" failed schema validation`).toBe(true);
    }
  });

  it("meets WCAG AA contrast (4.5:1) for all ink/background pairs in dark and light modes", () => {
    for (const [name, config] of Object.entries(VARIANTS)) {
      for (const mode of ["dark", "light"] as const) {
        const p = config.color[mode];
        const pairs: Array<[string, string, string, string?]> = [
          ["text on page", p.text, p.page],
          ["text on surface", p.text, p.surface],
          ["text on inset", p.text, p.inset],
          ["muted on page", p.muted, p.page],
          ["muted on surface", p.muted, p.surface],
          ["muted on inset", p.muted, p.inset],
          ["accent on page", p.accent, p.page],
          ["accent on surface", p.accent, p.surface],
          ["accent on accentSoft", p.accent, p.accentSoft, p.surface],
          ["onAccent on accentFill", p.onAccent, p.accentFill],
          ["ok on surface", p.ok, p.surface],
          ["ok on okSoft", p.ok, p.okSoft, p.surface],
          ["danger on surface", p.danger, p.surface],
          ["danger on dangerSoft", p.danger, p.dangerSoft, p.surface],
          ["userBubbleInk on userBubbleBg", p.userBubbleInk, p.userBubbleBg],
        ];
        for (const [label, fg, bg, base] of pairs) {
          const ratio = contrast(fg, bg, base);
          expect(
            ratio,
            `${name}.${mode} ${label} (${fg} on ${bg}) = ${ratio.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("defaults to dark theme with Cairo display font tokens", () => {
    expect(VARIANTS.generic.color.defaultMode).toBe("dark");
    expect(VARIANTS.generic.type.display.google).toBe("Cairo");
    const css = tokenCss();
    expect(css).toContain("--font-display:");
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain("--color-page:#04040F");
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
