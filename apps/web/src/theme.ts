import { resolveVariant } from "./variants/index.ts";

/**
 * Active theme resolved from `NEXT_PUBLIC_VARIANT` (default `generic`) and
 * `NEXT_PUBLIC_BASE_PATH` (default `/skin-routine-agent`).
 *
 * Audience variants live under `src/variants/` and change only configuration — never the core
 * safety rules or catalogue. See `docs/VARIANTS.md`.
 */
const resolved = resolveVariant(process.env.NEXT_PUBLIC_VARIANT, process.env.NEXT_PUBLIC_BASE_PATH);

export const activeVariant = resolved.variant;
export const theme = resolved.theme;

export {
  type ColorRole,
  DEFAULT_BASE_PATH,
  normalizeBasePath,
  resolveVariant,
  selectVariant,
  type Theme,
  ThemeSchema,
  VARIANTS,
  type VariantName,
} from "./variants/index.ts";

/** Replace `{key}` placeholders in a copy string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
