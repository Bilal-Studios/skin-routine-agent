import type { NextConfig } from "next";

/**
 * Served at demo.bilalstudio.com/skin-routine-agent. The page is prerendered at build time;
 * only `/skin-routine-agent/mcp` is a dynamic Node.js route.
 */
const nextConfig: NextConfig = {
  basePath: "/skin-routine-agent",
  reactStrictMode: true,
  poweredByHeader: false,
  // Workspace packages ship TypeScript sources, not built JavaScript.
  transpilePackages: ["@skin-routine-agent/core", "@skin-routine-agent/mcp-server"],
  // The MCP route imports the catalogue statically; this keeps the snapshot next to the
  // function as well, for the core's default disk loader.
  outputFileTracingRoot: new URL("../..", import.meta.url).pathname,
  outputFileTracingIncludes: {
    "/mcp": ["../../data/catalogue.json"],
  },
};

export default nextConfig;
