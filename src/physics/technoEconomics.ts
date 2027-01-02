import {
  DispatchSimulationResult,
  simulateBuilder24h,
  WeatherProfile,
  WeatherProfileId,
} from './builderDispatch';
import { BuilderNetworkResult, evaluateBuilderNetwork } from './builderEngine';
import { SYSTEM_MODULES } from './catalogue';
import { BuilderEdgeRecord, BuilderNodeRecord } from './storage';
import { SystemId } from './types';

export interface EconomicAssumptions {
  discountRatePct: number; // e.g. 7%
  projectLifeYr: number; // e.g. 25 years
  carbonPriceUSDPerTon: number; // e.g. $50 / tCO2
  electricityTariffUSDPerMWh: number; // e.g. $140 / MWh
  gridImportCostUSDPerMWh: number; // e.g. $110 / MWh
  gridCarbonGPerKwh: number; // e.g. 420 gCO2/kWh baseline grid
  debtRatioPct: number; // e.g. 65% debt financing
  interestRatePct: number; // e.g. 6.0% annual nominal interest
  loanTenorYr: number; // e.g. 15-year debt amortization
  degradationPctYr: number; // e.g. 0.5%/yr output degradation
  opexEscalationPctYr: number; // e.g. 2.0%/yr O&M/fuel/carbon escalation
  tariffEscalationPctYr: number; // e.g. 1.5%/yr tariff escalation
}

export const DEFAULT_ECON_ASSUMPTIONS: EconomicAssumptions = {
  discountRatePct: 7,
  projectLifeYr: 25,
  carbonPriceUSDPerTon: 50,
  electricityTariffUSDPerMWh: 140,
  gridImportCostUSDPerMWh: 110,
  gridCarbonGPerKwh: 420,
  debtRatioPct: 65,
  interestRatePct: 6.0,
  loanTenorYr: 15,
  degradationPctYr: 0.5,
  opexEscalationPctYr: 2.0,
  tariffEscalationPctYr: 1.5,
};

interface SystemCostProfile {
  /** Overnight capital cost in $M per MW of nominal rated capacity */
  capexMPerMW: number;
  /** Fixed annual O&M in $k per MW-year */
  fixedOpexKPerMWYr: number;
  /** Variable non-fuel O&M in $ per MWh */
  varOpexPerMWh: number;
  /** Variable fuel cost in $ per MWh */
  fuelPerMWh: number;
  /** Typical operational intensity in gCO2 per kWh */
  co2GPerKwh: number;
  /** Default capacity factor used if hourly output is unavailable */
  defaultCf: number;
  /** Asset technical life in years */
  lifeYr: number;
}

// Published order-of-magnitude benchmarks (NREL ATB / Lazard / IEA ranges)
export const SYSTEM_COST_DATA: Record<SystemId, SystemCostProfile> = {
  wind: { capexMPerMW: 1.45, fixedOpexKPerMWYr: 40, varOpexPerMWh: 3, fuelPerMWh: 0, co2GPerKwh: 11, defaultCf: 0.42, lifeYr: 25 },
  'wind-farm': { capexMPerMW: 1.38, fixedOpexKPerMWYr: 36, varOpexPerMWh: 2.5, fuelPerMWh: 0, co2GPerKwh: 11, defaultCf: 0.4, lifeYr: 25 },
  'solar-pv': { capexMPerMW: 0.98, fixedOpexKPerMWYr: 18, varOpexPerMWh: 0.5, fuelPerMWh: 0, co2GPerKwh: 38, defaultCf: 0.23, lifeYr: 28 },
  csp: { capexMPerMW: 4.1, fixedOpexKPerMWYr: 65, varOpexPerMWh: 4, fuelPerMWh: 0, co2GPerKwh: 24, defaultCf: 0.46, lifeYr: 30 },
  hydro: { capexMPerMW: 2.8, fixedOpexKPerMWYr: 42, varOpexPerMWh: 2, fuelPerMWh: 0, co2GPerKwh: 10, defaultCf: 0.5, lifeYr: 40 },
  geothermal: { capexMPerMW: 3.9, fixedOpexKPerMWYr: 105, varOpexPerMWh: 4, fuelPerMWh: 0, co2GPerKwh: 35, defaultCf: 0.85, lifeYr: 30 },
  tidal: { capexMPerMW: 4.6, fixedOpexKPerMWYr: 120, varOpexPerMWh: 6, fuelPerMWh: 0, co2GPerKwh: 15, defaultCf: 0.34, lifeYr: 25 },
  wave: { capexMPerMW: 5.2, fixedOpexKPerMWYr: 140, varOpexPerMWh: 7, fuelPerMWh: 0, co2GPerKwh: 18, defaultCf: 0.3, lifeYr: 20 },
  biomass: { capexMPerMW: 3.1, fixedOpexKPerMWYr: 95, varOpexPerMWh: 6, fuelPerMWh: 38, co2GPerKwh: 120, defaultCf: 0.72, lifeYr: 25 },
  'steam-plant': { capexMPerMW: 2.9, fixedOpexKPerMWYr: 48, varOpexPerMWh: 5, fuelPerMWh: 32, co2GPerKwh: 780, defaultCf: 0.68, lifeYr: 30 },
  'gas-turbine': { capexMPerMW: 1.05, fixedOpexKPerMWYr: 22, varOpexPerMWh: 3.5, fuelPerMWh: 42, co2GPerKwh: 390, defaultCf: 0.55, lifeYr: 25 },
  'ic-engine': { capexMPerMW: 0.92, fixedOpexKPerMWYr: 28, varOpexPerMWh: 8, fuelPerMWh: 78, co2GPerKwh: 680, defaultCf: 0.38, lifeYr: 18 },
  'chp-orc': { capexMPerMW: 2.4, fixedOpexKPerMWYr: 52, varOpexPerMWh: 4, fuelPerMWh: 18, co2GPerKwh: 210, defaultCf: 0.7, lifeYr: 25 },
  nuclear: { capexMPerMW: 6.2, fixedOpexKPerMWYr: 125, varOpexPerMWh: 3, fuelPerMWh: 9, co2GPerKwh: 12, defaultCf: 0.92, lifeYr: 40 },
  fusion: { capexMPerMW: 7.5, fixedOpexKPerMWYr: 150, varOpexPerMWh: 5, fuelPerMWh: 3, co2GPerKwh: 5, defaultCf: 0.85, lifeYr: 30 },
  battery: { capexMPerMW: 1.35, fixedOpexKPerMWYr: 24, varOpexPerMWh: 2, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.25, lifeYr: 15 },
  'pumped-hydro': { capexMPerMW: 2.2, fixedOpexKPerMWYr: 26, varOpexPerMWh: 1.5, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.28, lifeYr: 40 },
  flywheel: { capexMPerMW: 1.9, fixedOpexKPerMWYr: 32, varOpexPerMWh: 2, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.18, lifeYr: 20 },
  supercapacitor: { capexMPerMW: 2.4, fixedOpexKPerMWYr: 28, varOpexPerMWh: 1.5, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.15, lifeYr: 15 },
  'thermal-storage': { capexMPerMW: 0.65, fixedOpexKPerMWYr: 14, varOpexPerMWh: 1, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.35, lifeYr: 30 },
  'flow-battery': { capexMPerMW: 1.85, fixedOpexKPerMWYr: 30, varOpexPerMWh: 2.5, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.3, lifeYr: 20 },
  electrolyser: { capexMPerMW: 1.25, fixedOpexKPerMWYr: 35, varOpexPerMWh: 3, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.55, lifeYr: 18 },
  'fuel-cell': { capexMPerMW: 2.1, fixedOpexKPerMWYr: 48, varOpexPerMWh: 4, fuelPerMWh: 55, co2GPerKwh: 15, defaultCf: 0.45, lifeYr: 15 },
  synfuels: { capexMPerMW: 1.95, fixedOpexKPerMWYr: 50, varOpexPerMWh: 5, fuelPerMWh: 15, co2GPerKwh: 20, defaultCf: 0.62, lifeYr: 25 },
  microgrid: { capexMPerMW: 0.45, fixedOpexKPerMWYr: 15, varOpexPerMWh: 1, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.6, lifeYr: 20 },
  'heat-pump': { capexMPerMW: 0.72, fixedOpexKPerMWYr: 18, varOpexPerMWh: 1.5, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.45, lifeYr: 18 },
  'transmission-grid': { capexMPerMW: 0.25, fixedOpexKPerMWYr: 8, varOpexPerMWh: 0.5, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.65, lifeYr: 35 },
  'building-ev': { capexMPerMW: 0.35, fixedOpexKPerMWYr: 10, varOpexPerMWh: 1, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.4, lifeYr: 20 },
  'district-heating': { capexMPerMW: 0.55, fixedOpexKPerMWYr: 14, varOpexPerMWh: 1, fuelPerMWh: 0, co2GPerKwh: 0, defaultCf: 0.48, lifeYr: 35 },
  'energy-planning': { capexMPerMW: 1.1, fixedOpexKPerMWYr: 25, varOpexPerMWh: 2, fuelPerMWh: 10, co2GPerKwh: 180, defaultCf: 0.6, lifeYr: 25 },
};

export function capitalRecoveryFactor(ratePct: number, years: number): number {
  const r = Math.max(0.001, ratePct / 100);
  const n = Math.max(1, years);
  const pow = Math.pow(1 + r, n);
  return (r * pow) / (pow - 1);
}

export interface BlockEconomics {
  nodeId: string;
  label: string;
  systemId: SystemId;
  ratedMW: number;
  capexMUSD: number;
  annualFixedOpexMUSD: number;
  annualVarFuelMUSD: number;
  annualCarbonCostMUSD: number;
  annualEnergyMWh: number;
  lcoeBaseUSDPerMWh: number;
  lcoeWithCarbonUSDPerMWh: number;
  shareOfCapexPct: number;
}

export interface MonthlyCashflowRow {
  month: number; // 1..240
  year: number; // 1..20
  monthInYear: number; // 1..12
  label: string; // e.g. "Y1 M1"
  energyMWh: number;
  revenueMUSD: number;
  opexMUSD: number; // fixed + var + fuel + grid import
  carbonCostMUSD: number;
  cfadsMUSD: number; // Cash Flow Available for Debt Service
  debtInterestMUSD: number;
  debtPrincipalMUSD: number;
  debtServiceMUSD: number;
  dscr: number | null; // null when debtService == 0
  netEquityCashMUSD: number;
  cumulativeEquityCashMUSD: number;
  discountedEquityCashMUSD: number;
  cumulativeEquityNpvMUSD: number;
  cumulativeProjectNpvMUSD: number;
  remainingDebtMUSD: number;
}

export interface AnnualCashflowRow {
  year: number;
  energyMWh: number;
  revenueMUSD: number;
  opexMUSD: number;
  carbonCostMUSD: number;
  cfadsMUSD: number;
  debtInterestMUSD: number;
  debtPrincipalMUSD: number;
  debtServiceMUSD: number;
  avgDscr: number | null;
  minDscr: number | null;
  netEquityCashMUSD: number;
  cumulativeEquityCashMUSD: number;
  cumulativeEquityNpvMUSD: number;
  cumulativeProjectNpvMUSD: number;
  endingDebtMUSD: number;
}

export interface CashflowProjection20Yr {
  totalCapexMUSD: number;
  equityInvestmentMUSD: number;
  debtPrincipalTotalMUSD: number;
  monthlyDebtPaymentMUSD: number;
  loanTenorMonths: number;
  minDscr: number | null;
  avgDscr: number | null;
  dscrCovenantBreachMonths: number; // count of months in tenor with DSCR < 1.20
  equityNpv20YrMUSD: number;
  projectNpv20YrMUSD: number;
  equityPaybackMonth: number | null; // 1..240 or null if unrecovered
  equityIrrAnnualPct: number | null;
  months: MonthlyCashflowRow[];
  annual: AnnualCashflowRow[];
}

export interface NetworkEconomicsResult {
  totalCapexMUSD: number;
  annualCapexEqMUSD: number;
  annualFixedOpexMUSD: number;
  annualVarOpexMUSD: number;
  annualFuelMUSD: number;
  annualGridImportCostMUSD: number;
  annualCarbonCostMUSD: number;
  annualTotalCostMUSD: number;
  annualRevenueMUSD: number;
  annualNetCashMUSD: number;
  annualEnergyMWh: number;
  annualServedMWh: number;
  lcoeBaseUSDPerMWh: number;
  lcoeWithCarbonUSDPerMWh: number;
  fossilBaselineLcoeUSDPerMWh: number;
  simplePaybackYr: number;
  npvMUSD: number;
  abatedCo2TonsYr: number;
  perBlock: BlockEconomics[];
  carbonSweep: { price: number; buildLcoe: number; fossilLcoe: number }[];
  cashflow20Yr: CashflowProjection20Yr;
}

export function evaluateNetworkEconomics(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  dispatchSim: DispatchSimulationResult,
  assumptions: EconomicAssumptions,
): NetworkEconomicsResult {
  const net = evaluateBuilderNetwork(nodes, edges);
  const crf = capitalRecoveryFactor(assumptions.discountRatePct, assumptions.projectLifeYr);

  let totalCapexMUSD = 0;
  let annualFixedOpexMUSD = 0;
  let annualVarOpexMUSD = 0;
  let annualFuelMUSD = 0;
  let annualCarbonCostMUSD = 0;
  let totalBlockEnergyMWh = 0;

  const rawBlocks: Omit<BlockEconomics, 'shareOfCapexPct'>[] = [];

  for (const n of nodes) {
    const cost = SYSTEM_COST_DATA[n.systemId];
    const nr = net.nodeResults[n.id];
    const ratedMW = Math.max(0.05, nr?.primaryPowerMW ?? 0.5);
    const activeScale = nr?.faultMode === 'tripped' ? 0 : nr?.faultMode === 'derated' ? 0.5 : 1;

    const capexMUSD = ratedMW * cost.capexMPerMW;
    const annualEnergyMWh = ratedMW * cost.defaultCf * 8760 * activeScale;
    const blkFixedMUSD = (ratedMW * cost.fixedOpexKPerMWYr) / 1000;
    const blkVarMUSD = (annualEnergyMWh * cost.varOpexPerMWh) / 1e6;
    const blkFuelMUSD = (annualEnergyMWh * cost.fuelPerMWh) / 1e6;
    const blkCarbonTons = (annualEnergyMWh * cost.co2GPerKwh) / 1000;
    const blkCarbonCostMUSD = (blkCarbonTons * assumptions.carbonPriceUSDPerTon) / 1e6;
    const blkCrf = capitalRecoveryFactor(assumptions.discountRatePct, Math.min(assumptions.projectLifeYr, cost.lifeYr));
    const blkAnnBase = capexMUSD * blkCrf + blkFixedMUSD + blkVarMUSD + blkFuelMUSD;
    const lcoeBase = annualEnergyMWh > 1 ? (blkAnnBase * 1e6) / annualEnergyMWh : 0;
    const lcoeCarb = annualEnergyMWh > 1 ? ((blkAnnBase + blkCarbonCostMUSD) * 1e6) / annualEnergyMWh : 0;

    totalCapexMUSD += capexMUSD;
    annualFixedOpexMUSD += blkFixedMUSD;
    annualVarOpexMUSD += blkVarMUSD;
    annualFuelMUSD += blkFuelMUSD;
    annualCarbonCostMUSD += blkCarbonCostMUSD;
    totalBlockEnergyMWh += annualEnergyMWh;

    rawBlocks.push({
      nodeId: n.id,
      label: n.label,
      systemId: n.systemId,
      ratedMW,
      capexMUSD,
      annualFixedOpexMUSD: blkFixedMUSD,
      annualVarFuelMUSD: blkVarMUSD + blkFuelMUSD,
      annualCarbonCostMUSD: blkCarbonCostMUSD,
      annualEnergyMWh,
      lcoeBaseUSDPerMWh: lcoeBase,
      lcoeWithCarbonUSDPerMWh: lcoeCarb,
    });
  }

  const perBlock: BlockEconomics[] = rawBlocks
    .map((b) => ({
      ...b,
      shareOfCapexPct: totalCapexMUSD > 0 ? (b.capexMUSD / totalCapexMUSD) * 100 : 0,
    }))
    .sort((a, b) => b.capexMUSD - a.capexMUSD);

  // Use 24h dispatch scaled to annual (×365) when positive for realism
  const annualEnergyMWh =
    dispatchSim.dailyEnergyMWh > 0.1
      ? dispatchSim.dailyEnergyMWh * 365
      : Math.max(1, totalBlockEnergyMWh);
  const annualDemandMWh =
    dispatchSim.dailyDemandMWh > 0.1 ? dispatchSim.dailyDemandMWh * 365 : annualEnergyMWh;
  const annualGridImportMWh = dispatchSim.gridImportMWh * 365;
  const annualGridImportCostMUSD = (annualGridImportMWh * assumptions.gridImportCostUSDPerMWh) / 1e6;

  // Total energy delivered by the build + grid imports (keeps numerator and denominator consistent)
  const annualServedMWh = Math.max(1, annualEnergyMWh + annualGridImportMWh, annualDemandMWh);

  // Use blended dispatch carbon intensity (tCO2/yr)
  const buildCo2TonsYr = (annualServedMWh * dispatchSim.avgCo2GPerKwh) / 1000;
  const netCarbonCostMUSD = (buildCo2TonsYr * assumptions.carbonPriceUSDPerTon) / 1e6;
  const baselineCo2TonsYr = (annualServedMWh * assumptions.gridCarbonGPerKwh) / 1000;
  const abatedCo2TonsYr = Math.max(0, baselineCo2TonsYr - buildCo2TonsYr);

  const annualCapexEqMUSD = totalCapexMUSD * crf;
  const annualTotalBaseCostMUSD =
    annualCapexEqMUSD + annualFixedOpexMUSD + annualVarOpexMUSD + annualFuelMUSD + annualGridImportCostMUSD;
  const annualTotalCostMUSD = annualTotalBaseCostMUSD + netCarbonCostMUSD;

  const lcoeBaseUSDPerMWh = (annualTotalBaseCostMUSD * 1e6) / annualServedMWh;
  const lcoeWithCarbonUSDPerMWh = (annualTotalCostMUSD * 1e6) / annualServedMWh;

  const fossilBaseLcoe = 92; // typical CCGT/grid reference ($/MWh)
  const fossilBaselineLcoeUSDPerMWh =
    fossilBaseLcoe + (assumptions.gridCarbonGPerKwh / 1000) * assumptions.carbonPriceUSDPerTon;

  const annualRevenueMUSD = (annualServedMWh * assumptions.electricityTariffUSDPerMWh) / 1e6;
  const annualOpCashCostMUSD =
    annualFixedOpexMUSD + annualVarOpexMUSD + annualFuelMUSD + annualGridImportCostMUSD + netCarbonCostMUSD;
  const annualNetCashMUSD = annualRevenueMUSD - annualOpCashCostMUSD;
  const simplePaybackYr =
    annualNetCashMUSD > 0.01 ? Math.min(50, totalCapexMUSD / annualNetCashMUSD) : 50;
  const pvFactor = 1 / crf;
  const npvMUSD = annualNetCashMUSD * pvFactor - totalCapexMUSD;

  const carbonSweep: { price: number; buildLcoe: number; fossilLcoe: number }[] = [];
  for (let price = 0; price <= 250; price += 25) {
    const buildLcoe = lcoeBaseUSDPerMWh + (dispatchSim.avgCo2GPerKwh / 1000) * price;
    const fossilLcoe = fossilBaseLcoe + (assumptions.gridCarbonGPerKwh / 1000) * price;
    carbonSweep.push({ price, buildLcoe, fossilLcoe });
  }

  const cashflow20Yr = computeMonthlyCashflowProjection({
    totalCapexMUSD,
    annualServedMWh,
    annualRevenueMUSD,
    annualFixedOpexMUSD,
    annualVarAndGridMUSD: annualVarOpexMUSD + annualFuelMUSD + annualGridImportCostMUSD,
    annualCarbonCostMUSD: netCarbonCostMUSD > 0 ? netCarbonCostMUSD : annualCarbonCostMUSD,
    assumptions,
  });

  return {
    totalCapexMUSD,
    annualCapexEqMUSD,
    annualFixedOpexMUSD,
    annualVarOpexMUSD,
    annualFuelMUSD,
    annualGridImportCostMUSD,
    annualCarbonCostMUSD: netCarbonCostMUSD > 0 ? netCarbonCostMUSD : annualCarbonCostMUSD,
    annualTotalCostMUSD,
    annualRevenueMUSD,
    annualNetCashMUSD,
    annualEnergyMWh,
    annualServedMWh,
    lcoeBaseUSDPerMWh,
    lcoeWithCarbonUSDPerMWh,
    fossilBaselineLcoeUSDPerMWh,
    simplePaybackYr,
    npvMUSD,
    abatedCo2TonsYr,
    perBlock,
    carbonSweep,
    cashflow20Yr,
  };
}

// Normalized 12-month seasonality curve (mean = 1.00) representing shoulder lows & summer/winter peaks
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SEASONAL_GEN_FACTORS = [0.84, 0.9, 0.98, 1.02, 1.09, 1.14, 1.16, 1.12, 1.03, 0.95, 0.89, 0.88];
const SEASONAL_OPEX_FACTORS = [1.03, 1.01, 0.98, 0.99, 1.0, 1.01, 1.02, 1.02, 0.99, 0.98, 0.98, 0.99];

function solveMonthlyIrrAnnualPct(cashflows: number[]): number | null {
  // cashflows[0] is t=0 initial outflow (negative), cashflows[1..240] are monthly equity cashflows
  const npvAt = (rAnnual: number) => {
    const rm = Math.pow(1 + rAnnual, 1 / 12) - 1;
    let sum = 0;
    let disc = 1;
    for (let i = 0; i < cashflows.length; i++) {
      sum += cashflows[i] / disc;
      disc *= 1 + rm;
    }
    return sum;
  };
  let lo = -0.35;
  let hi = 1.5;
  let fLo = npvAt(lo);
  let fHi = npvAt(hi);
  if (!Number.isFinite(fLo) || !Number.isFinite(fHi) || fLo * fHi > 0) return null;
  for (let iter = 0; iter < 48; iter++) {
    const mid = (lo + hi) / 2;
    const fMid = npvAt(mid);
    if (Math.abs(fMid) < 1e-5) return mid * 100;
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return ((lo + hi) / 2) * 100;
}

export function computeMonthlyCashflowProjection(input: {
  totalCapexMUSD: number;
  annualServedMWh: number;
  annualRevenueMUSD: number;
  annualFixedOpexMUSD: number;
  annualVarAndGridMUSD: number;
  annualCarbonCostMUSD: number;
  assumptions: EconomicAssumptions;
  skipIrr?: boolean;
}): CashflowProjection20Yr {
  const TOTAL_MONTHS = 240;
  const a = input.assumptions;
  const debtRatio = Math.max(0, Math.min(0.85, (a.debtRatioPct ?? 65) / 100));
  const annualRate = Math.max(0.001, (a.interestRatePct ?? 6) / 100);
  const monthlyRate = annualRate / 12;
  const loanTenorYr = Math.max(1, Math.min(20, Math.round(a.loanTenorYr ?? 15)));
  const loanTenorMonths = debtRatio > 0 ? loanTenorYr * 12 : 0;
  const annualDisc = Math.max(0.001, (a.discountRatePct ?? 7) / 100);
  const monthlyDisc = Math.pow(1 + annualDisc, 1 / 12) - 1;
  const degRate = Math.max(0, Math.min(0.05, (a.degradationPctYr ?? 0.5) / 100));
  const opexEsc = Math.max(0, Math.min(0.08, (a.opexEscalationPctYr ?? 2.0) / 100));
  const tariffEsc = Math.max(0, Math.min(0.08, (a.tariffEscalationPctYr ?? 1.5) / 100));

  const totalCapexMUSD = Math.max(0, input.totalCapexMUSD);
  const debtPrincipalTotalMUSD = totalCapexMUSD * debtRatio;
  const equityInvestmentMUSD = totalCapexMUSD - debtPrincipalTotalMUSD;

  // Standard level monthly amortizing debt payment (PMT)
  const monthlyDebtPaymentMUSD =
    loanTenorMonths > 0
      ? (debtPrincipalTotalMUSD * monthlyRate * Math.pow(1 + monthlyRate, loanTenorMonths)) /
        (Math.pow(1 + monthlyRate, loanTenorMonths) - 1)
      : 0;

  let remainingDebt = debtPrincipalTotalMUSD;
  let cumEqCash = -equityInvestmentMUSD;
  let cumEqNpv = -equityInvestmentMUSD;
  let cumProjNpv = -totalCapexMUSD;
  let equityPaybackMonth: number | null = equityInvestmentMUSD <= 0 ? 1 : null;

  let minDscr: number | null = null;
  let dscrSum = 0;
  let dscrCount = 0;
  let dscrCovenantBreachMonths = 0;

  const months: MonthlyCashflowRow[] = [];
  const irrSeries: number[] = [-equityInvestmentMUSD];

  for (let m = 1; m <= TOTAL_MONTHS; m++) {
    const year = Math.ceil(m / 12);
    const monthInYear = ((m - 1) % 12) + 1;
    const tYr = (m - 1) / 12;

    const sGen = SEASONAL_GEN_FACTORS[monthInYear - 1];
    const sOpex = SEASONAL_OPEX_FACTORS[monthInYear - 1];

    const degFactor = Math.pow(1 - degRate, tYr);
    const tariffFactor = Math.pow(1 + tariffEsc, tYr);
    const opexFactor = Math.pow(1 + opexEsc, tYr);

    const energyMWh = (input.annualServedMWh / 12) * sGen * degFactor;
    const revenueMUSD = (input.annualRevenueMUSD / 12) * sGen * degFactor * tariffFactor;
    const fixedOpexMo = (input.annualFixedOpexMUSD / 12) * sOpex * opexFactor;
    const varOpexMo = (input.annualVarAndGridMUSD / 12) * sGen * degFactor * opexFactor;
    const opexMUSD = fixedOpexMo + varOpexMo;
    const carbonCostMUSD = (input.annualCarbonCostMUSD / 12) * sGen * degFactor * opexFactor;
    const cfadsMUSD = revenueMUSD - opexMUSD - carbonCostMUSD;

    let debtInterestMUSD = 0;
    let debtPrincipalMUSD = 0;
    let debtServiceMUSD = 0;
    let dscr: number | null = null;

    if (m <= loanTenorMonths && remainingDebt > 1e-6) {
      debtInterestMUSD = remainingDebt * monthlyRate;
      debtPrincipalMUSD = Math.min(remainingDebt, Math.max(0, monthlyDebtPaymentMUSD - debtInterestMUSD));
      debtServiceMUSD = debtInterestMUSD + debtPrincipalMUSD;
      remainingDebt = Math.max(0, remainingDebt - debtPrincipalMUSD);

      dscr = debtServiceMUSD > 1e-6 ? cfadsMUSD / debtServiceMUSD : null;
      if (dscr !== null && Number.isFinite(dscr)) {
        if (minDscr === null || dscr < minDscr) minDscr = dscr;
        dscrSum += dscr;
        dscrCount += 1;
        if (dscr < 1.2) dscrCovenantBreachMonths += 1;
      }
    }

    const netEquityCashMUSD = cfadsMUSD - debtServiceMUSD;
    const discountFactor = Math.pow(1 + monthlyDisc, m);
    const discountedEquityCashMUSD = netEquityCashMUSD / discountFactor;
    const discountedProjCashMUSD = cfadsMUSD / discountFactor;

    cumEqCash += netEquityCashMUSD;
    cumEqNpv += discountedEquityCashMUSD;
    cumProjNpv += discountedProjCashMUSD;

    if (equityPaybackMonth === null && cumEqCash >= 0) {
      equityPaybackMonth = m;
    }

    irrSeries.push(netEquityCashMUSD);

    months.push({
      month: m,
      year,
      monthInYear,
      label: `Y${year} ${MONTH_NAMES[monthInYear - 1]}`,
      energyMWh,
      revenueMUSD,
      opexMUSD,
      carbonCostMUSD,
      cfadsMUSD,
      debtInterestMUSD,
      debtPrincipalMUSD,
      debtServiceMUSD,
      dscr,
      netEquityCashMUSD,
      cumulativeEquityCashMUSD: cumEqCash,
      discountedEquityCashMUSD,
      cumulativeEquityNpvMUSD: cumEqNpv,
      cumulativeProjectNpvMUSD: cumProjNpv,
      remainingDebtMUSD: remainingDebt,
    });
  }

  const annual: AnnualCashflowRow[] = [];
  for (let y = 1; y <= 20; y++) {
    const slice = months.slice((y - 1) * 12, y * 12);
    const dscrVals = slice.map((r) => r.dscr).filter((v): v is number => v !== null);
    const last = slice[slice.length - 1];
    annual.push({
      year: y,
      energyMWh: slice.reduce((s, r) => s + r.energyMWh, 0),
      revenueMUSD: slice.reduce((s, r) => s + r.revenueMUSD, 0),
      opexMUSD: slice.reduce((s, r) => s + r.opexMUSD, 0),
      carbonCostMUSD: slice.reduce((s, r) => s + r.carbonCostMUSD, 0),
      cfadsMUSD: slice.reduce((s, r) => s + r.cfadsMUSD, 0),
      debtInterestMUSD: slice.reduce((s, r) => s + r.debtInterestMUSD, 0),
      debtPrincipalMUSD: slice.reduce((s, r) => s + r.debtPrincipalMUSD, 0),
      debtServiceMUSD: slice.reduce((s, r) => s + r.debtServiceMUSD, 0),
      avgDscr: dscrVals.length > 0 ? dscrVals.reduce((s, v) => s + v, 0) / dscrVals.length : null,
      minDscr: dscrVals.length > 0 ? Math.min(...dscrVals) : null,
      netEquityCashMUSD: slice.reduce((s, r) => s + r.netEquityCashMUSD, 0),
      cumulativeEquityCashMUSD: last.cumulativeEquityCashMUSD,
      cumulativeEquityNpvMUSD: last.cumulativeEquityNpvMUSD,
      cumulativeProjectNpvMUSD: last.cumulativeProjectNpvMUSD,
      endingDebtMUSD: last.remainingDebtMUSD,
    });
  }

  return {
    totalCapexMUSD,
    equityInvestmentMUSD,
    debtPrincipalTotalMUSD,
    monthlyDebtPaymentMUSD,
    loanTenorMonths,
    minDscr,
    avgDscr: dscrCount > 0 ? dscrSum / dscrCount : null,
    dscrCovenantBreachMonths,
    equityNpv20YrMUSD: cumEqNpv,
    projectNpv20YrMUSD: cumProjNpv,
    equityPaybackMonth,
    equityIrrAnnualPct:
      !input.skipIrr && equityInvestmentMUSD > 0.01 ? solveMonthlyIrrAnnualPct(irrSeries) : null,
    months,
    annual,
  };
}

export interface MonteCarloConfig {
  trials: 250 | 500 | 1000 | 2000;
  capexStdPct: number; // e.g. 12%
  resourceStdPct: number; // e.g. 10%
  tariffStdPct: number; // e.g. 15%
  seed: number;
}

export const DEFAULT_MONTE_CARLO_CONFIG: MonteCarloConfig = {
  trials: 1000,
  capexStdPct: 12,
  resourceStdPct: 10,
  tariffStdPct: 15,
  seed: 42,
};

export interface HistogramBin {
  from: number;
  to: number;
  mid: number;
  count: number;
}

export interface MetricPercentiles {
  p5: number;
  p10: number;
  p50: number;
  p90: number;
  p95: number;
  mean: number;
  std: number;
  min: number;
  max: number;
  histogram: HistogramBin[];
  cdf: { x: number; p: number }[];
}

export interface RiskDriver {
  key: 'capex' | 'resource' | 'tariff';
  label: string;
  correlation: number; // Pearson r with Equity NPV
  lowNpvMUSD: number; // deterministic -1σ NPV
  highNpvMUSD: number; // deterministic +1σ NPV
}

export interface MonteCarloResult {
  trials: number;
  elapsedMs: number;
  npv: MetricPercentiles;
  lcoe: MetricPercentiles;
  minDscr: MetricPercentiles | null;
  probPositiveNpvPct: number;
  probDscrAbove120Pct: number | null;
  probDscrAbove100Pct: number | null;
  var95DownsideMUSD: number; // max(0, P50 - P5)
  drivers: RiskDriver[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNormal(rand: () => number): number {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (base + 1 < sorted.length) return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  return sorted[base];
}

function summarizeDistribution(raw: number[], binCount = 24): MetricPercentiles {
  const sorted = [...raw].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0] ?? 0;
  const max = sorted[n - 1] ?? 0;
  const mean = n > 0 ? sorted.reduce((s, v) => s + v, 0) / n : 0;
  const variance = n > 1 ? sorted.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (n - 1) : 0;
  const std = Math.sqrt(variance);

  const span = Math.max(1e-6, max - min);
  const step = span / binCount;
  const histogram: HistogramBin[] = Array.from({ length: binCount }, (_, i) => ({
    from: min + i * step,
    to: min + (i + 1) * step,
    mid: min + (i + 0.5) * step,
    count: 0,
  }));
  for (const v of sorted) {
    const idx = Math.max(0, Math.min(binCount - 1, Math.floor((v - min) / step)));
    histogram[idx].count += 1;
  }

  // Downsampled CDF points for smooth SVG S-curve
  const cdfPts = 40;
  const cdf: { x: number; p: number }[] = [];
  for (let i = 0; i <= cdfPts; i++) {
    const p = i / cdfPts;
    cdf.push({ x: quantile(sorted, p), p: p * 100 });
  }

  return {
    p5: quantile(sorted, 0.05),
    p10: quantile(sorted, 0.1),
    p50: quantile(sorted, 0.5),
    p90: quantile(sorted, 0.9),
    p95: quantile(sorted, 0.95),
    mean,
    std,
    min,
    max,
    histogram,
    cdf,
  };
}

function pearsonCorr(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const ax = xs[i] - mx;
    const ay = ys[i] - my;
    num += ax * ay;
    dx += ax * ax;
    dy += ay * ay;
  }
  const denom = Math.sqrt(dx * dy);
  return denom > 1e-9 ? num / denom : 0;
}

function evalFastProjectFinance(
  tCapex: number,
  tServed: number,
  tRev: number,
  baseFixedOpex: number,
  tVarAndGrid: number,
  tCarbon: number,
  assumptions: EconomicAssumptions,
): { equityNpv: number; minDscr: number | null } {
  const debtRatio = Math.max(0, Math.min(0.85, (assumptions.debtRatioPct ?? 65) / 100));
  const annualRate = Math.max(0.001, (assumptions.interestRatePct ?? 6) / 100);
  const monthlyRate = annualRate / 12;
  const loanTenorYr = Math.max(1, Math.min(20, Math.round(assumptions.loanTenorYr ?? 15)));
  const loanTenorMonths = debtRatio > 0 ? loanTenorYr * 12 : 0;
  const annualDisc = Math.max(0.001, (assumptions.discountRatePct ?? 7) / 100);
  const monthlyDisc = Math.pow(1 + annualDisc, 1 / 12) - 1;
  const degStep = Math.pow(1 - Math.max(0, Math.min(0.05, (assumptions.degradationPctYr ?? 0.5) / 100)), 1 / 12);
  const opexStep = Math.pow(1 + Math.max(0, Math.min(0.08, (assumptions.opexEscalationPctYr ?? 2.0) / 100)), 1 / 12);
  const tarStep = Math.pow(1 + Math.max(0, Math.min(0.08, (assumptions.tariffEscalationPctYr ?? 1.5) / 100)), 1 / 12);
  const discStep = 1 + monthlyDisc;

  const debtPrincipal = tCapex * debtRatio;
  const equityInv = tCapex - debtPrincipal;
  const pmt =
    loanTenorMonths > 0
      ? (debtPrincipal * monthlyRate * Math.pow(1 + monthlyRate, loanTenorMonths)) /
        (Math.pow(1 + monthlyRate, loanTenorMonths) - 1)
      : 0;

  let remDebt = debtPrincipal;
  let cumEqNpv = -equityInv;
  let minDscr: number | null = null;

  let degF = 1;
  let opexF = 1;
  let tarF = 1;
  let discF = discStep;
  const revMo0 = tRev / 12;
  const fixMo0 = baseFixedOpex / 12;
  const varMo0 = tVarAndGrid / 12;
  const carbMo0 = tCarbon / 12;

  for (let m = 1; m <= 240; m++) {
    const mi = (m - 1) % 12;
    const sGen = SEASONAL_GEN_FACTORS[mi];
    const sOpex = SEASONAL_OPEX_FACTORS[mi];

    const revMo = revMo0 * sGen * degF * tarF;
    const opexMo = fixMo0 * sOpex * opexF + varMo0 * sGen * degF * opexF;
    const carbMo = carbMo0 * sGen * degF * opexF;
    const cfads = revMo - opexMo - carbMo;

    let debtSvc = 0;
    if (m <= loanTenorMonths && remDebt > 1e-6) {
      const interest = remDebt * monthlyRate;
      const principal = Math.min(remDebt, Math.max(0, pmt - interest));
      debtSvc = interest + principal;
      remDebt -= principal;
      if (debtSvc > 1e-6) {
        const dscr = cfads / debtSvc;
        if (Number.isFinite(dscr) && (minDscr === null || dscr < minDscr)) {
          minDscr = dscr;
        }
      }
    }

    cumEqNpv += (cfads - debtSvc) / discF;
    degF *= degStep;
    opexF *= opexStep;
    tarF *= tarStep;
    discF *= discStep;
  }

  void tServed;
  return { equityNpv: cumEqNpv, minDscr };
}

export function runMonteCarloSimulation(
  economics: NetworkEconomicsResult,
  assumptions: EconomicAssumptions,
  config: MonteCarloConfig,
): MonteCarloResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rand = mulberry32(config.seed);
  const crf = capitalRecoveryFactor(assumptions.discountRatePct, assumptions.projectLifeYr);

  const baseCapex = economics.totalCapexMUSD;
  const baseServedMWh = Math.max(1, economics.annualServedMWh);
  const baseFixedOpex = economics.annualFixedOpexMUSD;
  const baseVarAndGrid =
    economics.annualVarOpexMUSD + economics.annualFuelMUSD + economics.annualGridImportCostMUSD;
  const baseCarbonCost = economics.annualCarbonCostMUSD;
  const baseRevenue = economics.annualRevenueMUSD;

  const capStd = Math.max(0, config.capexStdPct) / 100;
  const resStd = Math.max(0, config.resourceStdPct) / 100;
  const tarStd = Math.max(0, config.tariffStdPct) / 100;

  const npvArr: number[] = [];
  const lcoeArr: number[] = [];
  const dscrArr: number[] = [];
  const capSamples: number[] = [];
  const resSamples: number[] = [];
  const tarSamples: number[] = [];

  let positiveNpvCount = 0;
  let dscrAbove120Count = 0;
  let dscrAbove100Count = 0;

  for (let i = 0; i < config.trials; i++) {
    const capMult = Math.max(0.55, Math.min(1.85, 1 + sampleNormal(rand) * capStd));
    const resMult = Math.max(0.45, Math.min(1.6, 1 + sampleNormal(rand) * resStd));
    const tarMult = Math.max(0.35, Math.min(2.0, 1 + sampleNormal(rand) * tarStd));

    capSamples.push(capMult);
    resSamples.push(resMult);
    tarSamples.push(tarMult);

    const tCapex = baseCapex * capMult;
    const tServed = baseServedMWh * resMult;
    const tVarAndGrid = baseVarAndGrid * resMult;
    const tCarbon = baseCarbonCost * resMult;
    const tRev = baseRevenue * resMult * tarMult;

    const annCost = tCapex * crf + baseFixedOpex + tVarAndGrid + tCarbon;
    const tLcoe = (annCost * 1e6) / Math.max(1, tServed);

    const { equityNpv, minDscr } = evalFastProjectFinance(
      tCapex,
      tServed,
      tRev,
      baseFixedOpex,
      tVarAndGrid,
      tCarbon,
      assumptions,
    );

    npvArr.push(equityNpv);
    lcoeArr.push(tLcoe);
    if (equityNpv >= 0) positiveNpvCount += 1;

    if (minDscr !== null && Number.isFinite(minDscr)) {
      dscrArr.push(minDscr);
      if (minDscr >= 1.2) dscrAbove120Count += 1;
      if (minDscr >= 1.0) dscrAbove100Count += 1;
    }
  }

  // Deterministic ±1σ tornado swing around the base case
  const evalSwingNpv = (capMult: number, resMult: number, tarMult: number) =>
    evalFastProjectFinance(
      baseCapex * capMult,
      baseServedMWh * resMult,
      baseRevenue * resMult * tarMult,
      baseFixedOpex,
      baseVarAndGrid * resMult,
      baseCarbonCost * resMult,
      assumptions,
    ).equityNpv;

  const drivers: RiskDriver[] = [
    {
      key: 'capex' as const,
      label: `Capital Cost (±${config.capexStdPct}%)`,
      correlation: pearsonCorr(capSamples, npvArr),
      lowNpvMUSD: evalSwingNpv(1 + capStd, 1, 1),
      highNpvMUSD: evalSwingNpv(Math.max(0.55, 1 - capStd), 1, 1),
    },
    {
      key: 'resource' as const,
      label: `Solar/Wind Resource (±${config.resourceStdPct}%)`,
      correlation: pearsonCorr(resSamples, npvArr),
      lowNpvMUSD: evalSwingNpv(1, Math.max(0.45, 1 - resStd), 1),
      highNpvMUSD: evalSwingNpv(1, 1 + resStd, 1),
    },
    {
      key: 'tariff' as const,
      label: `Electricity Tariff (±${config.tariffStdPct}%)`,
      correlation: pearsonCorr(tarSamples, npvArr),
      lowNpvMUSD: evalSwingNpv(1, 1, Math.max(0.35, 1 - tarStd)),
      highNpvMUSD: evalSwingNpv(1, 1, 1 + tarStd),
    },
  ].sort(
    (a, b) =>
      Math.abs(b.highNpvMUSD - b.lowNpvMUSD) - Math.abs(a.highNpvMUSD - a.lowNpvMUSD),
  );

  const npvStats = summarizeDistribution(npvArr);
  const lcoeStats = summarizeDistribution(lcoeArr);
  const hasDscr = dscrArr.length > 0;
  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  return {
    trials: config.trials,
    elapsedMs,
    npv: npvStats,
    lcoe: lcoeStats,
    minDscr: hasDscr ? summarizeDistribution(dscrArr) : null,
    probPositiveNpvPct: (positiveNpvCount / Math.max(1, config.trials)) * 100,
    probDscrAbove120Pct: hasDscr ? (dscrAbove120Count / dscrArr.length) * 100 : null,
    probDscrAbove100Pct: hasDscr ? (dscrAbove100Count / dscrArr.length) * 100 : null,
    var95DownsideMUSD: Math.max(0, npvStats.p50 - npvStats.p5),
    drivers,
  };
}

export type SweepMetric = 'lcoe' | 'carbon' | 'selfSuff' | 'efficiency' | 'payback';

export interface SensitivityGridResult {
  xValues: number[];
  yValues: number[];
  matrix: number[][]; // [rowY][colX]
  minVal: number;
  maxVal: number;
  bestCell: { row: number; col: number; xVal: number; yVal: number; metricVal: number };
  higherIsBetter: boolean;
  unit: string;
}

export function computeSensitivityGrid(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profile: WeatherProfile | WeatherProfileId,
  assumptions: EconomicAssumptions,
  xNodeId: string,
  xParamId: string,
  yNodeId: string,
  yParamId: string,
  metric: SweepMetric,
  steps = 6,
): SensitivityGridResult | null {
  const xNode = nodes.find((n) => n.id === xNodeId);
  const yNode = nodes.find((n) => n.id === yNodeId);
  if (!xNode || !yNode) return null;

  const xDef = SYSTEM_MODULES[xNode.systemId].parameters.find((p) => p.id === xParamId);
  const yDef = SYSTEM_MODULES[yNode.systemId].parameters.find((p) => p.id === yParamId);
  if (!xDef || !yDef) return null;

  const makeRange = (min: number, max: number, step: number) => {
    const out: number[] = [];
    for (let i = 0; i < steps; i++) {
      const raw = min + (i / (steps - 1)) * (max - min);
      const rounded = Math.round(raw / step) * step;
      out.push(Number(Math.max(min, Math.min(max, rounded)).toFixed(2)));
    }
    return out;
  };

  const xValues = makeRange(xDef.min, xDef.max, xDef.step);
  const yValues = makeRange(yDef.min, yDef.max, yDef.step);
  const higherIsBetter = metric === 'selfSuff' || metric === 'efficiency';
  const unit =
    metric === 'lcoe'
      ? '$/MWh'
      : metric === 'carbon'
        ? 'g/kWh'
        : metric === 'payback'
          ? 'yr'
          : '%';

  let minVal = Infinity;
  let maxVal = -Infinity;
  let bestCell = {
    row: 0,
    col: 0,
    xVal: xValues[0],
    yVal: yValues[0],
    metricVal: 0,
  };

  const matrix: number[][] = [];
  for (let r = 0; r < steps; r++) {
    const rowArr: number[] = [];
    const yVal = yValues[r];
    for (let c = 0; c < steps; c++) {
      const xVal = xValues[c];
      const modNodes = nodes.map((n) => {
        if (n.id !== xNodeId && n.id !== yNodeId) return n;
        const np = { ...n.params };
        if (n.id === xNodeId) np[xParamId] = xVal;
        if (n.id === yNodeId) np[yParamId] = yVal;
        return { ...n, params: np };
      });
      const sim = simulateBuilder24h(modNodes, edges, profile);
      const net: BuilderNetworkResult = evaluateBuilderNetwork(modNodes, edges);
      const econ = evaluateNetworkEconomics(modNodes, edges, sim, assumptions);

      const val =
        metric === 'lcoe'
          ? econ.lcoeWithCarbonUSDPerMWh
          : metric === 'carbon'
            ? sim.avgCo2GPerKwh
            : metric === 'selfSuff'
              ? sim.selfSufficiencyPct
              : metric === 'efficiency'
                ? net.efficiencyPct
                : econ.simplePaybackYr;

      const safe = Number.isFinite(val) ? val : 0;
      rowArr.push(safe);

      if (safe < minVal) minVal = safe;
      if (safe > maxVal) maxVal = safe;

      const isFirst = r === 0 && c === 0;
      const isBetter = higherIsBetter ? safe > bestCell.metricVal : safe < bestCell.metricVal;
      if (isFirst || isBetter) {
        bestCell = { row: r, col: c, xVal, yVal, metricVal: safe };
      }
    }
    matrix.push(rowArr);
  }

  return {
    xValues,
    yValues,
    matrix,
    minVal: Number.isFinite(minVal) ? minVal : 0,
    maxVal: Number.isFinite(maxVal) ? maxVal : 1,
    bestCell,
    higherIsBetter,
    unit,
  };
}

export interface PpaContractParams {
  ppaStrikeUSDPerMWh: number;
  ppaTenorYr: number;
  ppaEscalatorPctYr: number;
  merchantTailPriceUSDPerMWh: number;
  touPeakMultiplier: number; // peak hours revenue uplift
  touOffPeakMultiplier: number; // off-peak hours revenue factor
  curtailmentPenaltyUSDPerMWh: number;
  targetEquityIrrPct: number;
}

export const DEFAULT_PPA_PARAMS: PpaContractParams = {
  ppaStrikeUSDPerMWh: 92,
  ppaTenorYr: 15,
  ppaEscalatorPctYr: 2.0,
  merchantTailPriceUSDPerMWh: 72,
  touPeakMultiplier: 1.35,
  touOffPeakMultiplier: 0.82,
  curtailmentPenaltyUSDPerMWh: 12,
  targetEquityIrrPct: 12.0,
};

export interface PpaSweepPoint {
  strikeUSDPerMWh: number;
  equityIrrPct: number | null;
  equityNpvMUSD: number;
  minDscr: number | null;
  avgDscr: number | null;
  covenantPass: boolean;
}

export interface PpaSuiteResult {
  effectiveBlendedTariffUSDPerMWh: number;
  annualPpaRevenueMUSD: number;
  annualCurtailmentPenaltyMUSD: number;
  breakevenPpaForTargetIrr: number | null;
  minBankablePpaForDscr125: number | null;
  baseProjection: CashflowProjection20Yr;
  strikeSweep: PpaSweepPoint[];
  contractSharePct: number;
}

/**
 * Evaluate bankable Power Purchase Agreement (PPA) contract economics including
 * tenor vs merchant tail blend, annual escalator, TOU weighting, and DSCR strike curve.
 */
export function evaluatePpaSuite(
  economics: NetworkEconomicsResult,
  assumptions: EconomicAssumptions,
  ppa: PpaContractParams,
  annualCurtailmentMWh = 0,
): PpaSuiteResult {
  const touBlend = 0.42 * ppa.touPeakMultiplier + 0.58 * ppa.touOffPeakMultiplier;
  const effectiveStrike = ppa.ppaStrikeUSDPerMWh * touBlend;
  const annualPenaltyMUSD = (annualCurtailmentMWh * ppa.curtailmentPenaltyUSDPerMWh) / 1e6;

  const evalAtStrike = (strikeUSD: number, skipIrr = false): CashflowProjection20Yr => {
    const blendStrike = strikeUSD * touBlend;
    const contractYears = Math.max(1, Math.min(20, Math.round(ppa.ppaTenorYr)));
    // Effective weighted first-20-yr tariff incorporating merchant tail
    const weightedTariff =
      (blendStrike * contractYears + ppa.merchantTailPriceUSDPerMWh * (20 - contractYears)) / 20;
    const annualRevMUSD = Math.max(
      0,
      (economics.annualServedMWh * weightedTariff) / 1e6 - annualPenaltyMUSD,
    );
    const localAssumptions: EconomicAssumptions = {
      ...assumptions,
      electricityTariffUSDPerMWh: weightedTariff,
      tariffEscalationPctYr: ppa.ppaEscalatorPctYr,
    };
    return computeMonthlyCashflowProjection({
      totalCapexMUSD: economics.totalCapexMUSD,
      annualServedMWh: economics.annualServedMWh,
      annualRevenueMUSD: annualRevMUSD,
      annualFixedOpexMUSD: economics.annualFixedOpexMUSD,
      annualVarAndGridMUSD:
        economics.annualVarOpexMUSD + economics.annualFuelMUSD + economics.annualGridImportCostMUSD,
      annualCarbonCostMUSD: economics.annualCarbonCostMUSD,
      assumptions: localAssumptions,
      skipIrr,
    });
  };

  const baseProjection = evalAtStrike(ppa.ppaStrikeUSDPerMWh, false);

  const strikeSweep: PpaSweepPoint[] = [];
  for (let strike = 40; strike <= 180; strike += 10) {
    const proj = evalAtStrike(strike, false);
    strikeSweep.push({
      strikeUSDPerMWh: strike,
      equityIrrPct: proj.equityIrrAnnualPct,
      equityNpvMUSD: proj.equityNpv20YrMUSD,
      minDscr: proj.minDscr,
      avgDscr: proj.avgDscr,
      covenantPass: proj.minDscr === null ? proj.equityNpv20YrMUSD >= 0 : proj.minDscr >= 1.25,
    });
  }

  // Binary search breakeven PPA strike for target Equity IRR (35..260 $/MWh)
  let breakevenPpaForTargetIrr: number | null = null;
  let lo = 30;
  let hi = 260;
  const irrLo = evalAtStrike(lo, false).equityIrrAnnualPct;
  const irrHi = evalAtStrike(hi, false).equityIrrAnnualPct;
  if (irrHi !== null && irrHi >= ppa.targetEquityIrrPct) {
    if (irrLo !== null && irrLo >= ppa.targetEquityIrrPct) {
      breakevenPpaForTargetIrr = lo;
    } else {
      for (let iter = 0; iter < 18; iter++) {
        const mid = (lo + hi) / 2;
        const midIrr = evalAtStrike(mid, false).equityIrrAnnualPct;
        if (midIrr !== null && midIrr >= ppa.targetEquityIrrPct) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      breakevenPpaForTargetIrr = Math.round(hi * 10) / 10;
    }
  }

  // Binary search minimum bankable PPA for Min DSCR >= 1.25×
  let minBankablePpaForDscr125: number | null = null;
  const dLo = evalAtStrike(30, true).minDscr;
  const dHi = evalAtStrike(260, true).minDscr;
  if (dHi !== null && dHi >= 1.25) {
    let a = 30;
    let b = 260;
    if (dLo !== null && dLo >= 1.25) {
      minBankablePpaForDscr125 = 30;
    } else {
      for (let iter = 0; iter < 18; iter++) {
        const mid = (a + b) / 2;
        const md = evalAtStrike(mid, true).minDscr;
        if (md !== null && md >= 1.25) b = mid;
        else a = mid;
      }
      minBankablePpaForDscr125 = Math.round(b * 10) / 10;
    }
  }

  const contractSharePct = Math.min(100, Math.round((Math.min(20, ppa.ppaTenorYr) / 20) * 100));
  const annualPpaRevenueMUSD = Math.max(
    0,
    (economics.annualServedMWh * effectiveStrike) / 1e6 - annualPenaltyMUSD,
  );

  return {
    effectiveBlendedTariffUSDPerMWh: effectiveStrike,
    annualPpaRevenueMUSD,
    annualCurtailmentPenaltyMUSD: annualPenaltyMUSD,
    breakevenPpaForTargetIrr,
    minBankablePpaForDscr125,
    baseProjection,
    strikeSweep,
    contractSharePct,
  };
}

