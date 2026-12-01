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

## Remote Streamable HTTP (Claude Code & ChatGPT)

The hosted stateless Streamable HTTP endpoint is live:

- **MCP Server URL:** `https://demo.bilalstudio.com/skin-routine-agent/mcp`
- **Authentication:** None (all four tools are read-only and pure)
- **Hosted Claude remote connection:** verified 2026-12-01 (Claude Code, Streamable HTTP)
- **Hosted ChatGPT connection:** verified 2026-12-02 (ChatGPT custom connector, Streamable HTTP)

Add the hosted server to Claude Code over Streamable HTTP:

```bash
claude mcp add --transport http skin-routine https://demo.bilalstudio.com/skin-routine-agent/mcp
```

In Claude on the web or in Claude Desktop, open **Settings → Connectors → Add custom connector**,
name it `skin-routine`, paste the endpoint URL above, and leave authentication off. Then enable it
in a chat from the tools menu and ask for a routine, for example: "Oily skin, breakouts, not
pregnant, €40 budget. Build me a routine."

In ChatGPT on the web, open **Settings → Plugins → Add custom MCP server** (or **Settings → Apps →
create a custom app** on older accounts), paste the endpoint above, and choose **No
authentication**.

To run the Streamable HTTP server locally instead (binds to `127.0.0.1:3333` by default;
configurable with `HOST`, `PORT`, and comma-separated `MCP_ALLOWED_ORIGINS`):

```bash
node packages/mcp-server/src/http.ts
# Listening at http://127.0.0.1:3333/mcp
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
