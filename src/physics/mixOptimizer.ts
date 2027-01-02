import { simulateBuilder24h, WeatherProfile } from './builderDispatch';
import { SYSTEM_MODULES } from './catalogue';
import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';
import { EconomicAssumptions, evaluateNetworkEconomics } from './technoEconomics';
import type { SystemId } from './types';

export type OptimizerObjective = 'lowest-lcoe' | 'net-zero' | 'max-reliability';

export interface OptimizerConstraints {
  objective: OptimizerObjective;
  minReliabilityPct: number; // e.g., 90, 95, 99
  maxCarbonGPerKwh: number | null; // null = no cap
}

export interface OptimizerMetrics {
  lcoeUSDPerMWh: number;
  capexMUSD: number;
  carbonGPerKwh: number;
  reliabilityPct: number;
  selfSufficiencyPct: number;
}

export interface OptimizerAdjustment {
  nodeId: string;
  nodeLabel: string;
  systemName: string;
  paramId: string;
  paramLabel: string;
  unit: string;
  beforeVal: number;
  afterVal: number;
  pctChange: number;
}

export interface OptimizerResult {
  objective: OptimizerObjective;
  baseline: OptimizerMetrics;
  optimal: OptimizerMetrics;
  optimizedNodes: BuilderNodeRecord[];
  adjustments: OptimizerAdjustment[];
  convergence: Array<{ step: number; lcoe: number; reliability: number; feasible: boolean }>;
  evaluatedCount: number;
  feasible: boolean;
  summary: string;
}

const SIZABLE_GEN_OR_STORAGE = new Set<SystemId>([
  'solar-pv',
  'csp',
  'wind',
  'wind-farm',
  'hydro',
  'geothermal',
  'tidal',
  'wave',
  'biomass',
  'gas-turbine',
  'ic-engine',
  'chp-orc',
  'nuclear',
  'steam-plant',
  'fuel-cell',
  'battery',
  'pumped-hydro',
  'flow-battery',
  'thermal-storage',
  'flywheel',
  'supercapacitor',
  'electrolyser',
]);

const SIZE_PARAM_REGEX = /capacity|power|area|scale|count|turbines|size|volume|rating|mw|kwh|mwh|panels|modules|stack/i;
const AVOID_PARAM_REGEX = /price|cost|temp|ambient|irradiance|dni|wind|soc|initial|efficiency|loss|eta|tilt|azimuth|pitch|angle|fault|mode|voltage|freq|pf/i;

interface DecisionVar {
  nodeId: string;
  nodeLabel: string;
  systemName: string;
  paramId: string;
  paramLabel: string;
  unit: string;
  baseVal: number;
  min: number;
  max: number;
  step: number;
}

function findDecisionVars(nodes: BuilderNodeRecord[]): DecisionVar[] {
  const vars: DecisionVar[] = [];
  for (const node of nodes) {
    if (!SIZABLE_GEN_OR_STORAGE.has(node.systemId)) continue;
    const mod = SYSTEM_MODULES[node.systemId];
    if (!mod) continue;

    // Pick the primary capacity/sizing parameter for each eligible block
    const candidates = mod.parameters.filter(
      (p) =>
        p.id in node.params &&
        SIZE_PARAM_REGEX.test(`${p.id} ${p.label}`) &&
        !AVOID_PARAM_REGEX.test(`${p.id} ${p.label}`),
    );
    const chosen = candidates[0] ?? mod.parameters.find(
      (p) =>
        p.id in node.params &&
        !AVOID_PARAM_REGEX.test(`${p.id} ${p.label}`) &&
        p.max > p.min,
    );
    if (!chosen) continue;
    const baseVal = Number(node.params[chosen.id] ?? chosen.defaultValue);
    if (!Number.isFinite(baseVal)) continue;
    vars.push({
      nodeId: node.id,
      nodeLabel: node.label,
      systemName: mod.shortName,
      paramId: chosen.id,
      paramLabel: chosen.label,
      unit: chosen.unit,
      baseVal,
      min: chosen.validMin ?? chosen.min,
      max: chosen.validMax ?? chosen.max,
      step: Math.max(0.01, chosen.step),
    });
  }
  return vars.slice(0, 8);
}

function snapToStep(val: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, val));
  const snapped = Math.round(clamped / step) * step;
  return Number(Math.max(min, Math.min(max, snapped)).toFixed(step < 1 ? 2 : 0));
}

function scoreCandidate(
  m: OptimizerMetrics,
  c: OptimizerConstraints,
): { score: number; feasible: boolean } {
  const relDeficit = Math.max(0, c.minReliabilityPct - m.reliabilityPct);
  const co2Excess =
    c.maxCarbonGPerKwh !== null ? Math.max(0, m.carbonGPerKwh - c.maxCarbonGPerKwh) : 0;
  const feasible = relDeficit <= 0.15 && co2Excess <= 0.5;
  const penalty = relDeficit * 65 + co2Excess * 1.6;

  if (c.objective === 'lowest-lcoe') {
    return { score: m.lcoeUSDPerMWh + penalty, feasible };
  }
  if (c.objective === 'net-zero') {
    return { score: m.lcoeUSDPerMWh * 0.55 + m.carbonGPerKwh * 0.9 + penalty, feasible };
  }
  // max-reliability
  return {
    score: (100 - m.reliabilityPct) * 80 + (100 - m.selfSufficiencyPct) * 3.5 + m.lcoeUSDPerMWh * 0.35 + penalty,
    feasible,
  };
}

function evaluateCandidate(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profile: WeatherProfile,
  assumptions: EconomicAssumptions,
): OptimizerMetrics {
  const sim = simulateBuilder24h(nodes, edges, profile);
  const econ = evaluateNetworkEconomics(nodes, edges, sim, assumptions);
  return {
    lcoeUSDPerMWh: econ.lcoeWithCarbonUSDPerMWh,
    capexMUSD: econ.totalCapexMUSD,
    carbonGPerKwh: sim.avgCo2GPerKwh,
    reliabilityPct: sim.reliabilityPct,
    selfSufficiencyPct: sim.selfSufficiencyPct,
  };
}

export function optimizeBuilderMix(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profile: WeatherProfile,
  assumptions: EconomicAssumptions,
  constraints: OptimizerConstraints,
): OptimizerResult {
  const cloneNodes = (src: BuilderNodeRecord[]) =>
    src.map((n) => ({ ...n, params: { ...n.params } }));

  const baseline = evaluateCandidate(nodes, edges, profile, assumptions);
  const decisionVars = findDecisionVars(nodes);

  if (decisionVars.length === 0) {
    return {
      objective: constraints.objective,
      baseline,
      optimal: baseline,
      optimizedNodes: cloneNodes(nodes),
      adjustments: [],
      convergence: [
        {
          step: 0,
          lcoe: baseline.lcoeUSDPerMWh,
          reliability: baseline.reliabilityPct,
          feasible: scoreCandidate(baseline, constraints).feasible,
        },
      ],
      evaluatedCount: 1,
      feasible: scoreCandidate(baseline, constraints).feasible,
      summary: 'Add at least one generator or storage block with a sizable capacity parameter to optimize.',
    };
  }

  let bestNodes = cloneNodes(nodes);
  let bestMetrics = baseline;
  let bestEval = scoreCandidate(baseline, constraints);
  let evaluatedCount = 1;

  const convergence: OptimizerResult['convergence'] = [
    {
      step: 0,
      lcoe: baseline.lcoeUSDPerMWh,
      reliability: baseline.reliabilityPct,
      feasible: bestEval.feasible,
    },
  ];

  // Phase 1: Coarse seeded multipliers (fast global exploration)
  const coarseScales = [0.65, 1.0, 1.35, 1.75];
  for (let pass = 0; pass < 2; pass++) {
    const scales = pass === 0 ? coarseScales : [0.82, 0.92, 1.08, 1.2];
    for (const v of decisionVars) {
      const targetNode = bestNodes.find((n) => n.id === v.nodeId);
      if (!targetNode) continue;
      const anchorVal = Number(targetNode.params[v.paramId] ?? v.baseVal);

      for (const mult of scales) {
        const candidateVal = snapToStep(anchorVal * mult, v.min, v.max, v.step);
        if (Math.abs(candidateVal - anchorVal) < v.step * 0.5) continue;

        const trial = cloneNodes(bestNodes);
        const tn = trial.find((n) => n.id === v.nodeId);
        if (!tn) continue;
        tn.params[v.paramId] = candidateVal;

        const m = evaluateCandidate(trial, edges, profile, assumptions);
        evaluatedCount += 1;
        const ev = scoreCandidate(m, constraints);

        if (ev.score < bestEval.score - 0.05) {
          bestNodes = trial;
          bestMetrics = m;
          bestEval = ev;
          convergence.push({
            step: convergence.length,
            lcoe: m.lcoeUSDPerMWh,
            reliability: m.reliabilityPct,
            feasible: ev.feasible,
          });
        }
      }
    }
  }

  // Build crisp adjustment list
  const adjustments: OptimizerAdjustment[] = [];
  for (const v of decisionVars) {
    const afterNode = bestNodes.find((n) => n.id === v.nodeId);
    if (!afterNode) continue;
    const afterVal = Number(afterNode.params[v.paramId] ?? v.baseVal);
    if (Math.abs(afterVal - v.baseVal) < v.step * 0.5) continue;
    const pctChange = v.baseVal !== 0 ? ((afterVal - v.baseVal) / Math.abs(v.baseVal)) * 100 : 0;
    adjustments.push({
      nodeId: v.nodeId,
      nodeLabel: v.nodeLabel,
      systemName: v.systemName,
      paramId: v.paramId,
      paramLabel: v.paramLabel,
      unit: v.unit,
      beforeVal: v.baseVal,
      afterVal,
      pctChange,
    });
  }

  const lcoeDelta = bestMetrics.lcoeUSDPerMWh - baseline.lcoeUSDPerMWh;
  const co2Delta = bestMetrics.carbonGPerKwh - baseline.carbonGPerKwh;
  const summary =
    adjustments.length === 0
      ? 'Current block sizing is already at the local optimum for your chosen constraints.'
      : `Found ${adjustments.length} sizing change${adjustments.length === 1 ? '' : 's'} shifting LCOE by ${lcoeDelta >= 0 ? '+' : ''}$${lcoeDelta.toFixed(1)}/MWh and CO₂ by ${co2Delta >= 0 ? '+' : ''}${co2Delta.toFixed(0)} g/kWh (${evaluatedCount} configs tested).`;

  return {
    objective: constraints.objective,
    baseline,
    optimal: bestMetrics,
    optimizedNodes: bestNodes,
    adjustments,
    convergence,
    evaluatedCount,
    feasible: bestEval.feasible,
    summary,
  };
}
