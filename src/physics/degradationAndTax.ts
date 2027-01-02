import type { EconomicAssumptions, NetworkEconomicsResult } from './technoEconomics';

export interface DegradationTaxParams {
  batteryChemistry: 'lfp' | 'nmc';
  batteryCyclesPerDay: number;
  pvAnnualDegPct: number; // PID + aging
  pvSoilingLossPct: number;
  windWakeLossPct: number;
  itcPct: number; // 0..50% Investment Tax Credit
  ptcUSDPerMWh: number; // Production Tax Credit ($/MWh, years 1..10)
  recPriceUSDPerMWh: number; // Renewable Energy Certificate revenue ($/MWh)
  macrsEnabled: boolean; // 5-year accelerated depreciation tax shield
  corpTaxRatePct: number;
}

export const DEFAULT_DEG_TAX_PARAMS: DegradationTaxParams = {
  batteryChemistry: 'lfp',
  batteryCyclesPerDay: 1.0,
  pvAnnualDegPct: 0.55,
  pvSoilingLossPct: 2.2,
  windWakeLossPct: 7.5,
  itcPct: 30,
  ptcUSDPerMWh: 0,
  recPriceUSDPerMWh: 8,
  macrsEnabled: true,
  corpTaxRatePct: 21,
};

export interface DegradationTaxYearRow {
  year: number;
  pvRetentionPct: number;
  batterySohPct: number;
  windEffectivePct: number;
  itcCreditMUSD: number;
  ptcRevenueMUSD: number;
  recRevenueMUSD: number;
  macrsShieldMUSD: number;
  netTaxBenefitMUSD: number;
}

export interface DegradationTaxResult {
  years: DegradationTaxYearRow[];
  totalItcMUSD: number;
  totalPtc10YrMUSD: number;
  totalMacrsShieldMUSD: number;
  totalRec20YrMUSD: number;
  effectiveCapexAfterItcMUSD: number;
  adjustedLcoeUSDPerMWh: number;
  baseLcoeUSDPerMWh: number;
  batteryYear10SohPct: number;
  batteryYear20SohPct: number;
  recommendedAugmentYear: number | null;
}

// Standard 5-year MACRS schedule (%)
const MACRS_5YR = [20.0, 32.0, 19.2, 11.52, 11.52, 5.76];

/**
 * Compute 20-year equipment degradation curves (PV PID/soiling, LFP/NMC battery SOH,
 * wind wake loss) paired with ITC, PTC, MACRS 5-yr depreciation, and REC credits.
 */
export function evaluateDegradationAndTax(
  economics: NetworkEconomicsResult,
  assumptions: EconomicAssumptions,
  params: DegradationTaxParams,
): DegradationTaxResult {
  const capex = economics.totalCapexMUSD;
  const totalItcMUSD = (capex * Math.max(0, Math.min(50, params.itcPct))) / 100;
  // IRS rule: depreciable basis reduced by 50% of ITC
  const deprecBasis = Math.max(0, capex - 0.5 * totalItcMUSD);
  const taxRate = Math.max(0, Math.min(40, params.corpTaxRatePct)) / 100;

  // Chemistry cycle/calendar degradation constants
  const calFadeYr = params.batteryChemistry === 'lfp' ? 0.011 : 0.019;
  const cycFadePer1000 = params.batteryChemistry === 'lfp' ? 0.028 : 0.062;
  const annCycles = Math.max(0, params.batteryCyclesPerDay) * 365;

  const years: DegradationTaxYearRow[] = [];
  let totalPtc10YrMUSD = 0;
  let totalMacrsShieldMUSD = 0;
  let totalRec20YrMUSD = 0;
  let recommendedAugmentYear: number | null = null;
  let totalBenefitPv = totalItcMUSD;
  const disc = Math.max(0.01, assumptions.discountRatePct / 100);

  for (let y = 1; y <= 20; y++) {
    // PV LID (1.2% year-1) + annual linear PID/aging + ongoing soiling loss
    const pvRet = Math.max(60, (100 - 1.2 - params.pvAnnualDegPct * (y - 1)) * (1 - params.pvSoilingLossPct / 100));
    const cumCycles = annCycles * y;
    const batterySoh = Math.max(
      45,
      100 * (1 - calFadeYr * y - (cumCycles / 1000) * cycFadePer1000 * 0.65),
    );
    if (recommendedAugmentYear === null && batterySoh <= 72) {
      recommendedAugmentYear = y;
    }
    const windEff = Math.max(70, 100 - params.windWakeLossPct - (y - 1) * 0.18);

    const avgHealth = (pvRet + windEff) / 200;
    const yrMWh = economics.annualServedMWh * avgHealth;
    const itcCreditMUSD = y === 1 ? totalItcMUSD : 0;
    const ptcRevenueMUSD = y <= 10 ? (yrMWh * params.ptcUSDPerMWh) / 1e6 : 0;
    const recRevenueMUSD = (yrMWh * params.recPriceUSDPerMWh) / 1e6;
    const macrsShieldMUSD =
      params.macrsEnabled && y <= MACRS_5YR.length
        ? deprecBasis * (MACRS_5YR[y - 1] / 100) * taxRate
        : 0;

    totalPtc10YrMUSD += ptcRevenueMUSD;
    totalMacrsShieldMUSD += macrsShieldMUSD;
    totalRec20YrMUSD += recRevenueMUSD;

    const netTaxBenefitMUSD = itcCreditMUSD + ptcRevenueMUSD + macrsShieldMUSD + recRevenueMUSD;
    totalBenefitPv += (ptcRevenueMUSD + macrsShieldMUSD + recRevenueMUSD) / Math.pow(1 + disc, y);

    years.push({
      year: y,
      pvRetentionPct: pvRet,
      batterySohPct: batterySoh,
      windEffectivePct: windEff,
      itcCreditMUSD,
      ptcRevenueMUSD,
      recRevenueMUSD,
      macrsShieldMUSD,
      netTaxBenefitMUSD,
    });
  }

  // Approximate annualized incentive $/MWh offset on base LCOE
  const crf =
    (disc * Math.pow(1 + disc, 20)) / Math.max(1e-6, Math.pow(1 + disc, 20) - 1);
  const annualOffsetUSD = totalBenefitPv * crf * 1e6;
  const lcoeOffset = annualOffsetUSD / Math.max(1, economics.annualServedMWh);
  const adjustedLcoeUSDPerMWh = Math.max(8, economics.lcoeWithCarbonUSDPerMWh - lcoeOffset);

  return {
    years,
    totalItcMUSD,
    totalPtc10YrMUSD,
    totalMacrsShieldMUSD,
    totalRec20YrMUSD,
    effectiveCapexAfterItcMUSD: Math.max(0, capex - totalItcMUSD),
    adjustedLcoeUSDPerMWh,
    baseLcoeUSDPerMWh: economics.lcoeWithCarbonUSDPerMWh,
    batteryYear10SohPct: years[9]?.batterySohPct ?? 100,
    batteryYear20SohPct: years[19]?.batterySohPct ?? 100,
    recommendedAugmentYear,
  };
}
