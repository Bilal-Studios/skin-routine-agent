import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { BuildRoutineOutput, type SkinProfile } from "@skin-routine-agent/core";
import { describe, expect, it } from "vitest";
import { createHttpServer, handleMcpWebRequest, MCP_ENDPOINT_PATH } from "./http.ts";

describe("MCP Streamable HTTP server", () => {
  it("serves MCP tools over Streamable HTTP on port 0 and runs build_routine", async () => {
    const httpServer = createHttpServer();

    await new Promise<void>((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(0, "127.0.0.1", () => resolve());
    });

    const address = httpServer.address() as AddressInfo | null;
    if (!address) {
      httpServer.close();
      throw new Error("HTTP server failed to bind to an address");
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const mcpUrl = new URL(MCP_ENDPOINT_PATH, baseUrl);

    const client = new Client({ name: "http-test-client", version: "0.0.0" });
    const transport = new StreamableHTTPClientTransport(mcpUrl);

    try {
      await client.connect(transport);

      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toEqual([
        "profile_skin",
        "search_products",
        "build_routine",
        "check_routine",
      ]);

      const profile: SkinProfile = {
        skinType: "combination",
        sensitive: false,
        newToActives: true,
        pregnant: false,
        concerns: ["acne"],
        avoid: ["fragrance"],
        budgetEur: 60,
      };

      const builtRes = await client.callTool({
        name: "build_routine",
        arguments: { profile },
      });
      expect(builtRes.isError).not.toBe(true);
      const built = BuildRoutineOutput.parse(builtRes.structuredContent);
      expect(built.status).toBe("ok");
      if (built.status !== "ok") throw new Error("Expected ok routine");
      expect(built.routine.am.length).toBeGreaterThan(0);
      expect(built.routine.pm.length).toBeGreaterThan(0);

      // Verify CORS preflight, 405 on GET, and 404 on unknown paths.
      const preflight = await fetch(mcpUrl, { method: "OPTIONS" });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
      expect(preflight.headers.get("access-control-allow-methods")).toContain("POST");

      const getRes = await fetch(mcpUrl, { method: "GET" });
      expect(getRes.status).toBe(405);
      expect(getRes.headers.get("access-control-allow-origin")).toBe("*");

      const notFound = await fetch(new URL("/other", baseUrl));
      expect(notFound.status).toBe(404);
    } finally {
      await Promise.allSettled([client.close(), transport.close()]);
      await new Promise<void>((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("handles Web Standard Request/Response directly for Next.js route mounting", async () => {
    const preflight = await handleMcpWebRequest(
      new Request("https://demo.bilalstudio.com/skin-routine-agent/mcp", { method: "OPTIONS" }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");

    const getRes = await handleMcpWebRequest(
      new Request("https://demo.bilalstudio.com/skin-routine-agent/mcp", { method: "GET" }),
    );
    expect(getRes.status).toBe(405);

    const listReq = new Request("https://demo.bilalstudio.com/skin-routine-agent/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {},
      }),
    });
    const listRes = await handleMcpWebRequest(listReq);
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("access-control-allow-origin")).toBe("*");
    const body = (await listRes.json()) as {
      result?: { tools?: Array<{ name: string }> };
    };
    expect(body.result?.tools?.map((t) => t.name)).toEqual([
      "profile_skin",
      "search_products",
      "build_routine",
      "check_routine",
    ]);
  });
});
