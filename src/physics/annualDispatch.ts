import { evaluateBuilderNetwork } from './builderEngine';
import type { CityPreset } from './cityPresets';
import type { ImportedHourlyProfile } from './csvProfileImport';
import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';
import type { SystemId } from './types';

const SOLAR_IDS = new Set<SystemId>(['solar-pv', 'csp']);
const WIND_IDS = new Set<SystemId>(['wind', 'wind-farm']);
const SHORT_STORAGE_IDS = new Set<SystemId>(['battery', 'flywheel', 'supercapacitor', 'flow-battery']);
const SEASONAL_STORAGE_IDS = new Set<SystemId>(['pumped-hydro', 'thermal-storage', 'electrolyser', 'fuel-cell', 'synfuels']);
const FIRM_GEN_IDS = new Set<SystemId>([
  'nuclear', 'fusion', 'steam-plant', 'gas-turbine', 'ic-engine', 'chp-orc',
  'biomass', 'geothermal', 'hydro', 'tidal', 'wave',
]);
const DEMAND_IDS = new Set<SystemId>(['microgrid', 'building-ev', 'district-heating', 'transmission-grid']);

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Normalized northern-hemisphere seasonal multipliers
const MONTH_SOLAR = [0.56, 0.72, 0.94, 1.12, 1.24, 1.32, 1.34, 1.26, 1.06, 0.84, 0.62, 0.50];
const MONTH_WIND = [1.18, 1.14, 1.08, 0.98, 0.88, 0.80, 0.76, 0.82, 0.92, 1.04, 1.16, 1.24];
const MONTH_DEMAND = [1.12, 1.08, 0.96, 0.90, 0.94, 1.06, 1.18, 1.16, 0.98, 0.90, 0.96, 1.10];

export interface AnnualMonthSummary {
  month: number; // 0..11
  name: string;
  solarGWh: number;
  windGWh: number;
  firmGWh: number;
  demandGWh: number;
  curtailedGWh: number;
  unservedGWh: number;
  avgSeasonalSocPct: number;
}

export interface Annual8760Result {
  annualGenGWh: number;
  annualDemandGWh: number;
  annualSolarGWh: number;
  annualWindGWh: number;
  annualFirmGWh: number;
  annualCurtailedGWh: number;
  annualUnservedGWh: number;
  lolhHours: number; // Loss of Load Hours (> 1% deficit)
  renewableSharePct: number;
  selfSufficiencyPct: number;
  shortStorageCapMWh: number;
  seasonalStorageCapMWh: number;
  shortCyclesYr: number;
  seasonalEndSocPct: number;
  monthly: AnnualMonthSummary[];
  /** Downsampled 365-day seasonal SOC trace (0..100%) */
  dailySeasonalSoc: number[];
  /** Load Duration Curve (96 sorted percentile points) in MW */
  ldcDemandMW: number[];
  ldcNetLoadMW: number[];
  sourceLabel: string;
  elapsedMs: number;
}

export interface AnnualDispatchOptions {
  city?: CityPreset | null;
  customCsv?: ImportedHourlyProfile | null;
}

/**
 * Deterministic 8,760-hour coupled annual energy dispatch with short-duration battery
 * and long-duration seasonal storage carryover (pumped hydro / thermal / H2).
 * Supports real-world city monthly profiles and imported 24h/168h/8,760h CSV curves.
 */
export function simulateAnnual8760(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  options?: AnnualDispatchOptions,
): Annual8760Result {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const net = evaluateBuilderNetwork(nodes, edges);
  const city = options?.city ?? null;
  const csv = options?.customCsv ?? null;
  const activeMonthSolar = city?.monthlySolar ?? MONTH_SOLAR;
  const activeMonthWind = city?.monthlyWind ?? MONTH_WIND;
  const activeMonthDemand = city?.monthlyDemand ?? MONTH_DEMAND;
  const sourceLabel = csv
    ? `CSV: ${csv.fileName} (${csv.rawRows} rows)`
    : city
      ? `${city.name}, ${city.country}`
      : 'Baseline Temperate';

  let solarMW = 0;
  let windMW = 0;
  let firmMW = 0;
  let shortPowMW = 0;
  let shortCapMWh = 0;
  let seasPowMW = 0;
  let seasCapMWh = 0;
  let baseDemandMW = 0;

  for (const n of nodes) {
    const nr = net.nodeResults[n.id];
    if (!nr || nr.faultMode === 'tripped') continue;
    const mw = Math.max(0.1, nr.effectivePowerMW);

    if (SOLAR_IDS.has(n.systemId)) {
      solarMW += mw;
    } else if (WIND_IDS.has(n.systemId)) {
      windMW += mw;
    } else if (SHORT_STORAGE_IDS.has(n.systemId)) {
      shortPowMW += mw;
      shortCapMWh += mw * (n.systemId === 'flow-battery' ? 6 : n.systemId === 'battery' ? 4 : 0.5);
    } else if (SEASONAL_STORAGE_IDS.has(n.systemId)) {
      seasPowMW += mw;
      seasCapMWh += mw * (n.systemId === 'electrolyser' || n.systemId === 'synfuels' ? 120 : 24);
    } else if (FIRM_GEN_IDS.has(n.systemId)) {
      firmMW += mw;
    } else if (DEMAND_IDS.has(n.systemId)) {
      baseDemandMW += mw;
    } else {
      firmMW += mw * 0.5;
    }
  }

  const totalGenCap = solarMW + windMW + firmMW;
  if (baseDemandMW <= 0.1) baseDemandMW = Math.max(0.5, totalGenCap * 0.62);

  const hasShort = shortCapMWh > 0.05;
  const hasSeas = seasCapMWh > 0.05;
  const sRteSqrt = Math.sqrt(0.86);
  const seasRteSqrt = Math.sqrt(0.52); // H2 / long-duration thermal-pumped blend

  let shortSoc = hasShort ? shortCapMWh * 0.5 : 0;
  let seasSoc = hasSeas ? seasCapMWh * 0.55 : 0;
  let shortThroughput = 0;

  let annualSolar = 0;
  let annualWind = 0;
  let annualFirm = 0;
  let annualDemand = 0;
  let annualCurtail = 0;
  let annualUnserved = 0;
  let lolhHours = 0;

  const monthly: AnnualMonthSummary[] = [];
  const dailySeasonalSoc: number[] = [];
  const demandSamples: number[] = [];
  const netLoadSamples: number[] = [];

  let dayOfYear = 0;
  for (let m = 0; m < 12; m++) {
    const days = MONTH_DAYS[m];
    let mSol = 0;
    let mWnd = 0;
    let mFirm = 0;
    let mDem = 0;
    let mCur = 0;
    let mUns = 0;
    let mSocSum = 0;

    for (let d = 0; d < days; d++) {
      // Deterministic synoptic weather waves (multi-day cloud / wind fronts)
      const cloudWave = 0.78 + 0.22 * Math.sin(dayOfYear * 0.63 + 1.1) * Math.cos(dayOfYear * 0.19);
      const windWave = 0.68 + 0.42 * (0.5 + 0.5 * Math.sin(dayOfYear * 0.44 - 0.5));
      const weekendFactor = (dayOfYear % 7 === 5 || dayOfYear % 7 === 6) ? 0.90 : 1.03;

      for (let h = 0; h < 24; h++) {
        const hourOfYear = dayOfYear * 24 + h;
        // Diurnal solar bell (or imported CSV factor)
        const sunRaw = Math.max(0, Math.sin(((h - 5.5) / 13) * Math.PI));
        const solF =
          csv && csv.hasSolar
            ? csv.solarFactor[hourOfYear] * (csv.rawRows < 720 ? activeMonthSolar[m] : 1)
            : sunRaw * activeMonthSolar[m] * cloudWave;
        // Diurnal wind profile (or imported CSV factor)
        const windDiurnal = 0.86 + 0.22 * Math.sin(((h - 14) / 24) * Math.PI * 2);
        const wndF =
          csv && csv.hasWind
            ? csv.windFactor[hourOfYear] * (csv.rawRows < 720 ? activeMonthWind[m] : 1)
            : windDiurnal * activeMonthWind[m] * windWave;
        // Diurnal demand curve (or imported CSV factor)
        const demMorning = Math.exp(-Math.pow((h - 9) / 3.8, 2)) * 0.22;
        const demEvening = Math.exp(-Math.pow((h - 19) / 3.6, 2)) * 0.34;
        const demF =
          csv && csv.hasDemand
            ? csv.demandFactor[hourOfYear] * (csv.rawRows < 720 ? activeMonthDemand[m] : 1)
            : (0.68 + demMorning + demEvening) * activeMonthDemand[m] * weekendFactor;

        const gSol = solarMW * Math.min(1.25, solF);
        const gWnd = windMW * Math.min(1.3, wndF);
        const demand = baseDemandMW * demF;
        const ren = gSol + gWnd;
        const resAfterRen = Math.max(0, demand - ren);
        const gFirm = firmMW > 0 ? Math.min(firmMW, Math.max(firmMW * 0.2, resAfterRen)) : 0;

        let netMW = gSol + gWnd + gFirm - demand;
        let curt = 0;
        let uns = 0;

        if (netMW >= 0) {
          if (hasShort) {
            const room = Math.max(0, shortCapMWh * 0.95 - shortSoc);
            const chg = Math.min(shortPowMW, netMW, room / sRteSqrt);
            shortSoc += chg * sRteSqrt;
            shortThroughput += chg;
            netMW -= chg;
          }
          if (netMW > 0 && hasSeas) {
            const room = Math.max(0, seasCapMWh * 0.98 - seasSoc);
            const chg = Math.min(seasPowMW, netMW, room / seasRteSqrt);
            seasSoc += chg * seasRteSqrt;
            netMW -= chg;
          }
          curt = Math.max(0, netMW);
        } else {
          let def = -netMW;
          if (hasShort) {
            const avail = Math.max(0, shortSoc - shortCapMWh * 0.1);
            const dis = Math.min(shortPowMW, def, avail * sRteSqrt);
            shortSoc -= dis / sRteSqrt;
            shortThroughput += dis;
            def -= dis;
          }
          if (def > 0 && hasSeas) {
            const avail = Math.max(0, seasSoc - seasCapMWh * 0.08);
            const dis = Math.min(seasPowMW, def, avail * seasRteSqrt);
            seasSoc -= dis / seasRteSqrt;
            def -= dis;
          }
          uns = Math.max(0, def);
          if (uns > demand * 0.01) lolhHours += 1;
        }

        mSol += gSol;
        mWnd += gWnd;
        mFirm += gFirm;
        mDem += demand;
        mCur += curt;
        mUns += uns;
        mSocSum += hasSeas ? (seasSoc / seasCapMWh) * 100 : hasShort ? (shortSoc / shortCapMWh) * 100 : 0;

        // Collect every 4th hour for fast LDC sorting (2190 samples)
        if (h % 4 === 0) {
          demandSamples.push(demand);
          netLoadSamples.push(demand - ren);
        }
      }

      dailySeasonalSoc.push(
        hasSeas
          ? (seasSoc / seasCapMWh) * 100
          : hasShort
            ? (shortSoc / shortCapMWh) * 100
            : 0,
      );
      dayOfYear += 1;
    }

    annualSolar += mSol;
    annualWind += mWnd;
    annualFirm += mFirm;
    annualDemand += mDem;
    annualCurtail += mCur;
    annualUnserved += mUns;

    monthly.push({
      month: m,
      name: MONTH_NAMES[m],
      solarGWh: mSol / 1000,
      windGWh: mWnd / 1000,
      firmGWh: mFirm / 1000,
      demandGWh: mDem / 1000,
      curtailedGWh: mCur / 1000,
      unservedGWh: mUns / 1000,
      avgSeasonalSocPct: mSocSum / (days * 24),
    });
  }

  demandSamples.sort((a, b) => b - a);
  netLoadSamples.sort((a, b) => b - a);
  const sampleCount = 64;
  const ldcDemandMW: number[] = [];
  const ldcNetLoadMW: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const idx = Math.min(demandSamples.length - 1, Math.floor((i / (sampleCount - 1)) * demandSamples.length));
    ldcDemandMW.push(demandSamples[idx] ?? 0);
    ldcNetLoadMW.push(netLoadSamples[idx] ?? 0);
  }

  const totalGen = annualSolar + annualWind + annualFirm;
  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  return {
    annualGenGWh: totalGen / 1000,
    annualDemandGWh: annualDemand / 1000,
    annualSolarGWh: annualSolar / 1000,
    annualWindGWh: annualWind / 1000,
    annualFirmGWh: annualFirm / 1000,
    annualCurtailedGWh: annualCurtail / 1000,
    annualUnservedGWh: annualUnserved / 1000,
    lolhHours,
    renewableSharePct: totalGen > 0 ? Math.min(100, ((annualSolar + annualWind) / totalGen) * 100) : 0,
    selfSufficiencyPct:
      annualDemand > 0 ? Math.max(0, Math.min(100, ((annualDemand - annualUnserved) / annualDemand) * 100)) : 0,
    shortStorageCapMWh: shortCapMWh,
    seasonalStorageCapMWh: seasCapMWh,
    shortCyclesYr: hasShort ? shortThroughput / (2 * shortCapMWh) : 0,
    seasonalEndSocPct: hasSeas ? (seasSoc / seasCapMWh) * 100 : hasShort ? (shortSoc / shortCapMWh) * 100 : 0,
    monthly,
    dailySeasonalSoc,
    ldcDemandMW,
    ldcNetLoadMW,
    sourceLabel,
    elapsedMs,
  };
}
