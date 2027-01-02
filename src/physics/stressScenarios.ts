import { canConnectPorts, evaluateBuilderNetwork, getNodePorts } from './builderEngine';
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

export interface StressMitigation {
  id: string;
  title: string;
  impactLabel: string;
  description: string;
  nextNodes: BuilderNodeRecord[];
  nextEdges: BuilderEdgeRecord[];
}

const STORAGE_IDS = new Set<SystemId>([
  'battery',
  'pumped-hydro',
  'flow-battery',
  'thermal-storage',
  'flywheel',
  'supercapacitor',
]);

/**
 * Generates concrete one-click engineering mitigations tailored to the active stress cascade.
 */
export function computeStressMitigations(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  result: StressCascadeResult,
): StressMitigation[] {
  const cloneNodes = () => nodes.map((n) => ({ ...n, params: { ...n.params } }));
  const cloneEdges = () => edges.map((e) => ({ ...e }));
  const fixes: StressMitigation[] = [];

  // Fix 1: Reconnect islanded node(s) using valid matching ports
  if (result.droppedEdgeId || result.islandedNodeIds.length > 0) {
    const nextNodes = cloneNodes();
    const nextEdges = cloneEdges();
    let changed = false;

    for (const isoId of result.islandedNodeIds) {
      const target = nextNodes.find((n) => n.id === isoId);
      const partner = nextNodes.find((n) => n.id !== isoId && !result.islandedNodeIds.includes(n.id));
      if (!target || !partner) continue;
      const alreadyLinked = nextEdges.some(
        (e) =>
          (e.fromNodeId === partner.id && e.toNodeId === target.id) ||
          (e.fromNodeId === target.id && e.toNodeId === partner.id),
      );
      if (alreadyLinked) continue;

      const pOuts = getNodePorts(partner.systemId).filter((p) => p.direction !== 'in');
      const tIns = getNodePorts(target.systemId).filter((p) => p.direction !== 'out');
      let linked = false;
      for (const outP of pOuts) {
        for (const inP of tIns) {
          if (canConnectPorts(partner.id, outP, target.id, inP).ok) {
            nextEdges.push({
              id: `e-tie-${Date.now()}-${Math.floor(Math.random() * 999)}`,
              fromNodeId: partner.id,
              fromPortId: outP.id,
              toNodeId: target.id,
              toPortId: inP.id,
              portType: outP.type,
            });
            changed = true;
            linked = true;
            break;
          }
        }
        if (linked) break;
      }
      if (!linked) {
        const tOuts = getNodePorts(target.systemId).filter((p) => p.direction !== 'in');
        const pIns = getNodePorts(partner.systemId).filter((p) => p.direction !== 'out');
        for (const outP of tOuts) {
          for (const inP of pIns) {
            if (canConnectPorts(target.id, outP, partner.id, inP).ok) {
              nextEdges.push({
                id: `e-tie-${Date.now()}-${Math.floor(Math.random() * 999)}`,
                fromNodeId: target.id,
                fromPortId: outP.id,
                toNodeId: partner.id,
                toPortId: inP.id,
                portType: outP.type,
              });
              changed = true;
              break;
            }
          }
          if (changed) break;
        }
      }
    }

    if (changed) {
      fixes.push({
        id: 'reinforce-corridor',
        title: 'Add Redundant Tie-Line to Islanded Block',
        impactLabel: 'Restores N-1 path',
        description: `Connects ${result.islandedNodeIds.length} islanded block(s) via a compatible parallel corridor.`,
        nextNodes,
        nextEdges,
      });
    }
  }

  // Fix 2: Scale firm/storage blocks when reserve is tight or power is unserved
  if (result.unservedMW > 0.5 || result.reserveMarginPct < 15) {
    const nextNodes = cloneNodes();
    const scaleTargets = nextNodes.filter(
      (n) => STORAGE_IDS.has(n.systemId) || (GEN_IDS.has(n.systemId) && !SOLAR_IDS.has(n.systemId) && !WIND_IDS.has(n.systemId)),
    );
    const pool = scaleTargets.length > 0 ? scaleTargets : nextNodes.filter((n) => GEN_IDS.has(n.systemId));
    let scaledCount = 0;

    for (const n of pool) {
      for (const k of Object.keys(n.params)) {
        if (/capacity|power|mw|mwh|kwh|scale|count|turbines|size|rating/i.test(k) && !/temp|cost|price|soc/i.test(k)) {
          n.params[k] = Number((n.params[k] * 1.35).toFixed(1));
          scaledCount += 1;
          break;
        }
      }
      if (n.faultMode !== 'nominal') n.faultMode = 'nominal';
    }

    if (scaledCount > 0) {
      fixes.push({
        id: 'expand-firm-reserve',
        title: 'Expand Firm Capacity & Storage (+35%)',
        impactLabel: '+Reserve Margin',
        description: `Upscales ${scaledCount} dispatchable or storage block(s) and clears derated states to absorb shortfall.`,
        nextNodes,
        nextEdges: cloneEdges(),
      });
    }
  }

  // Fix 3: Fuel shock hedge — shift fuel blocks down and scale renewables
  if (result.scenario.id === 'fuel-shock' || result.costImpactPct >= 22) {
    const nextNodes = cloneNodes();
    let shifted = 0;
    for (const n of nextNodes) {
      if (SOLAR_IDS.has(n.systemId) || WIND_IDS.has(n.systemId) || STORAGE_IDS.has(n.systemId)) {
        for (const k of Object.keys(n.params)) {
          if (/capacity|power|area|mw|mwh|scale|count|turbines|rating/i.test(k) && !/temp|wind|irradiance|soc/i.test(k)) {
            n.params[k] = Number((n.params[k] * 1.3).toFixed(1));
            shifted += 1;
            break;
          }
        }
      }
    }
    if (shifted > 0) {
      fixes.push({
        id: 'hedge-clean-mix',
        title: 'Shift Mix to Clean Generation (+30%)',
        impactLabel: '-Fuel Exposure',
        description: `Expands ${shifted} renewable & storage block(s) to hedge against fuel and peak price spikes.`,
        nextNodes,
        nextEdges: cloneEdges(),
      });
    }
  }

  // Fix 4: Clear faults & deratings to restore nominal dispatch
  if (nodes.some((n) => n.faultMode !== 'nominal')) {
    const nextNodes = cloneNodes();
    for (const n of nextNodes) n.faultMode = 'nominal';
    fixes.push({
      id: 'clear-all-faults',
      title: 'Reset All Tripped & Derated Blocks',
      impactLabel: 'Nominal Restore',
      description: 'Clears simulated fault overrides across all blocks on the canvas.',
      nextNodes,
      nextEdges: cloneEdges(),
    });
  }

  return fixes;
}

