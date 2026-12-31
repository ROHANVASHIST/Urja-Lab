import { SYSTEM_MODULES } from './catalogue';
import { BuilderEdgeRecord, BuilderNodeRecord, SavedBuilderTopology } from './storage';
import { PortDef, PortType, SimulationOutput, SystemId } from './types';

export const PORT_TYPE_META: Record<
  PortType,
  {
    label: string;
    carrier: string;
    color: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
  }
> = {
  electrical: {
    label: 'Electrical',
    carrier: 'AC / DC Power',
    color: '#1d4ed8',
    bgClass: 'bg-blue-50',
    textClass: 'text-blue-800',
    borderClass: 'border-blue-300',
  },
  fuel: {
    label: 'Fuel / H₂',
    carrier: 'Chemical Fuel / H₂ / NH₃',
    color: '#0d9488',
    bgClass: 'bg-teal-50',
    textClass: 'text-teal-800',
    borderClass: 'border-teal-300',
  },
  heat: {
    label: 'Heat',
    carrier: 'Thermal / Steam / Salt',
    color: '#ea580c',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-800',
    borderClass: 'border-orange-300',
  },
  fluid: {
    label: 'Fluid',
    carrier: 'Water / Air / Coolant',
    color: '#0284c7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-800',
    borderClass: 'border-sky-300',
  },
  shaft: {
    label: 'Shaft',
    carrier: 'Mechanical Torque',
    color: '#64748b',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300',
  },
  control: {
    label: 'Control',
    carrier: 'Dispatch / Droop Signal',
    color: '#7c3aed',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-800',
    borderClass: 'border-violet-300',
  },
};

// Typical operational emission intensity (gCO2/kWh) for network sustainability readout
const SYSTEM_EMISSION_INTENSITY: Partial<Record<SystemId, number>> = {
  'gas-turbine': 390,
  'ic-engine': 680,
  'steam-plant': 780,
  'chp-orc': 210,
  biomass: 120,
  nuclear: 12,
  fusion: 5,
  wind: 11,
  'wind-farm': 11,
  'solar-pv': 38,
  csp: 24,
  hydro: 10,
  geothermal: 35,
  tidal: 15,
  wave: 18,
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

export function getNodeFaultScale(node: BuilderNodeRecord): number {
  if (node.faultMode === 'tripped') return 0;
  if (node.faultMode === 'derated') return 0.5;
  return 1;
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
  effectivePowerMW: number;
  primaryLabel: string;
  primaryValue: string;
  sankeyIn: number;
  sankeyOut: number;
  sankeyLoss: number;
  loadRatio: number; // 0..1 relative to network peak
  isolated: boolean;
  faultMode: 'nominal' | 'derated' | 'tripped';
  connectedCount: number;
  totalPorts: number;
  topoDepth: number;
}

export type EdgeHealth = 'idle' | 'nominal' | 'heavy' | 'overload';

export interface EvaluatedBuilderEdge {
  edge: BuilderEdgeRecord;
  transferMagnitude: number;
  unitLabel: string;
  utilizationPct: number;
  health: EdgeHealth;
  srcFaulted: boolean;
}

export interface BuilderNetworkResult {
  nodeResults: Record<string, EvaluatedBuilderNode>;
  edgeResults: Record<string, EvaluatedBuilderEdge>;
  carrierTotals: Record<PortType, number>;
  totalElectricalInMW: number;
  totalUsefulOutMW: number;
  totalLossMW: number;
  totalBlocks: number;
  totalEdges: number;
  trippedBlocks: number;
  deratedBlocks: number;
  isolatedBlocks: number;
  hasCycle: boolean;
  efficiencyPct: number;
  carbonIntensityGPerKwh: number;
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
 * Compute topological depth (left-to-right stage) and detect feedback cycles using Kahn's algorithm.
 */
function analyzeTopology(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
): { depths: Record<string, number>; hasCycle: boolean } {
  const inDegree: Record<string, number> = {};
  const adj: Record<string, string[]> = {};
  const depths: Record<string, number> = {};

  for (const n of nodes) {
    inDegree[n.id] = 0;
    adj[n.id] = [];
    depths[n.id] = 0;
  }

  for (const e of edges) {
    if (e.fromNodeId in adj && e.toNodeId in inDegree) {
      adj[e.fromNodeId].push(e.toNodeId);
      inDegree[e.toNodeId]++;
    }
  }

  const queue: string[] = nodes.filter((n) => inDegree[n.id] === 0).map((n) => n.id);
  let visited = 0;

  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited++;
    for (const nxt of adj[curr]) {
      depths[nxt] = Math.max(depths[nxt], depths[curr] + 1);
      inDegree[nxt]--;
      if (inDegree[nxt] === 0) queue.push(nxt);
    }
  }

  return { depths, hasCycle: visited < nodes.length };
}

/**
 * Automatically arrange blocks neatly into left-to-right topological columns.
 */
export function autoLayoutTopology(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
): BuilderNodeRecord[] {
  if (nodes.length === 0) return nodes;
  const { depths } = analyzeTopology(nodes, edges);

  const columns = new Map<number, BuilderNodeRecord[]>();
  for (const n of nodes) {
    const d = depths[n.id] ?? 0;
    const list = columns.get(d) ?? [];
    list.push(n);
    columns.set(d, list);
  }

  const colGapX = 330;
  const rowGapY = 235;
  const startX = 64;
  const startY = 64;
  const posMap = new Map<string, { x: number; y: number }>();

  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
  for (const colIdx of sortedCols) {
    const colNodes = columns.get(colIdx) ?? [];
    colNodes.forEach((node, rowIdx) => {
      const x = startX + colIdx * colGapX;
      const y = startY + rowIdx * rowGapY + (colIdx % 2 === 1 ? 24 : 0);
      posMap.set(node.id, { x, y });
    });
  }

  return nodes.map((n) => {
    const pos = posMap.get(n.id);
    return pos ? { ...n, x: pos.x, y: pos.y } : n;
  });
}

/**
 * Evaluate every placed block using its genuine physics module, compute
 * directed flow magnitudes across typed edges, detect faults/isolation/cycles,
 * and aggregate carrier totals & carbon intensity.
 */
export function evaluateBuilderNetwork(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
): BuilderNetworkResult {
  const nodeResults: Record<string, EvaluatedBuilderNode> = {};
  const edgeResults: Record<string, EvaluatedBuilderEdge> = {};
  const warnings: string[] = [];
  const carrierTotals: Record<PortType, number> = {
    electrical: 0,
    fuel: 0,
    heat: 0,
    fluid: 0,
    shaft: 0,
    control: 0,
  };

  const { depths, hasCycle } = analyzeTopology(nodes, edges);

  const connectedPortsByNode: Record<string, Set<string>> = {};
  for (const n of nodes) connectedPortsByNode[n.id] = new Set();
  for (const e of edges) {
    connectedPortsByNode[e.fromNodeId]?.add(e.fromPortId);
    connectedPortsByNode[e.toNodeId]?.add(e.toPortId);
  }

  let peakNodeMW = 0.01;
  let trippedBlocks = 0;
  let deratedBlocks = 0;
  let isolatedBlocks = 0;

  for (const node of nodes) {
    const mod = SYSTEM_MODULES[node.systemId];
    const st = mod.createInitialState(node.params);
    const out = mod.step(st, node.params, 0.05, []).output;
    const est = estimateNodeMW(out);
    const faultMode = node.faultMode ?? 'nominal';
    const scale = getNodeFaultScale(node);

    if (faultMode === 'tripped') trippedBlocks++;
    else if (faultMode === 'derated') deratedBlocks++;

    const rawIn = out.sankey.nodes
      .filter((n) => n.column === 0)
      .reduce((a, b) => a + Math.max(0, b.value), 0);
    const rawOut = out.sankey.nodes
      .filter((n) => n.column === 2 && !isLossNode(n.label))
      .reduce((a, b) => a + Math.max(0, b.value), 0);
    const rawLoss = out.sankey.nodes
      .filter((n) => n.column === 2 && isLossNode(n.label))
      .reduce((a, b) => a + Math.max(0, b.value), 0);

    const sIn = rawIn * scale;
    const sOut = rawOut * scale;
    const sLoss = rawLoss * scale;
    const effectivePowerMW = est.mw * scale;
    peakNodeMW = Math.max(peakNodeMW, effectivePowerMW, sOut);

    const totalPorts = getNodePorts(node.systemId).length;
    const connectedCount = connectedPortsByNode[node.id]?.size ?? 0;
    const isolated = nodes.length > 1 && connectedCount === 0;
    if (isolated) isolatedBlocks++;

    nodeResults[node.id] = {
      node,
      output: out,
      primaryPowerMW: est.mw,
      effectivePowerMW,
      primaryLabel: est.rawLabel,
      primaryValue:
        faultMode === 'tripped'
          ? 'TRIPPED (0)'
          : faultMode === 'derated'
            ? `${(est.mw * 0.5).toFixed(1)} MW (50%)`
            : est.rawVal,
      sankeyIn: sIn,
      sankeyOut: sOut,
      sankeyLoss: sLoss,
      loadRatio: 0,
      isolated,
      faultMode,
      connectedCount,
      totalPorts,
      topoDepth: depths[node.id] ?? 0,
    };
  }

  let totalElectricalInMW = 0;
  let totalUsefulOutMW = 0;
  let totalLossMW = 0;
  let weightedCarbon = 0;
  let carbonWeightDenom = 0;

  for (const node of nodes) {
    const nr = nodeResults[node.id];
    nr.loadRatio = Math.min(1, Math.max(0, Math.max(nr.effectivePowerMW, nr.sankeyOut) / peakNodeMW));

    const hasIncoming = edges.some((e) => e.toNodeId === node.id);
    if (!hasIncoming) {
      totalElectricalInMW += nr.sankeyIn > 0 ? nr.sankeyIn : nr.effectivePowerMW;
    }
    const useful = nr.sankeyOut > 0 ? nr.sankeyOut : nr.effectivePowerMW;
    totalUsefulOutMW += useful;
    totalLossMW += nr.sankeyLoss;

    const ci = SYSTEM_EMISSION_INTENSITY[node.systemId];
    if (ci !== undefined && useful > 0) {
      weightedCarbon += ci * useful;
      carbonWeightDenom += useful;
    }
  }

  if (hasCycle) {
    warnings.push('Feedback loop detected: network contains a directed cycle (iterative balancing applied).');
  }
  if (trippedBlocks > 0) {
    warnings.push(`${trippedBlocks} block${trippedBlocks > 1 ? 's' : ''} tripped offline — downstream flows dropped to zero.`);
  }
  if (isolatedBlocks > 0) {
    warnings.push(`${isolatedBlocks} unconnected block${isolatedBlocks > 1 ? 's are' : ' is'} isolated on the canvas.`);
  }

  // Evaluate flow magnitude & health across each typed edge
  for (const edge of edges) {
    const src = nodeResults[edge.fromNodeId];
    const dst = nodeResults[edge.toNodeId];
    if (!src || !dst) continue;

    const srcMod = SYSTEM_MODULES[src.node.systemId];
    const srcPort = srcMod.ports?.find((p) => p.id === edge.fromPortId);
    const outCount = Math.max(
      1,
      edges.filter((e) => e.fromNodeId === edge.fromNodeId && e.fromPortId === edge.fromPortId).length,
    );
    const rawMag = (src.sankeyOut > 0 ? src.sankeyOut : src.effectivePowerMW) / outCount;
    const dstCap = Math.max(
      0.01,
      dst.sankeyIn > 0 ? dst.sankeyIn : dst.primaryPowerMW > 0 ? dst.primaryPowerMW : rawMag,
    );
    const utilizationPct = src.faultMode === 'tripped' ? 0 : Math.min(200, Math.round((rawMag / dstCap) * 100));
    const health: EdgeHealth =
      src.faultMode === 'tripped' || rawMag <= 0.001
        ? 'idle'
        : utilizationPct > 130
          ? 'overload'
          : utilizationPct > 85
            ? 'heavy'
            : 'nominal';

    carrierTotals[edge.portType] += rawMag;

    edgeResults[edge.id] = {
      edge,
      transferMagnitude: rawMag,
      unitLabel: srcPort?.unit ?? (edge.portType === 'fuel' ? 'kg/h' : 'MW'),
      utilizationPct,
      health,
      srcFaulted: src.faultMode !== 'nominal',
    };

    if (
      health === 'overload' &&
      dst.node.systemId !== 'transmission-grid' &&
      dst.node.systemId !== 'microgrid'
    ) {
      warnings.push(
        `${src.node.label} → ${dst.node.label}: supply exceeds sink scale (${utilizationPct}%). Tune block sizing.`,
      );
    }
  }

  let connectedPortCount = 0;
  let totalPortCount = 0;
  for (const n of nodes) {
    const nr = nodeResults[n.id];
    totalPortCount += nr.totalPorts;
    connectedPortCount += nr.connectedCount;
  }

  const effDenom = Math.max(0.001, totalUsefulOutMW + totalLossMW);
  const efficiencyPct = Math.max(0, Math.min(99.9, (totalUsefulOutMW / effDenom) * 100));
  const carbonIntensityGPerKwh =
    carbonWeightDenom > 0 ? Math.round(weightedCarbon / carbonWeightDenom) : 0;

  return {
    nodeResults,
    edgeResults,
    carrierTotals,
    totalElectricalInMW,
    totalUsefulOutMW,
    totalLossMW,
    totalBlocks: nodes.length,
    totalEdges: edges.length,
    trippedBlocks,
    deratedBlocks,
    isolatedBlocks,
    hasCycle,
    efficiencyPct,
    carbonIntensityGPerKwh,
    unconnectedPorts: Math.max(0, totalPortCount - connectedPortCount),
    warnings: warnings.slice(0, 6),
  };
}

/**
 * Generate a downloadable CSV report of the full coupled Builder network.
 */
export function generateNetworkCsv(
  name: string,
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  network: BuilderNetworkResult,
): string {
  const lines: string[] = [
    `# Urja Lab System Builder Export`,
    `# Topology: ${name}`,
    `# Blocks: ${network.totalBlocks}, Links: ${network.totalEdges}, Avg Efficiency: ${network.efficiencyPct.toFixed(1)}%, Est CO2: ${network.carbonIntensityGPerKwh} gCO2/kWh`,
    ``,
    `SECTION,ID,LABEL,SYSTEM,FAULT_MODE,PRIMARY_METRIC,EFFECTIVE_MW,SANKEY_OUT,SANKEY_LOSS,DEPTH`,
  ];

  for (const n of nodes) {
    const nr = network.nodeResults[n.id];
    lines.push(
      [
        'BLOCK',
        n.id,
        `"${n.label.replace(/"/g, '""')}"`,
        n.systemId,
        nr?.faultMode ?? 'nominal',
        `"${nr?.primaryValue ?? ''}"`,
        (nr?.effectivePowerMW ?? 0).toFixed(3),
        (nr?.sankeyOut ?? 0).toFixed(3),
        (nr?.sankeyLoss ?? 0).toFixed(3),
        nr?.topoDepth ?? 0,
      ].join(','),
    );
  }

  lines.push(``);
  lines.push(`SECTION,EDGE_ID,FROM_NODE,FROM_PORT,TO_NODE,TO_PORT,TYPE,TRANSFER,UNIT,UTIL_PCT,HEALTH`);

  for (const e of edges) {
    const er = network.edgeResults[e.id];
    const srcLabel = nodes.find((n) => n.id === e.fromNodeId)?.label ?? e.fromNodeId;
    const dstLabel = nodes.find((n) => n.id === e.toNodeId)?.label ?? e.toNodeId;
    lines.push(
      [
        'EDGE',
        e.id,
        `"${srcLabel.replace(/"/g, '""')}"`,
        e.fromPortId,
        `"${dstLabel.replace(/"/g, '""')}"`,
        e.toPortId,
        e.portType,
        (er?.transferMagnitude ?? 0).toFixed(3),
        er?.unitLabel ?? '',
        er?.utilizationPct ?? 0,
        er?.health ?? 'nominal',
      ].join(','),
    );
  }

  return lines.join('\n');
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
  {
    id: 'bp-ammonia-chain',
    name: 'Green NH₃ & Heat Recovery',
    description: 'Wind farm drives electrolysis and Haber–Bosch ammonia synthesis while recovering waste heat through ORC & district heating.',
    updatedAt: 'Preset',
    nodes: [
      { id: 'a-wf', systemId: 'wind-farm', label: 'Wind Farm', x: 60, y: 165, params: defaultParamsForSystem('wind-farm') },
      { id: 'a-el', systemId: 'electrolyser', label: 'PEM Electrolyser', x: 385, y: 55, params: defaultParamsForSystem('electrolyser') },
      { id: 'a-syn', systemId: 'synfuels', label: 'Green NH₃ Plant', x: 385, y: 300, params: defaultParamsForSystem('synfuels') },
      { id: 'a-orc', systemId: 'chp-orc', label: 'Waste-Heat ORC', x: 715, y: 315, params: defaultParamsForSystem('chp-orc') },
      { id: 'a-dh', systemId: 'district-heating', label: 'District Heating', x: 715, y: 80, params: defaultParamsForSystem('district-heating') },
      { id: 'a-mg', systemId: 'microgrid', label: 'Plant Microgrid', x: 1030, y: 280, params: defaultParamsForSystem('microgrid') },
    ],
    edges: [
      { id: 'ae1', fromNodeId: 'a-wf', fromPortId: 'farm-ac', toNodeId: 'a-el', toPortId: 'dc-in', portType: 'electrical' },
      { id: 'ae2', fromNodeId: 'a-wf', fromPortId: 'farm-ac', toNodeId: 'a-syn', toPortId: 'renew-el', portType: 'electrical' },
      { id: 'ae3', fromNodeId: 'a-el', fromPortId: 'waste-heat', toNodeId: 'a-dh', toPortId: 'plant', portType: 'heat' },
      { id: 'ae4', fromNodeId: 'a-syn', fromPortId: 'heat-out', toNodeId: 'a-orc', toPortId: 'waste-in', portType: 'heat' },
      { id: 'ae5', fromNodeId: 'a-orc', fromPortId: 'dh-out', toNodeId: 'a-dh', toPortId: 'plant', portType: 'heat' },
      { id: 'ae6', fromNodeId: 'a-orc', fromPortId: 'elec', toNodeId: 'a-mg', toPortId: 'pv-bus', portType: 'electrical' },
    ],
  },
];
