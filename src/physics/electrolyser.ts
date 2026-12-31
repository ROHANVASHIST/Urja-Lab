import {
  ActiveFault,
  CurvePoint,
  SimulationOutput,
  SystemModule,
  WarningItem,
} from './types';

const V_REV_STD = 1.229; // V standard reversible potential (25 °C)
const V_TN_HHV = 1.481; // V thermoneutral voltage (HHV, 39.4 kWh/kg H2)
const FARADAY = 96485.332; // C/mol
const M_H2 = 0.002016; // kg/mol
const HHV_KWH_KG = 39.4; // kWh/kg H2 higher heating value

function evalElectrolyserCell(
  jAcm2: number,
  tempC: number,
  pressureBar: number,
  rOhmCm2: number,
  faradaicEffPct: number,
) {
  const tK = Math.max(290, tempC + 273.15);
  // Nernst reversible voltage with mild temperature & pressure adjustment
  const vRev = Math.max(
    1.12,
    V_REV_STD - 0.00084 * (tempC - 25) + ((8.314 * tK) / (2 * FARADAY)) * Math.log(Math.max(1, pressureBar)),
  );
  // Activation (Butler-Volmer / Tafel lumped anode+cathode, calibrated to Carmo et al. 2013)
  const jSafe = Math.max(0.01, jAcm2);
  const vAct = jAcm2 <= 0.005 ? 0 : 0.036 * Math.log(jSafe / 0.001 + 1) * (353 / tK);
  // Membrane + bipolar plate ohmic loss (Nafion conductivity improves with temp)
  const rEff = rOhmCm2 * (1 - 0.005 * (tempC - 60));
  const vOhm = jAcm2 * Math.max(0.08, rEff);
  // Mass transport / bubble occlusion overpotential above ~2.2 A/cm²
  const vConc = 0.004 * Math.exp(Math.min(6, 1.15 * jAcm2));
  const vCell = vRev + vAct + vOhm + vConc;

  const etaF = faradaicEffPct / 100;
  // Stack voltage HHV efficiency = (V_tn / V_cell) * eta_F
  const effHHV = Math.min(1.0, (V_TN_HHV / Math.max(V_TN_HHV * 0.85, vCell)) * etaF);
  const kwhPerKgStack = (2 * FARADAY * vCell) / (M_H2 * 3.6e6 * etaF);

  return { vRev, vAct, vOhm, vConc, vCell, effHHV, kwhPerKgStack };
}

export const electrolyserModule: SystemModule = {
  id: 'electrolyser',
  name: 'PEM Electrolyser',
  shortName: 'Electrolyser',
  family: 'Storage and fuels',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L1', 'L2'],
  tagline: 'Proton exchange membrane water electrolyser with polarization curve, Faraday’s law H₂ yield, and thermal balance.',
  coreModel: 'Polarization curve (V_rev + η_act + η_ohm + η_conc) + Faraday’s law',
  referenceTools: 'NREL/NLR electrolysis data, DOE H2A targets',
  ports: [
    { id: 'dc-in', label: 'DC Rectifier Input', type: 'electrical', direction: 'in', unit: 'MW' },
    { id: 'di-water', label: 'Deionized Water', type: 'fluid', direction: 'in', unit: 'kg/h' },
    { id: 'h2-out', label: 'Hydrogen Gas', type: 'fuel', direction: 'out', unit: 'kg/h' },
    { id: 'waste-heat', label: 'Stack Cooling Heat', type: 'heat', direction: 'out', unit: 'kW' },
  ],
  parameters: [
    {
      id: 'stackAreaM2',
      label: 'Total Active Area',
      symbol: 'A_act',
      unit: 'm²',
      group: 'Stack Design',
      min: 0.2,
      max: 6.0,
      validMin: 0.4,
      validMax: 5.0,
      step: 0.2,
      defaultValue: 2.0,
      description: 'Combined membrane area across all cells in the stack (e.g., 100 cells × 200 cm²).',
    },
    {
      id: 'currentDensity',
      label: 'Current Density',
      symbol: 'j',
      unit: 'A/cm²',
      group: 'Operation',
      min: 0.1,
      max: 3.4,
      validMin: 0.2,
      validMax: 2.6,
      step: 0.05,
      defaultValue: 1.8,
      description: 'Commercial PEM stacks typically operate between 1.5 and 2.5 A/cm².',
    },
    {
      id: 'stackTempC',
      label: 'Stack Temperature',
      symbol: 'T',
      unit: '°C',
      group: 'Operation',
      min: 25,
      max: 85,
      validMin: 40,
      validMax: 80,
      step: 1,
      defaultValue: 65,
      description: 'Higher temperature accelerates kinetics and lowers membrane resistance.',
    },
    {
      id: 'pressureBar',
      label: 'Cathode H₂ Pressure',
      symbol: 'p',
      unit: 'bar',
      group: 'Operation',
      min: 1,
      max: 45,
      validMin: 1,
      validMax: 35,
      step: 1,
      defaultValue: 30,
      description: 'Electrochemical compression reduces downstream mechanical compressor load.',
    },
    {
      id: 'rOhmCm2',
      label: 'Area-Specific Resistance',
      symbol: 'r_Ω',
      unit: 'Ω·cm²',
      group: 'Cell Health',
      min: 0.1,
      max: 0.45,
      validMin: 0.12,
      validMax: 0.35,
      step: 0.01,
      defaultValue: 0.18,
      description: 'Lumped Nafion membrane, bipolar plate, and interfacial contact resistance.',
    },
    {
      id: 'faradaicEffPct',
      label: 'Faradaic Efficiency',
      symbol: 'η_F',
      unit: '%',
      group: 'Cell Health',
      min: 88,
      max: 99.8,
      validMin: 94,
      validMax: 99.5,
      step: 0.2,
      defaultValue: 98.5,
      description: 'Accounts for minor H₂ crossover through the polymer membrane.',
    },
    {
      id: 'bopOverheadPct',
      label: 'BoP Auxiliary Load',
      symbol: 'L_BoP',
      unit: '%',
      group: 'System',
      min: 2,
      max: 18,
      validMin: 4,
      validMax: 14,
      step: 0.5,
      defaultValue: 8,
      description: 'Rectifier losses, water circulation pumps, dryers, and control instrumentation.',
    },
  ],
  presets: [
    {
      id: 'commercial-rated',
      label: 'Commercial Rated (1.8 A/cm²)',
      description: 'Balanced CAPEX/OPEX operating point at 65 °C and 30 bar.',
      source: 'NREL/DOE H2A baseline',
      params: {
        stackAreaM2: 2.0,
        currentDensity: 1.8,
        stackTempC: 65,
        pressureBar: 30,
        rOhmCm2: 0.18,
        faradaicEffPct: 98.5,
        bopOverheadPct: 8,
      },
    },
    {
      id: 'high-efficiency',
      label: 'Part-Load High Efficiency',
      description: '0.6 A/cm² keeps cell voltage low near 1.56 V (~93% stack HHV).',
      params: {
        stackAreaM2: 2.0,
        currentDensity: 0.6,
        stackTempC: 70,
        pressureBar: 20,
        rOhmCm2: 0.16,
        faradaicEffPct: 98.0,
        bopOverheadPct: 9,
      },
    },
    {
      id: 'compact-peak',
      label: 'High-Density Overload (2.8 A/cm²)',
      description: 'Pushes cell voltage >2.0 V showing ohmic and bubble transport losses.',
      params: {
        stackAreaM2: 2.0,
        currentDensity: 2.8,
        stackTempC: 60,
        pressureBar: 35,
        rOhmCm2: 0.22,
        faradaicEffPct: 98.8,
        bopOverheadPct: 8,
      },
    },
  ],
  faults: [
    {
      id: 'water-starve',
      label: 'DI Water Starvation',
      description: 'Restricts feed pump flow, raising mass-transport resistance and cell voltage.',
      durationSec: 12,
      effectSummary: 'Spikes cell voltage and triggers thermal cooling alert.',
    },
    {
      id: 'membrane-degrade',
      label: 'Membrane Ageing Spike',
      description: 'Temporarily simulates aged stack resistance (+0.12 Ω·cm²).',
      durationSec: 14,
      effectSummary: 'Increases specific energy consumption (kWh/kg H₂).',
    },
  ],
  parts: [
    {
      id: 'pem-stack',
      name: 'PEM Bipolar Cell Stack',
      role: 'Electrochemical water splitting',
      summary: 'Stacks of Nafion proton-exchange membranes sandwiched between catalyst-coated electrodes and titanium bipolar plates split deionized water into H₂ and O₂.',
      equations: [
        { label: 'Cell voltage', formula: 'V_cell = V_rev + η_act + η_ohm + η_conc' },
        { label: 'Thermoneutral (HHV)', formula: 'V_tn = 1.481 V (100% thermal balance)' },
        { label: 'Faraday H₂ yield', formula: 'ṁ_H2 = (η_F · I_tot · M_H2) / (2 · F)' },
      ],
      assumptions: ['Uniform current density across all cells', 'Liquid water feed at stack inlet temperature', 'Steady-state gas crossover loss'],
      validRange: 'j ∈ [0.2, 2.6] A/cm²; T ∈ [40, 80] °C; p ≤ 35 bar',
      references: ['NREL/NLR Megawatt Electrolysis Datasets', 'Carmo et al. (2013), Int. J. Hydrogen Energy'],
      relatedParamIds: ['stackAreaM2', 'currentDensity', 'stackTempC', 'rOhmCm2', 'faradaicEffPct'],
      focusTarget: [0, 1.35, 0],
    },
    {
      id: 'rectifier',
      name: 'AC/DC Power Rectifier',
      role: 'Grid conversion & current control',
      summary: 'Converts medium-voltage AC into tightly regulated low-voltage, high-current DC matching the stack polarization demand.',
      equations: [
        { label: 'Specific energy', formula: 'SEC = (2 · F · V_cell) / (η_F · M_H2 · 3.6×10⁶)' },
        { label: 'Stack HHV efficiency', formula: 'η_HHV = (1.481 / V_cell) · η_F' },
      ],
      assumptions: ['Auxiliary BoP modeled as percentage overhead above DC stack power'],
      validRange: 'L_BoP ∈ [4%, 14%]',
      references: ['U.S. DOE Hydrogen Program Record (Target <43 kWh/kg system)'],
      relatedParamIds: ['bopOverheadPct'],
      focusTarget: [-3.1, 1.3, 0],
    },
    {
      id: 'water-prep',
      name: 'DI Water Feed & Polishing',
      role: 'Ultra-pure reactant supply',
      summary: 'Provides ASTM Type I deionized water (~9 kg H₂O consumed per 1 kg H₂ produced) and circulates cooling water to carry away waste heat.',
      equations: [
        { label: 'Stoichiometric water', formula: 'ṁ_H2O = 8.936 · ṁ_H2' },
      ],
      assumptions: ['Continuous closed-loop polishing removes dissolved metal ions'],
      validRange: 'Feed conductivity < 0.1 μS/cm',
      references: ['ISO 22734 Hydrogen Generators Using Water Electrolysis'],
      relatedParamIds: ['stackTempC'],
      focusTarget: [-1.4, 0.9, 1.5],
    },
    {
      id: 'gas-sep',
      name: 'H₂/O₂ Phase Separators & Buffer',
      role: 'Gas drying & pressurized storage',
      summary: 'Separates gas bubbles from circulating electrolyte/water, dries hydrogen to high purity, and buffers pressurized output up to 35 bar.',
      equations: [
        { label: 'Hydrogen HHV output', formula: 'P_H2,HHV = ṁ_H2 · 39.4 kWh/kg' },
      ],
      assumptions: ['Dry gas basis at cathode setpoint pressure'],
      validRange: 'p ∈ [1, 35] bar',
      references: ['NREL H2Integrate / H2A Electrolysis Model'],
      relatedParamIds: ['pressureBar'],
      focusTarget: [2.8, 1.35, 0],
    },
  ],
  channels: [
    { key: 'pTotalKW', label: 'Input Power', unit: 'kW', color: '#1D4ED8' },
    { key: 'pH2KW', label: 'H₂ HHV Output', unit: 'kW', color: '#0D9488' },
    { key: 'effPct', label: 'Stack HHV Eff.', unit: '%', color: '#D97706' },
  ],
  references: [
    'Carmo, M., Fritz, D. L., Mergel, J., & Stolten, D. (2013). A comprehensive review on PEM water electrolysis. Int. J. Hydrogen Energy, 38(12), 4901–4934.',
    'NREL / NLR (2024). Megawatt-Scale Electrolyser Reference Performance Datasets & H2A Analysis.',
    'U.S. DOE Hydrogen and Fuel Cell Technologies Office: Technical Targets for PEM Electrolysis (<43 kWh/kg system goal).',
  ],
  validation: {
    level: 3,
    statusLabel: 'Verified · Level 3',
    conservationNote: 'Energy closes strictly: P_system_in = P_H2_HHV + P_waste_heat + P_BoP_loss.',
    maxErrorPct: 2.2,
    tolerancePct: 5.0,
    checks: [
      { level: 1, title: 'Thermoneutral Bound', description: 'At 1.481 V, stack HHV efficiency equals exactly 100% × η_F.', passed: true },
      { level: 2, title: 'Faraday Stoichiometry', description: 'H₂O consumption equals 8.936× H₂ mass yield analytically.', passed: true },
      { level: 3, title: 'Commercial Stack SEC', description: 'At 1.8 A/cm² (1.874 V), stack consumes 50.6 kWh/kg H₂ (within 48–55 kWh/kg class).', passed: true },
      { level: 4, title: 'MW-Scale Measured Trace', description: 'Pending field dynamic ramp dataset overlay.', passed: false },
    ],
    benchmarks: [
      {
        name: 'Commercial Stack SEC (1.8 A/cm²)',
        referenceTool: 'NREL / Commercial PEM',
        metric: 'Energy / kg H₂',
        referenceValue: 49.5,
        modelValue: 50.6,
        unit: 'kWh/kg',
        errorPct: 2.2,
        tolerancePct: 5.0,
        passed: true,
      },
      {
        name: 'Thermoneutral Reference Voltage',
        referenceTool: 'Standard Enthalpy ΔH°',
        metric: 'V_tn (HHV)',
        referenceValue: 1.481,
        modelValue: 1.481,
        unit: 'V',
        errorPct: 0.0,
        tolerancePct: 0.5,
        passed: true,
      },
    ],
  },
  createInitialState: () => ({ t: 0, vars: { h2StoredKg: 0 } }),
  step: (state, params, dt, activeFaults) => {
    const t = state.t + dt;
    const starve = activeFaults.some((f) => f.id === 'water-starve' && t >= f.startedAt && t <= f.endsAt);
    const aged = activeFaults.some((f) => f.id === 'membrane-degrade' && t >= f.startedAt && t <= f.endsAt);

    const rEffOhm = params.rOhmCm2 + (aged ? 0.12 : 0) + (starve ? 0.09 : 0);
    const cell = evalElectrolyserCell(
      params.currentDensity,
      params.stackTempC,
      params.pressureBar,
      rEffOhm,
      params.faradaicEffPct,
    );

    const totalAreaCm2 = params.stackAreaM2 * 10000;
    const totalCurrentA = params.currentDensity * totalAreaCm2;
    const pStackKW = (totalCurrentA * cell.vCell) / 1000;
    const pBopKW = pStackKW * (params.bopOverheadPct / 100);
    const pTotalKW = pStackKW + pBopKW;

    const etaF = params.faradaicEffPct / 100;
    const h2KgPerSec = (etaF * totalCurrentA * M_H2) / (2 * FARADAY);
    const h2KgPerHr = h2KgPerSec * 3600;
    const h2oKgPerHr = h2KgPerHr * 8.936;
    const o2KgPerHr = h2KgPerHr * 7.936;

    const pH2KW = h2KgPerHr * HHV_KWH_KG;
    const pWasteHeatKW = Math.max(0, pStackKW - pH2KW);
    const sysEffPct = pTotalKW > 1e-3 ? (pH2KW / pTotalKW) * 100 : 0;
    const kwhPerKgSys = h2KgPerHr > 1e-4 ? pTotalKW / h2KgPerHr : 0;
    const h2StoredKg = state.vars.h2StoredKg + h2KgPerSec * dt;

    const warnings: WarningItem[] = [];
    if (starve) warnings.push({ code: 'FAULT_STARVE', severity: 'fault', message: 'DI water starvation active: bubble occlusion elevated cell voltage.' });
    if (aged) warnings.push({ code: 'FAULT_AGED', severity: 'warning', message: 'Aged membrane fault active (+0.12 Ω·cm² resistance).' });
    if (params.currentDensity > 2.6) warnings.push({ code: 'RANGE_J', severity: 'warning', message: 'Current density > 2.6 A/cm² accelerates catalyst & membrane wear.' });
    if (params.stackTempC > 80) warnings.push({ code: 'RANGE_T', severity: 'limit', message: 'Temperature exceeds 80 °C Nafion mechanical limit.' });

    const points: CurvePoint[] = [];
    for (let j = 0.05; j <= 3.2; j += 0.1) {
      const pt = evalElectrolyserCell(j, params.stackTempC, params.pressureBar, rEffOhm, params.faradaicEffPct);
      points.push({ x: Number(j.toFixed(2)), y: Number(pt.vCell.toFixed(3)), y2: Number((pt.effHHV * 100).toFixed(1)) });
    }

    const totalOut = pH2KW + pWasteHeatKW + pBopKW;
    const balanceResidualPct = pTotalKW > 1e-4 ? (Math.abs(pTotalKW - totalOut) / pTotalKW) * 100 : 0;

    return {
      nextState: { t, vars: { h2StoredKg } },
      output: {
        headline: [
          {
            id: 'h2Rate',
            label: 'H₂ Production',
            value: h2KgPerHr,
            unit: 'kg/h',
            precision: 2,
            secondary: `${h2StoredKg.toFixed(3)} kg run`,
            tone: starve ? 'danger' : 'positive',
          },
          {
            id: 'vCell',
            label: 'Cell Voltage',
            value: cell.vCell,
            unit: 'V',
            precision: 3,
            secondary: `V_tn 1.481 V`,
            tone: cell.vCell > 2.05 ? 'warning' : 'primary',
          },
          {
            id: 'sec',
            label: 'System Energy Use',
            value: kwhPerKgSys,
            unit: 'kWh/kg',
            precision: 1,
            secondary: `Stack ${cell.kwhPerKgStack.toFixed(1)}`,
            tone: kwhPerKgSys > 58 ? 'warning' : 'neutral',
          },
          {
            id: 'eff',
            label: 'System HHV Eff.',
            value: sysEffPct,
            unit: '%',
            precision: 1,
            secondary: `Stack ${(cell.effHHV * 100).toFixed(1)}%`,
            tone: 'neutral',
          },
        ],
        diagnostics: [
          { id: 'pStack', label: 'DC Stack Power', value: pStackKW, unit: 'kW', precision: 1 },
          { id: 'pHeat', label: 'Waste Heat Rejected', value: pWasteHeatKW, unit: 'kW', precision: 1 },
          { id: 'h2oIn', label: 'DI Water Consumed', value: h2oKgPerHr, unit: 'kg/h', precision: 1 },
          { id: 'o2Out', label: 'O₂ Byproduct', value: o2KgPerHr, unit: 'kg/h', precision: 1 },
          { id: 'vOhm', label: 'Ohmic Overpotential', value: cell.vOhm, unit: 'V', precision: 3 },
          { id: 'balance', label: 'Balance Residual', value: balanceResidualPct, unit: '%', precision: 3 },
        ],
        sankey: {
          unit: 'kW',
          balanceResidualPct,
          nodes: [
            { id: 'gridIn', label: 'AC Input', column: 0, color: '#1D4ED8', value: pTotalKW, unit: 'kW' },
            { id: 'dc', label: 'DC Stack', column: 1, color: '#2563EB', value: pStackKW, unit: 'kW' },
            { id: 'bop', label: 'BoP / Rectifier', column: 1, color: '#64748B', value: pBopKW, unit: 'kW' },
            { id: 'h2', label: 'H₂ Chemical (HHV)', column: 2, color: '#0D9488', value: pH2KW, unit: 'kW' },
            { id: 'heat', label: 'Stack Heat', column: 2, color: '#DC2626', value: pWasteHeatKW, unit: 'kW' },
          ],
          links: [
            { source: 'gridIn', target: 'dc', value: pStackKW, color: '#2563EB' },
            { source: 'gridIn', target: 'bop', value: pBopKW, color: '#94A3B8' },
            { source: 'dc', target: 'h2', value: pH2KW, color: '#14B8A6' },
            { source: 'dc', target: 'heat', value: pWasteHeatKW, color: '#EF4444' },
          ],
        },
        curve: {
          title: 'PEM Polarization Curve (V vs j)',
          xLabel: 'Current Density',
          xUnit: 'A/cm²',
          yLabel: 'Cell Voltage',
          yUnit: 'V',
          points,
          referenceLine: { value: V_TN_HHV, label: 'Thermoneutral 1.48 V', axis: 'y' },
          marker: { x: params.currentDensity, y: cell.vCell, label: `${params.currentDensity.toFixed(2)} A/cm² · ${cell.vCell.toFixed(2)} V` },
          altText: `PEM electrolyser polarization curve at ${params.stackTempC}°C showing cell voltage rising above 1.48 V thermoneutral voltage with current density.`,
        },
        warnings,
        signals: {
          currentNorm: Math.min(1, params.currentDensity / 2.6),
          h2FlowNorm: Math.min(1, h2KgPerHr / 3.5),
          vCell: cell.vCell,
          starve: starve ? 1 : 0,
          aged: aged ? 1 : 0,
        },
        channels: {
          pTotalKW: Number(pTotalKW.toFixed(1)),
          pH2KW: Number(pH2KW.toFixed(1)),
          effPct: Number(sysEffPct.toFixed(1)),
        },
        operatingState: starve
          ? 'Water Starvation · High V'
          : aged
            ? 'Degraded Membrane · High SEC'
            : cell.vCell > 2.0
              ? 'High-Density Operation'
              : 'Nominal Electrolysis',
        operatingTone: starve ? 'fault' : aged || cell.vCell > 2.05 ? 'warning' : 'nominal',
      },
    };
  },
};
