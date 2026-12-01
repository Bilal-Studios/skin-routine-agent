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

export const DEFAULT_HTTP_HOST = "127.0.0.1";
export const DEFAULT_HTTP_PORT = 3333;
export const MCP_ENDPOINT_PATH = "/mcp";

export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = [
  "https://chatgpt.com",
  "https://claude.ai",
  "https://demo.bilalstudio.com",
];

const LOCALHOST_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
};

const FORBIDDEN_ORIGIN_BODY = JSON.stringify({
  jsonrpc: "2.0",
  error: {
    code: -32000,
    message: "Forbidden: Origin header is not allowed.",
  },
  id: null,
});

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

export interface McpWebRequestOptions extends CreateServerOptions {
  /** Allowed browser Origin values (in addition to localhost and requests with no Origin). */
  allowedOrigins?: readonly string[];
}

export interface HttpHandlerOptions extends McpWebRequestOptions {
  /** Path where MCP requests are served. Defaults to "/mcp". */
  path?: string;
}

function parseStrictOrigin(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (
      parsed.origin === "null" ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.search !== "" ||
      parsed.hash !== "" ||
      (parsed.pathname !== "/" && parsed.pathname !== "")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveHttpHost(envValue: string | undefined = process.env.HOST): string {
  const trimmed = envValue?.trim();
  return trimmed ? trimmed : DEFAULT_HTTP_HOST;
}

export function resolveAllowedOrigins(
  envValue: string | undefined = process.env.MCP_ALLOWED_ORIGINS,
): readonly string[] {
  if (envValue === undefined || envValue.trim() === "") {
    return DEFAULT_ALLOWED_ORIGINS;
  }
  const origins: string[] = [];
  for (const entry of envValue.split(",")) {
    const parsed = parseStrictOrigin(entry);
    if (parsed) {
      origins.push(parsed.origin);
    }
  }
  return origins;
}

export function isAllowedOrigin(
  origin: string | null | undefined,
  allowedOrigins: readonly string[] = resolveAllowedOrigins(),
): boolean {
  if (origin === undefined || origin === null) {
    return true;
  }
  const parsed = parseStrictOrigin(origin);
  if (!parsed) {
    return false;
  }
  if (LOCALHOST_HOSTNAMES.has(parsed.hostname)) {
    return true;
  }
  const normalizedAllowlist = new Set(
    allowedOrigins
      .map((entry) => parseStrictOrigin(entry)?.origin)
      .filter((entry): entry is string => entry !== undefined),
  );
  return normalizedAllowlist.has(parsed.origin);
}

function buildCorsHeaders(origin: string | null | undefined): Record<string, string> {
  const headers: Record<string, string> = { ...CORS_HEADERS };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function applyCorsHeaders(res: ServerResponse, origin: string | undefined): void {
  for (const [key, value] of Object.entries(buildCorsHeaders(origin))) {
    res.setHeader(key, value);
  }
}

function withCorsHeaders(response: Response, corsHeaders: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) {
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
 * Validates the `Origin` header (allowing missing Origin, localhost, and `MCP_ALLOWED_ORIGINS`).
 * In Next.js App Router (M4 on Vercel), mount with one-argument wrappers in the Node.js runtime:
 * `export const POST = (request: Request) => handleMcpWebRequest(request);`
 */
export async function handleMcpWebRequest(
  request: Request,
  options: McpWebRequestOptions = {},
): Promise<Response> {
  const origin = request.headers.get("origin");
  const allowedOrigins = options.allowedOrigins ?? resolveAllowedOrigins();
  if (!isAllowedOrigin(origin, allowedOrigins)) {
    return new Response(FORBIDDEN_ORIGIN_BODY, {
      status: 403,
      headers: {
        "Content-Type": "application/json",
        Vary: "Origin",
      },
    });
  }

  const corsHeaders = buildCorsHeaders(origin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return new Response(METHOD_NOT_ALLOWED_BODY, {
      status: 405,
      headers: {
        ...corsHeaders,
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
    return withCorsHeaders(response, corsHeaders);
  } catch (error) {
    console.error("Error handling MCP web request:", error);
    return new Response(INTERNAL_ERROR_BODY, {
      status: 500,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  } finally {
    await Promise.allSettled([transport.close(), server.close()]);
  }
}

/**
 * Creates a Node.js HTTP request handler serving the MCP endpoint in stateless mode
 * at `options.path` (default "/mcp") with Origin validation for read-only MCP clients.
 */
export function createMcpHttpHandler(
  options: HttpHandlerOptions = {},
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const endpointPath = options.path ?? MCP_ENDPOINT_PATH;

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const rawOrigin = req.headers.origin;
    const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;

    const pathname = getPathname(req.url);
    if (pathname !== endpointPath) {
      res.writeHead(404, { "Content-Type": "application/json", Vary: "Origin" });
      res.end(JSON.stringify({ error: `Not found. MCP endpoint is at ${endpointPath}.` }));
      return;
    }

    const allowedOrigins = options.allowedOrigins ?? resolveAllowedOrigins();
    if (!isAllowedOrigin(origin, allowedOrigins)) {
      res.writeHead(403, {
        "Content-Type": "application/json",
        Vary: "Origin",
      });
      res.end(FORBIDDEN_ORIGIN_BODY);
      return;
    }

    applyCorsHeaders(res, origin);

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
  const host = resolveHttpHost();
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid PORT: ${String(process.env.PORT)}`);
    process.exitCode = 1;
  } else {
    const server = createHttpServer();
    server.listen(port, host, () => {
      const address = server.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      const boundHost = typeof address === "object" && address ? address.address : host;
      const displayHost = boundHost.includes(":") ? `[${boundHost}]` : boundHost;
      console.log(
        `skin-routine-agent MCP server listening on http://${displayHost}:${actualPort}${MCP_ENDPOINT_PATH}`,
      );
    });
  }
}
