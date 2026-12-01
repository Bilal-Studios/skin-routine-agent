import type { ReactNode } from "react";

/**
 * A small, safe Markdown renderer for recorded assistant replies: paragraphs, headings,
 * bold, inline code, unordered (`- `) and ordered (`1. `) lists, and pipe tables.
 * Everything is rendered as React text nodes, so raw HTML in the source is never parsed.
 */

function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    const id = `${key}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={id}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={id}>{part.slice(1, -1)}</code>;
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
const isUnordered = (line: string) => /^\s*[-*]\s+/.test(line);
const isOrdered = (line: string) => /^\s*\d+\.\s+/.test(line);
const isHeading = (line: string) => /^#{1,3}\s+/.test(line.trim());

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
        <div key={key} className="md-table-wrap">
          <table className={tableClass}>
            {caption ? <caption>{caption}</caption> : null}
            <thead>
              <tr>
                {head.map((h, hi) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: static markdown table columns
                  <th key={`${hi}-${h}`} scope="col">
                    {inline(h, `${key}h${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static markdown rows
                <tr key={ri}>
                  {r.map((c, ci) => {
                    const label = head[ci] ?? "";
                    return ci === 0 ? (
                      // biome-ignore lint/suspicious/noArrayIndexKey: static markdown cells
                      <th key={`${ci}-${label}`} scope="row" data-label={label}>
                        {inline(c, `${key}${ri}${ci}`)}
                      </th>
                    ) : (
                      // biome-ignore lint/suspicious/noArrayIndexKey: static markdown cells
                      <td key={`${ci}-${label}`} data-label={label}>
                        {inline(c, `${key}${ri}${ci}`)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      caption = null;
      continue;
    }
    if (isHeading(line)) {
      const text = line.trim().replace(/^#{1,3}\s+/, "");
      blocks.push(
        <p key={key} className="md-heading">
          <strong>{inline(text, key)}</strong>
        </p>,
      );
      i++;
      continue;
    }
    if (isUnordered(line)) {
      const items: string[] = [];
      while (i < lines.length && isUnordered(lines[i] ?? "")) {
        items.push((lines[i++] ?? "").replace(/^\s*[-*]\s+/, ""));
      }
      blocks.push(
        <ul key={key} className="md-list">
          {items.map((item, ii) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static markdown list items
            <li key={ii}>{inline(item, `${key}${ii}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (isOrdered(line)) {
      const items: string[] = [];
      while (i < lines.length && isOrdered(lines[i] ?? "")) {
        items.push((lines[i++] ?? "").replace(/^\s*\d+\.\s+/, ""));
      }
      blocks.push(
        <ol key={key} className="md-olist">
          {items.map((item, ii) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static markdown ordered list items
            <li key={ii}>{inline(item, `${key}${ii}`)}</li>
          ))}
        </ol>,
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
      !isUnordered(lines[i] ?? "") &&
      !isOrdered(lines[i] ?? "") &&
      !isHeading(lines[i] ?? "")
    ) {
      para.push(lines[i++] ?? "");
    }
    // A table row without a divider (e.g. a half-revealed table) falls through every branch
    // above; consume it as plain text so the loop always advances.
    if (para.length === 0) para.push(lines[i++] ?? "");
    blocks.push(<p key={key}>{inline(para.join(" "), key)}</p>);
  }
  return <>{blocks}</>;
}
