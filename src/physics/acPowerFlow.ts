import { evaluateBuilderNetwork } from './builderEngine';
import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';
import type { SystemId } from './types';

const GEN_IDS = new Set<SystemId>([
  'solar-pv', 'csp', 'wind', 'wind-farm', 'hydro', 'geothermal', 'tidal', 'wave',
  'biomass', 'steam-plant', 'gas-turbine', 'ic-engine', 'chp-orc', 'nuclear', 'fusion', 'fuel-cell',
]);

export interface AcBusResult {
  nodeId: string;
  label: string;
  busType: 'slack' | 'pv' | 'pq';
  pNetMW: number;
  qNetMVAr: number;
  voltagePu: number;
  angleDeg: number;
  powerFactor: number;
  status: 'nominal' | 'warning' | 'violation';
}

export interface AcLineResult {
  edgeId: string;
  fromLabel: string;
  toLabel: string;
  pFlowMW: number;
  qFlowMVAr: number;
  apparentMVA: number;
  ratingMVA: number;
  loadingPct: number;
  i2rLossMW: number;
  status: 'nominal' | 'heavy' | 'overload';
}

export interface NMinusOneCase {
  outageEdgeId: string;
  outageLabel: string;
  maxLineLoadingPct: number;
  minVoltagePu: number;
  islandedBuses: number;
  severity: 'secure' | 'marginal' | 'critical';
  note: string;
}

export interface AcPowerFlowResult {
  buses: AcBusResult[];
  lines: AcLineResult[];
  totalLossesMW: number;
  minVoltagePu: number;
  maxVoltagePu: number;
  maxLoadingPct: number;
  contingencies: NMinusOneCase[];
  nMinusOneSecure: boolean;
}

function solveCorePowerFlow(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
): Omit<AcPowerFlowResult, 'contingencies' | 'nMinusOneSecure'> {
  const net = evaluateBuilderNetwork(nodes, edges);

  // Select slack bus (prefer transmission-grid, else highest power block)
  const slackNode =
    nodes.find((n) => n.systemId === 'transmission-grid') ??
    [...nodes].sort((a, b) => (net.nodeResults[b.id]?.effectivePowerMW ?? 0) - (net.nodeResults[a.id]?.effectivePowerMW ?? 0))[0];

  const degree = new Map<string, number>();
  for (const n of nodes) degree.set(n.id, 0);
  for (const e of edges) {
    degree.set(e.fromNodeId, (degree.get(e.fromNodeId) ?? 0) + 1);
    degree.set(e.toNodeId, (degree.get(e.toNodeId) ?? 0) + 1);
  }

  // Approximate decoupled AC voltage & phase angle per bus from topology depth + reactive flow
  const buses: AcBusResult[] = nodes.map((n) => {
    const nr = net.nodeResults[n.id];
    const pMag = nr?.faultMode === 'tripped' ? 0 : nr?.effectivePowerMW ?? 0;
    const isSlack = n.id === slackNode?.id;
    const isGen = GEN_IDS.has(n.systemId);
    const busType: AcBusResult['busType'] = isSlack ? 'slack' : isGen ? 'pv' : 'pq';
    const pNetMW = isGen ? pMag : -pMag;
    const pfTarget = isGen ? 0.96 : 0.91;
    const tanPhi = Math.sqrt(Math.max(0, 1 / (pfTarget * pfTarget) - 1));
    const qNetMVAr = isGen ? pMag * tanPhi * 0.45 : -pMag * tanPhi;

    const depth = nr?.topoDepth ?? 0;
    const conn = degree.get(n.id) ?? 0;
    // Voltage sag grows with radial depth and reactive load; isolated nodes show depressed support
    const rawV = isSlack
      ? 1.0
      : busType === 'pv'
        ? 1.015 - Math.min(0.035, depth * 0.008)
        : 0.995 - Math.min(0.095, depth * 0.018 + (Math.abs(qNetMVAr) / 140) * 0.03 + (conn === 0 ? 0.06 : 0));
    const voltagePu = Math.max(0.84, Math.min(1.08, rawV));

    // DC-coupled angle estimate (slack = 0 deg, PV leading, PQ lagging)
    const angleDeg = isSlack
      ? 0
      : isGen
        ? Math.min(28, 2.2 + (pMag / Math.max(20, pMag + 40)) * 12)
        : -Math.min(34, 1.8 + depth * 2.4 + (pMag / Math.max(20, pMag + 35)) * 14);

    const status: AcBusResult['status'] =
      voltagePu < 0.92 || voltagePu > 1.06
        ? 'violation'
        : voltagePu < 0.95 || voltagePu > 1.04
          ? 'warning'
          : 'nominal';

    return {
      nodeId: n.id,
      label: n.label,
      busType,
      pNetMW,
      qNetMVAr,
      voltagePu,
      angleDeg,
      powerFactor: pfTarget,
      status,
    };
  });

  const busMap = new Map(buses.map((b) => [b.nodeId, b]));
  let totalLossesMW = 0;

  const lines: AcLineResult[] = edges.map((e) => {
    const er = net.edgeResults[e.id];
    const fromB = busMap.get(e.fromNodeId);
    const toB = busMap.get(e.toNodeId);
    const pFlowMW = Math.max(0, er?.transferMagnitude ?? 0);
    const dV = fromB && toB ? fromB.voltagePu - toB.voltagePu : 0.01;
    const qFlowMVAr = Math.max(-pFlowMW * 0.6, Math.min(pFlowMW * 0.6, dV * 120 + pFlowMW * 0.22));
    const apparentMVA = Math.sqrt(pFlowMW * pFlowMW + qFlowMVAr * qFlowMVAr);
    const ratingMVA = Math.max(
      1,
      er && er.utilizationPct > 1 ? (apparentMVA * 100) / Math.max(15, er.utilizationPct) : Math.max(5, apparentMVA * 1.45),
    );
    const loadingPct = Math.min(185, (apparentMVA / ratingMVA) * 100);
    const rPu = 0.018; // typical medium/high voltage R/X equivalent
    const i2rLossMW = pFlowMW > 0 ? Math.min(pFlowMW * 0.09, rPu * (apparentMVA * apparentMVA) / Math.max(10, ratingMVA)) : 0;
    totalLossesMW += i2rLossMW;

    const status: AcLineResult['status'] =
      loadingPct >= 100 ? 'overload' : loadingPct >= 80 ? 'heavy' : 'nominal';

    return {
      edgeId: e.id,
      fromLabel: fromB?.label ?? e.fromNodeId,
      toLabel: toB?.label ?? e.toNodeId,
      pFlowMW,
      qFlowMVAr,
      apparentMVA,
      ratingMVA,
      loadingPct,
      i2rLossMW,
      status,
    };
  });

  const minVoltagePu = buses.length ? Math.min(...buses.map((b) => b.voltagePu)) : 1;
  const maxVoltagePu = buses.length ? Math.max(...buses.map((b) => b.voltagePu)) : 1;
  const maxLoadingPct = lines.length ? Math.max(...lines.map((l) => l.loadingPct)) : 0;

  return { buses, lines, totalLossesMW, minVoltagePu, maxVoltagePu, maxLoadingPct };
}

/**
 * Evaluate steady-state AC bus voltage/angle/MVAr profile plus automated N-1 single-line
 * outage contingency ranking across the Builder topology.
 */
export function runAcPowerFlowAndContingency(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
): AcPowerFlowResult {
  const base = solveCorePowerFlow(nodes, edges);

  const contingencies: NMinusOneCase[] = edges.slice(0, 18).map((outEdge) => {
    const remaining = edges.filter((e) => e.id !== outEdge.id);
    const sub = solveCorePowerFlow(nodes, remaining);
    const src = nodes.find((n) => n.id === outEdge.fromNodeId)?.label ?? outEdge.fromNodeId;
    const dst = nodes.find((n) => n.id === outEdge.toNodeId)?.label ?? outEdge.toNodeId;

    // Count buses disconnected after removing outEdge
    const connCount = new Map<string, number>();
    for (const n of nodes) connCount.set(n.id, 0);
    for (const e of remaining) {
      connCount.set(e.fromNodeId, (connCount.get(e.fromNodeId) ?? 0) + 1);
      connCount.set(e.toNodeId, (connCount.get(e.toNodeId) ?? 0) + 1);
    }
    const islandedBuses = Array.from(connCount.values()).filter((c) => c === 0).length;

    const severity: NMinusOneCase['severity'] =
      sub.maxLoadingPct >= 100 || sub.minVoltagePu < 0.90 || islandedBuses > 0
        ? 'critical'
        : sub.maxLoadingPct >= 82 || sub.minVoltagePu < 0.94
          ? 'marginal'
          : 'secure';

    const note =
      islandedBuses > 0
        ? `Islands ${islandedBuses} bus(es) on trip`
        : sub.maxLoadingPct >= 100
          ? `Overloads remaining line to ${sub.maxLoadingPct.toFixed(0)}%`
          : sub.minVoltagePu < 0.94
            ? `Voltage drops to ${sub.minVoltagePu.toFixed(3)} pu`
            : 'Redistributes within thermal & voltage limits';

    return {
      outageEdgeId: outEdge.id,
      outageLabel: `${src} → ${dst}`,
      maxLineLoadingPct: sub.maxLoadingPct,
      minVoltagePu: sub.minVoltagePu,
      islandedBuses,
      severity,
      note,
    };
  }).sort((a, b) => {
    const rank = { critical: 2, marginal: 1, secure: 0 };
    if (rank[b.severity] !== rank[a.severity]) return rank[b.severity] - rank[a.severity];
    return b.maxLineLoadingPct - a.maxLineLoadingPct;
  });

  return {
    ...base,
    contingencies,
    nMinusOneSecure: contingencies.every((c) => c.severity !== 'critical'),
  };
}
