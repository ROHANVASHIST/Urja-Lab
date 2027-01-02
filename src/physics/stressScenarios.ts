import { evaluateBuilderNetwork } from './builderEngine';
import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';
import type { SystemId } from './types';

export type StressScenarioId =
  | 'dunkelflaute'
  | 'heatwave'
  | 'line-trip'
  | 'gen-outage'
  | 'fuel-shock';

export interface StressScenarioDef {
  id: StressScenarioId;
  label: string;
  shortTag: string;
  summary: string;
  severity: 'high' | 'critical';
  accent: string;
}

export const STRESS_SCENARIOS: StressScenarioDef[] = [
  {
    id: 'dunkelflaute',
    label: 'Dunkelflaute (Wind & Solar Drought)',
    shortTag: 'Drought',
    summary: 'Collapses solar irradiance to 18% and wind output to 12% for multi-day calm overcast stress.',
    severity: 'critical',
    accent: '#0369a1',
  },
  {
    id: 'heatwave',
    label: 'Extreme Heatwave Peak',
    shortTag: 'Heatwave',
    summary: 'Pushes grid demand up +32% while derating PV and thermal cooling efficiency.',
    severity: 'high',
    accent: '#ea580c',
  },
  {
    id: 'line-trip',
    label: 'Major Corridor Trip (N-1 Cascade)',
    shortTag: 'Line Trip',
    summary: 'Disconnects the single highest-flow transmission link and flags islanded or overloaded buses.',
    severity: 'critical',
    accent: '#dc2626',
  },
  {
    id: 'gen-outage',
    label: 'Largest Generator Outage',
    shortTag: 'Gen Loss',
    summary: 'Force-trips the largest active generator block to test spinning reserve and adequacy.',
    severity: 'critical',
    accent: '#b91c1c',
  },
  {
    id: 'fuel-shock',
    label: 'Fuel Price Shock (+120%)',
    shortTag: 'Fuel +120%',
    summary: 'Simulates sudden gas, coal, and hydrogen feedstock spike to expose cost risk.',
    severity: 'high',
    accent: '#b45309',
  },
];

const SOLAR_IDS = new Set<SystemId>(['solar-pv', 'csp']);
const WIND_IDS = new Set<SystemId>(['wind', 'wind-farm']);
const GEN_IDS = new Set<SystemId>([
  'solar-pv', 'csp', 'wind', 'wind-farm', 'hydro', 'geothermal', 'tidal', 'wave',
  'biomass', 'steam-plant', 'gas-turbine', 'ic-engine', 'chp-orc', 'nuclear', 'fusion', 'fuel-cell',
]);
const DEMAND_IDS = new Set<SystemId>(['microgrid', 'building-ev', 'district-heating', 'transmission-grid']);
const FUEL_IDS = new Set<SystemId>(['gas-turbine', 'ic-engine', 'steam-plant', 'chp-orc', 'biomass', 'synfuels', 'fuel-cell']);

export interface StressCascadeResult {
  scenario: StressScenarioDef;
  stressedNodes: BuilderNodeRecord[];
  stressedEdges: BuilderEdgeRecord[];
  trippedNodeIds: string[];
  islandedNodeIds: string[];
  overloadedEdgeIds: string[];
  droppedEdgeId: string | null;
  droppedEdgeLabel: string | null;
  basePowerMW: number;
  stressedPowerMW: number;
  unservedMW: number;
  reserveMarginPct: number;
  costImpactPct: number;
  status: 'resilient' | 'degraded' | 'critical';
  findings: string[];
}

export function evaluateStressCascade(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  scenarioId: StressScenarioId,
): StressCascadeResult {
  const scenario = STRESS_SCENARIOS.find((s) => s.id === scenarioId) ?? STRESS_SCENARIOS[0];
  const baseNet = evaluateBuilderNetwork(nodes, edges);

  const stressedNodes = nodes.map((n) => ({ ...n, params: { ...n.params } }));
  let stressedEdges = edges.map((e) => ({ ...e }));
  const trippedNodeIds: string[] = [];
  let droppedEdgeId: string | null = null;
  let droppedEdgeLabel: string | null = null;
  let costImpactPct = 0;

  if (scenarioId === 'dunkelflaute') {
    for (const n of stressedNodes) {
      if (SOLAR_IDS.has(n.systemId)) {
        if ('irradiance' in n.params) n.params.irradiance = Math.max(40, n.params.irradiance * 0.18);
        if ('dni' in n.params) n.params.dni = Math.max(40, n.params.dni * 0.15);
        n.faultMode = 'derated';
        trippedNodeIds.push(n.id);
      } else if (WIND_IDS.has(n.systemId)) {
        if ('windSpeed' in n.params) n.params.windSpeed = Math.max(1.5, n.params.windSpeed * 0.35);
        n.faultMode = 'derated';
        trippedNodeIds.push(n.id);
      }
    }
    costImpactPct = 18;
  } else if (scenarioId === 'heatwave') {
    for (const n of stressedNodes) {
      if (DEMAND_IDS.has(n.systemId)) {
        for (const k of Object.keys(n.params)) {
          if (/load|demand|peak|mw/i.test(k)) n.params[k] = Number((n.params[k] * 1.32).toFixed(2));
        }
      } else if (SOLAR_IDS.has(n.systemId) || FUEL_IDS.has(n.systemId)) {
        if ('ambientTemp' in n.params) n.params.ambientTemp = Math.min(50, n.params.ambientTemp + 16);
        if ('ambient' in n.params) n.params.ambient = Math.min(50, n.params.ambient + 16);
        n.faultMode = 'derated';
        trippedNodeIds.push(n.id);
      }
    }
    costImpactPct = 24;
  } else if (scenarioId === 'line-trip') {
    const sortedEdges = [...edges].sort(
      (a, b) => (baseNet.edgeResults[b.id]?.transferMagnitude ?? 0) - (baseNet.edgeResults[a.id]?.transferMagnitude ?? 0),
    );
    const victim = sortedEdges[0];
    if (victim) {
      droppedEdgeId = victim.id;
      const src = nodes.find((n) => n.id === victim.fromNodeId)?.label ?? victim.fromNodeId;
      const dst = nodes.find((n) => n.id === victim.toNodeId)?.label ?? victim.toNodeId;
      droppedEdgeLabel = `${src} → ${dst}`;
      stressedEdges = stressedEdges.filter((e) => e.id !== victim.id);
    }
    costImpactPct = 12;
  } else if (scenarioId === 'gen-outage') {
    const largestGen = [...stressedNodes]
      .filter((n) => GEN_IDS.has(n.systemId))
      .sort(
        (a, b) =>
          (baseNet.nodeResults[b.id]?.effectivePowerMW ?? 0) -
          (baseNet.nodeResults[a.id]?.effectivePowerMW ?? 0),
      )[0];
    if (largestGen) {
      largestGen.faultMode = 'tripped';
      trippedNodeIds.push(largestGen.id);
    }
    costImpactPct = 28;
  } else if (scenarioId === 'fuel-shock') {
    const fuelCount = stressedNodes.filter((n) => FUEL_IDS.has(n.systemId)).length;
    for (const n of stressedNodes) {
      if (FUEL_IDS.has(n.systemId)) {
        trippedNodeIds.push(n.id);
      }
    }
    costImpactPct = fuelCount > 0 ? Math.min(115, 32 + fuelCount * 22) : 4;
  }

  const postNet = evaluateBuilderNetwork(stressedNodes, stressedEdges);

  // Detect islanded buses after edge drop or trips
  const conn = new Map<string, number>();
  for (const n of stressedNodes) conn.set(n.id, 0);
  for (const e of stressedEdges) {
    conn.set(e.fromNodeId, (conn.get(e.fromNodeId) ?? 0) + 1);
    conn.set(e.toNodeId, (conn.get(e.toNodeId) ?? 0) + 1);
  }
  const islandedNodeIds =
    stressedNodes.length > 1
      ? stressedNodes.filter((n) => (conn.get(n.id) ?? 0) === 0).map((n) => n.id)
      : [];

  const overloadedEdgeIds = stressedEdges
    .filter((e) => {
      const er = postNet.edgeResults[e.id];
      return er && (er.health === 'overload' || er.utilizationPct >= 88);
    })
    .map((e) => e.id);

  const baseGenMW = nodes.reduce((s, n) => {
    if (!GEN_IDS.has(n.systemId)) return s;
    return s + (baseNet.nodeResults[n.id]?.effectivePowerMW ?? 0);
  }, 0);
  const stressedGenMW = stressedNodes.reduce((s, n) => {
    if (!GEN_IDS.has(n.systemId)) return s;
    const nr = postNet.nodeResults[n.id];
    if (!nr || nr.faultMode === 'tripped') return s;
    return s + nr.effectivePowerMW;
  }, 0);
  const estDemandMW = Math.max(
    1,
    stressedNodes.reduce((s, n) => {
      if (!DEMAND_IDS.has(n.systemId)) return s;
      return s + (postNet.nodeResults[n.id]?.effectivePowerMW ?? 0);
    }, 0) || baseGenMW * 0.72,
  );
  const unservedMW = Math.max(0, estDemandMW - stressedGenMW);
  const reserveMarginPct = ((stressedGenMW - estDemandMW) / estDemandMW) * 100;

  const findings: string[] = [];
  if (droppedEdgeLabel) findings.push(`Outaged highest-flow link: ${droppedEdgeLabel}`);
  if (islandedNodeIds.length > 0) findings.push(`${islandedNodeIds.length} block(s) became electrically islanded`);
  if (overloadedEdgeIds.length > 0) findings.push(`${overloadedEdgeIds.length} remaining corridor(s) ≥ 88% thermal load`);
  if (unservedMW > 0.5) findings.push(`Projected supply shortfall: ${unservedMW.toFixed(1)} MW`);
  if (costImpactPct >= 25) findings.push(`Estimated system cost exposure: +${costImpactPct.toFixed(0)}%`);
  if (findings.length === 0) findings.push('Network rides through this stress event within nominal margins.');

  const status: StressCascadeResult['status'] =
    islandedNodeIds.length > 0 || unservedMW > estDemandMW * 0.15 || overloadedEdgeIds.length > 1
      ? 'critical'
      : unservedMW > 0.5 || overloadedEdgeIds.length > 0 || costImpactPct >= 20
        ? 'degraded'
        : 'resilient';

  return {
    scenario,
    stressedNodes,
    stressedEdges,
    trippedNodeIds,
    islandedNodeIds,
    overloadedEdgeIds,
    droppedEdgeId,
    droppedEdgeLabel,
    basePowerMW: baseGenMW,
    stressedPowerMW: stressedGenMW,
    unservedMW,
    reserveMarginPct,
    costImpactPct,
    status,
    findings,
  };
}
