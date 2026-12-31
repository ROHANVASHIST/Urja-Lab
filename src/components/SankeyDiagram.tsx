import { SankeyData } from '../physics/types';

interface SankeyDiagramProps {
  data: SankeyData;
  title?: string;
}

export function SankeyDiagram({ data, title = 'Energy Flow Balance' }: SankeyDiagramProps) {
  const width = 340;
  const height = 190;
  const padX = 12;
  const padY = 22;
  const nodeW = 12;
  const usableH = height - padY * 2;
  const cols = [padX, width / 2 - nodeW / 2, width - padX - nodeW];

  // Group nodes by column
  const byCol: Record<number, typeof data.nodes> = { 0: [], 1: [], 2: [] };
  for (const n of data.nodes) {
    byCol[n.column].push(n);
  }

  // Compute column totals for consistent vertical scale
  const maxTotal = Math.max(
    1e-3,
    ...([0, 1, 2].map((c) => byCol[c].reduce((s, n) => s + Math.max(0.001, n.value), 0))),
  );

  // Position nodes vertically in each column
  const gap = 8;
  const nodeRects = new Map<string, { x: number; y: number; h: number; node: (typeof data.nodes)[0] }>();
  for (const colIdx of [0, 1, 2]) {
    const list = byCol[colIdx];
    if (list.length === 0) continue;
    const totalVal = list.reduce((s, n) => s + Math.max(0.001, n.value), 0);
    const totalGaps = Math.max(0, (list.length - 1) * gap);
    const availH = Math.max(20, usableH - totalGaps);
    const scale = (totalVal / maxTotal) * availH / totalVal;
    let curY = padY + (availH - totalVal * scale) / 2;

    for (const node of list) {
      const h = Math.max(8, Math.max(0.001, node.value) * scale);
      nodeRects.set(node.id, { x: cols[colIdx], y: curY, h, node });
      curY += h + gap;
    }
  }

  // Track cumulative source/target offsets for clean ribbon stacking
  const outOffset = new Map<string, number>();
  const inOffset = new Map<string, number>();

  const paths = data.links
    .filter((l) => l.value > 0.0005 && nodeRects.has(l.source) && nodeRects.has(l.target))
    .map((link, idx) => {
      const sRect = nodeRects.get(link.source)!;
      const tRect = nodeRects.get(link.target)!;

      const sSum = Math.max(
        0.001,
        data.links.filter((l) => l.source === link.source).reduce((acc, l) => acc + l.value, 0),
      );
      const tSum = Math.max(
        0.001,
        data.links.filter((l) => l.target === link.target).reduce((acc, l) => acc + l.value, 0),
      );

      const hS = (link.value / sSum) * sRect.h;
      const hT = (link.value / tSum) * tRect.h;

      const y0 = sRect.y + (outOffset.get(link.source) ?? 0);
      const y1 = tRect.y + (inOffset.get(link.target) ?? 0);

      outOffset.set(link.source, (outOffset.get(link.source) ?? 0) + hS);
      inOffset.set(link.target, (inOffset.get(link.target) ?? 0) + hT);

      const x0 = sRect.x + nodeW;
      const x1 = tRect.x;
      const mx = (x0 + x1) / 2;

      const d = [
        `M ${x0} ${y0}`,
        `C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`,
        `L ${x1} ${y1 + hT}`,
        `C ${mx} ${y1 + hT}, ${mx} ${y0 + hS}, ${x0} ${y0 + hS}`,
        'Z',
      ].join(' ');

      return (
        <path key={idx} d={d} fill={link.color} fillOpacity={0.34}>
          <title>
            {sRect.node.label} → {tRect.node.label}: {link.value.toFixed(2)} {data.unit}
          </title>
        </path>
      );
    });

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-800">{title}</h4>
        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          Residual {data.balanceResidualPct.toFixed(3)}%
        </span>
      </div>
      <div className="rounded-md border border-slate-200 bg-white p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label={`Energy flow diagram in ${data.unit} with ${data.balanceResidualPct.toFixed(3)}% balance residual`}
        >
          {paths}
          {Array.from(nodeRects.values()).map(({ x, y, h, node }) => {
            const alignRight = node.column === 2;
            const alignMid = node.column === 1;
            const tx = alignRight ? x - 6 : alignMid ? x + nodeW / 2 : x + nodeW + 6;
            const anchor = alignRight ? 'end' : alignMid ? 'middle' : 'start';
            const labelY = alignMid ? y - 5 : y + h / 2 - 2;
            const valY = alignMid ? y + h + 11 : y + h / 2 + 10;
            return (
              <g key={node.id}>
                <rect x={x} y={y} width={nodeW} height={h} rx={2} fill={node.color} />
                <text
                  x={tx}
                  y={Math.max(11, labelY)}
                  textAnchor={anchor}
                  className="fill-slate-700 text-[9.5px] font-medium"
                >
                  {node.label}
                </text>
                <text
                  x={tx}
                  y={Math.min(height - 4, valY)}
                  textAnchor={anchor}
                  className="fill-slate-500 font-mono text-[9px] tabular-nums"
                >
                  {node.value.toFixed(node.value >= 100 ? 0 : 2)} {node.unit}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
