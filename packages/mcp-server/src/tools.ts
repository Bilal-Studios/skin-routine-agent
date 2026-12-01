import {
  type CallToolResult,
  ErrorCode,
  McpError,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import {
  BuildRoutineInput,
  BuildRoutineOutput,
  buildRoutineTool,
  CheckRoutineInput,
  CheckRoutineOutput,
  checkRoutineTool,
  indexCatalogue,
  loadCatalogue,
  type Product,
  ProfileSkinInput,
  ProfileSkinOutput,
  profileSkinTool,
  SearchProductsInput,
  SearchProductsOutput,
  searchProductsTool,
} from "@skin-routine-agent/core";
import { z } from "zod";

export const TOOL_NAMES = [
  "profile_skin",
  "search_products",
  "build_routine",
  "check_routine",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function toObjectJsonSchema(
  schema: z.ZodType,
  io: "input" | "output",
  requireNativeObjectRoot: boolean,
): Tool["inputSchema"] {
  const raw = z.toJSONSchema(schema, { io });
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`Expected object JSON Schema for ${io} schema`);
  }
  const record = raw as Record<string, unknown>;
  if (requireNativeObjectRoot && record.type !== "object") {
    throw new Error(`MCP tool ${io}Schema must have root type "object"`);
  }
  const normalized: Record<string, unknown> =
    record.type === "object" ? record : { ...record, type: "object" };
  return normalized as Tool["inputSchema"];
}

export const TOOL_DEFINITIONS: readonly Tool[] = [
  {
    name: "profile_skin",
    title: "Profile Skin",
    description:
      "Call this first when a user describes their skin, concerns, reactions, pregnancy status, or budget in free text or structured answers. " +
      "Maps text and/or answers deterministically into a validated SkinProfile and returns `missing[]` for any fields that fell back to defaults. " +
      "Ask follow-up questions ONLY for the fields listed in `missing[]` (including `pregnancy` or `allergies` when present). " +
      "When calling `profile_skin` again to fill `missing[]`, pass the original `text` and all previous `answers` plus the new answers so earlier details are not lost. " +
      "Ask about every remaining field in `missing[]` before calling `build_routine`.",
    inputSchema: toObjectJsonSchema(ProfileSkinInput, "input", true),
    outputSchema: toObjectJsonSchema(ProfileSkinOutput, "output", true),
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_products",
    title: "Search Products",
    description:
      "Call this when the user wants to browse products in the local catalogue by category, skin concerns, excluded ingredients or actives, or maximum price, or to look up valid catalogue product IDs before passing `requestedProductIds` to `build_routine`. " +
      "Returns only real products from the catalogue (with synthetic EUR prices); never invent product IDs.",
    inputSchema: toObjectJsonSchema(SearchProductsInput, "input", true),
    outputSchema: toObjectJsonSchema(SearchProductsOutput, "output", true),
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "build_routine",
    title: "Build Routine",
    description:
      "Call this once every `missing[]` field from `profile_skin` has been resolved to generate a safe AM/PM skincare routine from the catalogue. " +
      "`build_routine` already runs `check_routine` (deterministic safety rules R1-R8) and automatically repairs violations, so you do not need to re-check an unchanged result. " +
      "Prefer rebuilding with `build_routine` (using verified catalogue `requestedProductIds` when applicable) over editing a routine by hand; any manually changed routine, step, schedule, or product swap shown to the user must have passed `check_routine` first, with catalogue IDs only. " +
      "Budget comes solely from `profile.budgetEur`. " +
      "Check `status`: `ok` passes R1-R8; `over_budget` is the cheapest safe routine (only R6 budget warning — surface the warning); `unavailable` means no safe routine could be built (`routine` is null — tell the user plainly and do not present a routine).",
    inputSchema: toObjectJsonSchema(BuildRoutineInput, "input", true),
    outputSchema: toObjectJsonSchema(BuildRoutineOutput, "output", false),
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "check_routine",
    title: "Check Routine",
    description:
      "Call this to audit an existing, user-proposed, or manually edited routine against deterministic safety rules R1-R8 (retinoid/acid/BPO conflicts, AM SPF 30+, pregnancy restrictions, allergen exclusions, sensitive/new-to-actives limits, budget, catalogue ID validity, and duplicate steps). " +
      "Prefer rebuilding with `build_routine` over editing by hand; you do not need to re-check an unchanged `build_routine` result, but any routine or product swap shown to the user after manual edits must have passed `check_routine` first, with catalogue IDs only.",
    inputSchema: toObjectJsonSchema(CheckRoutineInput, "input", true),
    outputSchema: toObjectJsonSchema(CheckRoutineOutput, "output", true),
    annotations: READ_ONLY_ANNOTATIONS,
  },
];

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");
}

function formatProfileSummary(output: ProfileSkinOutput): string {
  const { profile, missing } = output;
  const flags = [
    profile.sensitive ? "sensitive" : null,
    profile.newToActives ? "new to actives" : null,
    profile.pregnant ? "pregnant/breastfeeding" : null,
  ].filter((flag): flag is string => flag !== null);

  const lines = [
    `Skin profile: ${profile.skinType} skin${flags.length > 0 ? ` (${flags.join(", ")})` : ""}.`,
    `Concerns: ${profile.concerns.length > 0 ? profile.concerns.join(", ") : "none"}.`,
    `Avoid: ${profile.avoid.length > 0 ? profile.avoid.join(", ") : "none"}.`,
    `Budget: ${profile.budgetEur !== null ? `€${profile.budgetEur}` : "none stated"}.`,
    missing.length > 0
      ? `Missing fields to ask about: ${missing.join(", ")}.`
      : "Missing fields: none (ready for build_routine).",
  ];
  return lines.join("\n");
}

function formatSearchSummary(output: SearchProductsOutput): string {
  if (output.products.length === 0) {
    return "No matching products found in the catalogue.";
  }
  const lines = [`Found ${output.products.length} product(s) (synthetic EUR prices):`];
  for (const product of output.products) {
    const extras: string[] = [];
    if (product.spf !== null) extras.push(`SPF ${product.spf}`);
    if (product.actives.length > 0) extras.push(`actives: ${product.actives.join(", ")}`);
    const suffix = extras.length > 0 ? ` [${extras.join("; ")}]` : "";
    lines.push(
      `- ${product.id}: ${product.brand} ${product.name} (${product.category}, €${product.priceEur.toFixed(2)})${suffix}`,
    );
  }
  return lines.join("\n");
}

function formatStepLine(
  step: { step: string; productId: string; schedule: string },
  byId: ReadonlyMap<string, Product>,
): string {
  const product = byId.get(step.productId);
  const label = product
    ? `${product.brand} ${product.name} (${product.id}, €${product.priceEur.toFixed(2)})`
    : step.productId;
  return `- ${step.step} [${step.schedule}]: ${label}`;
}

function formatBuildSummary(output: BuildRoutineOutput, catalogue: readonly Product[]): string {
  if (output.status === "unavailable") {
    const lines = [
      "Routine unavailable: no safe routine could be built.",
      `Reason: ${output.reason}`,
      "Violations:",
      ...output.violations.map((v) => `- [${v.ruleId}] (${v.severity}) ${v.message}`),
    ];
    if (output.explanations.length > 0) {
      lines.push("Notes:", ...output.explanations.map((e) => `- (${e.kind}) ${e.message}`));
    }
    return lines.join("\n");
  }

  const byId = indexCatalogue(catalogue);
  const budgetNote =
    output.effectiveBudgetEur !== null ? ` vs €${output.effectiveBudgetEur} budget` : "";
  const header =
    output.status === "over_budget"
      ? `Routine built (over_budget): ${output.message}`
      : `Routine built (ok): total €${output.routine.totalEur.toFixed(2)} (synthetic EUR prices${budgetNote}).`;

  const lines = [header];
  if (output.status === "over_budget") {
    lines.push(
      `Total: €${output.routine.totalEur.toFixed(2)} (synthetic EUR prices${budgetNote}).`,
    );
  }
  lines.push("AM:", ...output.routine.am.map((s) => formatStepLine(s, byId)));
  lines.push("PM:", ...output.routine.pm.map((s) => formatStepLine(s, byId)));
  if (output.routine.explanations.length > 0) {
    lines.push("Notes:", ...output.routine.explanations.map((e) => `- (${e.kind}) ${e.message}`));
  }
  return lines.join("\n");
}

function formatCheckSummary(output: CheckRoutineOutput): string {
  if (output.ok) {
    return "Routine check passed: 0 violations (rules R1-R8 clean).";
  }
  const lines = [
    `Routine check failed: ${output.violations.length} violation(s).`,
    ...output.violations.map((v) => `- [${v.ruleId}] (${v.severity}) ${v.message}`),
  ];
  return lines.join("\n");
}

function toolSuccess(summary: string, structuredContent: Record<string, unknown>): CallToolResult {
  return {
    content: [
      { type: "text", text: summary },
      { type: "text", text: JSON.stringify(structuredContent) },
    ],
    structuredContent,
  };
}

function toolError(message: string): CallToolResult {
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}

export function executeTool(
  name: string,
  args: unknown,
  catalogue?: readonly Product[],
): CallToolResult {
  const payload = args ?? {};
  try {
    switch (name) {
      case "profile_skin": {
        const result = profileSkinTool(payload);
        return toolSuccess(formatProfileSummary(result), result);
      }
      case "search_products": {
        const result = searchProductsTool(payload, catalogue);
        return toolSuccess(formatSearchSummary(result), result);
      }
      case "build_routine": {
        const products = catalogue ?? loadCatalogue().products;
        const result = buildRoutineTool(payload, products);
        return toolSuccess(formatBuildSummary(result, products), result);
      }
      case "check_routine": {
        const result = checkRoutineTool(payload, catalogue);
        return toolSuccess(formatCheckSummary(result), result);
      }
      default:
        throw new McpError(
          ErrorCode.InvalidParams,
          `Unknown tool "${name}". Available tools: ${TOOL_NAMES.join(", ")}.`,
        );
    }
  } catch (error) {
    if (error instanceof McpError) {
      throw error;
    }
    if (error instanceof z.ZodError) {
      return toolError(`Invalid input for "${name}": ${formatZodError(error)}`);
    }
    const message = error instanceof Error ? error.message : String(error);
    return toolError(`Tool "${name}" failed: ${message}`);
  }
}
