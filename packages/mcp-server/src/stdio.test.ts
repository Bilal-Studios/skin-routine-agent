import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ProfileSkinOutput } from "@skin-routine-agent/core";
import { describe, expect, it } from "vitest";

const STDIO_ENTRY = fileURLToPath(new URL("./stdio.ts", import.meta.url));

describe("MCP stdio entrypoint", () => {
  it("runs under plain node and serves tools over stdio", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [STDIO_ENTRY],
    });
    const client = new Client({ name: "stdio-test-client", version: "0.0.0" });

    try {
      await client.connect(transport);

      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toEqual([
        "profile_skin",
        "search_products",
        "build_routine",
        "check_routine",
      ]);

      const res = await client.callTool({
        name: "profile_skin",
        arguments: { text: "Dry sensitive skin, budget €40, not pregnant, no allergies." },
      });
      expect(res.isError).not.toBe(true);
      const parsed = ProfileSkinOutput.parse(res.structuredContent);
      expect(parsed.profile.skinType).toBe("dry");
      expect(parsed.profile.sensitive).toBe(true);
      expect(parsed.profile.budgetEur).toBe(40);
      expect(parsed.missing).toEqual([]);
    } finally {
      await Promise.allSettled([client.close(), transport.close()]);
    }
  });
});
