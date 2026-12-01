# Connecting to the MCP server

The `skin-routine-agent` MCP server exposes four read-only tools — `profile_skin`,
`search_products`, `build_routine`, and `check_routine` — over **stdio** (local clients) and
**Streamable HTTP** (hosted/remote clients).

## Prerequisites (local stdio or HTTP)

- Node.js 24 or newer (the server runs TypeScript sources directly with no build step)
- Dependencies installed once from the repository root:

```bash
pnpm install
```

Replace `/path/to/skin-routine-agent` in the commands below with your local clone path.

## Claude Code

Add the server over stdio:

```bash
claude mcp add skin-routine -- node /path/to/skin-routine-agent/packages/mcp-server/src/stdio.ts
```

Verify that Claude Code sees the server:

```bash
claude mcp list
```

## Claude Desktop

Add an entry under `mcpServers` in your Claude Desktop config file (`claude_desktop_config.json`),
then restart Claude Desktop:

```json
{
  "mcpServers": {
    "skin-routine": {
      "command": "node",
      "args": ["/path/to/skin-routine-agent/packages/mcp-server/src/stdio.ts"]
    }
  }
}
```

## ChatGPT (Developer Mode / Apps) — verified in M4

> **Status: verified in M4.** The Streamable HTTP endpoint is implemented and tested locally in
> M2, and will be deployed at the hosted URL below in milestone M4. End-to-end ChatGPT connector
> verification happens once M4 is live.

Once M4 is deployed, connect ChatGPT in Developer Mode (Settings → Connectors / Apps → Create
connector) using the public stateless Streamable HTTP URL:

- **MCP Server URL:** `https://demo.bilalstudio.com/skin-routine-agent/mcp`
- **Authentication:** None (all four tools are read-only and pure)

To run the Streamable HTTP server locally before M4 (defaults to port `3333`, configurable with
`PORT`):

```bash
node packages/mcp-server/src/http.ts
# Listening at http://localhost:3333/mcp
```

## MCP Inspector

List the four tools and their JSON Schemas over stdio (tested with
`@modelcontextprotocol/inspector@2.17.0`; `--strict` checks schema portability):

```bash
npx -y @modelcontextprotocol/inspector@2.17.0 --cli \
  node packages/mcp-server/src/stdio.ts \
  --method tools/list --strict
```

Call `build_routine` directly from the CLI:

```bash
npx -y @modelcontextprotocol/inspector@2.17.0 --cli \
  node packages/mcp-server/src/stdio.ts \
  --method tools/call \
  --tool-name build_routine \
  --tool-arg 'profile={"skinType":"oily","sensitive":false,"newToActives":false,"pregnant":false,"concerns":["acne"],"avoid":["fragrance"],"budgetEur":60}'
```

To inspect the local Streamable HTTP server instead:

```bash
npx -y @modelcontextprotocol/inspector@2.17.0 --cli \
  http://localhost:3333/mcp \
  --method tools/list
```

Sample CLI outputs captured from this repo are committed under `packages/mcp-server/inspector/`.
