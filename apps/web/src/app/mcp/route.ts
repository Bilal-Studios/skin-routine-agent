import { parseCatalogue } from "@skin-routine-agent/core";
import { handleMcpWebRequest } from "@skin-routine-agent/mcp-server/http";
import catalogueJson from "../../../../../data/catalogue.json" with { type: "json" };

// Stateless Streamable HTTP MCP endpoint at /skin-routine-agent/mcp.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The catalogue is bundled with the function, so the route never reads the disk.
const catalogue = parseCatalogue(catalogueJson).products;

// One-argument wrappers: Next.js passes route context as the second argument, where
// handleMcpWebRequest expects its options.
const handle = (request: Request) => handleMcpWebRequest(request, { catalogue });

export const POST = (request: Request) => handle(request);
export const GET = (request: Request) => handle(request);
export const DELETE = (request: Request) => handle(request);
export const OPTIONS = (request: Request) => handle(request);
