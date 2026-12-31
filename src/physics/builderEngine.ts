import { SYSTEM_MODULES } from './catalogue';
import { BuilderEdgeRecord, BuilderNodeRecord, SavedBuilderTopology } from './storage';
import { PortDef, PortType, SimulationOutput, SystemId } from './types';

export const PORT_TYPE_META: Record<
  PortType,
  { label: string; color: string; bgClass: string; textClass: string; borderClass: string }
> = {
  electrical: {
    label: 'Electrical',
    color: '#1d4ed8',
    bgClass: 'bg-blue-50',
    textClass: 'text-blue-800',
    borderClass: 'border-blue-300',
  },
  fuel: {
    label: 'Fuel / H₂',
    color: '#0d9488',
    bgClass: 'bg-teal-50',
    textClass: 'text-teal-800',
    borderClass: 'border-teal-300',
  },
  heat: {
    label: 'Heat',
    color: '#ea580c',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-800',
    borderClass: 'border-orange-300',
  },
  fluid: {
    label: 'Fluid',
    color: '#0284c7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-800',
    borderClass: 'border-sky-300',
  },
  shaft: {
    label: 'Shaft',
    color: '#64748b',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300',
  },
  control: {
    label: 'Control',
    color: '#7c3aed',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-800',
    borderClass: 'border-violet-300',
  },
};

export function defaultParamsForSystem(systemId: SystemId): Record<string, number> {
  const mod = SYSTEM_MODULES[systemId];
  const out: Record<string, number> = {};
  for (const p of mod.parameters) out[p.id] = p.defaultValue;
  return out;
}

export function getNodePorts(systemId: SystemId): PortDef[] {
  return SYSTEM_MODULES[systemId].ports ?? [];
}

/**
 * Determine whether two ports may connect legally under typed-port rules.
 */
export function canConnectPorts(
  fromNodeId: string,
  fromPort: PortDef,
  toNodeId: string,
  toPort: PortDef,
): { ok: boolean; reason?: string } {
  if (fromNodeId === toNodeId) return { ok: false, reason: 'Cannot connect a block to itself' };
  if (fromPort.type !== toPort.type) {
    return {
      ok: false,
      reason: `Type mismatch: ${PORT_TYPE_META[fromPort.type].label} cannot connect to ${PORT_TYPE_META[toPort.type].label}`,
    };
  }
  const fromCanSend = fromPort.direction === 'out' || fromPort.direction === 'bidirectional';
  const toCanRecv = toPort.direction === 'in' || toPort.direction === 'bidirectional';
  if (!fromCanSend || !toCanRecv) {
    return { ok: false, reason: 'Direction mismatch: connect Out / Bi port into In / Bi port' };
  }
  return { ok: true };
}

export interface EvaluatedBuilderNode {
  node: BuilderNodeRecord;
  output: SimulationOutput;
  primaryPowerMW: number;
  primaryLabel: string;
  primaryValue: string;
  sankeyIn: number;
  sankeyOut: number;
  sankeyLoss: number;
}

export interface EvaluatedBuilderEdge {
  edge: BuilderEdgeRecord;
  transferMagnitude: number;
  unitLabel: string;
  utilizationPct: number;
}

export interface BuilderNetworkResult {
  nodeResults: Record<string, EvaluatedBuilderNode>;
  edgeResults: Record<string, EvaluatedBuilderEdge>;
  totalElectricalInMW: number;
  totalLossMW: number;
  totalBlocks: number;
  totalEdges: number;
  efficiencyPct: number;
  unconnectedPorts: number;
  warnings: string[];
}

function isLossNode(label: string): boolean {
  return /loss|waste|reject|friction|drag|curtail|dump|stack|exhaust|condenser|leak|parasitic/i.test(label);
}

function estimateNodeMW(output: SimulationOutput): { mw: number; rawLabel: string; rawVal: string } {
  const first = output.headline[0];
  if (!first) return { mw: 0, rawLabel: 'Output', rawVal: '0' };
  const unit = (first.unit || '').toLowerCase();
  let mw = first.value;
  if (unit.includes('kw') && !unit.includes('kwh/')) mw = first.value / 1000;
  else if (unit === 'w' || unit === 'w_e') mw = first.value / 1e6;
  else if (unit.includes('gw')) mw = first.value * 1000;
  else if (unit.includes('mw')) mw = first.value;
  else {
    const usefulNode = output.sankey.nodes.find((n) => n.column === 2 && !isLossNode(n.label));
    mw = usefulNode?.value ?? Math.abs(first.value);
  }
  return {
    mw: Number.isFinite(mw) ? Math.max(0, mw) : 0,
    rawLabel: first.label,
    rawVal: `${first.value.toFixed(first.precision ?? 1)} ${first.unit === '—' ? '' : first.unit}`.trim(),
  };
}

/**
 * Evaluate every placed block using its genuine physics module, compute
 * directed flow magnitudes across typed edges, and report network balance.
 */
export function evaluateBuilderNetwork(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
): BuilderNetworkResult {
  const nodeResults: Record<string, EvaluatedBuilderNode> = {};
  const edgeResults: Record<string, EvaluatedBuilderEdge> = {};
  const warnings: string[] = [];

  for (const node of nodes) {
    const mod = SYSTEM_MODULES[node.systemId];
    const st = mod.createInitialState(node.params);
    const out = mod.step(st, node.params, 0.05, []).output;
    const est = estimateNodeMW(out);
    const sIn = out.sankey.nodes
      .filter((n) => n.column === 0)
      .reduce((a, b) => a + Math.max(0, b.value), 0);
    const sOut = out.sankey.nodes
      .filter((n) => n.column === 2 && !isLossNode(n.label))
      .reduce((a, b) => a + Math.max(0, b.value), 0);
    const sLoss = out.sankey.nodes
      .filter((n) => n.column === 2 && isLossNode(n.label))
      .reduce((a, b) => a + Math.max(0, b.value), 0);

    nodeResults[node.id] = {
      node,
      output: out,
      primaryPowerMW: est.mw,
      primaryLabel: est.rawLabel,
      primaryValue: est.rawVal,
      sankeyIn: sIn,
      sankeyOut: sOut,
      sankeyLoss: sLoss,
    };
  }

  let totalElectricalInMW = 0;
  let totalUsefulMW = 0;
  let totalLossMW = 0;

  for (const node of nodes) {
    const nr = nodeResults[node.id];
    const hasIncoming = edges.some((e) => e.toNodeId === node.id);
    if (!hasIncoming) totalElectricalInMW += nr.sankeyIn > 0 ? nr.sankeyIn : nr.primaryPowerMW;
    totalUsefulMW += nr.sankeyOut > 0 ? nr.sankeyOut : nr.primaryPowerMW;
    totalLossMW += nr.sankeyLoss;
  }

  // Evaluate flow magnitude across each typed edge
  for (const edge of edges) {
    const src = nodeResults[edge.fromNodeId];
    const dst = nodeResults[edge.toNodeId];
    if (!src || !dst) continue;

    const srcMod = SYSTEM_MODULES[src.node.systemId];
    const srcPort = srcMod.ports?.find((p) => p.id === edge.fromPortId);
    const outCount = Math.max(1, edges.filter((e) => e.fromNodeId === edge.fromNodeId && e.fromPortId === edge.fromPortId).length);
    const rawMag = (src.sankeyOut > 0 ? src.sankeyOut : src.primaryPowerMW) / outCount;
    const dstCap = Math.max(0.01, dst.sankeyIn > 0 ? dst.sankeyIn : dst.primaryPowerMW || rawMag);
    const utilizationPct = Math.min(200, Math.round((rawMag / dstCap) * 100));

    edgeResults[edge.id] = {
      edge,
      transferMagnitude: rawMag,
      unitLabel: srcPort?.unit ?? (edge.portType === 'fuel' ? 'kg/h' : 'MW'),
      utilizationPct,
    };

    if (utilizationPct > 135 && dst.node.systemId !== 'transmission-grid' && dst.node.systemId !== 'microgrid') {
      warnings.push(
        `${src.node.label} → ${dst.node.label}: supply exceeds nominal sink scale (${utilizationPct}%). Consider tuning block size.`,
      );
    }
  }

  let connectedPortCount = 0;
  let totalPortCount = 0;
  const connectedSet = new Set<string>();
  for (const e of edges) {
    connectedSet.add(`${e.fromNodeId}:${e.fromPortId}`);
    connectedSet.add(`${e.toNodeId}:${e.toPortId}`);
  }
  for (const n of nodes) {
    const pts = getNodePorts(n.systemId);
    totalPortCount += pts.length;
    for (const pt of pts) {
      if (connectedSet.has(`${n.id}:${pt.id}`)) connectedPortCount++;
    }
  }

  const effDenom = Math.max(0.001, totalUsefulMW + totalLossMW);
  const efficiencyPct = Math.max(0, Math.min(99.9, (totalUsefulMW / effDenom) * 100));

  return {
    nodeResults,
    edgeResults,
    totalElectricalInMW,
    totalLossMW,
    totalBlocks: nodes.length,
    totalEdges: edges.length,
    efficiencyPct,
    unconnectedPorts: Math.max(0, totalPortCount - connectedPortCount),
    warnings: warnings.slice(0, 4),
  };
}

/**
 * Curated starter blueprints showcasing coupled multi-system physics through typed ports.
 */
export const STARTER_BLUEPRINTS: SavedBuilderTopology[] = [
  {
    id: 'bp-green-h2',
    name: 'Green H₂ Microgrid',
    description: 'Wind + Solar PV feed an electrolyser and battery buffer into a PEM fuel cell and campus microgrid.',
    updatedAt: 'Preset',
    nodes: [
      { id: 'n-wind', systemId: 'wind', label: 'Offshore Wind', x: 60, y: 65, params: defaultParamsForSystem('wind') },
      { id: 'n-pv', systemId: 'solar-pv', label: 'Solar PV Array', x: 60, y: 315, params: defaultParamsForSystem('solar-pv') },
      { id: 'n-el', systemId: 'electrolyser', label: 'PEM Electrolyser', x: 390, y: 65, params: defaultParamsForSystem('electrolyser') },
      { id: 'n-bess', systemId: 'battery', label: 'Li-Ion Buffer', x: 390, y: 315, params: defaultParamsForSystem('battery') },
      { id: 'n-fc', systemId: 'fuel-cell', label: 'PEM Fuel Cell', x: 720, y: 95, params: defaultParamsForSystem('fuel-cell') },
      { id: 'n-mg', systemId: 'microgrid', label: 'Campus Microgrid', x: 720, y: 335, params: defaultParamsForSystem('microgrid') },
    ],
    edges: [
      { id: 'e1', fromNodeId: 'n-wind', fromPortId: 'grid-out', toNodeId: 'n-el', toPortId: 'dc-in', portType: 'electrical' },
      { id: 'e2', fromNodeId: 'n-pv', fromPortId: 'dc-bus', toNodeId: 'n-bess', toPortId: 'dc-term', portType: 'electrical' },
      { id: 'e3', fromNodeId: 'n-el', fromPortId: 'h2-out', toNodeId: 'n-fc', toPortId: 'h2-in', portType: 'fuel' },
      { id: 'e4', fromNodeId: 'n-bess', fromPortId: 'dc-term', toNodeId: 'n-mg', toPortId: 'pcc-tie', portType: 'electrical' },
      { id: 'e5', fromNodeId: 'n-fc', fromPortId: 'dc-out', toNodeId: 'n-mg', toPortId: 'pv-bus', portType: 'electrical' },
    ],
  },
  {
    id: 'bp-heat-hub',
    name: 'Hybrid Heat & Power Hub',
    description: 'Nuclear steam and an industrial heat pump supply molten-salt thermal storage and district heating.',
    updatedAt: 'Preset',
    nodes: [
      { id: 'n-nuc', systemId: 'nuclear', label: 'Nuclear PWR', x: 70, y: 90, params: defaultParamsForSystem('nuclear') },
      { id: 'n-hp', systemId: 'heat-pump', label: 'Industrial Heat Pump', x: 70, y: 335, params: defaultParamsForSystem('heat-pump') },
      { id: 'n-ts', systemId: 'thermal-storage', label: 'Molten Salt Store', x: 400, y: 110, params: defaultParamsForSystem('thermal-storage') },
      { id: 'n-dh', systemId: 'district-heating', label: 'District Heating', x: 720, y: 215, params: defaultParamsForSystem('district-heating') },
    ],
    edges: [
      { id: 'h1', fromNodeId: 'n-nuc', fromPortId: 'grid', toNodeId: 'n-hp', toPortId: 'elec-in', portType: 'electrical' },
      { id: 'h2', fromNodeId: 'n-nuc', fromPortId: 'primary', toNodeId: 'n-ts', toPortId: 'heat-in', portType: 'heat' },
      { id: 'h3', fromNodeId: 'n-ts', fromPortId: 'heat-out', toNodeId: 'n-dh', toPortId: 'plant', portType: 'heat' },
      { id: 'h4', fromNodeId: 'n-hp', fromPortId: 'hydronic-out', toNodeId: 'n-dh', toPortId: 'plant', portType: 'heat' },
    ],
  },
  {
    id: 'bp-grid-reserve',
    name: 'Clean Grid Reserve',
    description: 'Wind farm feeds pumped hydro storage and a flywheel stabilizing a 230 kV transmission line.',
    updatedAt: 'Preset',
    nodes: [
      { id: 'g-wf', systemId: 'wind-farm', label: 'Wind Farm Array', x: 60, y: 185, params: defaultParamsForSystem('wind-farm') },
      { id: 'g-ph', systemId: 'pumped-hydro', label: 'Pumped Hydro', x: 390, y: 75, params: defaultParamsForSystem('pumped-hydro') },
      { id: 'g-fw', systemId: 'flywheel', label: 'Flywheel Bank', x: 390, y: 315, params: defaultParamsForSystem('flywheel') },
      { id: 'g-tg', systemId: 'transmission-grid', label: '230 kV Grid Line', x: 720, y: 195, params: defaultParamsForSystem('transmission-grid') },
    ],
    edges: [
      { id: 'r1', fromNodeId: 'g-wf', fromPortId: 'farm-ac', toNodeId: 'g-ph', toPortId: 'grid-bi', portType: 'electrical' },
      { id: 'r2', fromNodeId: 'g-wf', fromPortId: 'farm-ac', toNodeId: 'g-fw', toPortId: 'elec', portType: 'electrical' },
      { id: 'r3', fromNodeId: 'g-ph', fromPortId: 'grid-bi', toNodeId: 'g-tg', toPortId: 'gen-bus', portType: 'electrical' },
      { id: 'r4', fromNodeId: 'g-fw', fromPortId: 'elec', toNodeId: 'g-tg', toPortId: 'gen-bus', portType: 'electrical' },
    ],
  },
];
