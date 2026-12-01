import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type Catalogue, parseCatalogue } from "@skin-routine-agent/core";

/** Repo root: the nearest ancestor of the working directory with `pnpm-workspace.yaml`. */
export function repoRoot(start: string = process.cwd()): string {
  let dir = path.resolve(/*turbopackIgnore: true*/ start);
  for (;;) {
    if (existsSync(/*turbopackIgnore: true*/ path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("Could not find the repository root.");
    dir = parent;
  }
}

let catalogue: Catalogue | undefined;

/** The committed catalogue snapshot, read once at build time. */
export function readCatalogue(): Catalogue {
  catalogue ??= parseCatalogue(
    JSON.parse(
      readFileSync(/*turbopackIgnore: true*/ path.join(repoRoot(), "data/catalogue.json"), "utf8"),
    ),
  );
  return catalogue;
}
