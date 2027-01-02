import { BuilderNetworkResult, evaluateBuilderNetwork } from './builderEngine';
import { SYSTEM_MODULES } from './catalogue';
import { BuilderEdgeRecord, BuilderNodeRecord, SavedBuilderTopology } from './storage';
import { SystemId } from './types';

export type WeatherProfileId =
  | 'summer-peak'
  | 'windy-coastal'
  | 'winter-ramp'
  | 'cloudy-calm';

export interface WeatherProfile {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  /** Hourly normalized solar irradiance multiplier [0..1] */
  solar: number[];
  /** Hourly normalized wind availability multiplier [0..1.25] */
  wind: number[];
  /** Hourly normalized demand multiplier [0.45..1.35] */
  demand: number[];
}

export const WEATHER_PROFILES: WeatherProfile[] = [
  {
    id: 'summer-peak',
    label: 'Clear Summer Peak',
    shortLabel: 'Summer Peak',
    description: 'Strong midday solar bell, steady afternoon breeze, and evening cooling demand peak.',
    solar: [0, 0, 0, 0, 0, 0.08, 0.25, 0.48, 0.72, 0.88, 0.96, 1.0, 0.98, 0.92, 0.82, 0.65, 0.42, 0.18, 0.04, 0, 0, 0, 0, 0],
    wind: [0.55, 0.52, 0.5, 0.48, 0.5, 0.55, 0.58, 0.6, 0.62, 0.65, 0.7, 0.74, 0.78, 0.82, 0.85, 0.88, 0.82, 0.76, 0.7, 0.65, 0.62, 0.6, 0.58, 0.56],
    demand: [0.62, 0.58, 0.56, 0.55, 0.58, 0.65, 0.76, 0.86, 0.92, 0.96, 1.0, 1.04, 1.08, 1.12, 1.18, 1.24, 1.3, 1.28, 1.16, 1.02, 0.9, 0.8, 0.72, 0.66],
  },
  {
    id: 'windy-coastal',
    label: 'Windy Coastal Day',
    shortLabel: 'Windy Coastal',
    description: 'High gusty coastal wind across 24 hours with passing clouds and balanced industrial load.',
    solar: [0, 0, 0, 0, 0, 0.04, 0.15, 0.3, 0.44, 0.55, 0.62, 0.52, 0.65, 0.58, 0.45, 0.32, 0.18, 0.06, 0, 0, 0, 0, 0, 0],
    wind: [0.95, 1.02, 1.08, 1.12, 1.05, 0.98, 0.92, 0.88, 0.94, 1.04, 1.15, 1.18, 1.12, 1.05, 0.98, 0.92, 0.96, 1.06, 1.14, 1.1, 1.02, 0.98, 0.94, 0.92],
    demand: [0.7, 0.68, 0.66, 0.66, 0.68, 0.74, 0.82, 0.92, 0.98, 1.0, 1.0, 0.98, 0.96, 0.98, 1.0, 1.02, 1.05, 1.02, 0.96, 0.9, 0.84, 0.78, 0.74, 0.72],
  },
  {
    id: 'winter-ramp',
    label: 'Winter Evening Ramp',
    shortLabel: 'Winter Ramp',
    description: 'Short low-angle winter sun with a sharp evening space-heating and EV charging ramp.',
    solar: [0, 0, 0, 0, 0, 0, 0, 0.06, 0.22, 0.38, 0.48, 0.52, 0.48, 0.38, 0.2, 0.05, 0, 0, 0, 0, 0, 0, 0, 0],
    wind: [0.68, 0.66, 0.64, 0.65, 0.68, 0.7, 0.72, 0.75, 0.72, 0.68, 0.62, 0.58, 0.56, 0.58, 0.62, 0.68, 0.72, 0.78, 0.82, 0.8, 0.76, 0.74, 0.7, 0.68],
    demand: [0.76, 0.72, 0.7, 0.7, 0.74, 0.84, 0.98, 1.1, 1.08, 1.0, 0.96, 0.94, 0.94, 0.98, 1.06, 1.18, 1.32, 1.35, 1.3, 1.2, 1.08, 0.96, 0.86, 0.8],
  },
  {
    id: 'cloudy-calm',
    label: 'Cloudy Calm Stress',
    shortLabel: 'Cloudy Calm',
    description: 'Intermittent cloud cover and weak wind to stress-test storage depth and firm backup.',
    solar: [0, 0, 0, 0, 0, 0.02, 0.08, 0.16, 0.24, 0.28, 0.32, 0.2, 0.26, 0.34, 0.22, 0.14, 0.06, 0.01, 0, 0, 0, 0, 0, 0],
    wind: [0.34, 0.3, 0.28, 0.25, 0.26, 0.28, 0.3, 0.32, 0.28, 0.26, 0.24, 0.25, 0.28, 0.3, 0.28, 0.26, 0.28, 0.32, 0.34, 0.36, 0.34, 0.32, 0.3, 0.32],
    demand: [0.68, 0.64, 0.62, 0.62, 0.65, 0.74, 0.86, 0.96, 1.02, 1.04, 1.05, 1.06, 1.06, 1.08, 1.1, 1.14, 1.18, 1.22, 1.16, 1.04, 0.92, 0.82, 0.74, 0.7],
  },
];

export function getWeatherProfile(
  id: string,
  customProfiles?: WeatherProfile[],
): WeatherProfile {
  const fromBuiltIn = WEATHER_PROFILES.find((p) => p.id === id);
  if (fromBuiltIn) return fromBuiltIn;
  const fromCustom = customProfiles?.find((p) => p.id === id);
  if (fromCustom) return fromCustom;
  return WEATHER_PROFILES[0];
}

const SOLAR_IDS = new Set<SystemId>(['solar-pv', 'csp']);
const WIND_IDS = new Set<SystemId>(['wind', 'wind-farm']);
const STORAGE_IDS = new Set<SystemId>([
  'battery',
  'pumped-hydro',
  'flywheel',
  'supercapacitor',
  'thermal-storage',
  'flow-battery',
]);
const DEMAND_IDS = new Set<SystemId>([
  'microgrid',
  'building-ev',
  'district-heating',
  'transmission-grid',
  'electrolyser',
  'synfuels',
]);
const FIRM_GEN_IDS = new Set<SystemId>([
  'nuclear',
  'fusion',
  'steam-plant',
  'gas-turbine',
  'ic-engine',
  'chp-orc',
  'biomass',
  'geothermal',
  'hydro',
  'tidal',
  'wave',
  'fuel-cell',
]);

export function getProfiledNodeParams(
  node: BuilderNodeRecord,
  profile: WeatherProfile,
  hour: number,
  hourlyPoint?: {
    storageSocPct: number;
    storageChargeMW: number;
    storageDischargeMW: number;
  },
): Record<string, number> {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const sF = profile.solar[h];
  const wF = profile.wind[h];
  const dF = profile.demand[h];
  const next = { ...node.params };
  const mod = SYSTEM_MODULES[node.systemId];

  const setClamped = (id: string, val: number) => {
    const def = mod.parameters.find((p) => p.id === id);
    if (!def || !Number.isFinite(val)) return;
    next[id] = Math.max(def.min, Math.min(def.max, Number(val.toFixed(2))));
  };

  const scaleParam = (id: string, mult: number) => {
    const def = mod.parameters.find((p) => p.id === id);
    if (!def) return;
    const base = node.params[id] ?? def.defaultValue;
    setClamped(id, base * mult);
  };

  const curDef = (id: string) => {
    const def = mod.parameters.find((p) => p.id === id);
    return def ? node.params[id] ?? def.defaultValue : 0;
  };

  switch (node.systemId) {
    case 'solar-pv':
      // Real solar-pv uses 'ghi', 'sunElevDeg', and 'ambientC'
      scaleParam('ghi', sF);
      setClamped('sunElevDeg', 5 + sF * 75);
      setClamped('ambientC', curDef('ambientC') - 6 + sF * 11);
      break;
    case 'csp':
      scaleParam('dni', sF);
      break;
    case 'wind':
    case 'wind-farm':
      scaleParam('windSpeed', 0.35 + wF * 0.82);
      break;
    case 'microgrid':
      scaleParam('loadKW', dF);
      scaleParam('irradiance', sF);
      scaleParam('windSpeed', 0.35 + wF * 0.82);
      if (hourlyPoint) setClamped('battEnergyKWh', curDef('battEnergyKWh'));
      break;
    case 'battery':
      if (hourlyPoint) {
        setClamped('initialSocPct', hourlyPoint.storageSocPct);
        const dir =
          hourlyPoint.storageChargeMW > 0.05
            ? -Math.min(2.5, Math.max(0.25, hourlyPoint.storageChargeMW))
            : hourlyPoint.storageDischargeMW > 0.05
              ? Math.min(2.5, Math.max(0.25, hourlyPoint.storageDischargeMW))
              : 0;
        setClamped('cRate', dir);
      } else {
        setClamped('initialSocPct', 25 + sF * 65);
      }
      break;
    case 'flow-battery':
      if (hourlyPoint) {
        setClamped('socPct', hourlyPoint.storageSocPct);
      }
      break;
    case 'thermal-storage':
      if (hourlyPoint) {
        setClamped('socPct', hourlyPoint.storageSocPct);
      } else {
        setClamped('socPct', 30 + sF * 62);
      }
      break;
    case 'pumped-hydro': {
      const baseFlow = curDef('flowM3s');
      if (hourlyPoint && hourlyPoint.storageChargeMW > 0.05) {
        setClamped('flowM3s', -Math.abs(baseFlow) * Math.min(1.4, 0.5 + sF * 0.7));
      } else if (hourlyPoint && hourlyPoint.storageDischargeMW > 0.05) {
        setClamped('flowM3s', Math.abs(baseFlow) * Math.min(1.4, 0.55 + dF * 0.65));
      } else {
        setClamped('flowM3s', baseFlow * (0.4 + dF * 0.7));
      }
      break;
    }
    case 'flywheel':
      if (hourlyPoint) {
        setClamped('speedKrpm', 4 + (hourlyPoint.storageSocPct / 100) * 14);
      } else {
        scaleParam('speedKrpm', 0.45 + wF * 0.55);
      }
      break;
    case 'electrolyser':
      // Electrolyser ramps with available renewable factor (solar + wind blend)
      scaleParam('currentDensity', 0.25 + (0.45 * sF + 0.55 * wF) * 0.95);
      break;
    case 'fuel-cell':
      // Fuel cell ramps up when solar drops (evening/night peak)
      scaleParam('currentDensity', 0.3 + Math.max(0, dF - sF * 0.55) * 0.9);
      break;
    case 'synfuels':
      scaleParam('inputMW', 0.35 + (0.4 * sF + 0.6 * wF) * 0.85);
      break;
    case 'district-heating':
      scaleParam('flowKgS', 0.65 + (1.35 - sF) * 0.45 * dF);
      break;
    case 'heat-pump':
      setClamped('tAmbientC', curDef('tAmbientC') - 4 + sF * 8);
      scaleParam('compressorKW', 0.6 + dF * 0.55);
      break;
    case 'building-ev':
      setClamped('tOutC', curDef('tOutC') - 3 + sF * 9);
      setClamped('evChargeKW', h >= 17 || h <= 6 ? 11 + dF * 4 : 3.5);
      break;
    case 'transmission-grid':
      scaleParam('pLoadMW', dF);
      scaleParam('pGenMW', 0.5 + (0.3 * sF + 0.3 * wF + 0.4 * dF) * 0.65);
      break;
    case 'hydro':
      scaleParam('flowM3s', 0.55 + dF * 0.55);
      break;
    case 'nuclear':
      scaleParam('ratedThMW', 0.82 + dF * 0.2);
      break;
    case 'gas-turbine':
      scaleParam('fuelMW', 0.45 + Math.max(0.2, dF - sF * 0.35) * 0.65);
      break;
    case 'steam-plant':
      scaleParam('fuelInputMW', 0.6 + dF * 0.45);
      break;
    case 'chp-orc':
      scaleParam('qInMW', 0.5 + (0.3 * sF + 0.7 * dF) * 0.6);
      break;
    case 'biomass':
      scaleParam('feedTonsDay', 0.65 + dF * 0.45);
      break;
    case 'tidal':
      scaleParam('currentSpeed', 0.55 + Math.abs(Math.sin((h / 6) * Math.PI)) * 0.65);
      break;
    case 'wave':
      scaleParam('waveHeightM', 0.65 + wF * 0.5);
      break;
    default:
      break;
  }

  return next;
}

export interface DispatchHourPoint {
  hour: number;
  label: string;
  solarFactor: number;
  windFactor: number;
  demandFactor: number;
  renewableMW: number;
  firmGenMW: number;
  totalGenMW: number;
  demandMW: number;
  storageChargeMW: number;
  storageDischargeMW: number;
  storageSocPct: number;
  curtailedMW: number;
  gridImportMW: number;
  lossesMW: number;
  co2GPerKwh: number;
  netBalanceMW: number;
}

export interface DispatchSimulationResult {
  profile: WeatherProfile;
  hourly: DispatchHourPoint[];
  storageCapacityMWh: number;
  hasStorage: boolean;
  dailyEnergyMWh: number;
  dailyDemandMWh: number;
  renewableSharePct: number;
  selfSufficiencyPct: number;
  reliabilityPct: number;
  curtailmentMWh: number;
  gridImportMWh: number;
  peakDeficitMW: number;
  avgCo2GPerKwh: number;
  storageCycles: number;
  minSocPct: number;
  maxSocPct: number;
}

/**
 * Run a coupled 24-hour energy dispatch simulation across the Builder topology,
 * including diurnal weather/demand variation and storage state-of-charge cycling.
 */
export function simulateBuilder24h(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profileOrId: WeatherProfile | WeatherProfileId,
): DispatchSimulationResult {
  const profile = typeof profileOrId === 'string' ? getWeatherProfile(profileOrId) : profileOrId;
  const baseNet = evaluateBuilderNetwork(nodes, edges);

  // Classify nodes and compute nominal MW ratings
  let solarCapMW = 0;
  let windCapMW = 0;
  let firmCapMW = 0;
  let storagePowerMW = 0;
  let storageCapacityMWh = 0;
  let baseDemandMW = 0;
  let baseLossRatio = 0.08;

  for (const n of nodes) {
    const nr = baseNet.nodeResults[n.id];
    if (!nr || nr.faultMode === 'tripped') continue;
    const mw = Math.max(0.1, nr.effectivePowerMW);

    if (SOLAR_IDS.has(n.systemId)) {
      solarCapMW += mw;
    } else if (WIND_IDS.has(n.systemId)) {
      windCapMW += mw;
    } else if (STORAGE_IDS.has(n.systemId)) {
      storagePowerMW += mw;
      // Realistic duration heuristics (hours of rated power)
      const hrs =
        n.systemId === 'pumped-hydro'
          ? 8
          : n.systemId === 'thermal-storage'
            ? 10
            : n.systemId === 'flow-battery'
              ? 6
              : n.systemId === 'battery'
                ? 4
                : 0.5;
      storageCapacityMWh += mw * hrs;
    } else if (FIRM_GEN_IDS.has(n.systemId)) {
      firmCapMW += mw;
    } else if (DEMAND_IDS.has(n.systemId)) {
      baseDemandMW += mw;
    } else {
      firmCapMW += mw * 0.5;
    }
  }

  const totalNominalGen = solarCapMW + windCapMW + firmCapMW;
  if (baseDemandMW <= 0.1) {
    baseDemandMW = Math.max(0.5, totalNominalGen * 0.72);
  }
  baseLossRatio = Math.max(0.02, Math.min(0.28, (100 - baseNet.efficiencyPct) / 100));

  const hasStorage = storageCapacityMWh > 0.05 && storagePowerMW > 0.01;
  const rte = 0.86; // round-trip efficiency
  const sqrtRte = Math.sqrt(rte);

  let socMWh = hasStorage ? storageCapacityMWh * 0.52 : 0;
  let totalThroughputMWh = 0;
  let dailyEnergyMWh = 0;
  let dailyDemandMWh = 0;
  let dailyRenMWh = 0;
  let curtailmentMWh = 0;
  let gridImportMWh = 0;
  let peakDeficitMW = 0;
  let hoursMet = 0;
  let minSocPct = hasStorage ? 52 : 0;
  let maxSocPct = hasStorage ? 52 : 0;
  let co2Sum = 0;

  const hourly: DispatchHourPoint[] = [];

  for (let h = 0; h < 24; h++) {
    const sF = profile.solar[h];
    const wF = profile.wind[h];
    const dF = profile.demand[h];

    const solarMW = solarCapMW * sF;
    const windMW = windCapMW * wF;
    const renewableMW = solarMW + windMW;
    const demandMW = baseDemandMW * dF;

    // Firm generators ramp lightly to follow net load (between 35% and 100%)
    const residualAfterRen = Math.max(0, demandMW - renewableMW);
    const firmGenMW =
      firmCapMW > 0 ? Math.min(firmCapMW, Math.max(firmCapMW * 0.25, residualAfterRen)) : 0;

    const totalGenMW = renewableMW + firmGenMW;
    let deltaMW = totalGenMW - demandMW;

    let storageChargeMW = 0;
    let storageDischargeMW = 0;
    let curtailedMW = 0;
    let gridImportMW = 0;

    if (deltaMW >= 0) {
      if (hasStorage) {
        const headroomMWh = Math.max(0, storageCapacityMWh * 0.96 - socMWh);
        const maxChg = Math.min(storagePowerMW, deltaMW, headroomMWh / sqrtRte);
        storageChargeMW = maxChg;
        socMWh += maxChg * sqrtRte;
        totalThroughputMWh += maxChg;
        deltaMW -= maxChg;
      }
      curtailedMW = Math.max(0, deltaMW);
    } else {
      const deficit = -deltaMW;
      let remDeficit = deficit;
      if (hasStorage) {
        const availMWh = Math.max(0, socMWh - storageCapacityMWh * 0.12);
        const maxDis = Math.min(storagePowerMW, remDeficit, availMWh * sqrtRte);
        storageDischargeMW = maxDis;
        socMWh -= maxDis / sqrtRte;
        totalThroughputMWh += maxDis;
        remDeficit -= maxDis;
      }
      gridImportMW = Math.max(0, remDeficit);
      if (gridImportMW > peakDeficitMW) peakDeficitMW = gridImportMW;
    }

    if (gridImportMW <= demandMW * 0.03) hoursMet++;

    const socPct = hasStorage ? Math.max(0, Math.min(100, (socMWh / storageCapacityMWh) * 100)) : 0;
    if (hasStorage) {
      minSocPct = Math.min(minSocPct, socPct);
      maxSocPct = Math.max(maxSocPct, socPct);
    }

    const lossesMW = (totalGenMW + storageDischargeMW) * baseLossRatio;
    const hourSupply = Math.max(0.01, totalGenMW + gridImportMW);
    // Estimate hourly CO2: grid imports assumed at 420 gCO2/kWh
    const co2GPerKwh = Math.round(
      (baseNet.carbonIntensityGPerKwh * totalGenMW + 420 * gridImportMW) / hourSupply,
    );

    dailyEnergyMWh += totalGenMW;
    dailyDemandMWh += demandMW;
    dailyRenMWh += renewableMW;
    curtailmentMWh += curtailedMW;
    gridImportMWh += gridImportMW;
    co2Sum += co2GPerKwh;

    hourly.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      solarFactor: sF,
      windFactor: wF,
      demandFactor: dF,
      renewableMW,
      firmGenMW,
      totalGenMW,
      demandMW,
      storageChargeMW,
      storageDischargeMW,
      storageSocPct: socPct,
      curtailedMW,
      gridImportMW,
      lossesMW,
      co2GPerKwh,
      netBalanceMW: totalGenMW + storageDischargeMW - demandMW - storageChargeMW,
    });
  }

  const renewableSharePct =
    dailyEnergyMWh > 0 ? Math.min(100, (dailyRenMWh / dailyEnergyMWh) * 100) : 0;
  const selfSufficiencyPct =
    dailyDemandMWh > 0
      ? Math.max(0, Math.min(100, ((dailyDemandMWh - gridImportMWh) / dailyDemandMWh) * 100))
      : 0;
  const reliabilityPct = (hoursMet / 24) * 100;
  const storageCycles = hasStorage ? totalThroughputMWh / (2 * storageCapacityMWh) : 0;

  return {
    profile,
    hourly,
    storageCapacityMWh,
    hasStorage,
    dailyEnergyMWh,
    dailyDemandMWh,
    renewableSharePct,
    selfSufficiencyPct,
    reliabilityPct,
    curtailmentMWh,
    gridImportMWh,
    peakDeficitMW,
    avgCo2GPerKwh: Math.round(co2Sum / 24),
    storageCycles,
    minSocPct: hasStorage ? minSocPct : 0,
    maxSocPct: hasStorage ? maxSocPct : 0,
  };
}

export interface AutoSizeSuggestion {
  id: string;
  nodeId: string;
  nodeLabel: string;
  paramId: string;
  paramLabel: string;
  currentValue: number;
  suggestedValue: number;
  unit: string;
  reason: string;
  severity: 'overload' | 'heavy' | 'balance';
}

const CAPACITY_PARAM_RE =
  /power|rated|capacity|scale|count|num|units|load|demand|flow|area|mass|size|current|cells|mw|kw/i;

function pickBestScaleParam(systemId: SystemId) {
  const mod = SYSTEM_MODULES[systemId];
  return (
    mod.parameters.find((p) => CAPACITY_PARAM_RE.test(p.id) || CAPACITY_PARAM_RE.test(p.label)) ??
    mod.parameters[0]
  );
}

/**
 * Inspect live Builder edges for overloads/heavy utilization and suggest exact
 * bounded parameter adjustments to bring every link into a healthy range.
 */
export function computeAutoSizingSuggestions(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  network: BuilderNetworkResult,
): AutoSizeSuggestion[] {
  const suggestions: AutoSizeSuggestion[] = [];
  const touched = new Set<string>();

  for (const edge of edges) {
    const er = network.edgeResults[edge.id];
    if (!er || (er.health !== 'overload' && er.health !== 'heavy')) continue;
    const dst = nodes.find((n) => n.id === edge.toNodeId);
    const src = nodes.find((n) => n.id === edge.fromNodeId);
    if (!dst || !src) continue;
    if (dst.systemId === 'transmission-grid' || dst.systemId === 'microgrid') continue;

    const pDef = pickBestScaleParam(dst.systemId);
    if (pDef && !touched.has(`${dst.id}:${pDef.id}`)) {
      const cur = dst.params[pDef.id] ?? pDef.defaultValue;
      const ratio = er.health === 'overload' ? Math.min(2.2, er.utilizationPct / 95) : 1.18;
      const rawNext = cur * ratio;
      const rounded = Math.round(rawNext / pDef.step) * pDef.step;
      const clamped = Math.max(pDef.min, Math.min(pDef.max, Number(rounded.toFixed(2))));

      if (Math.abs(clamped - cur) > pDef.step * 0.5) {
        touched.add(`${dst.id}:${pDef.id}`);
        suggestions.push({
          id: `sz-${edge.id}-dst`,
          nodeId: dst.id,
          nodeLabel: dst.label,
          paramId: pDef.id,
          paramLabel: pDef.label,
          currentValue: cur,
          suggestedValue: clamped,
          unit: pDef.unit,
          reason: `${src.label} → ${dst.label} at ${er.utilizationPct}% (${er.health}). Scaling sink prevents bottleneck.`,
          severity: er.health === 'overload' ? 'overload' : 'heavy',
        });
        continue;
      }
    }

    // Fallback: scale source down if sink is already at max parameter bound
    const spDef = pickBestScaleParam(src.systemId);
    if (spDef && !touched.has(`${src.id}:${spDef.id}`)) {
      const cur = src.params[spDef.id] ?? spDef.defaultValue;
      const ratio = Math.max(0.45, 92 / Math.max(100, er.utilizationPct));
      const rawNext = cur * ratio;
      const rounded = Math.round(rawNext / spDef.step) * spDef.step;
      const clamped = Math.max(spDef.min, Math.min(spDef.max, Number(rounded.toFixed(2))));
      if (Math.abs(clamped - cur) > spDef.step * 0.5) {
        touched.add(`${src.id}:${spDef.id}`);
        suggestions.push({
          id: `sz-${edge.id}-src`,
          nodeId: src.id,
          nodeLabel: src.label,
          paramId: spDef.id,
          paramLabel: spDef.label,
          currentValue: cur,
          suggestedValue: clamped,
          unit: spDef.unit,
          reason: `${dst.label} is near max capacity (${er.utilizationPct}%). Trim ${src.label} supply to match.`,
          severity: 'balance',
        });
      }
    }
  }

  return suggestions;
}

export function applyAutoSizingSuggestions(
  nodes: BuilderNodeRecord[],
  suggestions: AutoSizeSuggestion[],
): BuilderNodeRecord[] {
  if (suggestions.length === 0) return nodes;
  return nodes.map((n) => {
    const mine = suggestions.filter((s) => s.nodeId === n.id);
    if (mine.length === 0) return n;
    const nextParams = { ...n.params };
    for (const s of mine) nextParams[s.paramId] = s.suggestedValue;
    return { ...n, params: nextParams };
  });
}

const SYSTEM_SIZING_PARAM_MAP: Partial<Record<SystemId, string[]>> = {
  'solar-pv': ['moduleCount', 'inverterCapKW'],
  wind: ['ratedPowerMW', 'rotorRadius'],
  'wind-farm': ['ratedTurbMW'],
  battery: ['capacityKWh'],
  'pumped-hydro': ['flowM3s'],
  'flow-battery': ['powerKW'],
  'thermal-storage': ['capacityMWh', 'powerMW'],
  flywheel: ['speedKrpm'],
  'gas-turbine': ['fuelMW'],
  nuclear: ['ratedThMW'],
  'steam-plant': ['fuelInputMW'],
  hydro: ['flowM3s'],
  geothermal: ['flowKgS'],
  'chp-orc': ['qInMW'],
  biomass: ['feedTonsDay'],
  tidal: ['ratedMW'],
  wave: ['waveHeightM'],
  csp: ['powerBlockEffPct'],
  'fuel-cell': ['currentDensity'],
};

export interface ZeroDeficitSizingPlan {
  alreadyZeroDeficit: boolean;
  achievable: boolean;
  hasSupplyNodes: boolean;
  hasStorageNodes: boolean;
  beforeSim: DispatchSimulationResult;
  afterSim: DispatchSimulationResult;
  sizedNodes: BuilderNodeRecord[];
  adjustments: AutoSizeSuggestion[];
  recommendationNote: string;
}

/**
 * Iteratively size generation and storage equipment capacities across the Builder topology
 * within physical parameter limits to eliminate 24-hour unserved load (gridImportMWh -> 0).
 */
export function computeZeroDeficitSizingPlan(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profileOrId: WeatherProfile | WeatherProfileId,
): ZeroDeficitSizingPlan {
  const profile = typeof profileOrId === 'string' ? getWeatherProfile(profileOrId) : profileOrId;
  const beforeSim = simulateBuilder24h(nodes, edges, profile);

  const activeSupplyNodes = nodes.filter(
    (n) =>
      n.faultMode !== 'tripped' &&
      (SOLAR_IDS.has(n.systemId) || WIND_IDS.has(n.systemId) || FIRM_GEN_IDS.has(n.systemId)),
  );
  const activeStorageNodes = nodes.filter(
    (n) => n.faultMode !== 'tripped' && STORAGE_IDS.has(n.systemId),
  );

  const hasSupplyNodes = activeSupplyNodes.length > 0;
  const hasStorageNodes = activeStorageNodes.length > 0;

  if (beforeSim.gridImportMWh <= 0.01 && beforeSim.peakDeficitMW <= 0.01) {
    return {
      alreadyZeroDeficit: true,
      achievable: true,
      hasSupplyNodes,
      hasStorageNodes,
      beforeSim,
      afterSim: beforeSim,
      sizedNodes: nodes,
      adjustments: [],
      recommendationNote: 'Current fleet already covers 100% of 24-hour load with zero unserved energy.',
    };
  }

  let working = nodes.map((n) => ({ ...n, params: { ...n.params } }));
  let currentSim = beforeSim;

  const scaleNodeParam = (node: BuilderNodeRecord, paramId: string, factor: number): boolean => {
    const mod = SYSTEM_MODULES[node.systemId];
    const def = mod.parameters.find((p) => p.id === paramId);
    if (!def) return false;
    const cur = node.params[def.id] ?? def.defaultValue;
    // Handle bidirectional parameters (e.g. pumped-hydro flowM3s) by scaling magnitude
    const sign = cur < 0 ? -1 : 1;
    const baseMag = Math.max(Math.abs(cur), def.step);
    const nextRaw = sign * baseMag * factor;
    const rounded = Math.round(nextRaw / def.step) * def.step;
    const clamped = Math.max(def.min, Math.min(def.max, Number(rounded.toFixed(2))));
    if (Math.abs(clamped - cur) >= def.step * 0.5) {
      node.params[def.id] = clamped;
      return true;
    }
    return false;
  };

  for (let pass = 0; pass < 18; pass++) {
    if (currentSim.gridImportMWh <= 0.01 && currentSim.peakDeficitMW <= 0.01) break;

    let changed = false;
    const deficitRatio =
      currentSim.dailyDemandMWh > 0 ? currentSim.gridImportMWh / currentSim.dailyDemandMWh : 0.2;
    const stepGrowth = Math.min(1.45, Math.max(1.12, 1.12 + deficitRatio * 0.85));

    // Prioritize storage expansion when surplus generation already exists
    const prioritizeStorage =
      hasStorageNodes &&
      (currentSim.curtailmentMWh > 0.25 || currentSim.maxSocPct >= 92 || currentSim.minSocPct <= 14);

    if (prioritizeStorage) {
      for (const n of working) {
        if (n.faultMode === 'tripped' || !STORAGE_IDS.has(n.systemId)) continue;
        const paramIds = SYSTEM_SIZING_PARAM_MAP[n.systemId] ?? [pickBestScaleParam(n.systemId).id];
        for (const pid of paramIds) {
          if (scaleNodeParam(n, pid, stepGrowth * 1.08)) changed = true;
        }
      }
    }

    // Scale renewable + firm supply if total generation cannot cover daily demand or storage saturates
    const needMoreSupply =
      !prioritizeStorage ||
      !changed ||
      currentSim.dailyEnergyMWh < currentSim.dailyDemandMWh * 1.08 ||
      currentSim.curtailmentMWh < currentSim.gridImportMWh * 0.9;

    if (needMoreSupply && hasSupplyNodes) {
      // Scale firm backup and intermittent renewables cleanly
      for (const n of working) {
        if (n.faultMode === 'tripped') continue;
        const isSup =
          SOLAR_IDS.has(n.systemId) || WIND_IDS.has(n.systemId) || FIRM_GEN_IDS.has(n.systemId);
        if (!isSup) continue;
        const paramIds = SYSTEM_SIZING_PARAM_MAP[n.systemId] ?? [pickBestScaleParam(n.systemId).id];
        // Scale primary capacity first, secondary only if primary hit ceiling
        let primaryScaled = false;
        if (paramIds[0] && scaleNodeParam(n, paramIds[0], stepGrowth)) {
          changed = true;
          primaryScaled = true;
        }
        if (n.systemId === 'solar-pv' && paramIds[1]) {
          // Keep PV inverter capacity aligned with module count
          if (scaleNodeParam(n, paramIds[1], stepGrowth)) changed = true;
        } else if (!primaryScaled && paramIds[1]) {
          if (scaleNodeParam(n, paramIds[1], Math.min(1.18, stepGrowth))) changed = true;
        }
      }
    }

    if (!changed) break;
    currentSim = simulateBuilder24h(working, edges, profile);
  }

  const adjustments: AutoSizeSuggestion[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const orig = nodes[i];
    const next = working[i];
    const mod = SYSTEM_MODULES[orig.systemId];
    for (const def of mod.parameters) {
      const prevVal = orig.params[def.id] ?? def.defaultValue;
      const nextVal = next.params[def.id] ?? def.defaultValue;
      if (Math.abs(nextVal - prevVal) >= def.step * 0.5) {
        const isStorage = STORAGE_IDS.has(orig.systemId);
        adjustments.push({
          id: `zd-${orig.id}-${def.id}`,
          nodeId: orig.id,
          nodeLabel: orig.label,
          paramId: def.id,
          paramLabel: def.label,
          currentValue: prevVal,
          suggestedValue: nextVal,
          unit: def.unit,
          reason: isStorage
            ? 'Expands energy shifting depth to eliminate overnight/peak deficit.'
            : 'Scales active generation capacity to close 24h unserved load.',
          severity: currentSim.gridImportMWh <= 0.01 ? 'balance' : 'heavy',
        });
      }
    }
  }

  const achievable = currentSim.gridImportMWh <= 0.01 && currentSim.peakDeficitMW <= 0.01;
  let recommendationNote = '';
  if (achievable) {
    recommendationNote = `Zero unserved load achieved (${currentSim.reliabilityPct.toFixed(0)}% reliability across all 24h).`;
  } else if (!hasSupplyNodes) {
    recommendationNote = 'Add at least one generation block (Solar PV, Wind, Gas Turbine, or Nuclear) to serve demand.';
  } else if (!hasStorageNodes && beforeSim.curtailmentMWh > 0.1) {
    recommendationNote =
      'Daytime surplus exists while night deficit remains—add a Li-ion Battery or Pumped Hydro block to reach 0 MWh unserved load.';
  } else {
    recommendationNote =
      'Existing blocks reached their single-unit parameter limits. Add another generation or storage block to eliminate remaining deficit.';
  }

  return {
    alreadyZeroDeficit: false,
    achievable,
    hasSupplyNodes,
    hasStorageNodes,
    beforeSim,
    afterSim: currentSim,
    sizedNodes: working,
    adjustments,
    recommendationNote,
  };
}

/**
 * Encode/decode a Builder topology as a shareable URL hash (#b=...).
 */
export function encodeTopologyHash(topo: SavedBuilderTopology): string {
  const compact = {
    n: topo.name,
    v: topo.nodes.map((x) => ({
      i: x.id,
      s: x.systemId,
      l: x.label,
      x: Math.round(x.x),
      y: Math.round(x.y),
      p: x.params,
      f: x.faultMode && x.faultMode !== 'nominal' ? x.faultMode : undefined,
    })),
    e: topo.edges.map((x) => ({
      i: x.id,
      a: x.fromNodeId,
      b: x.fromPortId,
      c: x.toNodeId,
      d: x.toPortId,
      t: x.portType,
    })),
  };
  const json = JSON.stringify(compact);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  return `#b=${encodeURIComponent(encoded)}`;
}

export function decodeTopologyHash(rawHash: string): SavedBuilderTopology | null {
  try {
    if (!rawHash || !rawHash.startsWith('#b=')) return null;
    const decoded = decodeURIComponent(escape(atob(decodeURIComponent(rawHash.slice(3)))));
    const parsed = JSON.parse(decoded) as {
      n?: string;
      v?: Array<{ i: string; s: string; l: string; x: number; y: number; p: Record<string, number>; f?: 'derated' | 'tripped' }>;
      e?: Array<{ i: string; a: string; b: string; c: string; d: string; t: BuilderEdgeRecord['portType'] }>;
    };
    if (!Array.isArray(parsed.v) || !Array.isArray(parsed.e)) return null;
    const validNodes: BuilderNodeRecord[] = parsed.v
      .filter((x) => x.s in SYSTEM_MODULES)
      .map((x) => ({
        id: x.i,
        systemId: x.s as SystemId,
        label: x.l || SYSTEM_MODULES[x.s as SystemId].shortName,
        x: Number.isFinite(x.x) ? x.x : 80,
        y: Number.isFinite(x.y) ? x.y : 80,
        params: x.p && typeof x.p === 'object' ? x.p : {},
        faultMode: x.f ?? 'nominal',
      }));
    const idSet = new Set(validNodes.map((n) => n.id));
    const validEdges: BuilderEdgeRecord[] = parsed.e
      .filter((x) => idSet.has(x.a) && idSet.has(x.c))
      .map((x) => ({
        id: x.i,
        fromNodeId: x.a,
        fromPortId: x.b,
        toNodeId: x.c,
        toPortId: x.d,
        portType: x.t,
      }));
    return {
      id: `shared-${Date.now()}`,
      name: parsed.n || 'Shared Build',
      description: `${validNodes.length} blocks · ${validEdges.length} shared links`,
      updatedAt: 'Shared link',
      nodes: validNodes,
      edges: validEdges,
    };
  } catch {
    return null;
  }
}

export interface TopologyCompareResult {
  netA: BuilderNetworkResult;
  netB: BuilderNetworkResult;
  simA: DispatchSimulationResult;
  simB: DispatchSimulationResult;
}

export function compareTopologies(
  topoA: SavedBuilderTopology,
  topoB: SavedBuilderTopology,
  profileOrId: WeatherProfile | WeatherProfileId,
): TopologyCompareResult {
  return {
    netA: evaluateBuilderNetwork(topoA.nodes, topoA.edges),
    netB: evaluateBuilderNetwork(topoB.nodes, topoB.edges),
    simA: simulateBuilder24h(topoA.nodes, topoA.edges, profileOrId),
    simB: simulateBuilder24h(topoB.nodes, topoB.edges, profileOrId),
  };
}

export type OptimizationObjective = 'zero-deficit' | 'min-lcoe' | 'min-carbon' | 'balanced';

export interface GlobalScaleFactors {
  solarScale: number;
  windScale: number;
  storageScale: number;
  demandScale: number;
}

export function applyGlobalScaleFactors(
  nodes: BuilderNodeRecord[],
  factors: GlobalScaleFactors,
): BuilderNodeRecord[] {
  return nodes.map((n) => {
    let mult = 1;
    if (SOLAR_IDS.has(n.systemId)) mult = factors.solarScale;
    else if (WIND_IDS.has(n.systemId)) mult = factors.windScale;
    else if (STORAGE_IDS.has(n.systemId)) mult = factors.storageScale;
    else if (DEMAND_IDS.has(n.systemId)) mult = factors.demandScale;
    if (Math.abs(mult - 1) < 0.001) return n;

    const mod = SYSTEM_MODULES[n.systemId];
    const paramIds = SYSTEM_SIZING_PARAM_MAP[n.systemId] ?? [pickBestScaleParam(n.systemId).id];
    const nextParams = { ...n.params };
    for (const pid of paramIds) {
      const def = mod.parameters.find((p) => p.id === pid);
      if (!def) continue;
      const cur = n.params[def.id] ?? def.defaultValue;
      const sign = cur < 0 ? -1 : 1;
      const raw = sign * Math.max(Math.abs(cur), def.step) * mult;
      const rounded = Math.round(raw / def.step) * def.step;
      nextParams[def.id] = Math.max(def.min, Math.min(def.max, Number(rounded.toFixed(2))));
    }
    return { ...n, params: nextParams };
  });
}

export interface GlobalOptimizationResult {
  objective: OptimizationObjective;
  beforeSim: DispatchSimulationResult;
  afterSim: DispatchSimulationResult;
  sizedNodes: BuilderNodeRecord[];
  adjustments: AutoSizeSuggestion[];
  summary: string;
}

/**
 * Multi-objective solver operating on the live network topology within parameter bounds.
 */
export function computeGlobalOptimizationPlan(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profileOrId: WeatherProfile | WeatherProfileId,
  objective: OptimizationObjective,
): GlobalOptimizationResult {
  const profile = typeof profileOrId === 'string' ? getWeatherProfile(profileOrId) : profileOrId;
  const beforeSim = simulateBuilder24h(nodes, edges, profile);

  if (objective === 'zero-deficit') {
    const plan = computeZeroDeficitSizingPlan(nodes, edges, profile);
    return {
      objective,
      beforeSim,
      afterSim: plan.afterSim,
      sizedNodes: plan.sizedNodes,
      adjustments: plan.adjustments,
      summary: plan.recommendationNote,
    };
  }

  let factors: GlobalScaleFactors = { solarScale: 1, windScale: 1, storageScale: 1, demandScale: 1 };
  let summary = '';

  if (objective === 'min-carbon') {
    factors = { solarScale: 1.45, windScale: 1.4, storageScale: 1.6, demandScale: 1.0 };
    summary = 'Expands zero-carbon solar, wind, and storage shifting while holding demand flat to cut gCO₂/kWh.';
  } else if (objective === 'min-lcoe') {
    // Trim oversized storage/curtailment while preserving solid renewable yield
    const hasCurtail = beforeSim.curtailmentMWh > beforeSim.dailyDemandMWh * 0.08;
    factors = {
      solarScale: hasCurtail ? 0.88 : 1.15,
      windScale: hasCurtail ? 0.92 : 1.12,
      storageScale: hasCurtail ? 1.15 : 0.9,
      demandScale: 1.0,
    };
    summary = 'Balances capacity factor against curtailment to lower blended $/MWh cost.';
  } else {
    // Balanced: eliminate deficit if present, otherwise lightly right-size storage + clean fleet
    const baseZero = computeZeroDeficitSizingPlan(nodes, edges, profile);
    const seedNodes = baseZero.achievable || baseZero.adjustments.length > 0 ? baseZero.sizedNodes : nodes;
    const sizedNodes = applyGlobalScaleFactors(seedNodes, {
      solarScale: 1.1,
      windScale: 1.1,
      storageScale: 1.25,
      demandScale: 1.0,
    });
    const afterSim = simulateBuilder24h(sizedNodes, edges, profile);
    const adjustments: AutoSizeSuggestion[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const orig = nodes[i];
      const next = sizedNodes[i];
      const mod = SYSTEM_MODULES[orig.systemId];
      for (const def of mod.parameters) {
        const prevVal = orig.params[def.id] ?? def.defaultValue;
        const nextVal = next.params[def.id] ?? def.defaultValue;
        if (Math.abs(nextVal - prevVal) >= def.step * 0.5) {
          adjustments.push({
            id: `opt-${objective}-${orig.id}-${def.id}`,
            nodeId: orig.id,
            nodeLabel: orig.label,
            paramId: def.id,
            paramLabel: def.label,
            currentValue: prevVal,
            suggestedValue: nextVal,
            unit: def.unit,
            reason: 'Balances reliability, carbon intensity, and storage buffering.',
            severity: 'balance',
          });
        }
      }
    }
    return {
      objective,
      beforeSim,
      afterSim,
      sizedNodes,
      adjustments,
      summary: `Balanced clean mix targets ${afterSim.reliabilityPct.toFixed(0)}% reliability at ${afterSim.avgCo2GPerKwh} g/kWh.`,
    };
  }

  const sizedNodes = applyGlobalScaleFactors(nodes, factors);
  const afterSim = simulateBuilder24h(sizedNodes, edges, profile);
  const adjustments: AutoSizeSuggestion[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const orig = nodes[i];
    const next = sizedNodes[i];
    const mod = SYSTEM_MODULES[orig.systemId];
    for (const def of mod.parameters) {
      const prevVal = orig.params[def.id] ?? def.defaultValue;
      const nextVal = next.params[def.id] ?? def.defaultValue;
      if (Math.abs(nextVal - prevVal) >= def.step * 0.5) {
        adjustments.push({
          id: `opt-${objective}-${orig.id}-${def.id}`,
          nodeId: orig.id,
          nodeLabel: orig.label,
          paramId: def.id,
          paramLabel: def.label,
          currentValue: prevVal,
          suggestedValue: nextVal,
          unit: def.unit,
          reason: summary,
          severity: 'balance',
        });
      }
    }
  }

  return {
    objective,
    beforeSim,
    afterSim,
    sizedNodes,
    adjustments,
    summary,
  };
}

