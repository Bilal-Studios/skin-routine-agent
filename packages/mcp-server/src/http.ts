import { realpathSync } from "node:fs";
import {
  createServer as createNodeHttpServer,
  type IncomingMessage,
  type Server as NodeHttpServer,
  type ServerResponse,
} from "node:http";
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { type CreateServerOptions, createServer } from "./server.ts";

export const DEFAULT_HTTP_PORT = 3333;
export const MCP_ENDPOINT_PATH = "/mcp";

export const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Max-Age": "86400",
};

const METHOD_NOT_ALLOWED_BODY = JSON.stringify({
  jsonrpc: "2.0",
  error: {
    code: -32000,
    message: "Method not allowed. This stateless MCP endpoint accepts POST requests.",
  },
  id: null,
});

const INTERNAL_ERROR_BODY = JSON.stringify({
  jsonrpc: "2.0",
  error: {
    code: -32603,
    message: "Internal server error",
  },
  id: null,
});

export interface HttpHandlerOptions extends CreateServerOptions {
  /** Path where MCP requests are served. Defaults to "/mcp". */
  path?: string;
}

function applyCorsHeaders(res: ServerResponse): void {
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    res.setHeader(key, value);
  }
}

function withCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function getPathname(url: string | undefined): string {
  if (!url) return "/";
  try {
    return new URL(url, "http://localhost").pathname;
  } catch {
    return url;
  }
}

/**
 * Stateless Web Standard Request/Response handler for MCP over Streamable HTTP.
 * Designed so Next.js App Router route handlers (M4 on Vercel) can mount it directly:
 * `export const POST = handleMcpWebRequest; export const OPTIONS = handleMcpWebRequest;`
 */
export async function handleMcpWebRequest(
  request: Request,
  options: CreateServerOptions = {},
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== "POST") {
    return new Response(METHOD_NOT_ALLOWED_BODY, {
      status: 405,
      headers: {
        ...CORS_HEADERS,
        Allow: "POST, OPTIONS",
        "Content-Type": "application/json",
      },
    });
  }

  const server = createServer(options);
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    return withCorsHeaders(response);
  } catch (error) {
    console.error("Error handling MCP web request:", error);
    return new Response(INTERNAL_ERROR_BODY, {
      status: 500,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "application/json",
      },
    });
  } finally {
    await Promise.allSettled([transport.close(), server.close()]);
  }
}

/**
 * Creates a Node.js HTTP request handler serving the MCP endpoint in stateless mode
 * at `options.path` (default "/mcp") with permissive CORS for read-only MCP clients.
 */
export function createMcpHttpHandler(
  options: HttpHandlerOptions = {},
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const endpointPath = options.path ?? MCP_ENDPOINT_PATH;

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    applyCorsHeaders(res);

    const pathname = getPathname(req.url);
    if (pathname !== endpointPath) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: `Not found. MCP endpoint is at ${endpointPath}.` }));
      return;
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method !== "POST") {
      res.writeHead(405, {
        Allow: "POST, OPTIONS",
        "Content-Type": "application/json",
      });
      res.end(METHOD_NOT_ALLOWED_BODY);
      return;
    }

    const server = createServer(options);
    const transport = new StreamableHTTPServerTransport({
      enableJsonResponse: true,
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error("Error handling MCP HTTP request:", error);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(INTERNAL_ERROR_BODY);
      }
    } finally {
      await Promise.allSettled([transport.close(), server.close()]);
    }
  };
}

/**
 * Creates a plain Node.js HTTP server wired to `createMcpHttpHandler`.
 */
export function createHttpServer(options: HttpHandlerOptions = {}): NodeHttpServer {
  const handler = createMcpHttpHandler(options);
  return createNodeHttpServer((req, res) => {
    void handler(req, res);
  });
}

function isMainModule(metaUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}

if (isMainModule(import.meta.url)) {
  const port = Number(process.env.PORT ?? DEFAULT_HTTP_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid PORT: ${String(process.env.PORT)}`);
    process.exitCode = 1;
  } else {
    const server = createHttpServer();
    server.listen(port, () => {
      const address = server.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      console.log(
        `skin-routine-agent MCP server listening on http://localhost:${actualPort}${MCP_ENDPOINT_PATH}`,
      );
    });
  }
}
