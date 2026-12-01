import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { type ResultsFile, renderCostTable, renderTable, renderToolTable } from "./report.ts";

// Renders the README "Results" tables from evals/results/*.json. With --write-readme it
// replaces the block between the layer-b markers in README.md; otherwise it prints Markdown.
//
//   pnpm --filter @skin-routine-agent/evals layer-b:summary -- [--write-readme] [files...]

const RESULTS_DIR = fileURLToPath(new URL("../../results/", import.meta.url));
const README = fileURLToPath(new URL("../../../README.md", import.meta.url));
const START = "<!-- layer-b-results:start -->";
const END = "<!-- layer-b-results:end -->";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: { "write-readme": { type: "boolean", default: false } },
  allowPositionals: true,
});

const paths =
  positionals.length > 0
    ? positionals
    : readdirSync(RESULTS_DIR)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => join(RESULTS_DIR, f));
const files = paths.map((p) => JSON.parse(readFileSync(p, "utf8")) as ResultsFile);

const markdown = [
  renderTable(files),
  "",
  "Latency per tool call and tokens:",
  "",
  renderToolTable(files),
  "",
  renderCostTable(files),
].join("\n");

if (values["write-readme"]) {
  const readme = readFileSync(README, "utf8");
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start === -1 || end === -1) throw new Error(`README.md needs ${START} and ${END}`);
  writeFileSync(
    README,
    `${readme.slice(0, start + START.length)}\n${markdown}\n${readme.slice(end)}`,
  );
  console.error(`Updated README.md from ${files.length} results file(s).`);
} else {
  console.log(markdown);
}
