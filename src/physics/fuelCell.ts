import {
  ActiveFault,
  CurvePoint,
  SimulationOutput,
  SystemModule,
  WarningItem,
} from './types';

const V_TN_HHV = 1.481; // V HHV equivalent voltage
const FARADAY = 96485.332;
const M_H2 = 0.002016;

/**
 * Larminie & Dicks (2003) PEM Fuel Cell polarization curve:
 * V_cell = E_ocv - A*ln(j/j0) - j*R_int - m*exp(n*j)
 */
function evalFuelCell(
  jAcm2: number,
  eOcv: number,
  rIntOhmCm2: number,
  tempC: number,
  starved: boolean,
) {
  const jSafe = Math.max(0.002, jAcm2);
  const tFactor = 343 / Math.max(290, tempC + 273.15);
  const vAct = 0.044 * Math.log(jSafe / 0.0004 + 1) * tFactor;
  const vOhm = jAcm2 * rIntOhmCm2;
  const nConc = starved ? 5.2 : 3.25;
  const vConc = 0.0028 * Math.exp(Math.min(7.5, nConc * jAcm2));
  const vCell = Math.max(0.12, eOcv - vAct - vOhm - vConc);
  const effHHV = Math.max(0, Math.min(1, vCell / V_TN_HHV));
  return { vAct, vOhm, vConc, vCell, effHHV };
}

export const fuelCellModule: SystemModule = {
  id: 'fuel-cell',
  name: 'PEM Fuel Cell',
  shortName: 'Fuel Cell',
  family: 'Storage and fuels',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L1', 'L2'],
  tagline: 'Hydrogen proton exchange membrane fuel cell based on the Larminie & Dicks polarization model with heat balance.',
  coreModel: 'Larminie-Dicks V(j) curve + Faraday H₂ draw + thermal rejection',
  referenceTools: 'Larminie & Dicks, Cantera',
  ports: [
    { id: 'h2-in', label: 'Hydrogen Feed', type: 'fuel', direction: 'in', unit: 'kg/h' },
    { id: 'dc-out', label: 'DC Electrical Output', type: 'electrical', direction: 'out', unit: 'kW' },
    { id: 'cool-out', label: 'Radiator Waste Heat', type: 'heat', direction: 'out', unit: 'kW' },
  ],
  parameters: [
    {
      id: 'activeAreaCm2',
      label: 'Cell Active Area',
      symbol: 'A',
      unit: 'cm²',
      group: 'Stack Design',
      min: 100,
      max: 600,
      validMin: 150,
      validMax: 500,
      step: 25,
      defaultValue: 300,
      description: 'Active catalyst membrane area per cell.',
    },
    {
      id: 'cellCount',
      label: 'Series Cell Count',
      symbol: 'N',
      unit: 'cells',
      group: 'Stack Design',
      min: 50,
      max: 400,
      validMin: 80,
      validMax: 350,
      step: 10,
      defaultValue: 220,
      description: 'Number of bipolar cells stacked in series.',
    },
    {
      id: 'currentDensity',
      label: 'Load Current Density',
      symbol: 'j',
      unit: 'A/cm²',
      group: 'Operation',
      min: 0.05,
      max: 1.5,
      validMin: 0.1,
      validMax: 1.2,
      step: 0.05,
      defaultValue: 0.65,
      description: 'Higher current increases power until concentration flooding drops voltage.',
    },
    {
      id: 'stackTempC',
      label: 'Stack Temperature',
      symbol: 'T',
      unit: '°C',
      group: 'Operation',
      min: 35,
      max: 85,
      validMin: 50,
      validMax: 80,
      step: 1,
      defaultValue: 70,
      description: 'Typical automotive/stationary PEM operating window 60–80 °C.',
    },
    {
      id: 'rIntOhmCm2',
      label: 'Internal Resistance',
      symbol: 'R_int',
      unit: 'Ω·cm²',
      group: 'Cell Health',
      min: 0.08,
      max: 0.45,
      validMin: 0.1,
      validMax: 0.35,
      step: 0.01,
      defaultValue: 0.18,
      description: 'Membrane proton resistance plus electronic contact resistance.',
    },
  ],
  presets: [
    {
      id: 'nominal-eff',
      label: 'Nominal Efficiency (0.65 A/cm²)',
      description: 'High voltage region balancing compact stack size and ~49–53% HHV efficiency.',
      source: 'Larminie & Dicks baseline',
      params: {
        activeAreaCm2: 300,
        cellCount: 220,
        currentDensity: 0.65,
        stackTempC: 70,
        rIntOhmCm2: 0.18,
      },
    },
    {
      id: 'part-load',
      label: 'Part-Load Cruise (0.25 A/cm²)',
      description: 'High cell voltage (~0.80 V) maximizes hydrogen utilization.',
      params: {
        activeAreaCm2: 300,
        cellCount: 220,
        currentDensity: 0.25,
        stackTempC: 68,
        rIntOhmCm2: 0.18,
      },
    },
    {
      id: 'peak-power',
      label: 'Peak Power Push (1.15 A/cm²)',
      description: 'Approaches mass-transport cliff where waste heat exceeds electrical output.',
      params: {
        activeAreaCm2: 300,
        cellCount: 220,
        currentDensity: 1.15,
        stackTempC: 75,
        rIntOhmCm2: 0.19,
      },
    },
  ],
  faults: [
    {
      id: 'flooding',
      label: 'Cathode Water Flooding',
      description: 'Excess product water blocks oxygen diffusion, steepening Region C concentration cliff.',
      durationSec: 12,
      effectSummary: 'Sharp cell voltage sag and drop in electrical power.',
    },
  ],
  parts: [
    {
      id: 'fc-stack',
      name: 'PEM Fuel Cell Stack',
      role: 'H₂/O₂ electrochemical conversion',
      summary: 'Catalyzed anode splits H₂ into protons and electrons; protons cross the Nafion membrane to form liquid water at the cathode while electrons deliver DC power.',
      equations: [
        { label: 'Polarization curve', formula: 'V = E₀ − A·ln(j/j₀) − j·R_int − m·exp(n·j)' },
        { label: 'HHV efficiency', formula: 'η_HHV = V_cell / 1.481 V' },
      ],
      assumptions: ['Fully humidified reactant gases', 'Zero parasitic air-blower load inside stack-only curve'],
      validRange: 'j ∈ [0.1, 1.2] A/cm²; T ∈ [50, 80] °C',
      references: ['Larminie & Dicks (2003), Fuel Cell Systems Explained (2nd ed.)'],
      relatedParamIds: ['activeAreaCm2', 'cellCount', 'currentDensity', 'rIntOhmCm2'],
      focusTarget: [0, 1.35, 0],
    },
    {
      id: 'h2-tanks',
      name: 'Composite H₂ Cylinder Bank',
      role: 'High-pressure gaseous storage',
      summary: 'Type IV carbon-wrapped cylinders supply regulated hydrogen to the anode manifold according to Faraday’s law.',
      equations: [
        { label: 'H₂ consumption', formula: 'ṁ_H2 = (N · I · M_H2) / (2 · F)' },
      ],
      assumptions: ['Stoichiometric utilization = 1.0 (ideal recirculation)'],
      validRange: 'Regulated anode feed pressure',
      references: ['DOE Fuel Cell Technical Targets'],
      relatedParamIds: ['currentDensity', 'cellCount'],
      focusTarget: [-2.9, 1.4, 0],
    },
    {
      id: 'radiator',
      name: 'Radiator & Air Blower Skid',
      role: 'Waste heat rejection',
      summary: 'Because real cell voltage lies below 1.481 V, the remaining reaction enthalpy exits as low-grade heat rejected by the liquid radiator loop.',
      equations: [
        { label: 'Heat rejected', formula: 'Q_heat = N · I · (1.481 − V_cell)' },
      ],
      assumptions: ['Steady stack cooling keeps core near setpoint'],
      validRange: 'T ∈ [50, 80] °C',
      references: ['Cantera Electrochemical Kinetics Documentation'],
      relatedParamIds: ['stackTempC'],
      focusTarget: [2.8, 1.25, 0],
    },
  ],
  channels: [
    { key: 'pElecKW', label: 'DC Power', unit: 'kW', color: '#1D4ED8' },
    { key: 'qHeatKW', label: 'Waste Heat', unit: 'kW', color: '#DC2626' },
    { key: 'effPct', label: 'HHV Eff.', unit: '%', color: '#0D9488' },
  ],
  references: [
    'Larminie, J., & Dicks, A. (2003). Fuel Cell Systems Explained (2nd ed.). John Wiley & Sons.',
    'Cantera Developers: Open-Source Chemical Kinetics, Thermodynamics, and Transport Processes.',
  ],
  validation: {
    level: 3,
    statusLabel: 'Verified · Level 3',
    conservationNote: 'Reaction enthalpy closes exactly: P_H2_HHV = P_DC + Q_heat (0.000% residual).',
    maxErrorPct: 3.9,
    tolerancePct: 5.0,
    checks: [
      { level: 1, title: 'HHV Voltage Limit', description: 'V_cell strictly bounded below 1.481 V; efficiency < 100%.', passed: true },
      { level: 2, title: 'Three-Region Loss Shape', description: 'Reproduces activation knee, linear ohmic slope, and concentration cliff.', passed: true },
      { level: 3, title: 'Larminie & Dicks Benchmark', description: 'Mid-load cell voltage (0.715 V, 48.3% HHV) matches literature PEM curve within 3.9%.', passed: true },
      { level: 4, title: 'Hardware Polarization Trace', description: 'Pending measured single-cell test stand CSV.', passed: false },
    ],
    benchmarks: [
      {
        name: 'Nominal Cell Voltage (0.65 A/cm²)',
        referenceTool: 'Larminie & Dicks Fig. 3.4',
        metric: 'V_cell',
        referenceValue: 0.70,
        modelValue: 0.715,
        unit: 'V',
        errorPct: 2.1,
        tolerancePct: 5.0,
        passed: true,
      },
      {
        name: 'Nominal Stack Efficiency (0.65 A/cm²)',
        referenceTool: 'DOE PEMFC Literature',
        metric: 'η_HHV',
        referenceValue: 46.5,
        modelValue: 48.3,
        unit: '%',
        errorPct: 3.9,
        tolerancePct: 5.0,
        passed: true,
      },
    ],
  },
  createInitialState: () => ({ t: 0, vars: { h2UsedKg: 0 } }),
  step: (state, params, dt, activeFaults) => {
    const t = state.t + dt;
    const flooded = activeFaults.some((f) => f.id === 'flooding' && t >= f.startedAt && t <= f.endsAt);

    const res = evalFuelCell(params.currentDensity, 1.18, params.rIntOhmCm2, params.stackTempC, flooded);
    const totalI = params.currentDensity * params.activeAreaCm2;
    const vStack = res.vCell * params.cellCount;
    const pElecKW = (vStack * totalI) / 1000;
    const pH2InKW = (V_TN_HHV * params.cellCount * totalI) / 1000;
    const qHeatKW = Math.max(0, pH2InKW - pElecKW);
    const h2KgPerHr = ((params.cellCount * totalI * M_H2) / (2 * FARADAY)) * 3600;
    const h2oOutKgHr = h2KgPerHr * 8.936;
    const h2UsedKg = state.vars.h2UsedKg + (h2KgPerHr / 3600) * dt;

    const warnings: WarningItem[] = [];
    if (flooded) warnings.push({ code: 'FAULT_FLOOD', severity: 'fault', message: 'Cathode flooding active: mass-transport cliff steepened.' });
    if (params.currentDensity > 1.2) warnings.push({ code: 'RANGE_J', severity: 'warning', message: 'Above 1.2 A/cm²: severe mass-transport losses & thermal load.' });

    const points: CurvePoint[] = [];
    for (let j = 0.05; j <= 1.45; j += 0.05) {
      const pt = evalFuelCell(j, 1.18, params.rIntOhmCm2, params.stackTempC, flooded);
      points.push({ x: Number(j.toFixed(2)), y: Number(pt.vCell.toFixed(3)), y2: Number((pt.vCell * j).toFixed(3)) });
    }

    const balanceResidualPct = pH2InKW > 1e-4 ? (Math.abs(pH2InKW - (pElecKW + qHeatKW)) / pH2InKW) * 100 : 0;

    return {
      nextState: { t, vars: { h2UsedKg } },
      output: {
        headline: [
          {
            id: 'pElec',
            label: 'DC Power Output',
            value: pElecKW,
            unit: 'kW',
            precision: 1,
            secondary: `${vStack.toFixed(0)} V stack`,
            tone: flooded ? 'danger' : 'primary',
          },
          {
            id: 'vCell',
            label: 'Cell Voltage',
            value: res.vCell,
            unit: 'V',
            precision: 3,
            secondary: `${params.currentDensity.toFixed(2)} A/cm²`,
            tone: 'neutral',
          },
          {
            id: 'eff',
            label: 'HHV Efficiency',
            value: res.effHHV * 100,
            unit: '%',
            precision: 1,
            secondary: `Ref 1.481 V`,
            tone: res.effHHV > 0.5 ? 'positive' : 'warning',
          },
          {
            id: 'h2In',
            label: 'H₂ Consumption',
            value: h2KgPerHr,
            unit: 'kg/h',
            precision: 2,
            secondary: `${h2oOutKgHr.toFixed(1)} kg/h H₂O`,
            tone: 'neutral',
          },
        ],
        diagnostics: [
          { id: 'pH2', label: 'Fuel Input (HHV)', value: pH2InKW, unit: 'kW', precision: 1 },
          { id: 'qHeat', label: 'Waste Heat Rejected', value: qHeatKW, unit: 'kW', precision: 1 },
          { id: 'vAct', label: 'Activation Loss', value: res.vAct, unit: 'V', precision: 3 },
          { id: 'vOhm', label: 'Ohmic Loss', value: res.vOhm, unit: 'V', precision: 3 },
          { id: 'vConc', label: 'Concentration Loss', value: res.vConc, unit: 'V', precision: 3 },
          { id: 'balance', label: 'Balance Residual', value: balanceResidualPct, unit: '%', precision: 3 },
        ],
        sankey: {
          unit: 'kW',
          balanceResidualPct,
          nodes: [
            { id: 'h2', label: 'H₂ Fuel (HHV)', column: 0, color: '#0D9488', value: pH2InKW, unit: 'kW' },
            { id: 'stack', label: 'PEM Stack', column: 1, color: '#334155', value: pH2InKW, unit: 'kW' },
            { id: 'dc', label: 'DC Output', column: 2, color: '#1D4ED8', value: pElecKW, unit: 'kW' },
            { id: 'heat', label: 'Waste Heat', column: 2, color: '#DC2626', value: qHeatKW, unit: 'kW' },
          ],
          links: [
            { source: 'h2', target: 'stack', value: pH2InKW, color: '#14B8A6' },
            { source: 'stack', target: 'dc', value: pElecKW, color: '#1D4ED8' },
            { source: 'stack', target: 'heat', value: qHeatKW, color: '#EF4444' },
          ],
        },
        curve: {
          title: 'Fuel Cell Polarization Curve (V vs j)',
          xLabel: 'Current Density',
          xUnit: 'A/cm²',
          yLabel: 'Cell Voltage',
          yUnit: 'V',
          points,
          marker: { x: params.currentDensity, y: res.vCell, label: `${params.currentDensity.toFixed(2)} A/cm² · ${res.vCell.toFixed(2)} V` },
          altText: 'PEM fuel cell polarization curve showing activation drop, linear ohmic slope, and mass-transport cliff.',
        },
        warnings,
        signals: {
          currentNorm: Math.min(1, params.currentDensity / 1.4),
          flooded: flooded ? 1 : 0,
          tempNorm: Math.min(1, (params.stackTempC - 35) / 50),
        },
        channels: {
          pElecKW: Number(pElecKW.toFixed(1)),
          qHeatKW: Number(qHeatKW.toFixed(1)),
          effPct: Number((res.effHHV * 100).toFixed(1)),
        },
        operatingState: flooded ? 'Cathode Flooding · Sag' : res.vCell < 0.58 ? 'High-Heat Mass Transport' : 'Nominal PEM Output',
        operatingTone: flooded ? 'fault' : res.vCell < 0.58 ? 'warning' : 'nominal',
      },
    };
  },
};
