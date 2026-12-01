import { clinic } from "./clinic.ts";
import { generic } from "./generic.ts";
import { type Theme, ThemeSchema } from "./schema.ts";

export const DEFAULT_BASE_PATH = "/skin-routine-agent";

export const VARIANTS = {
  generic,
  clinic,
} as const satisfies Record<string, Theme>;

export type VariantName = keyof typeof VARIANTS;

/**
 * Normalize a configured basePath slug (e.g. `NEXT_PUBLIC_BASE_PATH`).
 * Defaults to `/skin-routine-agent`; strips trailing slashes and ensures a leading slash.
 */
export function normalizeBasePath(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_BASE_PATH;
  if (trimmed === "/") return "";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, "");
}

function isVariantName(name: string | undefined): name is VariantName {
  return typeof name === "string" && Object.hasOwn(VARIANTS, name);
}

/**
 * Resolve a variant by name (falling back to `generic` when unknown) and validate it with
 * `ThemeSchema`. Rewrites the site's canonical, OG, MCP and machine-doc URLs to match `basePath`.
 */
export function resolveVariant(
  variantName?: string,
  rawBasePath?: string,
): { variant: VariantName; theme: Theme } {
  const variant: VariantName = isVariantName(variantName) ? variantName : "generic";
  const parsed = ThemeSchema.parse(VARIANTS[variant]);
  const basePath = normalizeBasePath(rawBasePath);
  const origin = new URL(parsed.identity.canonicalUrl).origin;

  const withBasePath: Theme = {
    ...parsed,
    identity: {
      ...parsed.identity,
      canonicalUrl: `${origin}${basePath}`,
      ogImagePath: `${basePath}/og.png`,
    },
    links: {
      ...parsed.links,
      mcp: `${origin}${basePath}/mcp`,
      llmsTxt: `${basePath}/llms.txt`,
      mcpDiscovery: `${basePath}/.well-known/mcp.json`,
    },
  };

  return { variant, theme: ThemeSchema.parse(withBasePath) };
}

export function selectVariant(variantName?: string, rawBasePath?: string): Theme {
  return resolveVariant(variantName, rawBasePath).theme;
}

export { type ColorRole, type Theme, ThemeSchema } from "./schema.ts";
