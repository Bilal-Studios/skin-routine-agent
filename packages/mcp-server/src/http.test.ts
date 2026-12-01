import { spawn } from "node:child_process";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { BuildRoutineOutput, type SkinProfile } from "@skin-routine-agent/core";
import { describe, expect, it } from "vitest";
import {
  createHttpServer,
  DEFAULT_ALLOWED_ORIGINS,
  DEFAULT_HTTP_HOST,
  handleMcpWebRequest,
  isAllowedOrigin,
  MCP_ENDPOINT_PATH,
  resolveAllowedOrigins,
  resolveHttpHost,
} from "./http.ts";

const HTTP_ENTRY = fileURLToPath(new URL("./http.ts", import.meta.url));

const TOOLS_LIST_BODY = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/list",
  params: {},
});

const MCP_POST_HEADERS = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
};

describe("MCP Streamable HTTP server", () => {
  it("resolves default host to 127.0.0.1 and honors HOST override", () => {
    expect(resolveHttpHost(undefined)).toBe(DEFAULT_HTTP_HOST);
    expect(resolveHttpHost("")).toBe("127.0.0.1");
    expect(resolveHttpHost("0.0.0.0")).toBe("0.0.0.0");
  });

  it("binds the CLI listener to 127.0.0.1 by default", async () => {
    const child = spawn(process.execPath, [HTTP_ENTRY], {
      env: { ...process.env, PORT: "0", HOST: "" },
      stdio: ["ignore", "pipe", "pipe"],
    });

    try {
      const listeningLine = await new Promise<string>((resolve, reject) => {
        let stdout = "";
        let stderr = "";
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for HTTP CLI listener. stderr: ${stderr}`));
        }, 5000);

        child.stdout.on("data", (chunk: Buffer) => {
          stdout += chunk.toString();
          if (stdout.includes("\n")) {
            clearTimeout(timer);
            resolve(stdout.trim());
          }
        });
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString();
        });
        child.once("exit", (code) => {
          clearTimeout(timer);
          reject(new Error(`HTTP CLI exited early (${String(code)}). stderr: ${stderr}`));
        });
      });

      expect(listeningLine).toMatch(
        /^skin-routine-agent MCP server listening on http:\/\/127\.0\.0\.1:\d+\/mcp$/,
      );
    } finally {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) {
          resolve();
          return;
        }
        child.once("exit", () => resolve());
      });
    }
  });

  it("validates Origin against localhost, default allowlist, and MCP_ALLOWED_ORIGINS", () => {
    expect(DEFAULT_ALLOWED_ORIGINS).toEqual([
      "https://chatgpt.com",
      "https://claude.ai",
      "https://demo.bilalstudio.com",
    ]);
    expect(resolveAllowedOrigins(undefined)).toEqual(DEFAULT_ALLOWED_ORIGINS);
    expect(resolveAllowedOrigins(" https://example.com , https://app.example.org/ ")).toEqual([
      "https://example.com",
      "https://app.example.org",
    ]);

    expect(isAllowedOrigin(undefined)).toBe(true);
    expect(isAllowedOrigin(null)).toBe(true);
    expect(isAllowedOrigin("http://localhost:3000")).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1:6274")).toBe(true);
    expect(isAllowedOrigin("http://[::1]:3000")).toBe(true);
    expect(isAllowedOrigin("https://chatgpt.com")).toBe(true);
    expect(isAllowedOrigin("https://claude.ai")).toBe(true);
    expect(isAllowedOrigin("https://demo.bilalstudio.com")).toBe(true);

    expect(isAllowedOrigin("https://evil.example")).toBe(false);
    expect(isAllowedOrigin("https://chatgpt.com.evil.example")).toBe(false);
    expect(isAllowedOrigin("http://localhost.evil.example")).toBe(false);
    expect(isAllowedOrigin("null")).toBe(false);
    expect(isAllowedOrigin("")).toBe(false);
  });

  it("serves MCP tools over Streamable HTTP on port 0, validates Origin, and runs build_routine", async () => {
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

      // 200 with no Origin header (server-to-server clients).
      const noOriginRes = await fetch(mcpUrl, {
        method: "POST",
        headers: MCP_POST_HEADERS,
        body: TOOLS_LIST_BODY,
      });
      expect(noOriginRes.status).toBe(200);
      expect(noOriginRes.headers.get("access-control-allow-origin")).toBeNull();

      // 200 for an allowed Origin from the default allowlist and localhost.
      const allowedRes = await fetch(mcpUrl, {
        method: "POST",
        headers: { ...MCP_POST_HEADERS, Origin: "https://chatgpt.com" },
        body: TOOLS_LIST_BODY,
      });
      expect(allowedRes.status).toBe(200);
      expect(allowedRes.headers.get("access-control-allow-origin")).toBe("https://chatgpt.com");
      expect(allowedRes.headers.get("vary")).toContain("Origin");

      const localhostRes = await fetch(mcpUrl, {
        method: "POST",
        headers: { ...MCP_POST_HEADERS, Origin: "http://localhost:6274" },
        body: TOOLS_LIST_BODY,
      });
      expect(localhostRes.status).toBe(200);
      expect(localhostRes.headers.get("access-control-allow-origin")).toBe("http://localhost:6274");

      // 403 on an unapproved Origin (POST and OPTIONS).
      const forbiddenPost = await fetch(mcpUrl, {
        method: "POST",
        headers: { ...MCP_POST_HEADERS, Origin: "https://unapproved.example" },
        body: TOOLS_LIST_BODY,
      });
      expect(forbiddenPost.status).toBe(403);
      expect(forbiddenPost.headers.get("access-control-allow-origin")).toBeNull();

      const forbiddenOptions = await fetch(mcpUrl, {
        method: "OPTIONS",
        headers: { Origin: "https://unapproved.example" },
      });
      expect(forbiddenOptions.status).toBe(403);
      expect(forbiddenOptions.headers.get("access-control-allow-origin")).toBeNull();

      // Verify CORS preflight for allowed Origin, 405 on GET, and 404 on unknown paths.
      const preflight = await fetch(mcpUrl, {
        method: "OPTIONS",
        headers: { Origin: "https://claude.ai" },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get("access-control-allow-origin")).toBe("https://claude.ai");
      expect(preflight.headers.get("access-control-allow-methods")).toContain("POST");

      const getRes = await fetch(mcpUrl, { method: "GET" });
      expect(getRes.status).toBe(405);

      const notFound = await fetch(new URL("/other", baseUrl));
      expect(notFound.status).toBe(404);
    } finally {
      await Promise.allSettled([client.close(), transport.close()]);
      await new Promise<void>((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("handles Web Standard Request/Response with Origin validation and MCP_ALLOWED_ORIGINS", async () => {
    const endpoint = "https://demo.bilalstudio.com/skin-routine-agent/mcp";

    const preflight = await handleMcpWebRequest(
      new Request(endpoint, {
        method: "OPTIONS",
        headers: { Origin: "https://demo.bilalstudio.com" },
      }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(
      "https://demo.bilalstudio.com",
    );

    const getRes = await handleMcpWebRequest(new Request(endpoint, { method: "GET" }));
    expect(getRes.status).toBe(405);

    // 200 with no Origin header.
    const noOriginRes = await handleMcpWebRequest(
      new Request(endpoint, {
        method: "POST",
        headers: MCP_POST_HEADERS,
        body: TOOLS_LIST_BODY,
      }),
    );
    expect(noOriginRes.status).toBe(200);
    expect(noOriginRes.headers.get("access-control-allow-origin")).toBeNull();
    const body = (await noOriginRes.json()) as {
      result?: { tools?: Array<{ name: string }> };
    };
    expect(body.result?.tools?.map((t) => t.name)).toEqual([
      "profile_skin",
      "search_products",
      "build_routine",
      "check_routine",
    ]);

    // 200 with an allowed Origin.
    const allowedRes = await handleMcpWebRequest(
      new Request(endpoint, {
        method: "POST",
        headers: { ...MCP_POST_HEADERS, Origin: "https://claude.ai" },
        body: TOOLS_LIST_BODY,
      }),
    );
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get("access-control-allow-origin")).toBe("https://claude.ai");

    // 403 on an unapproved Origin.
    const forbiddenRes = await handleMcpWebRequest(
      new Request(endpoint, {
        method: "POST",
        headers: { ...MCP_POST_HEADERS, Origin: "https://evil.example" },
        body: TOOLS_LIST_BODY,
      }),
    );
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.headers.get("access-control-allow-origin")).toBeNull();

    // Honors MCP_ALLOWED_ORIGINS environment variable.
    const previousEnv = process.env.MCP_ALLOWED_ORIGINS;
    process.env.MCP_ALLOWED_ORIGINS = "https://custom.example";
    try {
      const customAllowed = await handleMcpWebRequest(
        new Request(endpoint, {
          method: "POST",
          headers: { ...MCP_POST_HEADERS, Origin: "https://custom.example" },
          body: TOOLS_LIST_BODY,
        }),
      );
      expect(customAllowed.status).toBe(200);
      expect(customAllowed.headers.get("access-control-allow-origin")).toBe(
        "https://custom.example",
      );

      const defaultNowRejected = await handleMcpWebRequest(
        new Request(endpoint, {
          method: "POST",
          headers: { ...MCP_POST_HEADERS, Origin: "https://chatgpt.com" },
          body: TOOLS_LIST_BODY,
        }),
      );
      expect(defaultNowRejected.status).toBe(403);
    } finally {
      if (previousEnv === undefined) {
        delete process.env.MCP_ALLOWED_ORIGINS;
      } else {
        process.env.MCP_ALLOWED_ORIGINS = previousEnv;
      }
    }
  });
});
