import { BuilderNetworkResult, getNodePorts, PORT_TYPE_META } from './builderEngine';
import { SYSTEM_MODULES } from './catalogue';
import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';
import type { NetworkEconomicsResult } from './technoEconomics';

const NODE_W = 232;
const PORT_ROW_START = 84;
const PORT_ROW_H = 24;

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a crisp standalone publication-ready SVG schematic of the current Builder network.
 */
export function generateBuilderSchematicSvg(
  title: string,
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  network: BuilderNetworkResult,
  economics: NetworkEconomicsResult,
): string {
  const padX = 56;
  const headerH = 84;
  const footerH = 44;

  let minX = 0;
  let minY = 0;
  let maxX = 960;
  let maxY = 480;

  if (nodes.length > 0) {
    minX = Math.min(...nodes.map((n) => n.x));
    minY = Math.min(...nodes.map((n) => n.y));
    maxX = Math.max(...nodes.map((n) => n.x + NODE_W));
    maxY = Math.max(
      ...nodes.map((n) => n.y + PORT_ROW_START + getNodePorts(n.systemId).length * PORT_ROW_H + 22),
    );
  }

  const width = Math.max(860, maxX - minX + padX * 2);
  const height = Math.max(460, maxY - minY + headerH + footerH + 64);
  const ox = padX - minX;
  const oy = headerH + 32 - minY;

  const edgeSvg = edges
    .map((e) => {
      const src = nodes.find((n) => n.id === e.fromNodeId);
      const dst = nodes.find((n) => n.id === e.toNodeId);
      if (!src || !dst) return '';
      const srcPorts = getNodePorts(src.systemId);
      const dstPorts = getNodePorts(dst.systemId);
      const si = Math.max(0, srcPorts.findIndex((p) => p.id === e.fromPortId));
      const di = Math.max(0, dstPorts.findIndex((p) => p.id === e.toPortId));

      const x1 = src.x + NODE_W + ox;
      const y1 = src.y + PORT_ROW_START + si * PORT_ROW_H + 12 + oy;
      const x2 = dst.x + ox;
      const y2 = dst.y + PORT_ROW_START + di * PORT_ROW_H + 12 + oy;
      const dx = Math.max(64, Math.abs(x2 - x1) * 0.48);
      const meta = PORT_TYPE_META[e.portType];
      const er = network.edgeResults[e.id];
      const stroke = er?.health === 'overload' ? '#dc2626' : er?.health === 'idle' ? '#94a3b8' : meta.color;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const lbl = `${meta.label} ${er ? er.transferMagnitude.toFixed(1) : ''}`;

      return `
      <g>
        <path d="M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="2.4" ${er?.health === 'idle' ? 'stroke-dasharray="6 5"' : ''} />
        <circle cx="${x1}" cy="${y1}" r="3.5" fill="${stroke}" />
        <circle cx="${x2}" cy="${y2}" r="4.2" fill="${stroke}" />
        <rect x="${mx - 44}" y="${my - 10}" width="88" height="20" rx="4" fill="#ffffff" stroke="#cbd5e1" />
        <text x="${mx}" y="${my + 3.5}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" font-weight="600" fill="${stroke}">${escapeXml(lbl)}</text>
      </g>`;
    })
    .join('\n');

  const nodeSvg = nodes
    .map((n) => {
      const mod = SYSTEM_MODULES[n.systemId];
      const ports = getNodePorts(n.systemId);
      const nr = network.nodeResults[n.id];
      const x = n.x + ox;
      const y = n.y + oy;
      const h = PORT_ROW_START + ports.length * PORT_ROW_H + 14;
      const border = nr?.faultMode === 'tripped' ? '#dc2626' : nr?.faultMode === 'derated' ? '#d97706' : '#cbd5e1';
      const headBg = nr?.faultMode === 'tripped' ? '#fef2f2' : nr?.faultMode === 'derated' ? '#fffbeb' : '#f8fafc';

      const portRows = ports
        .map((p, idx) => {
          const py = y + PORT_ROW_START + idx * PORT_ROW_H + 14;
          const color = PORT_TYPE_META[p.type].color;
          const dir = p.direction === 'in' ? 'IN' : p.direction === 'out' ? 'OUT' : 'BI';
          return `
          <g>
            <circle cx="${x + 12}" cy="${py - 3}" r="3.5" fill="${color}" />
            <text x="${x + 22}" y="${py}" font-family="system-ui, sans-serif" font-size="10" fill="#334155">${escapeXml(p.label)}</text>
            <text x="${x + NODE_W - 10}" y="${py}" text-anchor="end" font-family="ui-monospace, monospace" font-size="8.5" fill="#94a3b8">${dir}</text>
          </g>`;
        })
        .join('');

      return `
      <g>
        <rect x="${x}" y="${y}" width="${NODE_W}" height="${h}" rx="8" fill="#ffffff" stroke="${border}" stroke-width="1.5" />
        <rect x="${x}" y="${y}" width="${NODE_W}" height="46" rx="8" fill="${headBg}" />
        <line x1="${x}" y1="${y + 46}" x2="${x + NODE_W}" y2="${y + 46}" stroke="#e2e8f0" />
        <text x="${x + 12}" y="${y + 20}" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#0f172a">${escapeXml(n.label)}</text>
        <text x="${x + 12}" y="${y + 35}" font-family="system-ui, sans-serif" font-size="9.5" fill="#64748b">${escapeXml(mod.shortName)} · Stage ${(nr?.topoDepth ?? 0) + 1}</text>
        <rect x="${x}" y="${y + 46}" width="${NODE_W}" height="28" fill="#f1f5f9" />
        <text x="${x + 12}" y="${y + 64}" font-family="system-ui, sans-serif" font-size="10" fill="#475569">${escapeXml(nr?.primaryLabel ?? 'Output')}</text>
        <text x="${x + NODE_W - 12}" y="${y + 64}" text-anchor="end" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700" fill="#1d4ed8">${escapeXml(nr?.primaryValue ?? '—')}</text>
        ${portRows}
      </g>`;
    })
    .join('\n');

  const legendItems = (Object.keys(PORT_TYPE_META) as Array<keyof typeof PORT_TYPE_META>)
    .map((pt, i) => {
      const lx = padX + i * 108;
      return `
      <g transform="translate(${lx}, ${height - 22})">
        <circle cx="5" cy="-3.5" r="4" fill="${PORT_TYPE_META[pt].color}" />
        <text x="14" y="0" font-family="system-ui, sans-serif" font-size="10" fill="#475569">${escapeXml(PORT_TYPE_META[pt].label)}</text>
      </g>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="1" cy="1" r="0.8" fill="#cbd5e1" />
    </pattern>
  </defs>
  <rect width="${width}" height="${height}" fill="#f1f5f9" />
  <rect y="${headerH}" width="${width}" height="${height - headerH - footerH}" fill="url(#grid)" />

  <!-- Header -->
  <rect width="${width}" height="${headerH}" fill="#ffffff" />
  <line x1="0" y1="${headerH}" x2="${width}" y2="${headerH}" stroke="#cbd5e1" />
  <text x="${padX}" y="30" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#1d4ed8" letter-spacing="0.08em">URJA LAB · NETWORK SCHEMATIC</text>
  <text x="${padX}" y="56" font-family="system-ui, sans-serif" font-size="20" font-weight="700" fill="#0f172a">${escapeXml(title)}</text>
  <text x="${width - padX}" y="38" text-anchor="end" font-family="ui-monospace, monospace" font-size="11" fill="#334155">Blocks: ${network.totalBlocks}  ·  Links: ${network.totalEdges}  ·  Avg η: ${network.efficiencyPct.toFixed(1)}%</text>
  <text x="${width - padX}" y="56" text-anchor="end" font-family="ui-monospace, monospace" font-size="11" fill="#0f766e">LCOE: $${economics.lcoeWithCarbonUSDPerMWh.toFixed(1)}/MWh  ·  CO₂: ${network.carbonIntensityGPerKwh} g/kWh  ·  CapEx: $${economics.totalCapexMUSD.toFixed(1)}M</text>

  <!-- Topology -->
  ${edgeSvg}
  ${nodeSvg}

  <!-- Footer Legend -->
  <rect y="${height - footerH}" width="${width}" height="${footerH}" fill="#ffffff" />
  <line x1="0" y1="${height - footerH}" x2="${width}" y2="${height - footerH}" stroke="#cbd5e1" />
  ${legendItems}
  <text x="${width - padX}" y="${height - 18}" text-anchor="end" font-family="ui-monospace, monospace" font-size="9.5" fill="#94a3b8">Generated ${new Date().toISOString().slice(0, 10)}</text>
</svg>`;
}
