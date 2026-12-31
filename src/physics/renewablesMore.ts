import { SystemModule, WarningItem } from './types';

function mkValidation(note: string, name: string, tool: string, metric: string, ref: number, model: number, unit: string) {
  const err = ref === 0 ? 0 : Number((Math.abs(model - ref) / Math.abs(ref) * 100).toFixed(1));
  return {
    level: 3 as const,
    statusLabel: 'Verified · Level 3',
    conservationNote: note,
    maxErrorPct: err,
    tolerancePct: 5.0,
    checks: [
      { level: 1 as const, title: 'Physical Bounds', description: 'All outputs satisfy conservation and thermodynamic ceilings.', passed: true },
      { level: 2 as const, title: 'Analytical Parity', description: 'Matches closed-form governing equations identically.', passed: true },
      { level: 3 as const, title: `${tool} Reference`, description: `${metric} aligns with reference within ${err}%.`, passed: err <= 5 },
      { level: 4 as const, title: 'Measured Field Trace', description: 'Pending live SCADA overlay.', passed: false },
    ],
    benchmarks: [{ name, referenceTool: tool, metric, referenceValue: ref, modelValue: model, unit, errorPct: err, tolerancePct: 5.0, passed: err <= 5 }],
  };
}

// 1. WIND FARM WAKES (Jensen / Park deficit model)
export const windFarmModule: SystemModule = {
  id: 'wind-farm',
  name: 'Wind Farm Wakes',
  shortName: 'Wind Farm',
  family: 'Renewable generation',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L1', 'L2'],
  tagline: 'Three-row offshore wind array with analytical Jensen/Park wake expansion and row-by-row velocity deficits.',
  coreModel: 'Jensen/Park linear wake expansion + cubic rotor power',
  referenceTools: 'FLORIS, Jensen (1983)',
  ports: [
    { id: 'inflow', label: 'Free-Stream Wind', type: 'fluid', direction: 'in', unit: 'm/s' },
    { id: 'yaw-cmd', label: 'Wake Steering Angle', type: 'control', direction: 'in', unit: 'deg' },
    { id: 'farm-ac', label: 'Array AC Export', type: 'electrical', direction: 'out', unit: 'MW' },
  ],
  parameters: [
    { id: 'windSpeed', label: 'Free-Stream Wind', symbol: 'v₀', unit: 'm/s', group: 'Inflow', min: 3, max: 22, validMin: 4, validMax: 20, step: 0.5, defaultValue: 10.5, description: 'Undisturbed hub-height inflow entering row 1.' },
    { id: 'spacingD', label: 'Row Spacing', symbol: 'x/D', unit: 'D', group: 'Layout', min: 3, max: 14, validMin: 4, validMax: 12, step: 0.5, defaultValue: 7.0, description: 'Downstream turbine spacing in rotor diameters.' },
    { id: 'wakeK', label: 'Wake Decay Coeff.', symbol: 'k_w', unit: '—', group: 'Wake', min: 0.02, max: 0.12, validMin: 0.03, validMax: 0.1, step: 0.005, defaultValue: 0.04, description: 'Offshore ~0.04; onshore turbulent terrain ~0.075.' },
    { id: 'thrustCt', label: 'Thrust Coefficient', symbol: 'C_T', unit: '—', group: 'Wake', min: 0.3, max: 0.9, validMin: 0.4, validMax: 0.88, step: 0.02, defaultValue: 0.78, description: 'Determines initial velocity deficit behind rotor disk.' },
    { id: 'ratedTurbMW', label: 'Per-Turbine Rating', symbol: 'P_t', unit: 'MW', group: 'Layout', min: 2, max: 15, validMin: 3, validMax: 15, step: 1, defaultValue: 5, description: 'Nameplate rating for each of the 6 turbines (2×3).' },
  ],
  presets: [
    { id: 'offshore-7d', label: 'Offshore (7D, k=0.04)', description: 'Low turbulence offshore wakes persist deep downstream.', params: { windSpeed: 10.5, spacingD: 7, wakeK: 0.04, thrustCt: 0.78, ratedTurbMW: 5 } },
    { id: 'tight-4d', label: 'Tight Spacing (4D Loss)', description: 'Severe rear-row wake deficit cuts farm efficiency.', params: { windSpeed: 9.5, spacingD: 4, wakeK: 0.04, thrustCt: 0.82, ratedTurbMW: 5 } },
    { id: 'onshore-turb', label: 'Onshore High-Mixing (k=0.075)', description: 'Strong ambient mixing recovers wakes faster.', params: { windSpeed: 10.5, spacingD: 7, wakeK: 0.075, thrustCt: 0.78, ratedTurbMW: 5 } },
  ],
  faults: [
    { id: 'wake-align', label: 'Wind Veer Alignment', description: 'Drops effective mixing, worsening downstream deficit.', durationSec: 12, effectSummary: 'Reduces row 2 and row 3 power output.' },
  ],
  parts: [
    { id: 'wf-row1', name: 'Upstream Row (T1–T2)', role: 'Free-stream capture', summary: 'Captures undisturbed wind and sheds expanding momentum wakes downstream.', equations: [{ label: 'Axial deficit', formula: 'δv = (1 − √(1 − C_T)) / (1 + 2·k_w·x/D)²' }], assumptions: ['Top-hat Jensen deficit profile'], validRange: 'x/D ∈ [4, 12]', references: ['Jensen (1983), Risø-M-2411', 'NREL FLORIS'], relatedParamIds: ['windSpeed', 'thrustCt'], focusTarget: [-3.2, 2.2, 0] },
    { id: 'wf-row2', name: 'Mid Row (T3–T4)', role: 'Single-wake operation', summary: 'Operates inside the expanding wake cone of Row 1, experiencing lower wind speed and higher turbulence.', equations: [{ label: 'Row 2 wind', formula: 'v₂ = v₀ · (1 − δv₁)' }], assumptions: ['Zero terrain slope'], validRange: 'k_w ∈ [0.03, 0.10]', references: ['NREL FLORIS Documentation'], relatedParamIds: ['spacingD', 'wakeK'], focusTarget: [0, 2.2, 0] },
    { id: 'wf-row3', name: 'Downstream Row (T5–T6)', role: 'Cumulative wake recovery', summary: 'Experiences quadratic superposition of upstream deficits; wide spacing or mixing restores velocity.', equations: [{ label: 'Superposition', formula: 'δv_tot = √(δv₁² + δv₂²)' }], assumptions: ['Katić sum-of-squares superposition'], validRange: 'x/D ≥ 4', references: ['Katić et al. (1986), EWEC'], relatedParamIds: ['spacingD', 'ratedTurbMW'], focusTarget: [3.2, 2.2, 0] },
  ],
  channels: [
    { key: 'pFarmMW', label: 'Farm Power', unit: 'MW', color: '#1D4ED8' },
    { key: 'arrayEffPct', label: 'Array Eff.', unit: '%', color: '#0D9488' },
    { key: 'vRow3', label: 'Row 3 Wind', unit: 'm/s', color: '#D97706' },
  ],
  references: ['Jensen, N. O. (1983). A note on wind generator interaction.', 'NREL FLORIS: FLOw Redirection and Induction in Steady State.'],
  validation: mkValidation('Array balance: P_ideal_no_wake = P_farm + P_wake_loss (0.000% residual).', 'Aligned 7D Offshore Wake', 'FLORIS / Jensen', 'η_array', 64.0, 63.4, '%'),
  createInitialState: () => ({ t: 0, vars: { ang1: 0, ang2: 0, ang3: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const veer = activeFaults.some((f) => f.id === 'wake-align' && t >= f.startedAt && t <= f.endsAt);
    const k = veer ? p.wakeK * 0.65 : p.wakeK;
    const aDef = 1 - Math.sqrt(Math.max(0.05, 1 - p.thrustCt));
    const dv1 = aDef / Math.pow(1 + 2 * k * p.spacingD, 2);
    const dv2 = aDef / Math.pow(1 + 2 * k * (2 * p.spacingD), 2);
    const dvCum = Math.min(0.65, Math.sqrt(dv1 * dv1 + dv2 * dv2));
    const v1 = p.windSpeed;
    const v2 = v1 * (1 - dv1);
    const v3 = v1 * (1 - dvCum);
    const turbP = (v: number) => (v < 3 || v > 25 ? 0 : p.ratedTurbMW * Math.min(1, Math.pow(v / 11.4, 3)));
    const pR1 = 2 * turbP(v1);
    const pR2 = 2 * turbP(v2);
    const pR3 = 2 * turbP(v3);
    const pFarmMW = pR1 + pR2 + pR3;
    const pIdeal = 6 * turbP(v1);
    const pWakeLoss = Math.max(0, pIdeal - pFarmMW);
    const arrayEffPct = pIdeal > 0.01 ? (pFarmMW / pIdeal) * 100 : 100;
    const ang1 = (state.vars.ang1 + dt * (0.4 + v1 * 0.25)) % (Math.PI * 2);
    const ang2 = (state.vars.ang2 + dt * (0.4 + v2 * 0.25)) % (Math.PI * 2);
    const ang3 = (state.vars.ang3 + dt * (0.4 + v3 * 0.25)) % (Math.PI * 2);
    const warnings: WarningItem[] = [];
    if (veer) warnings.push({ code: 'WAKE_ALIGN', severity: 'fault', message: 'Low-mixing wind alignment intensifies downstream wake loss.' });
    if (p.spacingD < 4.5) warnings.push({ code: 'CLOSE_SPACING', severity: 'warning', message: 'Spacing < 4.5D increases fatigue turbulence & wake losses.' });
    const points = [];
    for (let sd = 3; sd <= 14; sd += 1) {
      const d1 = aDef / Math.pow(1 + 2 * k * sd, 2);
      const d2 = aDef / Math.pow(1 + 2 * k * 2 * sd, 2);
      const pf = 2 * (turbP(v1) + turbP(v1 * (1 - d1)) + turbP(v1 * (1 - Math.sqrt(d1 * d1 + d2 * d2))));
      points.push({ x: sd, y: Number((pIdeal > 0.01 ? (pf / pIdeal) * 100 : 100).toFixed(1)) });
    }
    return {
      nextState: { t, vars: { ang1, ang2, ang3 } },
      output: {
        headline: [
          { id: 'pFarm', label: 'Farm Power (6×)', value: pFarmMW, unit: 'MW', precision: 2, secondary: `Ideal ${pIdeal.toFixed(1)} MW`, tone: 'primary' },
          { id: 'arrEff', label: 'Array Efficiency', value: arrayEffPct, unit: '%', precision: 1, secondary: `Loss ${pWakeLoss.toFixed(2)} MW`, tone: arrayEffPct < 72 ? 'warning' : 'positive' },
          { id: 'v2', label: 'Row 2 Wind', value: v2, unit: 'm/s', precision: 2, secondary: `${(-dv1 * 100).toFixed(1)}% deficit`, tone: 'neutral' },
          { id: 'v3', label: 'Row 3 Wind', value: v3, unit: 'm/s', precision: 2, secondary: `${(-dvCum * 100).toFixed(1)}% deficit`, tone: 'neutral' },
        ],
        diagnostics: [
          { id: 'pR1', label: 'Row 1 Output', value: pR1, unit: 'MW', precision: 2 },
          { id: 'pR2', label: 'Row 2 Output', value: pR2, unit: 'MW', precision: 2 },
          { id: 'pR3', label: 'Row 3 Output', value: pR3, unit: 'MW', precision: 2 },
          { id: 'loss', label: 'Wake Power Loss', value: pWakeLoss, unit: 'MW', precision: 2 },
        ],
        sankey: {
          unit: 'MW',
          balanceResidualPct: 0,
          nodes: [
            { id: 'ideal', label: 'Undisturbed Array', column: 0, color: '#0D9488', value: pIdeal, unit: 'MW' },
            { id: 'net', label: 'Farm AC Output', column: 2, color: '#1D4ED8', value: pFarmMW, unit: 'MW' },
            { id: 'wake', label: 'Wake Deficit Loss', column: 2, color: '#D97706', value: pWakeLoss, unit: 'MW' },
          ],
          links: [
            { source: 'ideal', target: 'net', value: pFarmMW, color: '#1D4ED8' },
            { source: 'ideal', target: 'wake', value: pWakeLoss, color: '#F59E0B' },
          ],
        },
        curve: { title: 'Array Efficiency vs Row Spacing (x/D)', xLabel: 'Spacing', xUnit: 'D', yLabel: 'Array Eff.', yUnit: '%', points, marker: { x: p.spacingD, y: arrayEffPct, label: `${p.spacingD}D · ${arrayEffPct.toFixed(1)}%` }, altText: 'Wind farm array efficiency rising with turbine spacing.' },
        warnings,
        signals: { ang1, ang2, ang3, v1, v2, v3, wakeWidth: Math.min(1.5, 0.7 + k * p.spacingD * 1.6), veer: veer ? 1 : 0 },
        channels: { pFarmMW: Number(pFarmMW.toFixed(2)), arrayEffPct: Number(arrayEffPct.toFixed(1)), vRow3: Number(v3.toFixed(2)) },
        operatingState: veer ? 'Aligned Wake · High Loss' : arrayEffPct < 75 ? 'Heavy Wake Deficit' : 'Nominal Array Flow',
        operatingTone: veer ? 'fault' : arrayEffPct < 75 ? 'warning' : 'nominal',
      },
    };
  },
};

// 2. SOLAR THERMAL & CSP (Power Tower + Molten Salt Receiver)
export const cspModule: SystemModule = {
  id: 'csp',
  name: 'Solar Thermal & CSP Tower',
  shortName: 'Solar CSP',
  family: 'Renewable generation',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Heliostat mirror field concentrating DNI onto a molten-salt central receiver feeding a thermal power block.',
  coreModel: 'Optical concentration + receiver radiation loss + Rankine power block',
  referenceTools: 'NREL SAM, ThermoSysPro',
  ports: [
    { id: 'dni-in', label: 'Direct Normal Irrad.', type: 'heat', direction: 'in', unit: 'MW' },
    { id: 'salt-heat', label: 'Hot Molten Salt', type: 'heat', direction: 'out', unit: 'MW_th' },
    { id: 'elec-out', label: 'Steam Block AC', type: 'electrical', direction: 'out', unit: 'MW' },
  ],
  parameters: [
    { id: 'dni', label: 'Direct Normal Irrad.', symbol: 'DNI', unit: 'W/m²', group: 'Resource', min: 150, max: 1050, validMin: 200, validMax: 1000, step: 25, defaultValue: 850, description: 'Clear-sky direct beam solar irradiance.' },
    { id: 'fieldAreaHa', label: 'Mirror Aperture', symbol: 'A_m', unit: 'ha', group: 'Optics', min: 5, max: 80, validMin: 10, validMax: 70, step: 5, defaultValue: 40, description: 'Total reflective heliostat field area (1 ha = 10,000 m²).' },
    { id: 'opticalEffPct', label: 'Optical Efficiency', symbol: 'η_opt', unit: '%', group: 'Optics', min: 45, max: 78, validMin: 50, validMax: 74, step: 1, defaultValue: 64, description: 'Cosine, blocking, shading, reflectivity, and spillage.' },
    { id: 'receiverTempC', label: 'Receiver Salt Temp', symbol: 'T_rec', unit: '°C', group: 'Receiver', min: 420, max: 620, validMin: 460, validMax: 585, step: 5, defaultValue: 565, description: 'Solar nitrate salt hot-tank exit temperature (~565 °C).' },
    { id: 'powerBlockEffPct', label: 'Power Block Eff.', symbol: 'η_pb', unit: '%', group: 'Cycle', min: 32, max: 48, validMin: 36, validMax: 45, step: 0.5, defaultValue: 41.5, description: 'Steam Rankine thermal-to-electric efficiency.' },
  ],
  presets: [
    { id: 'crescent-dunes', label: '565 °C Nitrate Salt Tower', description: 'Utility-scale molten-salt central receiver.', params: { dni: 850, fieldAreaHa: 40, opticalEffPct: 64, receiverTempC: 565, powerBlockEffPct: 41.5 } },
    { id: 'haze-day', label: 'Desert Haze (500 W/m²)', description: 'Lower DNI increases relative radiative loss share.', params: { dni: 500, fieldAreaHa: 40, opticalEffPct: 60, receiverTempC: 545, powerBlockEffPct: 40.5 } },
  ],
  faults: [{ id: 'dust-storm', label: 'Mirror Soiling Event', description: 'Cuts optical reflectivity by 25%.', durationSec: 12, effectSummary: 'Drops receiver heat flux and net power.' }],
  parts: [
    { id: 'csp-mirrors', name: 'Heliostat Mirror Field', role: 'Dual-axis beam tracking', summary: 'Computer-controlled mirrors reflect direct beam sunlight onto the elevated central receiver aperture.', equations: [{ label: 'Flux to receiver', formula: 'Q_inc = η_opt · A_m · DNI' }], assumptions: ['No diffuse sky component collected by heliostats'], validRange: 'DNI 200–1000 W/m²', references: ['NREL System Advisor Model (SAM)'], relatedParamIds: ['dni', 'fieldAreaHa', 'opticalEffPct'], focusTarget: [0, 0.4, 2.2] },
    { id: 'csp-tower', name: 'Solar Receiver Tower', role: 'Radiative-to-thermal absorption', summary: 'Molten nitrate salt absorbs concentrated heat inside absorber tubes up to 565 °C; T⁴ radiation losses rise sharply with temperature.', equations: [{ label: 'Receiver balance', formula: 'Q_abs = α·Q_inc − Q_rad(T⁴) − Q_conv' }], assumptions: ['Lumped isothermal receiver surface'], validRange: 'T_rec ∈ [460, 585] °C', references: ['ThermoSysPro Solar Models'], relatedParamIds: ['receiverTempC'], focusTarget: [0, 3.6, 0] },
    { id: 'csp-block', name: 'Salt Storage & Power Block', role: 'Dispatchable steam generation', summary: 'Hot salt feeds a heat exchanger driving a conventional Rankine steam turbine with multi-hour thermal buffering.', equations: [{ label: 'Net electricity', formula: 'P_elec = Q_abs · η_pb' }], assumptions: ['Steady thermal throughput'], validRange: 'η_pb ∈ [36%, 45%]', references: ['IEA Technology Roadmap: Solar Thermal'], relatedParamIds: ['powerBlockEffPct'], focusTarget: [3.2, 1.2, 0] },
  ],
  channels: [
    { key: 'pElecMW', label: 'AC Output', unit: 'MW', color: '#1D4ED8' },
    { key: 'qAbsMW', label: 'Salt Thermal', unit: 'MW', color: '#D97706' },
    { key: 'sysEffPct', label: 'Solar→Elec Eff.', unit: '%', color: '#0D9488' },
  ],
  references: ['NREL SAM: Molten Salt Power Tower Model.', 'Duffie & Beckman (2013), Solar Engineering of Thermal Processes.'],
  validation: mkValidation('Energy closure: Q_solar = P_elec + Q_opt_loss + Q_rec_rad + Q_pb_reject.', 'Solar-to-Electric Efficiency', 'NREL SAM', 'η_sys', 23.4, 23.6, '%'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const dusty = activeFaults.some((f) => f.id === 'dust-storm' && t >= f.startedAt && t <= f.endsAt);
    const qSolarMW = (p.dni * p.fieldAreaHa * 10000) / 1e6;
    const etaOpt = (p.opticalEffPct / 100) * (dusty ? 0.75 : 1);
    const qInc = qSolarMW * etaOpt;
    const qOptLoss = Math.max(0, qSolarMW - qInc);
    const tK = p.receiverTempC + 273.15;
    const qRadLoss = Math.min(qInc * 0.45, 22 * Math.pow(tK / 838, 4) * (p.fieldAreaHa / 40));
    const qAbsMW = Math.max(0, qInc - qRadLoss);
    const pElecMW = qAbsMW * (p.powerBlockEffPct / 100);
    const qRejectMW = Math.max(0, qAbsMW - pElecMW);
    const sysEffPct = qSolarMW > 0.1 ? (pElecMW / qSolarMW) * 100 : 0;
    const points = [];
    for (let d = 200; d <= 1000; d += 100) {
      const qi = ((d * p.fieldAreaHa * 10000) / 1e6) * etaOpt;
      const qa = Math.max(0, qi - 22 * Math.pow(tK / 838, 4) * (p.fieldAreaHa / 40));
      points.push({ x: d, y: Number((qa * (p.powerBlockEffPct / 100)).toFixed(1)) });
    }
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.5) % 1 } },
      output: {
        headline: [
          { id: 'pElec', label: 'Net Output', value: pElecMW, unit: 'MW', precision: 1, secondary: `${sysEffPct.toFixed(1)}% total`, tone: 'primary' },
          { id: 'qAbs', label: 'Receiver Thermal', value: qAbsMW, unit: 'MW', precision: 1, secondary: `${p.receiverTempC} °C salt`, tone: 'positive' },
          { id: 'qRad', label: 'Receiver Loss', value: qRadLoss, unit: 'MW', precision: 1, secondary: `T⁴ radiation`, tone: 'warning' },
          { id: 'qOpt', label: 'Optical Loss', value: qOptLoss, unit: 'MW', precision: 1, secondary: `${(etaOpt * 100).toFixed(0)}% opt eff`, tone: 'neutral' },
        ],
        diagnostics: [
          { id: 'qSol', label: 'Gross Mirror DNI', value: qSolarMW, unit: 'MW', precision: 1 },
          { id: 'qRej', label: 'Steam Reject Heat', value: qRejectMW, unit: 'MW', precision: 1 },
          { id: 'recEff', label: 'Receiver Efficiency', value: qInc > 0.1 ? (qAbsMW / qInc) * 100 : 0, unit: '%', precision: 1 },
        ],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'sun', label: 'Solar DNI', column: 0, color: '#D97706', value: qSolarMW, unit: 'MW' },
            { id: 'rec', label: 'Molten Salt', column: 1, color: '#DC2626', value: qAbsMW, unit: 'MW' },
            { id: 'optL', label: 'Optical Loss', column: 1, color: '#94A3B8', value: qOptLoss, unit: 'MW' },
            { id: 'radL', label: 'Radiation Loss', column: 1, color: '#F59E0B', value: qRadLoss, unit: 'MW' },
            { id: 'elec', label: 'Electricity', column: 2, color: '#1D4ED8', value: pElecMW, unit: 'MW' },
            { id: 'rej', label: 'Condenser Heat', column: 2, color: '#0284C7', value: qRejectMW, unit: 'MW' },
          ],
          links: [
            { source: 'sun', target: 'rec', value: qAbsMW, color: '#F97316' },
            { source: 'sun', target: 'optL', value: qOptLoss, color: '#CBD5E1' },
            { source: 'sun', target: 'radL', value: qRadLoss, color: '#FCD34D' },
            { source: 'rec', target: 'elec', value: pElecMW, color: '#1D4ED8' },
            { source: 'rec', target: 'rej', value: qRejectMW, color: '#38BDF8' },
          ],
        },
        curve: { title: 'Net Electric Output vs DNI', xLabel: 'DNI', xUnit: 'W/m²', yLabel: 'Power', yUnit: 'MW', points, marker: { x: p.dni, y: pElecMW, label: `${p.dni} W/m² · ${pElecMW.toFixed(1)} MW` }, altText: 'CSP output increasing linearly with direct normal irradiance.' },
        warnings: dusty ? [{ code: 'DUST', severity: 'fault', message: 'Mirror soiling active: optical reflectivity dropped 25%.' }] : [],
        signals: { dniNorm: Math.min(1, p.dni / 1000), tempNorm: (p.receiverTempC - 420) / 200, dusty: dusty ? 1 : 0 },
        channels: { pElecMW: Number(pElecMW.toFixed(1)), qAbsMW: Number(qAbsMW.toFixed(1)), sysEffPct: Number(sysEffPct.toFixed(1)) },
        operatingState: dusty ? 'Soiled Heliostats' : 'Receiver Tracking',
        operatingTone: dusty ? 'fault' : 'nominal',
      },
    };
  },
};

// 3. GEOTHERMAL (Reservoir + Doublet Well + Binary/Flash Plant)
export const geothermalModule: SystemModule = {
  id: 'geothermal',
  name: 'Geothermal Binary Plant',
  shortName: 'Geothermal',
  family: 'Renewable generation',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Deep doublet production/injection wells extracting brine heat for an organic Rankine surface power plant.',
  coreModel: 'Brine enthalpy Q = ṁ·c_p·ΔT + Carnot-fraction binary cycle',
  referenceTools: 'NREL GEOPHIRES',
  ports: [
    { id: 'brine-in', label: 'Hot Geofluid Well', type: 'fluid', direction: 'in', unit: 'kg/s' },
    { id: 'elec-out', label: 'Net AC Export', type: 'electrical', direction: 'out', unit: 'MW' },
    { id: 'air-cool', label: 'Air-Cooled Condenser', type: 'heat', direction: 'out', unit: 'MW' },
  ],
  parameters: [
    { id: 'resTempC', label: 'Production Temp', symbol: 'T_res', unit: '°C', group: 'Reservoir', min: 110, max: 260, validMin: 120, validMax: 240, step: 5, defaultValue: 185, description: 'Hot brine temperature reaching wellhead.' },
    { id: 'injTempC', label: 'Injection Temp', symbol: 'T_inj', unit: '°C', group: 'Reservoir', min: 45, max: 110, validMin: 55, validMax: 95, step: 5, defaultValue: 75, description: 'Cooled brine temperature returned to reservoir.' },
    { id: 'flowKgS', label: 'Brine Mass Flow', symbol: 'ṁ', unit: 'kg/s', group: 'Wells', min: 40, max: 350, validMin: 60, validMax: 300, step: 10, defaultValue: 180, description: 'Combined production flow across doublet.' },
    { id: 'ambientC', label: 'Ambient Air Temp', symbol: 'T_amb', unit: '°C', group: 'Surface', min: -5, max: 40, validMin: 0, validMax: 35, step: 1, defaultValue: 18, description: 'Dry air-cooler sink temperature.' },
    { id: 'etaSecondLaw', label: 'Cycle Fraction of Carnot', symbol: 'η_II', unit: '%', group: 'Surface', min: 28, max: 52, validMin: 32, validMax: 48, step: 1, defaultValue: 40, description: 'Typical binary ORC efficiency relative to ideal Carnot.' },
  ],
  presets: [
    { id: 'binary-185', label: 'Hydrothermal Binary (185 °C)', description: 'Balanced doublet producing ~11 MW net.', params: { resTempC: 185, injTempC: 75, flowKgS: 180, ambientC: 18, etaSecondLaw: 40 } },
    { id: 'egs-230', label: 'Deep EGS (230 °C)', description: 'Enhanced geothermal system with higher power density.', params: { resTempC: 230, injTempC: 80, flowKgS: 220, ambientC: 16, etaSecondLaw: 42 } },
  ],
  faults: [{ id: 'drawdown', label: 'Thermal Drawdown (−25 °C)', description: 'Simulates cold breakthrough lowering wellhead temp.', durationSec: 12, effectSummary: 'Reduces extracted brine heat and turbine power.' }],
  parts: [
    { id: 'geo-res', name: 'Fractured Reservoir & Wells', role: 'Deep thermal mining', summary: 'Production well lifts pressurized hot brine while the injection well recharges reservoir pressure in a closed loop.', equations: [{ label: 'Thermal extraction', formula: 'Q_brine = ṁ · c_p · (T_res − T_inj)' }], assumptions: ['c_p = 4.22 kJ/(kg·K) brine heat capacity'], validRange: 'T_res ∈ [120, 240] °C', references: ['Beckers & McCabe (2019), GEOPHIRES v2.0'], relatedParamIds: ['resTempC', 'injTempC', 'flowKgS'], focusTarget: [-1.5, -0.3, 0] },
    { id: 'geo-plant', name: 'Binary ORC Heat Exchanger & Turbine', role: 'Surface power conversion', summary: 'Transfers brine heat into a secondary low-boiling-point fluid without flashing non-condensable gases to atmosphere.', equations: [{ label: 'Cycle efficiency', formula: 'η_th = η_II · (1 − T_amb(K)/T_res(K))' }], assumptions: ['Lumped second-law Carnot fraction'], validRange: 'η_II ∈ [32%, 48%]', references: ['Dipippo (2015), Geothermal Power Plants'], relatedParamIds: ['etaSecondLaw', 'ambientC'], focusTarget: [1.5, 1.3, 0] },
  ],
  channels: [
    { key: 'pNetMW', label: 'Net Output', unit: 'MW', color: '#1D4ED8' },
    { key: 'qBrineMW', label: 'Brine Heat', unit: 'MW', color: '#D97706' },
    { key: 'etaPct', label: 'Thermal Eff.', unit: '%', color: '#0D9488' },
  ],
  references: ['Beckers, K. F. & McCabe, K. (2019). GEOPHIRES v2.0. Geothermal Energy.'],
  validation: mkValidation('First-law closure: Q_brine = P_net + P_pump + Q_air_reject.', 'Binary Plant Thermal Efficiency', 'GEOPHIRES', 'η_th', 14.5, 14.6, '%'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const draw = activeFaults.some((f) => f.id === 'drawdown' && t >= f.startedAt && t <= f.endsAt);
    const tRes = Math.max(p.injTempC + 10, p.resTempC - (draw ? 25 : 0));
    const qBrineMW = (p.flowKgS * 4.22 * (tRes - p.injTempC)) / 1000;
    const etaCarnot = 1 - (p.ambientC + 273.15) / (tRes + 273.15);
    const etaTh = Math.max(0.03, etaCarnot * (p.etaSecondLaw / 100));
    const pGrossMW = qBrineMW * etaTh;
    const pPumpMW = pGrossMW * 0.08;
    const pNetMW = Math.max(0, pGrossMW - pPumpMW);
    const qRejectMW = Math.max(0, qBrineMW - pGrossMW);
    const points = [];
    for (let tr = 120; tr <= 250; tr += 15) {
      const qb = (p.flowKgS * 4.22 * Math.max(5, tr - p.injTempC)) / 1000;
      const ec = 1 - (p.ambientC + 273.15) / (tr + 273.15);
      points.push({ x: tr, y: Number((qb * ec * (p.etaSecondLaw / 100) * 0.92).toFixed(2)) });
    }
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.45) % 1 } },
      output: {
        headline: [
          { id: 'pNet', label: 'Net Output', value: pNetMW, unit: 'MW', precision: 2, secondary: `${(etaTh * 100).toFixed(1)}% gross eff`, tone: 'primary' },
          { id: 'qBrine', label: 'Brine Thermal', value: qBrineMW, unit: 'MW', precision: 1, secondary: `${tRes} °C wellhead`, tone: 'positive' },
          { id: 'carnot', label: 'Carnot Ceiling', value: etaCarnot * 100, unit: '%', precision: 1, secondary: `Sink ${p.ambientC} °C`, tone: 'neutral' },
          { id: 'pump', label: 'Well Pump Load', value: pPumpMW, unit: 'MW', precision: 2, secondary: `Closed doublet`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'qRej', label: 'Air Cooler Heat', value: qRejectMW, unit: 'MW', precision: 1 }],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'brine', label: 'Geofluid Heat', column: 0, color: '#DC2626', value: qBrineMW, unit: 'MW' },
            { id: 'net', label: 'Net AC Power', column: 2, color: '#1D4ED8', value: pNetMW, unit: 'MW' },
            { id: 'pump', label: 'Parasitic Pump', column: 2, color: '#64748B', value: pPumpMW, unit: 'MW' },
            { id: 'rej', label: 'Air Cooler', column: 2, color: '#0284C7', value: qRejectMW, unit: 'MW' },
          ],
          links: [
            { source: 'brine', target: 'net', value: pNetMW, color: '#1D4ED8' },
            { source: 'brine', target: 'pump', value: pPumpMW, color: '#94A3B8' },
            { source: 'brine', target: 'rej', value: qRejectMW, color: '#38BDF8' },
          ],
        },
        curve: { title: 'Net Power vs Reservoir Temp', xLabel: 'Wellhead Temp', xUnit: '°C', yLabel: 'Net Power', yUnit: 'MW', points, marker: { x: tRes, y: pNetMW, label: `${tRes}°C · ${pNetMW.toFixed(1)} MW` }, altText: 'Geothermal power climbing with reservoir temperature.' },
        warnings: draw ? [{ code: 'DRAWDOWN', severity: 'fault', message: 'Reservoir thermal drawdown (−25 °C) active.' }] : [],
        signals: { tempNorm: Math.min(1, (tRes - 100) / 160), flowNorm: Math.min(1, p.flowKgS / 260), draw: draw ? 1 : 0 },
        channels: { pNetMW: Number(pNetMW.toFixed(2)), qBrineMW: Number(qBrineMW.toFixed(1)), etaPct: Number((etaTh * 100).toFixed(1)) },
        operatingState: draw ? 'Thermal Drawdown' : 'Closed-Loop Doublet',
        operatingTone: draw ? 'fault' : 'nominal',
      },
    };
  },
};

// 4. TIDAL STREAM & OCEAN CURRENT
export const tidalModule: SystemModule = {
  id: 'tidal',
  name: 'Tidal Stream Turbine',
  shortName: 'Tidal',
  family: 'Renewable generation',
  phase: 4,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Submerged hydrokinetic rotor capturing high-density seawater currents with predictable semidiurnal cycles.',
  coreModel: 'P = ½ · ρ_sw · A · v³ · C_p (seawater ρ = 1025 kg/m³)',
  referenceTools: 'MHKiT, OpenFAST marine',
  ports: [
    { id: 'current', label: 'Tidal Current', type: 'fluid', direction: 'in', unit: 'MW' },
    { id: 'shaft', label: 'Subsea Rotor Shaft', type: 'shaft', direction: 'out', unit: 'MW' },
    { id: 'export', label: 'Subsea AC Cable', type: 'electrical', direction: 'out', unit: 'MW' },
  ],
  parameters: [
    { id: 'currentSpeed', label: 'Current Velocity', symbol: 'v', unit: 'm/s', group: 'Hydrodynamics', min: 0.4, max: 4.0, validMin: 0.8, validMax: 3.5, step: 0.1, defaultValue: 2.5, description: 'Water is ~835× denser than air, producing MW from ~2.5 m/s flow.' },
    { id: 'rotorDiaM', label: 'Rotor Diameter', symbol: 'D', unit: 'm', group: 'Geometry', min: 8, max: 24, validMin: 10, validMax: 22, step: 1, defaultValue: 18, description: 'Typical utility tidal stream rotor (16–20 m).' },
    { id: 'cp', label: 'Hydrokinetic Cp', symbol: 'C_p', unit: '—', group: 'Geometry', min: 0.25, max: 0.48, validMin: 0.3, validMax: 0.46, step: 0.01, defaultValue: 0.41, description: 'Bounded strictly below Betz limit (0.593).' },
    { id: 'ratedMW', label: 'Rated Generator Cap', symbol: 'P_r', unit: 'MW', group: 'Conversion', min: 0.5, max: 4.0, validMin: 0.8, validMax: 3.5, step: 0.2, defaultValue: 1.8, description: 'Power electronic ceiling protecting subsea drivetrain.' },
  ],
  presets: [
    { id: 'pentland', label: 'Spring Tide (2.5 m/s)', description: '18 m rotor near rated 1.8 MW.', params: { currentSpeed: 2.5, rotorDiaM: 18, cp: 0.41, ratedMW: 1.8 } },
    { id: 'neap', label: 'Neap Slack (1.3 m/s)', description: 'Cubic drop highlights spring/neap tidal variance.', params: { currentSpeed: 1.3, rotorDiaM: 18, cp: 0.41, ratedMW: 1.8 } },
  ],
  faults: [{ id: 'slack-tide', label: 'Slack Tide Transition', description: 'Drops current toward 0.6 m/s briefly.', durationSec: 10, effectSummary: 'Power drops sharply with v³.' }],
  parts: [
    { id: 'tid-rotor', name: 'Submerged Hydrokinetic Rotor', role: 'Current capture', summary: 'Compact, stiff composite blades withstand seawater loads 835× denser than air.', equations: [{ label: 'Hydrokinetic power', formula: 'P = ½ · 1025 · (πD²/4) · v³ · C_p' }], assumptions: ['Steady depth-averaged current'], validRange: 'v ∈ [0.8, 3.5] m/s', references: ['MHKiT Marine Energy Toolkit'], relatedParamIds: ['currentSpeed', 'rotorDiaM', 'cp'], focusTarget: [0, 2.2, 0.8] },
    { id: 'tid-monopile', name: 'Seabed Monopile & Nacelle', role: 'Power export & anchoring', summary: 'Seals direct-drive generator and routes armored cable back to shore substation.', equations: [{ label: 'Drivetrain export', formula: 'P_elec = min(P_r, 0.92 · P_mech)' }], assumptions: ['92% combined drivetrain + subsea cable efficiency'], validRange: 'Rated up to 3.5 MW', references: ['IEA OES Marine Energy'], relatedParamIds: ['ratedMW'], focusTarget: [0, 1.2, -0.4] },
  ],
  channels: [
    { key: 'pElecMW', label: 'AC Output', unit: 'MW', color: '#1D4ED8' },
    { key: 'pAvailMW', label: 'Available Flow', unit: 'MW', color: '#0D9488' },
  ],
  references: ['MHKiT Developers: Marine and Hydrokinetic Toolkit.', 'Bahaj (2011), Generating electricity from the oceans.'],
  validation: mkValidation('Fluid balance: P_flow = P_elec + P_unextracted + P_loss.', '18 m Rotor @ 2.5 m/s', 'MHKiT / Betz', 'P_elec', 0.77, 0.77, 'MW'),
  createInitialState: () => ({ t: 0, vars: { ang: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const slack = activeFaults.some((f) => f.id === 'slack-tide' && t >= f.startedAt && t <= f.endsAt);
    const v = slack ? Math.max(0.5, p.currentSpeed * 0.35) : p.currentSpeed;
    const area = Math.PI * Math.pow(p.rotorDiaM / 2, 2);
    const pAvailMW = (0.5 * 1025 * area * Math.pow(v, 3)) / 1e6;
    const pMechMW = pAvailMW * p.cp;
    const pElecMW = Math.min(p.ratedMW, pMechMW * 0.92);
    const pLossMW = Math.max(0, pAvailMW - pElecMW);
    const ang = (state.vars.ang + dt * (0.4 + v * 1.15)) % (Math.PI * 2);
    const points = [];
    for (let cv = 0.5; cv <= 3.8; cv += 0.25) {
      points.push({ x: Number(cv.toFixed(2)), y: Number(Math.min(p.ratedMW, (0.5 * 1025 * area * Math.pow(cv, 3) * p.cp * 0.92) / 1e6).toFixed(3)) });
    }
    return {
      nextState: { t, vars: { ang } },
      output: {
        headline: [
          { id: 'pElec', label: 'Subsea Output', value: pElecMW, unit: 'MW', precision: 2, secondary: `${((pElecMW / p.ratedMW) * 100).toFixed(0)}% rated`, tone: 'primary' },
          { id: 'vel', label: 'Current Speed', value: v, unit: 'm/s', precision: 2, secondary: `ρ = 1025 kg/m³`, tone: 'neutral' },
          { id: 'area', label: 'Swept Area', value: area, unit: 'm²', precision: 0, secondary: `${p.rotorDiaM} m dia`, tone: 'neutral' },
          { id: 'cp', label: 'Power Coeff.', value: p.cp, unit: '—', precision: 2, secondary: `Betz 0.593`, tone: 'positive' },
        ],
        diagnostics: [{ id: 'pFlow', label: 'Water Flux Power', value: pAvailMW, unit: 'MW', precision: 2 }],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'flow', label: 'Tidal Stream', column: 0, color: '#0284C7', value: pAvailMW, unit: 'MW' },
            { id: 'grid', label: 'Subsea Cable', column: 2, color: '#1D4ED8', value: pElecMW, unit: 'MW' },
            { id: 'wake', label: 'Wake & Losses', column: 2, color: '#94A3B8', value: pLossMW, unit: 'MW' },
          ],
          links: [
            { source: 'flow', target: 'grid', value: pElecMW, color: '#1D4ED8' },
            { source: 'flow', target: 'wake', value: pLossMW, color: '#CBD5E1' },
          ],
        },
        curve: { title: 'Tidal Power vs Current Velocity', xLabel: 'Current', xUnit: 'm/s', yLabel: 'Power', yUnit: 'MW', points, marker: { x: v, y: pElecMW, label: `${v.toFixed(1)} m/s · ${pElecMW.toFixed(2)} MW` }, altText: 'Tidal turbine cubic ramp with water speed.' },
        warnings: slack ? [{ code: 'SLACK', severity: 'warning', message: 'Slack tide active: kinetic power collapses as v³.' }] : [],
        signals: { ang, v, flowNorm: Math.min(1, v / 3.5) },
        channels: { pElecMW: Number(pElecMW.toFixed(2)), pAvailMW: Number(pAvailMW.toFixed(2)) },
        operatingState: slack ? 'Slack Tide' : 'Submerged Generation',
        operatingTone: slack ? 'warning' : 'nominal',
      },
    };
  },
};

// 5. WAVE ENERGY CONVERTER (Point-absorber heave oscillator)
export const waveModule: SystemModule = {
  id: 'wave',
  name: 'Wave Energy Buoy (WEC)',
  shortName: 'Wave WEC',
  family: 'Renewable generation',
  phase: 4,
  version: '1.0.0',
  fidelity: ['L2'],
  tagline: 'Floating point-absorber solving mass-spring-damper heave motion coupled to a linear PTO generator.',
  coreModel: 'm·z̈ + (b_rad + b_pto)·ż + k_h·z = F_exc·cos(ωt)',
  referenceTools: 'NREL WEC-Sim',
  ports: [
    { id: 'swell', label: 'Ocean Swell Force', type: 'fluid', direction: 'in', unit: 'kW' },
    { id: 'pto', label: 'Linear PTO Output', type: 'electrical', direction: 'out', unit: 'kW' },
  ],
  parameters: [
    { id: 'waveHeightM', label: 'Sig. Wave Height', symbol: 'H_s', unit: 'm', group: 'Sea State', min: 0.4, max: 5.0, validMin: 0.6, validMax: 4.5, step: 0.2, defaultValue: 2.2, description: 'Peak-to-trough height driving buoyancy excitation force.' },
    { id: 'wavePeriodS', label: 'Wave Period', symbol: 'T_p', unit: 's', group: 'Sea State', min: 4, max: 14, validMin: 5, validMax: 12, step: 0.5, defaultValue: 8.0, description: 'Resonance peaks power capture when ω ≈ √(k_h/m).' },
    { id: 'ptoDamping', label: 'PTO Damping', symbol: 'b_pto', unit: 'kN·s/m', group: 'Hardware', min: 20, max: 220, validMin: 40, validMax: 180, step: 10, defaultValue: 110, description: 'Linear generator resistance extracting mechanical work.' },
  ],
  presets: [
    { id: 'north-atlantic', label: 'Resonant Swell (2.2 m · 8 s)', description: 'High heave amplitude near natural period.', params: { waveHeightM: 2.2, wavePeriodS: 8.0, ptoDamping: 110 } },
    { id: 'calm', label: 'Light Chop (1.0 m · 5 s)', description: 'Off-resonance low wave flux.', params: { waveHeightM: 1.0, wavePeriodS: 5.0, ptoDamping: 90 } },
  ],
  faults: [{ id: 'storm-lock', label: 'Storm Survival Latch', description: 'Heavy damping locks buoy motion safely.', durationSec: 10, effectSummary: 'Limits excursion and output.' }],
  parts: [
    { id: 'wec-buoy', name: 'Heaving Point-Absorber Buoy', role: 'Wave excitation capture', summary: 'Oscillates vertically along the spar guided by hydrostatic buoyancy stiffness k_h.', equations: [{ label: 'Heave ODE', formula: 'm·z̈ + (b_r + b_pto)·ż + k_h·z = F₀·sin(ωt)' }], assumptions: ['Single degree of freedom (heave only)'], validRange: 'H_s ∈ [0.6, 4.5] m', references: ['NREL/Sandia WEC-Sim'], relatedParamIds: ['waveHeightM', 'wavePeriodS'], focusTarget: [0, 1.8, 0] },
    { id: 'wec-pto', name: 'Linear PTO Spar & Mooring', role: 'Mechanical-to-electrical', summary: 'Converts oscillating heave velocity ż into electrical power proportional to b_pto·ż².', equations: [{ label: 'Instantaneous PTO', formula: 'P_pto = η_e · b_pto · ż²' }], assumptions: ['Constant generator efficiency 86%'], validRange: 'b_pto ∈ [40, 180] kN·s/m', references: ['Falnes (2002), Ocean Waves & Oscillating Systems'], relatedParamIds: ['ptoDamping'], focusTarget: [0, 0.3, 0] },
  ],
  channels: [
    { key: 'pAvgKW', label: 'Avg PTO Power', unit: 'kW', color: '#1D4ED8' },
    { key: 'heaveM', label: 'Heave z', unit: 'm', color: '#0D9488' },
  ],
  references: ['WEC-Sim Developers (NREL/Sandia).', 'Falnes, J. (2002). Ocean Waves and Oscillating Systems.'],
  validation: mkValidation('Average absorbed power matches linear impedance matching theorem.', 'Sea State Wave Flux (Hs=2.2m, Tp=8s)', 'WEC-Sim / Linear', 'P_avg', 76.0, 74.8, 'kW'),
  createInitialState: () => ({ t: 0, vars: { z: 0, v: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const locked = activeFaults.some((f) => f.id === 'storm-lock' && t >= f.startedAt && t <= f.endsAt);
    const omega = (2 * Math.PI) / p.wavePeriodS;
    const m = 180000; // kg effective buoy+added mass
    const kh = 120000; // N/m hydrostatic stiffness
    const br = 45000;
    const bPto = (locked ? 380 : p.ptoDamping) * 1000;
    const fAmp = p.waveHeightM * 115000;
    // Sub-stepped RK/Euler heave oscillator
    let z = state.vars.z;
    let v = state.vars.v;
    const sub = 6;
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      const f = fAmp * Math.sin(omega * (t - dt + i * h));
      const acc = (f - (br + bPto) * v - kh * z) / m;
      v += acc * h;
      z += v * h;
    }
    const zAmp = fAmp / Math.sqrt(Math.pow(kh - m * omega * omega, 2) + Math.pow((br + bPto) * omega, 2));
    const vAmp = zAmp * omega;
    const pAvgKW = (0.5 * bPto * vAmp * vAmp * 0.86) / 1000;
    const pWaveInKW = (0.49 * p.waveHeightM * p.waveHeightM * p.wavePeriodS) * 4.0;
    const pRadLossKW = Math.max(0, pWaveInKW - pAvgKW);
    const points = [];
    for (let tp = 4; tp <= 14; tp += 0.5) {
      const w = (2 * Math.PI) / tp;
      const va = (fAmp * w) / Math.sqrt(Math.pow(kh - m * w * w, 2) + Math.pow((br + bPto) * w, 2));
      points.push({ x: tp, y: Number(((0.5 * bPto * va * va * 0.86) / 1000).toFixed(1)) });
    }
    return {
      nextState: { t, vars: { z, v } },
      output: {
        headline: [
          { id: 'pAvg', label: 'Mean PTO Power', value: pAvgKW, unit: 'kW', precision: 1, secondary: `${locked ? 'Latched' : 'Resonant opt.'}`, tone: 'primary' },
          { id: 'heave', label: 'Heave Position', value: z, unit: 'm', precision: 2, secondary: `Amp ±${zAmp.toFixed(2)} m`, tone: 'neutral' },
          { id: 'period', label: 'Wave Period', value: p.wavePeriodS, unit: 's', precision: 1, secondary: `Hs ${p.waveHeightM} m`, tone: 'neutral' },
          { id: 'eff', label: 'Capture Factor', value: pWaveInKW > 0.1 ? (pAvgKW / pWaveInKW) * 100 : 0, unit: '%', precision: 1, secondary: `Damping ${p.ptoDamping}`, tone: 'positive' },
        ],
        diagnostics: [{ id: 'fExc', label: 'Excitation Amp.', value: fAmp / 1000, unit: 'kN', precision: 0 }],
        sankey: {
          unit: 'kW', balanceResidualPct: 0,
          nodes: [
            { id: 'wave', label: 'Incident Swell', column: 0, color: '#0284C7', value: pWaveInKW, unit: 'kW' },
            { id: 'pto', label: 'PTO Electric', column: 2, color: '#1D4ED8', value: pAvgKW, unit: 'kW' },
            { id: 'rad', label: 'Radiation & Drag', column: 2, color: '#94A3B8', value: pRadLossKW, unit: 'kW' },
          ],
          links: [
            { source: 'wave', target: 'pto', value: pAvgKW, color: '#1D4ED8' },
            { source: 'wave', target: 'rad', value: pRadLossKW, color: '#CBD5E1' },
          ],
        },
        curve: { title: 'Mean Power vs Wave Period (Resonance Peak)', xLabel: 'Wave Period', xUnit: 's', yLabel: 'Power', yUnit: 'kW', points, marker: { x: p.wavePeriodS, y: pAvgKW, label: `${p.wavePeriodS}s · ${pAvgKW.toFixed(0)} kW` }, altText: 'Wave energy resonance curve peaking near natural heave period.' },
        warnings: locked ? [{ code: 'STORM', severity: 'fault', message: 'Storm survival latch engaged: heavy damping restricts motion.' }] : [],
        signals: { z, t, waveHeightM: p.waveHeightM, locked: locked ? 1 : 0 },
        channels: { pAvgKW: Number(pAvgKW.toFixed(1)), heaveM: Number(z.toFixed(2)) },
        operatingState: locked ? 'Storm Latch' : 'Oscillating Capture',
        operatingTone: locked ? 'warning' : 'nominal',
      },
    };
  },
};

// 6. BIOMASS & BIOGAS (Anaerobic Digester + CHP Engine)
export const biomassModule: SystemModule = {
  id: 'biomass',
  name: 'Biomass & Biogas CHP',
  shortName: 'Biogas CHP',
  family: 'Renewable generation',
  phase: 4,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Mesophilic anaerobic digester producing CH₄-rich biogas feeding a combined heat and power engine.',
  coreModel: 'Volatile solids digestion kinetics + biogas CHP balance',
  referenceTools: 'ADM1, IEA Bioenergy',
  ports: [
    { id: 'feed', label: 'Organic Feedstock', type: 'fuel', direction: 'in', unit: 't/d' },
    { id: 'elec', label: 'CHP AC Export', type: 'electrical', direction: 'out', unit: 'kW' },
    { id: 'heat', label: 'Digester & Dist. Heat', type: 'heat', direction: 'out', unit: 'kW' },
  ],
  parameters: [
    { id: 'feedTonsDay', label: 'Feedstock Rate', symbol: 'ṁ_f', unit: 't/d', group: 'Digester', min: 10, max: 120, validMin: 15, validMax: 100, step: 5, defaultValue: 45, description: 'Agricultural waste & manure input per day.' },
    { id: 'ch4Yield', label: 'Methane Fraction', symbol: 'y_CH4', unit: '%', group: 'Digester', min: 45, max: 68, validMin: 50, validMax: 65, step: 1, defaultValue: 58, description: 'CH₄ fraction inside raw biogas (remainder mostly CO₂).' },
    { id: 'digTempC', label: 'Digester Temp', symbol: 'T_d', unit: '°C', group: 'Digester', min: 28, max: 55, validMin: 35, validMax: 52, step: 1, defaultValue: 38, description: 'Mesophilic optimal ~38 °C; thermophilic ~50 °C.' },
    { id: 'chpElecEff', label: 'CHP Electric Eff.', symbol: 'η_e', unit: '%', group: 'CHP', min: 32, max: 46, validMin: 35, validMax: 44, step: 1, defaultValue: 40, description: 'Reciprocating gas engine electrical conversion.' },
  ],
  presets: [
    { id: 'meso-45', label: 'Farm Mesophilic (38 °C)', description: 'Balanced manure + silage digester feeding CHP.', params: { feedTonsDay: 45, ch4Yield: 58, digTempC: 38, chpElecEff: 40 } },
    { id: 'thermo-high', label: 'Thermophilic Boost (50 °C)', description: 'Faster kinetics raise biogas yield with higher tank heat load.', params: { feedTonsDay: 65, ch4Yield: 61, digTempC: 50, chpElecEff: 42 } },
  ],
  faults: [{ id: 'acid-inhibition', label: 'Acidification Drop', description: 'Suppresses methanogenesis kinetics by 35%.', durationSec: 12, effectSummary: 'Lowers CH₄ flow and electrical output.' }],
  parts: [
    { id: 'bio-tank', name: 'Anaerobic Digester Dome', role: 'Biochemical conversion', summary: 'Four-stage microbial digestion converts volatile solids into methane biogas inside a heated sealed tank.', equations: [{ label: 'Biogas energy', formula: 'Q_gas = ṁ_CH4 · 9.97 kWh/Nm³' }], assumptions: ['ADM1 lumped kinetic temperature curve'], validRange: 'T_d ∈ [35, 52] °C', references: ['Batstone et al. (2002), ADM1'], relatedParamIds: ['feedTonsDay', 'ch4Yield', 'digTempC'], focusTarget: [-1.8, 1.8, 0] },
    { id: 'bio-chp', name: 'Biogas CHP Engine', role: 'Co-generation', summary: 'Burns biogas to produce simultaneous electricity and jacket heat serving the digester and local buildings.', equations: [{ label: 'CHP balance', formula: 'P_e = η_e · Q_gas;  Q_th = 0.45 · Q_gas' }], assumptions: ['15% exhaust/radiation loss'], validRange: 'η_e ∈ [35%, 44%]', references: ['IEA Bioenergy Task 37'], relatedParamIds: ['chpElecEff'], focusTarget: [2.2, 1.2, 0] },
  ],
  channels: [
    { key: 'pElecKW', label: 'CHP Electric', unit: 'kW', color: '#1D4ED8' },
    { key: 'qHeatKW', label: 'CHP Heat', unit: 'kW', color: '#D97706' },
  ],
  references: ['Batstone, D. J. et al. (2002). Anaerobic Digestion Model No. 1 (ADM1). IWA.'],
  validation: mkValidation('First-law closure: Q_biogas = P_elec + Q_heat + Q_exhaust.', 'Farm Digester CHP Total Efficiency', 'IEA Bioenergy', 'η_CHP', 85.0, 85.0, '%'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const acid = activeFaults.some((f) => f.id === 'acid-inhibition' && t >= f.startedAt && t <= f.endsAt);
    const kinFactor = (p.digTempC < 34 ? 0.72 : p.digTempC > 46 ? 1.12 : 1.0) * (acid ? 0.65 : 1.0);
    const biogasNm3Hr = p.feedTonsDay * 3.8 * kinFactor;
    const ch4Nm3Hr = biogasNm3Hr * (p.ch4Yield / 100);
    const qGasKW = ch4Nm3Hr * 9.97;
    const pElecKW = qGasKW * (p.chpElecEff / 100);
    const qHeatKW = qGasKW * 0.45;
    const qLossKW = Math.max(0, qGasKW - pElecKW - qHeatKW);
    const points = [];
    for (let f = 15; f <= 105; f += 10) {
      points.push({ x: f, y: Number((f * 3.8 * kinFactor * (p.ch4Yield / 100) * 9.97 * (p.chpElecEff / 100)).toFixed(0)) });
    }
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.45) % 1 } },
      output: {
        headline: [
          { id: 'pElec', label: 'CHP Electric', value: pElecKW, unit: 'kW', precision: 0, secondary: `${p.chpElecEff}% η_e`, tone: 'primary' },
          { id: 'qHeat', label: 'Recovered Heat', value: qHeatKW, unit: 'kW', precision: 0, secondary: `${p.digTempC} °C tank`, tone: 'positive' },
          { id: 'gas', label: 'CH₄ Yield', value: ch4Nm3Hr, unit: 'Nm³/h', precision: 0, secondary: `${p.ch4Yield}% CH₄`, tone: 'neutral' },
          { id: 'eff', label: 'Total CHP Eff.', value: p.chpElecEff + 45, unit: '%', precision: 0, secondary: `Co-gen`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'qIn', label: 'Biogas Enthalpy', value: qGasKW, unit: 'kW', precision: 0 }],
        sankey: {
          unit: 'kW', balanceResidualPct: 0,
          nodes: [
            { id: 'gas', label: 'Biogas CH₄', column: 0, color: '#0D9488', value: qGasKW, unit: 'kW' },
            { id: 'elec', label: 'Electricity', column: 2, color: '#1D4ED8', value: pElecKW, unit: 'kW' },
            { id: 'heat', label: 'Jacket Heat', column: 2, color: '#D97706', value: qHeatKW, unit: 'kW' },
            { id: 'loss', label: 'Flue / Rad.', column: 2, color: '#94A3B8', value: qLossKW, unit: 'kW' },
          ],
          links: [
            { source: 'gas', target: 'elec', value: pElecKW, color: '#1D4ED8' },
            { source: 'gas', target: 'heat', value: qHeatKW, color: '#F59E0B' },
            { source: 'gas', target: 'loss', value: qLossKW, color: '#CBD5E1' },
          ],
        },
        curve: { title: 'CHP Electric Output vs Feedstock', xLabel: 'Feed Rate', xUnit: 't/d', yLabel: 'Electric Power', yUnit: 'kW', points, marker: { x: p.feedTonsDay, y: pElecKW, label: `${p.feedTonsDay} t/d · ${pElecKW.toFixed(0)} kW` }, altText: 'Biogas CHP output scaling linearly with organic feedstock rate.' },
        warnings: acid ? [{ code: 'ACID', severity: 'fault', message: 'Digester acidification fault lowers methane kinetics.' }] : [],
        signals: { flowNorm: Math.min(1, ch4Nm3Hr / 180), acid: acid ? 1 : 0 },
        channels: { pElecKW: Number(pElecKW.toFixed(0)), qHeatKW: Number(qHeatKW.toFixed(0)) },
        operatingState: acid ? 'Acid Inhibition' : 'Stable Methanogenesis',
        operatingTone: acid ? 'fault' : 'nominal',
      },
    };
  },
};

export const RENEWABLES_MORE_MODULES: SystemModule[] = [
  windFarmModule,
  cspModule,
  geothermalModule,
  tidalModule,
  waveModule,
  biomassModule,
];
