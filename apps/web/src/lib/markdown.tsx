import type { ReactNode } from "react";

/**
 * A small Markdown renderer for the recorded reply: paragraphs, bold, `- ` lists and pipe
 * tables. Everything is rendered as React text, so raw HTML in the source is never parsed.
 */

function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
    const id = `${key}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={id}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

const isRow = (line: string) => line.trim().startsWith("|");
const isDivider = (line: string) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(line.trim());

export function Markdown({ source, tableClass }: { source: string; tableClass?: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let caption: string | null = null;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const key = `b${i}`;
    if (line.trim() === "") {
      i++;
      continue;
    }
    if (isRow(line) && isDivider(lines[i + 1] ?? "")) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && isRow(lines[i] ?? "")) rows.push(cells(lines[i++] ?? ""));
      blocks.push(
        <table key={key} className={tableClass}>
          {caption ? <caption>{caption}</caption> : null}
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {inline(h, `${key}h${h}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static rows rendered once at build time
              <tr key={ri}>
                {r.map((c, ci) => {
                  const label = head[ci] ?? "";
                  return ci === 0 ? (
                    <th key={label} scope="row" data-label={label}>
                      {inline(c, `${key}${ri}${ci}`)}
                    </th>
                  ) : (
                    <td key={label} data-label={label}>
                      {inline(c, `${key}${ri}${ci}`)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      caption = null;
      continue;
    }
    if (/^\s*-\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i] ?? "")) {
        items.push((lines[i++] ?? "").replace(/^\s*-\s+/, ""));
      }
      blocks.push(
        <ul key={key}>
          {items.map((item, ii) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static list rendered once at build time
            <li key={ii}>{inline(item, `${key}${ii}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    // A bold-only line directly before a table becomes the table's caption.
    const boldOnly = /^\*\*([^*]+)\*\*$/.exec(line.trim());
    if (boldOnly && isRow(lines[i + 1] ?? "")) {
      caption = boldOnly[1] ?? null;
      i++;
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !isRow(lines[i] ?? "") &&
      !/^\s*-\s+/.test(lines[i] ?? "")
    ) {
      para.push(lines[i++] ?? "");
    }
    blocks.push(<p key={key}>{inline(para.join(" "), key)}</p>);
  }
  return <>{blocks}</>;
}
