import { describe, expect, it } from "vitest";
import { GET, OPTIONS, POST } from "../src/app/mcp/route.ts";

const HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};

describe("/mcp route", () => {
  it("answers tools/list with the four tools", async () => {
    const response = await POST(
      new Request("http://localhost/skin-routine-agent/mcp", {
        method: "POST",
        headers: HEADERS,
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: { tools: { name: string }[] } };
    expect(body.result.tools.map((t) => t.name).sort()).toEqual([
      "build_routine",
      "check_routine",
      "profile_skin",
      "search_products",
    ]);
  });

  it("keeps the explicit 405 for GET and answers preflight", async () => {
    const get = await GET(new Request("http://localhost/skin-routine-agent/mcp"));
    expect(get.status).toBe(405);
    const preflight = await OPTIONS(
      new Request("http://localhost/skin-routine-agent/mcp", {
        method: "OPTIONS",
        headers: { origin: "https://chatgpt.com" },
      }),
    );
    expect(preflight.status).toBe(204);
  });
});
