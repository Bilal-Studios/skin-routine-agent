import { theme } from "../theme.ts";

const copy = theme.copy.architecture;

function Arrow({ d, head }: { d: string; head: string }) {
  return (
    <g className="arch-edge">
      <path d={d} />
      <path d={head} />
    </g>
  );
}

function Node({
  x,
  y,
  w,
  h,
  i,
  tx,
  base,
  sub,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  i: number;
  tx: number;
  base: number;
  sub: number;
}) {
  const node = copy.nodes[i];
  if (!node) return null;
  const core = i === copy.nodes.length - 1;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={8}
        className={core ? "arch-node arch-core" : "arch-node"}
      />
      <text x={tx} y={base} className="arch-label">
        {node.label}
      </text>
      <text
        x={tx}
        y={sub}
        className="arch-sub"
        // A subtitle wider than its box (about 6.6 px per 14 px character) is fitted to it,
        // so no text crosses the border.
        {...(node.sub.length * 6.6 > w - 2 * (tx - x)
          ? { textLength: w - 2 * (tx - x), lengthAdjust: "spacingAndGlyphs" }
          : {})}
      >
        {node.sub}
      </text>
    </g>
  );
}

/** Two fixed diagrams; CSS shows one per breakpoint, so only one is in the accessibility tree. */
export function Architecture() {
  const wide = [0, 284, 568, 852];
  const tall = [4, 84, 164, 244];
  return (
    <div className="arch">
      <svg
        className="arch-wide"
        viewBox="0 0 1080 92"
        role="img"
        aria-labelledby="arch-wide-title arch-wide-desc"
      >
        <title id="arch-wide-title">{copy.title}</title>
        <desc id="arch-wide-desc">{copy.description}</desc>
        {wide.map((x, i) => (
          <Node key={x} x={x} y={24} w={228} h={62} i={i} tx={x + 14} base={49} sub={70} />
        ))}
        {[232, 516, 800].map((x, i) => (
          <g key={x}>
            <Arrow d={`M${x} 55H${x + 47}`} head={`M${x + 42.8} 50.8l4.2 4.2-4.2 4.2`} />
            <text x={[256, 540, 824][i]} y={16} className="arch-edge-label" textAnchor="middle">
              {copy.edges[i]}
            </text>
          </g>
        ))}
      </svg>
      <svg
        className="arch-tall"
        viewBox="0 0 326 304"
        role="img"
        aria-labelledby="arch-tall-title arch-tall-desc"
      >
        <title id="arch-tall-title">{copy.title}</title>
        <desc id="arch-tall-desc">{copy.description}</desc>
        {tall.map((y, i) => (
          <Node key={y} x={16} y={y} w={294} h={54} i={i} tx={30} base={y + 21} sub={y + 41} />
        ))}
        {[60, 140, 220].map((y, i) => (
          <g key={y}>
            <Arrow d={`M163 ${y}V${y + 21}`} head={`M158.8 ${y + 16.8}l4.2 4.2 4.2-4.2`} />
            <text x={177} y={[75, 155, 235][i]} className="arch-edge-label">
              {copy.edges[i]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
