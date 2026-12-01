import type { NextConfig } from "next";

const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim();
const basePath = !rawBasePath
  ? "/skin-routine-agent"
  : rawBasePath === "/"
    ? ""
    : (rawBasePath.startsWith("/") ? rawBasePath : `/${rawBasePath}`).replace(/\/+$/, "");

/**
 * Served at demo.bilalstudio.com/<slug> (default `/skin-routine-agent`; override via
 * `NEXT_PUBLIC_BASE_PATH`). The page is prerendered at build time; only `<basePath>/mcp` is
 * a dynamic Node.js route.
 */
const nextConfig: NextConfig = {
  basePath,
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
