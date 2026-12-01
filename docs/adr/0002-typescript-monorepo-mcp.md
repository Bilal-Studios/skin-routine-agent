# ADR-0002: TypeScript monorepo with an MCP server as the integration surface

Date: 2026-12-01 · Status: accepted

## Context

The routine engine has to reach several channels: Claude, ChatGPT apps, and a web chat. A
separate integration per channel would duplicate logic and drift apart.

## Decision

- Expose the engine through one **MCP server**, over stdio for local clients and Streamable
  HTTP for hosted ones. ChatGPT apps and Claude both speak MCP.
- Use **TypeScript everywhere** in a pnpm workspace: `core`, `mcp-server`, `web`, `evals`.
- zod schemas in `core` are the single source of truth for tool inputs and outputs. JSON
  Schemas for the tool definitions are generated from them.

## Consequences

- Adding a channel means adding a client, not re-implementing the engine.
- One language and one schema source keep the contracts consistent across packages.
- Tied to MCP SDK release cycles. Versions are pinned and upgrades go through a PR.
