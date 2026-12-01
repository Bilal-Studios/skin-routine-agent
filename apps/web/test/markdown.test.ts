import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../src/lib/markdown.tsx";
import { revealMarkdownWords } from "../src/lib/playback.ts";

describe("Markdown", () => {
  it("terminates on a table header without a divider (half-revealed table)", () => {
    const html = renderToStaticMarkup(
      createElement(Markdown, { source: "Intro\n| Step | Product |" }),
    );
    expect(html).toContain("Step");
  });

  it("renders every reveal step of a reply that contains a table", () => {
    const reply =
      "Here is your routine.\n\n| Step | Product | Price |\n|---|---|---|\n| Cleanser | Bar | €5 |\n\nPatch-test first.";
    for (let k = 0; k <= 20; k++) {
      const partial = revealMarkdownWords(reply, k / 20);
      expect(() =>
        renderToStaticMarkup(createElement(Markdown, { source: partial })),
      ).not.toThrow();
    }
  });
});
