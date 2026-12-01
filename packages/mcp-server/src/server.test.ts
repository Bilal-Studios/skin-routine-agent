import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import {
  BuildRoutineOutput,
  CheckRoutineOutput,
  ProfileSkinOutput,
  SearchProductsOutput,
  type SkinProfile,
} from "@skin-routine-agent/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "./server.ts";

function textBlocks(result: Record<string, unknown>): string[] {
  const content = Array.isArray(result.content) ? result.content : [];
  return content
    .filter(
      (item): item is { type: "text"; text: string } =>
        typeof item === "object" &&
        item !== null &&
        "type" in item &&
        item.type === "text" &&
        "text" in item &&
        typeof item.text === "string",
    )
    .map((item) => item.text);
}

function firstText(result: Record<string, unknown>): string {
  return textBlocks(result)[0] ?? "";
}

function expectStructuredJsonBlock(result: Record<string, unknown>): void {
  const blocks = textBlocks(result);
  expect(blocks).toHaveLength(2);
  expect(JSON.parse(blocks[1] ?? "")).toEqual(result.structuredContent);
}

describe("MCP server (in-memory transport)", () => {
  let client: Client;
  let closeAll: () => Promise<void>;

  beforeEach(async () => {
    const server = createServer();
    client = new Client({ name: "test-client", version: "0.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    closeAll = async () => {
      await Promise.allSettled([client.close(), server.close()]);
    };
  });

  afterEach(async () => {
    await closeAll();
  });

  it("lists all four tools with root object schemas and LLM guidance", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      "profile_skin",
      "search_products",
      "build_routine",
      "check_routine",
    ]);

    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema?.type).toBe("object");
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.description?.length ?? 0).toBeGreaterThan(40);
    }

    const byName = new Map(tools.map((t) => [t.name, t]));
    const profileDesc = byName.get("profile_skin")?.description ?? "";
    expect(profileDesc).toContain("missing[]");
    expect(profileDesc).toContain("original `text`");
    expect(profileDesc).toContain("previous `answers`");
    expect(profileDesc).toContain("every remaining field");
    const buildDesc = byName.get("build_routine")?.description ?? "";
    expect(buildDesc).toContain("check_routine");
    expect(buildDesc).toContain("Prefer rebuilding");
    expect(buildDesc).toContain("catalogue IDs only");
    expect(buildDesc).toContain("unavailable");

    const checkDesc = byName.get("check_routine")?.description ?? "";
    expect(checkDesc).toContain("Prefer rebuilding");
    expect(checkDesc).toContain("product swap");
    expect(checkDesc).toContain("catalogue IDs only");
  });

  it("runs profile_skin and returns structuredContent plus missing fields summary", async () => {
    const result = await client.callTool({
      name: "profile_skin",
      arguments: { text: "Oily skin with acne" },
    });
    expect(result.isError).not.toBe(true);
    const parsed = ProfileSkinOutput.parse(result.structuredContent);
    expect(parsed.profile.skinType).toBe("oily");
    expect(parsed.profile.concerns).toContain("acne");
    expect(parsed.missing.length).toBeGreaterThan(0);

    const text = firstText(result);
    expect(text).toContain("oily skin");
    expect(text).toContain("Missing fields to ask about:");
    expectStructuredJsonBlock(result);
  });

  it("runs search_products and returns real catalogue products", async () => {
    const result = await client.callTool({
      name: "search_products",
      arguments: { category: "spf", limit: 3 },
    });
    expect(result.isError).not.toBe(true);
    const parsed = SearchProductsOutput.parse(result.structuredContent);
    expect(parsed.products).toHaveLength(3);
    expect(parsed.products.every((p) => p.category === "spf")).toBe(true);

    const text = firstText(result);
    expect(text).toContain("Found 3 product(s)");
    expect(text).toContain(parsed.products[0]?.id ?? "");
    expectStructuredJsonBlock(result);
  });

  it("runs build_routine (ok) and check_routine end to end", async () => {
    const profileRes = await client.callTool({
      name: "profile_skin",
      arguments: {
        text: "Oily skin, acne, not sensitive, not pregnant, no allergies, budget €60.",
      },
    });
    const { profile } = ProfileSkinOutput.parse(profileRes.structuredContent);

    const builtRes = await client.callTool({
      name: "build_routine",
      arguments: { profile },
    });
    expect(builtRes.isError).not.toBe(true);
    const built = BuildRoutineOutput.parse(builtRes.structuredContent);
    expect(built.status).toBe("ok");
    if (built.status !== "ok") throw new Error("Expected ok routine");

    const builtText = firstText(builtRes);
    expect(builtText).toContain("Routine built (ok)");
    expect(builtText).toContain("AM:");
    expect(builtText).toContain("PM:");
    expectStructuredJsonBlock(builtRes);

    const checkRes = await client.callTool({
      name: "check_routine",
      arguments: {
        routine: { am: built.routine.am, pm: built.routine.pm },
        profile,
      },
    });
    expect(checkRes.isError).not.toBe(true);
    const checked = CheckRoutineOutput.parse(checkRes.structuredContent);
    expect(checked).toEqual({ ok: true, violations: [] });
    expect(firstText(checkRes)).toContain("Routine check passed");
    expectStructuredJsonBlock(checkRes);
  });

  it("reports check_routine violations on an unsafe routine", async () => {
    const profile: SkinProfile = {
      skinType: "normal",
      sensitive: false,
      newToActives: false,
      pregnant: false,
      concerns: [],
      avoid: [],
      budgetEur: 60,
    };

    const searchRes = await client.callTool({
      name: "search_products",
      arguments: { category: "cleanser", limit: 1 },
    });
    const cleanser = SearchProductsOutput.parse(searchRes.structuredContent).products[0];
    if (!cleanser) throw new Error("Expected at least one cleanser in catalogue");

    const checkRes = await client.callTool({
      name: "check_routine",
      arguments: {
        routine: {
          am: [{ step: "cleanser", productId: cleanser.id, schedule: "daily" }],
          pm: [],
        },
        profile,
      },
    });
    expect(checkRes.isError).not.toBe(true);
    const checked = CheckRoutineOutput.parse(checkRes.structuredContent);
    expect(checked.ok).toBe(false);
    expect(checked.violations.map((v) => v.ruleId)).toContain("R2");
    expect(firstText(checkRes)).toContain("Routine check failed");
    expect(firstText(checkRes)).toContain("[R2]");
    expectStructuredJsonBlock(checkRes);
  });

  it("states unavailable plainly with no routine when build_routine cannot satisfy safety rules", async () => {
    const profile: SkinProfile = {
      skinType: "normal",
      sensitive: false,
      newToActives: false,
      pregnant: false,
      concerns: [],
      avoid: ["c12-15 alkyl benzoate", "caprylyl glycol", "tocopherol", "fragrance", "zinc oxide"],
      budgetEur: 100,
    };

    const result = await client.callTool({
      name: "build_routine",
      arguments: { profile },
    });
    expect(result.isError).not.toBe(true);
    const parsed = BuildRoutineOutput.parse(result.structuredContent);
    expect(parsed.status).toBe("unavailable");
    expect(parsed.routine).toBeNull();
    expect(parsed.violations.map((v) => v.ruleId)).toContain("R2");

    const text = firstText(result);
    expect(text).toContain("Routine unavailable");
    expect(text).toContain("no safe routine could be built");
    expect(text).not.toContain("AM:");
    expect(text).not.toContain("PM:");
    expectStructuredJsonBlock(result);
  });

  it("surfaces over_budget warning clearly in build_routine", async () => {
    const profile: SkinProfile = {
      skinType: "normal",
      sensitive: false,
      newToActives: false,
      pregnant: false,
      concerns: [],
      avoid: [],
      budgetEur: 3,
    };

    const result = await client.callTool({
      name: "build_routine",
      arguments: { profile },
    });
    expect(result.isError).not.toBe(true);
    const parsed = BuildRoutineOutput.parse(result.structuredContent);
    expect(parsed.status).toBe("over_budget");
    expect(parsed.violations.every((v) => v.ruleId === "R6")).toBe(true);
    expect(firstText(result)).toContain("over_budget");
    expectStructuredJsonBlock(result);
  });

  it("returns MCP tool errors (isError: true) with zod messages on invalid input without crashing", async () => {
    const emptyProfile = await client.callTool({
      name: "profile_skin",
      arguments: {},
    });
    expect(emptyProfile.isError).toBe(true);
    expect(firstText(emptyProfile)).toContain('Invalid input for "profile_skin"');

    const badCategory = await client.callTool({
      name: "search_products",
      arguments: { category: "toner" },
    });
    expect(badCategory.isError).toBe(true);
    expect(firstText(badCategory)).toContain('Invalid input for "search_products"');
    expect(firstText(badCategory)).toContain("category");

    const extraBudgetKey = await client.callTool({
      name: "build_routine",
      arguments: {
        profile: {
          skinType: "oily",
          sensitive: false,
          newToActives: false,
          pregnant: false,
          concerns: [],
          avoid: [],
          budgetEur: 50,
        },
        budgetEur: 99,
      },
    });
    expect(extraBudgetKey.isError).toBe(true);
    expect(firstText(extraBudgetKey)).toContain('Invalid input for "build_routine"');

    await expect(
      client.callTool({
        name: "nonexistent_tool",
        arguments: {},
      }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof McpError &&
        error.code === ErrorCode.InvalidParams &&
        error.message.includes("Unknown tool"),
    );

    // Server remains healthy after errors.
    const followUp = await client.callTool({
      name: "search_products",
      arguments: { category: "cleanser", limit: 1 },
    });
    expect(followUp.isError).not.toBe(true);
  });
});
