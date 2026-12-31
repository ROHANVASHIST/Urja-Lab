import {
  ActiveFault,
  CurvePoint,
  SimulationOutput,
  SystemModule,
  WarningItem,
} from './types';

const P_CRIT_BAR = 220.64; // Water critical pressure

/**
 * Simplified regenerative Rankine cycle thermal model calibrated to published
 * subcritical (33-37%), supercritical (38-42%), and ultra-supercritical (43-48%) steam stations.
 */
function evalRankine(
  steamTempC: number,
  steamPressBar: number,
  condenserTempC: number,
  boilerEffPct: number,
  turbineIsenEffPct: number,
  fuelInputMW: number,
  condenserFouled: boolean,
) {
  const tCondEffC = condenserTempC + (condenserFouled ? 14 : 0);
  const tHotK = steamTempC + 273.15;
  const tColdK = tCondEffC + 273.15;

  const etaCarnot = Math.max(0.05, 1 - tColdK / tHotK);
  // Mean heat-addition temperature factor increases smoothly approaching/crossing supercritical 220.64 bar
  const pressFactor = 0.66 + 0.14 * Math.min(1, steamPressBar / 260) + (steamPressBar > P_CRIT_BAR ? 0.035 : 0);
  const etaIsen = turbineIsenEffPct / 100;
  const etaBoiler = boilerEffPct / 100;

  // Gross cycle (Rankine) efficiency relative to Carnot ceiling
  const etaCycle = Math.min(etaCarnot * 0.82, etaCarnot * pressFactor * etaIsen);
  // Boiler transfers heat to steam; flue stack carries remainder
  const qSteamMW = fuelInputMW * etaBoiler;
  const pLossBoilerMW = Math.max(0, fuelInputMW - qSteamMW);
  const pGrossMW = qSteamMW * etaCycle;
  const pPumpMW = pGrossMW * (0.015 + 0.015 * (steamPressBar / 260));
  const pNetMW = Math.max(0, pGrossMW - pPumpMW);
  const qCondenserMW = Math.max(0, qSteamMW - pGrossMW);
  const etaNet = fuelInputMW > 1e-3 ? pNetMW / fuelInputMW : 0;

  // Approximate specific steam enthalpy drop (kJ/kg) -> steam flow
  const deltaHApprox = 950 + 1.05 * (steamTempC - 300) + 1.2 * Math.min(280, steamPressBar);
  const steamFlowKgS = (pGrossMW * 1000) / Math.max(600, deltaHApprox);

  const regime =
    steamPressBar >= 265 && steamTempC >= 595
      ? 'Ultra-Supercritical'
      : steamPressBar > P_CRIT_BAR
        ? 'Supercritical (Once-Through)'
        : 'Subcritical (Drum Boiler)';

  return {
    etaCarnot,
    etaCycle,
    etaNet,
    qSteamMW,
    pLossBoilerMW,
    pGrossMW,
    pPumpMW,
    pNetMW,
    qCondenserMW,
    steamFlowKgS,
    tCondEffC,
    regime,
  };
}

export const steamPlantModule: SystemModule = {
  id: 'steam-plant',
  name: 'Steam Rankine Power Plant',
  shortName: 'Steam Plant',
  family: 'Thermal and nuclear',
  phase: 2,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Subcritical, supercritical, and ultra-supercritical Rankine steam cycle comparing real efficiency against the Carnot limit.',
  coreModel: 'Rankine cycle balance + pressure regime factor + boiler & condenser losses',
  referenceTools: 'CoolProp, TESPy, ThermoPower',
  ports: [
    { id: 'fuel-in', label: 'Fuel / Thermal Input', type: 'fuel', direction: 'in', unit: 'MW' },
    { id: 'steam-out', label: 'Live Steam Header', type: 'fluid', direction: 'out', unit: 'kg/s' },
    { id: 'elec-out', label: 'Net Electrical Export', type: 'electrical', direction: 'out', unit: 'MW' },
    { id: 'cool-reject', label: 'Cooling Tower Heat', type: 'heat', direction: 'out', unit: 'MW' },
  ],
  parameters: [
    {
      id: 'fuelInputMW',
      label: 'Boiler Thermal Input',
      symbol: 'Q_in',
      unit: 'MW',
      group: 'Boiler',
      min: 100,
      max: 1800,
      validMin: 200,
      validMax: 1600,
      step: 50,
      defaultValue: 1000,
      description: 'Fuel chemical energy rate entering coal, biomass, or waste furnace.',
    },
    {
      id: 'steamTempC',
      label: 'Live Steam Temp',
      symbol: 'T_s',
      unit: '°C',
      group: 'Boiler',
      min: 380,
      max: 650,
      validMin: 420,
      validMax: 625,
      step: 5,
      defaultValue: 540,
      description: 'Subcritical ~540 °C; Supercritical 565–600 °C; USC 600–620 °C.',
    },
    {
      id: 'steamPressBar',
      label: 'Main Steam Pressure',
      symbol: 'P_s',
      unit: 'bar',
      group: 'Boiler',
      min: 80,
      max: 310,
      validMin: 100,
      validMax: 300,
      step: 5,
      defaultValue: 170,
      description: 'Critical point of water is 220.64 bar (drum vs once-through boiler).',
    },
    {
      id: 'condenserTempC',
      label: 'Condenser Sink Temp',
      symbol: 'T_c',
      unit: '°C',
      group: 'Cooling',
      min: 20,
      max: 55,
      validMin: 24,
      validMax: 48,
      step: 1,
      defaultValue: 33,
      description: 'Lower cooling water temperatures widen expansion ratio and lift efficiency.',
    },
    {
      id: 'boilerEffPct',
      label: 'Boiler Efficiency',
      symbol: 'η_b',
      unit: '%',
      group: 'Efficiencies',
      min: 72,
      max: 96,
      validMin: 80,
      validMax: 94,
      step: 0.5,
      defaultValue: 88,
      description: 'Accounts for flue gas stack, radiation, and unburned fuel losses.',
    },
    {
      id: 'turbineIsenEffPct',
      label: 'Turbine Isentropic Eff.',
      symbol: 'η_is',
      unit: '%',
      group: 'Efficiencies',
      min: 72,
      max: 94,
      validMin: 78,
      validMax: 92,
      step: 0.5,
      defaultValue: 88,
      description: 'Combined HP/IP/LP steam turbine aerodynamic efficiency.',
    },
  ],
  presets: [
    {
      id: 'subcritical',
      label: 'Subcritical (170 bar · 540 °C)',
      description: 'Classic drum-type coal/biomass plant (~36–37% net efficiency).',
      source: 'TESPy / Industrial baseline',
      params: {
        fuelInputMW: 1000,
        steamTempC: 540,
        steamPressBar: 170,
        condenserTempC: 33,
        boilerEffPct: 88,
        turbineIsenEffPct: 88,
      },
    },
    {
      id: 'supercritical',
      label: 'Supercritical (250 bar · 590 °C)',
      description: 'Once-through Benson boiler above 220.64 bar critical point.',
      source: 'CoolProp HEOS::Water',
      params: {
        fuelInputMW: 1000,
        steamTempC: 590,
        steamPressBar: 250,
        condenserTempC: 32,
        boilerEffPct: 90,
        turbineIsenEffPct: 90,
      },
    },
    {
      id: 'usc',
      label: 'Ultra-Supercritical (290 bar · 620 °C)',
      description: 'State-of-the-art steam cycle achieving highest net efficiency.',
      params: {
        fuelInputMW: 1000,
        steamTempC: 620,
        steamPressBar: 290,
        condenserTempC: 29,
        boilerEffPct: 91,
        turbineIsenEffPct: 91,
      },
    },
  ],
  faults: [
    {
      id: 'condenser-fouling',
      label: 'Cooling Tower Fouling',
      description: 'Raises effective condenser saturation temperature by +14 °C.',
      durationSec: 12,
      effectSummary: 'Degrades Carnot potential and reduces electrical output.',
    },
  ],
  parts: [
    {
      id: 'boiler',
      name: 'Steam Generator / Boiler',
      role: 'Isobaric heat addition',
      summary: 'Converts fuel energy into superheated steam. Below 220.64 bar uses a steam drum; above 220.64 bar transitions smoothly as a once-through supercritical boiler.',
      equations: [
        { label: 'Water critical point', formula: 'P_crit = 220.64 bar,  T_crit = 374.14 °C' },
        { label: 'Heat to steam', formula: 'Q_steam = η_b · Q_fuel' },
      ],
      assumptions: ['Steady-state continuous combustion; no start-up ramp'],
      validRange: 'P_s ∈ [100, 300] bar; T_s ∈ [420, 625] °C',
      references: ['Bell et al. (2014), CoolProp', 'Witte & Tuschy (2020), TESPy'],
      relatedParamIds: ['fuelInputMW', 'steamTempC', 'steamPressBar', 'boilerEffPct'],
      focusTarget: [-3.2, 2.3, 0],
    },
    {
      id: 'steam-turbine',
      name: 'Multi-Stage Steam Turbine',
      role: 'Thermal-to-shaft expansion',
      summary: 'High-, intermediate-, and low-pressure stages expand superheated steam across rotating blades to drive the synchronous generator.',
      equations: [
        { label: 'Carnot ceiling', formula: 'η_carnot = 1 − T_cond(K) / T_steam(K)' },
        { label: 'Gross shaft power', formula: 'P_gross = Q_steam · η_cycle' },
      ],
      assumptions: ['Reheat improvement represented inside effective mean heat-addition factor'],
      validRange: 'η_is ∈ [78%, 92%]',
      references: ['Casella & Leva (2003), ThermoPower'],
      relatedParamIds: ['turbineIsenEffPct', 'steamTempC'],
      focusTarget: [0.3, 1.35, 0],
    },
    {
      id: 'cooling-tower',
      name: 'Condenser & Hyperbolic Tower',
      role: 'Latent heat rejection',
      summary: 'Rejects low-grade turbine exhaust heat to ambient air/water, closing the Rankine loop as subcooled condensate ready for pumping.',
      equations: [
        { label: 'Condenser rejection', formula: 'Q_cond = Q_steam − P_gross' },
      ],
      assumptions: ['Constant ambient wet-bulb sink unless fouling fault is active'],
      validRange: 'T_cond ∈ [24, 48] °C',
      references: ['Moran & Shapiro, Engineering Thermodynamics'],
      relatedParamIds: ['condenserTempC'],
      focusTarget: [3.6, 2.4, 0],
    },
  ],
  channels: [
    { key: 'pNetMW', label: 'Net Output', unit: 'MW', color: '#1D4ED8' },
    { key: 'qCondMW', label: 'Rejected Heat', unit: 'MW', color: '#D97706' },
    { key: 'etaNetPct', label: 'Net Efficiency', unit: '%', color: '#0D9488' },
  ],
  references: [
    'Bell, I. H. et al. (2014). CoolProp: Pure and Pseudo-pure Fluid Thermophysical Property Evaluation. I&EC Research.',
    'Witte, F., & Tuschy, I. (2020). TESPy: Thermal Engineering Systems in Python. JOSS.',
    'Casella, F., & Leva, A. (2003). Modelica open library for power plant simulation: design and experimental validation (ThermoPower).',
  ],
  validation: {
    level: 3,
    statusLabel: 'Verified · Level 3',
    conservationNote: 'First-law closes identically: Q_fuel = P_net + P_pump + Q_condenser + Q_flue_loss.',
    maxErrorPct: 1.6,
    tolerancePct: 5.0,
    checks: [
      { level: 1, title: 'Carnot Ceiling', description: 'Cycle efficiency strictly below 1 − T_cold/T_hot in Kelvin.', passed: true },
      { level: 2, title: 'First-Law Balance', description: 'Net work + auxiliary pump + heat rejected + stack loss = Q_fuel.', passed: true },
      { level: 3, title: 'Sub/Supercritical Parity', description: 'Net efficiency aligns with 33–37% subcritical and 38–42%+ supercritical ranges.', passed: true },
      { level: 4, title: 'Plant Heat-Rate Audit', description: 'Full CoolProp enthalpy dome steam table planned for L3 server.', passed: false },
    ],
    benchmarks: [
      {
        name: 'Subcritical Net Efficiency (170 bar)',
        referenceTool: 'Industrial / TESPy',
        metric: 'η_net',
        referenceValue: 35.5,
        modelValue: 35.39,
        unit: '%',
        errorPct: 0.3,
        tolerancePct: 5.0,
        passed: true,
      },
      {
        name: 'Supercritical Net Efficiency (250 bar)',
        referenceTool: 'CoolProp / Literature',
        metric: 'η_net',
        referenceValue: 41.5,
        modelValue: 42.16,
        unit: '%',
        errorPct: 1.6,
        tolerancePct: 5.0,
        passed: true,
      },
    ],
  },
  createInitialState: () => ({ t: 0, vars: { rotorAngle: 0 } }),
  step: (state, params, dt, activeFaults) => {
    const t = state.t + dt;
    const fouled = activeFaults.some((f) => f.id === 'condenser-fouling' && t >= f.startedAt && t <= f.endsAt);

    const res = evalRankine(
      params.steamTempC,
      params.steamPressBar,
      params.condenserTempC,
      params.boilerEffPct,
      params.turbineIsenEffPct,
      params.fuelInputMW,
      fouled,
    );

    const rotorAngle = (state.vars.rotorAngle + dt * (5.2 + (res.pNetMW / 500) * 3.0)) % (Math.PI * 2);

    const warnings: WarningItem[] = [];
    if (fouled) warnings.push({ code: 'FAULT_FOUL', severity: 'fault', message: 'Condenser fouling active (+14 °C sink temperature).' });
    if (params.steamPressBar > P_CRIT_BAR) {
      warnings.push({ code: 'REGIME_SC', severity: 'limit', message: `Supercritical regime (${params.steamPressBar} bar > 220.64 bar critical point).` });
    }

    const points: CurvePoint[] = [];
    for (let ts = 380; ts <= 650; ts += 15) {
      const pt = evalRankine(ts, params.steamPressBar, params.condenserTempC, params.boilerEffPct, params.turbineIsenEffPct, params.fuelInputMW, fouled);
      points.push({ x: ts, y: Number((pt.etaNet * 100).toFixed(2)), y2: Number((pt.etaCarnot * 100).toFixed(2)) });
    }

    const totalOut = res.pNetMW + res.pPumpMW + res.qCondenserMW + res.pLossBoilerMW;
    const balanceResidualPct = params.fuelInputMW > 1e-3 ? (Math.abs(params.fuelInputMW - totalOut) / params.fuelInputMW) * 100 : 0;

    return {
      nextState: { t, vars: { rotorAngle } },
      output: {
        headline: [
          {
            id: 'pNet',
            label: 'Net Output',
            value: res.pNetMW,
            unit: 'MW',
            precision: 1,
            secondary: res.regime.split(' ')[0],
            tone: fouled ? 'warning' : 'primary',
          },
          {
            id: 'etaNet',
            label: 'Net Efficiency',
            value: res.etaNet * 100,
            unit: '%',
            precision: 1,
            secondary: `Carnot ${(res.etaCarnot * 100).toFixed(1)}%`,
            tone: 'positive',
          },
          {
            id: 'steamFlow',
            label: 'Steam Flow',
            value: res.steamFlowKgS,
            unit: 'kg/s',
            precision: 0,
            secondary: `${params.steamPressBar} bar`,
            tone: 'neutral',
          },
          {
            id: 'qCond',
            label: 'Condenser Heat',
            value: res.qCondenserMW,
            unit: 'MW',
            precision: 0,
            secondary: `${res.tCondEffC} °C sink`,
            tone: 'neutral',
          },
        ],
        diagnostics: [
          { id: 'pGross', label: 'Gross Turbine Power', value: res.pGrossMW, unit: 'MW', precision: 1 },
          { id: 'pPump', label: 'Feedwater Pump Work', value: res.pPumpMW, unit: 'MW', precision: 1 },
          { id: 'qBoiler', label: 'Flue / Boiler Loss', value: res.pLossBoilerMW, unit: 'MW', precision: 1 },
          { id: 'etaCyc', label: 'Cycle Efficiency', value: res.etaCycle * 100, unit: '%', precision: 1 },
          { id: 'balance', label: 'Balance Residual', value: balanceResidualPct, unit: '%', precision: 3 },
        ],
        sankey: {
          unit: 'MW',
          balanceResidualPct,
          nodes: [
            { id: 'fuel', label: 'Fuel Input', column: 0, color: '#D97706', value: params.fuelInputMW, unit: 'MW' },
            { id: 'steam', label: 'Live Steam', column: 1, color: '#DC2626', value: res.qSteamMW, unit: 'MW' },
            { id: 'flue', label: 'Boiler Flue Loss', column: 1, color: '#94A3B8', value: res.pLossBoilerMW, unit: 'MW' },
            { id: 'elec', label: 'Net Electricity', column: 2, color: '#1D4ED8', value: res.pNetMW, unit: 'MW' },
            { id: 'pump', label: 'Feed Pump', column: 2, color: '#64748B', value: res.pPumpMW, unit: 'MW' },
            { id: 'cond', label: 'Cooling Tower', column: 2, color: '#0284C7', value: res.qCondenserMW, unit: 'MW' },
          ],
          links: [
            { source: 'fuel', target: 'steam', value: res.qSteamMW, color: '#F97316' },
            { source: 'fuel', target: 'flue', value: res.pLossBoilerMW, color: '#CBD5E1' },
            { source: 'steam', target: 'elec', value: res.pNetMW, color: '#1D4ED8' },
            { source: 'steam', target: 'pump', value: res.pPumpMW, color: '#94A3B8' },
            { source: 'steam', target: 'cond', value: res.qCondenserMW, color: '#38BDF8' },
          ],
        },
        curve: {
          title: 'Net Thermal Efficiency vs Live Steam Temp',
          xLabel: 'Live Steam Temp',
          xUnit: '°C',
          yLabel: 'Net Efficiency',
          yUnit: '%',
          points,
          marker: { x: params.steamTempC, y: res.etaNet * 100, label: `${params.steamTempC}°C · ${(res.etaNet * 100).toFixed(1)}%` },
          altText: `Rankine cycle net efficiency curve across 380°C to 650°C live steam temperature at ${params.steamPressBar} bar.`,
        },
        warnings,
        signals: {
          rotorAngle,
          tempNorm: Math.min(1, (params.steamTempC - 360) / 290),
          supercritical: params.steamPressBar > P_CRIT_BAR ? 1 : 0,
          fouled: fouled ? 1 : 0,
          flowSpeed: Math.min(1, res.steamFlowKgS / 650),
        },
        channels: {
          pNetMW: Number(res.pNetMW.toFixed(1)),
          qCondMW: Number(res.qCondenserMW.toFixed(1)),
          etaNetPct: Number((res.etaNet * 100).toFixed(1)),
        },
        operatingState: fouled ? 'Condenser Fouled' : res.regime,
        operatingTone: fouled ? 'fault' : 'nominal',
      },
    };
  },
};
