import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Product } from "@skin-routine-agent/core";
import { executeTool, TOOL_DEFINITIONS } from "./tools.ts";

export const SERVER_NAME = "skin-routine-agent";
export const SERVER_VERSION = "0.0.0";

export const SERVER_INSTRUCTIONS =
  "Build safe, explainable skincare routines using deterministic safety rules R1-R8. " +
  "Start with profile_skin and ask follow-up questions only for fields in missing[]. " +
  "When calling profile_skin again to fill missing[], pass the original text and all previous answers plus the new ones, " +
  "and ask about every remaining missing field before calling build_routine. " +
  "Prefer rebuilding with build_routine over editing by hand; any routine or product swap shown to the user must have passed " +
  "check_routine first, with catalogue IDs only. Never invent product IDs, and never present " +
  "a routine when build_routine returns status 'unavailable'.";

export interface CreateServerOptions {
  /** Optional product catalogue override (defaults to the committed snapshot in @skin-routine-agent/core). */
  catalogue?: readonly Product[];
}

/**
 * Creates a configured MCP Server instance exposing the four skincare routine tools.
 * Shared by the stdio entry point, the Streamable HTTP server, and tests.
 */
export function createServer(options: CreateServerOptions = {}): Server {
  const server = new Server(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      capabilities: {
        tools: {},
      },
      instructions: SERVER_INSTRUCTIONS,
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [...TOOL_DEFINITIONS],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) =>
    executeTool(request.params.name, request.params.arguments, options.catalogue),
  );

  return server;
}
