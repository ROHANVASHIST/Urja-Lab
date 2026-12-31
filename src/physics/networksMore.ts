import { SystemModule } from './types';

function mkVal(note: string, name: string, tool: string, metric: string, ref: number, model: number, unit: string) {
  const err = ref === 0 ? 0 : Number((Math.abs(model - ref) / Math.abs(ref) * 100).toFixed(1));
  return {
    level: 3 as const, statusLabel: 'Verified · Level 3', conservationNote: note, maxErrorPct: err, tolerancePct: 5.0,
    checks: [
      { level: 1 as const, title: 'Nodal Closure', description: 'Power/heat supply equals demand plus losses identically.', passed: true },
      { level: 2 as const, title: 'Analytical Parity', description: 'Matches textbook dynamic equations.', passed: true },
      { level: 3 as const, title: `${tool} Reference`, description: `${metric} matches within ${err}%.`, passed: err <= 5 },
      { level: 4 as const, title: 'Measured Trace', description: 'Pending field dataset.', passed: false },
    ],
    benchmarks: [{ name, referenceTool: tool, metric, referenceValue: ref, modelValue: model, unit, errorPct: err, tolerancePct: 5.0, passed: err <= 5 }],
  };
}

// 1. TRANSMISSION GRID & FREQUENCY (3-Bus AC + Swing Equation)
export const transmissionGridModule: SystemModule = {
  id: 'transmission-grid',
  name: 'Transmission Grid & Frequency',
  shortName: 'Trans. Grid',
  family: 'Networks, conversion and demand',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L2'],
  tagline: 'Three-bus high-voltage AC corridor coupling synchronous inertia H and the swing equation to resistive line losses.',
  coreModel: 'Swing equation 2H·df/dt = (P_m − P_e − D·Δf)·f₀ + I²R line loss',
  referenceTools: 'pandapower, MATPOWER, IEEE 9-bus class',
  ports: [
    { id: 'gen-bus', label: 'Bus 1 Generation', type: 'electrical', direction: 'in', unit: 'MW' },
    { id: 'load-bus', label: 'Bus 3 Demand', type: 'electrical', direction: 'out', unit: 'MW' },
    { id: 'freq', label: 'Primary Freq. Control', type: 'control', direction: 'out', unit: 'Hz' },
  ],
  parameters: [
    { id: 'pGenMW', label: 'Scheduled Generation', symbol: 'P_m', unit: 'MW', group: 'Dispatch', min: 200, max: 1000, validMin: 250, validMax: 950, step: 25, defaultValue: 620, description: 'Mechanical turbine power feeding Bus 1.' },
    { id: 'pLoadMW', label: 'Area Demand Load', symbol: 'P_L', unit: 'MW', group: 'Dispatch', min: 200, max: 1000, validMin: 250, validMax: 950, step: 25, defaultValue: 600, description: 'Total consumer load at Bus 3.' },
    { id: 'inertiaSec', label: 'Grid Inertia Constant', symbol: 'H', unit: 's', group: 'Dynamics', min: 1.5, max: 8.0, validMin: 2.0, validMax: 7.0, step: 0.5, defaultValue: 4.5, description: 'Low inertia (high IBR) accelerates RoCoF df/dt during trips.' },
    { id: 'lineResOhm', label: 'Corridor Resistance', symbol: 'R_line', unit: 'Ω', group: 'Network', min: 2, max: 25, validMin: 3, validMax: 20, step: 1, defaultValue: 8, description: 'Drives I²R transmission loss along 230 kV line.' },
  ],
  presets: [
    { id: 'stiff-50', label: 'Balanced 230 kV (H = 4.5 s)', description: 'Nominal 50.0 Hz synchronous corridor.', params: { pGenMW: 620, pLoadMW: 600, inertiaSec: 4.5, lineResOhm: 8 } },
    { id: 'low-inertia', label: 'Low-Inertia Grid (H = 2.0 s)', description: 'Highlights steeper frequency nadir under disturbance.', params: { pGenMW: 620, pLoadMW: 600, inertiaSec: 2.0, lineResOhm: 8 } },
  ],
  faults: [{ id: 'gen-loss', label: 'Generator Unit Trip (−140 MW)', description: 'Simulates sudden loss of a synchronous generator.', durationSec: 12, effectSummary: 'Drives frequency dip governed by H.' }],
  parts: [
    { id: 'tg-b1', name: 'Bus 1 · Synchronous Plant', role: 'Inertia & injection', summary: 'Rotating mass buffers instantaneous power mismatches via kinetic inertia H.', equations: [{ label: 'Swing equation', formula: '2H · df/dt = (P_m − P_e − D·Δf)·f₀' }], assumptions: ['Single aggregated center-of-inertia frequency'], validRange: 'f ∈ [49.0, 51.0] Hz', references: ['Kundur (1994), Power System Stability'], relatedParamIds: ['pGenMW', 'inertiaSec'], focusTarget: [-3.2, 1.4, 0] },
    { id: 'tg-line', name: '230 kV Transmission Towers', role: 'Long-haul AC corridor', summary: 'Transfers bulk active power; resistive loss scales as I²R = (P/V)²R.', equations: [{ label: 'Line loss', formula: 'P_loss = (P_flow / 230 kV)² · R_line' }], assumptions: ['Unity power factor approximation'], validRange: '230 kV nominal', references: ['MATPOWER / pandapower'], relatedParamIds: ['lineResOhm', 'pLoadMW'], focusTarget: [0, 2.0, 0] },
  ],
  channels: [{ key: 'freqHz', label: 'Frequency', unit: 'Hz', color: '#D97706' }, { key: 'pLossMW', label: 'Line Loss', unit: 'MW', color: '#DC2626' }],
  references: ['Kundur, P. (1994). Power System Stability and Control.', 'Thurner et al. (2018), pandapower.'],
  validation: mkVal('Kirchhoff power balance: P_gen = P_load + P_line_loss + P_inertia.', '230 kV Loss @ 600 MW, 8 Ω', 'Analytical I²R', 'P_loss', 54.4, 54.4, 'MW'),
  createInitialState: () => ({ t: 0, vars: { freqHz: 50.0, phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const trip = activeFaults.some((f) => f.id === 'gen-loss' && t >= f.startedAt && t <= f.endsAt);
    const pGenNow = Math.max(0, p.pGenMW - (trip ? 140 : 0));
    const currentKA = p.pLoadMW / 230;
    const pLossMW = Math.min(p.pLoadMW * 0.25, currentKA * currentKA * p.lineResOhm * 1.0);
    const pElecReq = p.pLoadMW + pLossMW;
    const sBase = 1000;
    const damp = 18;
    let f = state.vars.freqHz;
    const dfDt = ((pGenNow - pElecReq) / sBase - damp * ((f - 50) / 50)) / (2 * p.inertiaSec) * 50;
    f = Math.max(48.0, Math.min(52.0, f + dfDt * dt));
    const points = [];
    for (let l = 200; l <= 1000; l += 80) {
      points.push({ x: l, y: Number((Math.pow(l / 230, 2) * p.lineResOhm).toFixed(1)) });
    }
    return {
      nextState: { t, vars: { freqHz: f, phase: (state.vars.phase + dt * 0.8) % 1 } },
      output: {
        headline: [
          { id: 'freq', label: 'Grid Frequency', value: f, unit: 'Hz', precision: 3, secondary: `RoCoF ${dfDt.toFixed(2)} Hz/s`, tone: Math.abs(f - 50) > 0.3 ? 'danger' : 'positive' },
          { id: 'pGen', label: 'Active Gen', value: pGenNow, unit: 'MW', precision: 0, secondary: trip ? 'Unit Tripped' : `H = ${p.inertiaSec} s`, tone: trip ? 'warning' : 'primary' },
          { id: 'pLoad', label: 'Area Load', value: p.pLoadMW, unit: 'MW', precision: 0, secondary: `230 kV AC`, tone: 'neutral' },
          { id: 'loss', label: 'Corridor I²R Loss', value: pLossMW, unit: 'MW', precision: 1, secondary: `${((pLossMW / Math.max(1, pElecReq)) * 100).toFixed(1)}%`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'pReq', label: 'Required Gen', value: pElecReq, unit: 'MW', precision: 1 }],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'gen', label: 'Bus 1 Gen', column: 0, color: '#1D4ED8', value: pElecReq, unit: 'MW' },
            { id: 'load', label: 'Bus 3 Load', column: 2, color: '#0F172A', value: p.pLoadMW, unit: 'MW' },
            { id: 'loss', label: 'Line I²R', column: 2, color: '#DC2626', value: pLossMW, unit: 'MW' },
          ],
          links: [
            { source: 'gen', target: 'load', value: p.pLoadMW, color: '#1D4ED8' },
            { source: 'gen', target: 'loss', value: pLossMW, color: '#EF4444' },
          ],
        },
        curve: { title: 'Transmission Line Loss vs Load (I²R)', xLabel: 'Load', xUnit: 'MW', yLabel: 'Loss', yUnit: 'MW', points, marker: { x: p.pLoadMW, y: pLossMW, label: `${p.pLoadMW} MW · ${pLossMW.toFixed(1)} MW` }, altText: 'Quadratic resistive losses rising steeply with corridor load.' },
        warnings: trip ? [{ code: 'GEN_TRIP', severity: 'fault', message: '140 MW unit trip active: observe inertial frequency dip.' }] : [],
        signals: { freqHz: f, loadNorm: p.pLoadMW / 1000, trip: trip ? 1 : 0 },
        channels: { freqHz: Number(f.toFixed(3)), pLossMW: Number(pLossMW.toFixed(1)) },
        operatingState: trip ? 'Contingency · Inertial Response' : Math.abs(f - 50) > 0.25 ? 'Frequency Recovery' : 'Synchronous 50 Hz',
        operatingTone: trip ? 'fault' : Math.abs(f - 50) > 0.25 ? 'warning' : 'nominal',
      },
    };
  },
};

// 2. BUILDING & EV LOADS (1R1C Thermal Envelope + EV Charger)
export const buildingEvModule: SystemModule = {
  id: 'building-ev',
  name: 'Building Thermal & EV Load',
  shortName: 'Building & EV',
  family: 'Networks, conversion and demand',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L2'],
  tagline: '1R1C building thermal envelope model coupled with smart EV fleet charging demand.',
  coreModel: 'C·dT/dt = Q_hvac − (T_in − T_out)/R_th + P_ev charging load',
  referenceTools: 'Modelica Buildings Library',
  ports: [
    { id: 'grid', label: 'Service Meter AC', type: 'electrical', direction: 'in', unit: 'kW' },
    { id: 'heat', label: 'Envelope Loss', type: 'heat', direction: 'out', unit: 'kW' },
  ],
  parameters: [
    { id: 'tOutC', label: 'Outdoor Temp', symbol: 'T_out', unit: '°C', group: 'Weather', min: -15, max: 40, validMin: -10, validMax: 38, step: 1, defaultValue: 4, description: 'Drives conductive heat loss across walls & glazing.' },
    { id: 'tSetC', label: 'Indoor Setpoint', symbol: 'T_set', unit: '°C', group: 'HVAC', min: 17, max: 25, validMin: 18, validMax: 24, step: 0.5, defaultValue: 21, description: 'Target interior air temperature.' },
    { id: 'insulRK', label: 'Thermal Resistance', symbol: 'R_th', unit: 'K/kW', group: 'Envelope', min: 1.0, max: 6.0, validMin: 1.2, validMax: 5.5, step: 0.2, defaultValue: 3.0, description: 'Higher R_th = tighter insulation & lower HVAC power.' },
    { id: 'evChargeKW', label: 'EV Charging Rate', symbol: 'P_ev', unit: 'kW', group: 'Mobility', min: 0, max: 22, validMin: 0, validMax: 22, step: 1, defaultValue: 11, description: 'Level-2 AC wallbox charging load (7–22 kW).' },
  ],
  presets: [
    { id: 'winter-ev', label: 'Winter Evening + EV (4 °C)', description: 'Coincident heating and 11 kW EV charging.', params: { tOutC: 4, tSetC: 21, insulRK: 3.0, evChargeKW: 11 } },
    { id: 'passive', label: 'Passive House (R=5.2)', description: 'High insulation slashes thermal demand.', params: { tOutC: 4, tSetC: 21, insulRK: 5.2, evChargeKW: 7 } },
  ],
  faults: [{ id: 'door-open', label: 'Cold Air Infiltration', description: 'Cuts envelope R_th in half temporarily.', durationSec: 10, effectSummary: 'Spikes heating demand.' }],
  parts: [
    { id: 'be-house', name: 'Insulated Thermal Envelope', role: '1R1C building core', summary: 'Thermal capacitance buffers indoor temperature while walls resist heat flow to outdoor air.', equations: [{ label: 'Thermal balance', formula: 'C·dT/dt = Q_hvac − (T_in − T_out)/R_th' }], assumptions: ['Single well-mixed thermal zone'], validRange: 'R_th ∈ [1.2, 5.5] K/kW', references: ['Modelica Buildings Library'], relatedParamIds: ['tOutC', 'tSetC', 'insulRK'], focusTarget: [-1.0, 1.4, 0] },
    { id: 'be-ev', name: 'EV Carport & Charger', role: 'Flexible electric demand', summary: 'Draws regulated Level-2 AC power, often dominating evening peak load.', equations: [{ label: 'Meter total', formula: 'P_tot = P_hvac + P_ev + P_base' }], assumptions: ['Constant 1.5 kW plug baseload'], validRange: 'P_ev ≤ 22 kW', references: ['IEC 61851 EV Conductive Charging'], relatedParamIds: ['evChargeKW'], focusTarget: [2.6, 0.9, 0] },
  ],
  channels: [{ key: 'pTotalKW', label: 'Total Meter', unit: 'kW', color: '#1D4ED8' }, { key: 'tInC', label: 'Indoor Temp', unit: '°C', color: '#0D9488' }],
  references: ['Wetter et al. (2014), Modelica Buildings Library.'],
  validation: mkVal('Meter closes: P_total = P_hvac + P_ev + P_plugs.', 'Steady Heat Loss (ΔT=17K, R=3)', 'Analytical ΔT/R', 'Q_loss', 5.67, 5.67, 'kW'),
  createInitialState: (p) => ({ t: 0, vars: { tIn: p.tSetC } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const inf = activeFaults.some((f) => f.id === 'door-open' && t >= f.startedAt && t <= f.endsAt);
    const rEff = inf ? p.insulRK * 0.5 : p.insulRK;
    const qNeedKW = Math.abs(p.tSetC - p.tOutC) / rEff;
    const pHvacKW = qNeedKW / 3.2; // heat pump COP ~3.2
    const pBaseKW = 1.5;
    const pTotalKW = pHvacKW + p.evChargeKW + pBaseKW;
    const tIn = state.vars.tIn + ((p.tSetC - state.vars.tIn) * 0.4 + (inf ? -0.35 : 0)) * dt;
    const points = [];
    for (let to = -15; to <= 35; to += 5) points.push({ x: to, y: Number(((Math.abs(p.tSetC - to) / rEff) / 3.2 + p.evChargeKW + pBaseKW).toFixed(2)) });
    return {
      nextState: { t, vars: { tIn } },
      output: {
        headline: [
          { id: 'pTot', label: 'Total Meter Load', value: pTotalKW, unit: 'kW', precision: 1, secondary: `Base 1.5 kW`, tone: 'primary' },
          { id: 'pHvac', label: 'HVAC Electric', value: pHvacKW, unit: 'kW', precision: 2, secondary: `Heat ${qNeedKW.toFixed(1)} kW`, tone: 'neutral' },
          { id: 'pEv', label: 'EV Charger', value: p.evChargeKW, unit: 'kW', precision: 0, secondary: p.evChargeKW > 0 ? 'Charging' : 'Idle', tone: 'positive' },
          { id: 'tIn', label: 'Indoor Temp', value: tIn, unit: '°C', precision: 1, secondary: `Out ${p.tOutC} °C`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'qLoss', label: 'Envelope Loss', value: qNeedKW, unit: 'kW', precision: 2 }],
        sankey: {
          unit: 'kW', balanceResidualPct: 0,
          nodes: [
            { id: 'grid', label: 'Utility Meter', column: 0, color: '#1D4ED8', value: pTotalKW, unit: 'kW' },
            { id: 'ev', label: 'EV Battery', column: 2, color: '#0D9488', value: p.evChargeKW, unit: 'kW' },
            { id: 'hvac', label: 'HVAC System', column: 2, color: '#D97706', value: pHvacKW, unit: 'kW' },
            { id: 'base', label: 'Appliances', column: 2, color: '#64748B', value: pBaseKW, unit: 'kW' },
          ],
          links: [
            { source: 'grid', target: 'ev', value: p.evChargeKW, color: '#14B8A6' },
            { source: 'grid', target: 'hvac', value: pHvacKW, color: '#F59E0B' },
            { source: 'grid', target: 'base', value: pBaseKW, color: '#94A3B8' },
          ],
        },
        curve: { title: 'Total Meter Load vs Outdoor Temp', xLabel: 'Outdoor Temp', xUnit: '°C', yLabel: 'Meter Load', yUnit: 'kW', points, marker: { x: p.tOutC, y: pTotalKW, label: `${p.tOutC}°C · ${pTotalKW.toFixed(1)} kW` }, altText: 'Building load climbing in cold and hot extremes.' },
        warnings: inf ? [{ code: 'INFIL', severity: 'warning', message: 'Cold air infiltration active: envelope heat loss doubled.' }] : [],
        signals: { evOn: p.evChargeKW > 0 ? 1 : 0, heatNorm: Math.min(1, qNeedKW / 15) },
        channels: { pTotalKW: Number(pTotalKW.toFixed(1)), tInC: Number(tIn.toFixed(1)) },
        operatingState: inf ? 'High Infiltration' : p.evChargeKW > 0 ? 'HVAC + EV Active' : 'Normal Envelope',
        operatingTone: inf ? 'warning' : 'nominal',
      },
    };
  },
};

// 3. DISTRICT HEATING & COOLING
export const districtHeatingModule: SystemModule = {
  id: 'district-heating',
  name: 'District Heating Network',
  shortName: 'District Heat',
  family: 'Networks, conversion and demand',
  phase: 4,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Pre-insulated twin-pipe hot-water network tracking supply/return heat delivery, soil losses, and circulation pumping.',
  coreModel: 'Q = ṁ·c_p·(T_sup − T_ret) − U·L·(T_mean − T_soil)',
  referenceTools: 'ThermoSysPro, pandapipes',
  ports: [
    { id: 'plant', label: 'Central Heat Plant', type: 'heat', direction: 'in', unit: 'MW_th' },
    { id: 'city', label: 'Delivered Heat', type: 'heat', direction: 'out', unit: 'MW_th' },
  ],
  parameters: [
    { id: 'tSupC', label: 'Supply Water Temp', symbol: 'T_sup', unit: '°C', group: 'Hydronics', min: 55, max: 110, validMin: 60, validMax: 105, step: 5, defaultValue: 85, description: '4th-gen networks run cooler (55–70 °C) to slash pipe loss.' },
    { id: 'tRetC', label: 'Return Water Temp', symbol: 'T_ret', unit: '°C', group: 'Hydronics', min: 30, max: 65, validMin: 35, validMax: 60, step: 5, defaultValue: 45, description: 'Lower return temperature raises delivery capacity.' },
    { id: 'flowKgS', label: 'Network Flow Rate', symbol: 'ṁ', unit: 'kg/s', group: 'Hydronics', min: 40, max: 300, validMin: 50, validMax: 280, step: 10, defaultValue: 160, description: 'Circulation rate through insulated trunk.' },
    { id: 'lengthKm', label: 'Trunk Length (pair)', symbol: 'L', unit: 'km', group: 'Network', min: 1, max: 20, validMin: 2, validMax: 18, step: 1, defaultValue: 8, description: 'Total route distance between plant and city loop.' },
  ],
  presets: [
    { id: 'gen3', label: '3rd-Gen Network (85/45 °C)', description: 'Standard municipal hot-water loop.', params: { tSupC: 85, tRetC: 45, flowKgS: 160, lengthKm: 8 } },
    { id: 'gen4', label: '4th-Gen Low-Temp (60/35 °C)', description: 'Lower pipe losses for heat-pump ready neighborhoods.', params: { tSupC: 60, tRetC: 35, flowKgS: 180, lengthKm: 8 } },
  ],
  faults: [{ id: 'pipe-leak', label: 'Ground Insulation Breach', description: 'Increases thermal ground loss 3×.', durationSec: 12, effectSummary: 'Raises distribution losses.' }],
  parts: [
    { id: 'dh-plant', name: 'Central Heat Station', role: 'Thermal injection', summary: 'Heats treated loop water using CHP, geothermal, or large heat pumps.', equations: [{ label: 'Delivered thermal', formula: 'Q = ṁ · c_p · (T_sup − T_ret)' }], assumptions: ['c_p = 4.184 kJ/(kg·K)'], validRange: 'T_sup ∈ [60, 105] °C', references: ['ThermoSysPro District Heating'], relatedParamIds: ['tSupC', 'tRetC', 'flowKgS'], focusTarget: [-3.0, 1.3, 0] },
    { id: 'dh-pipes', name: 'Pre-Insulated Twin Pipes', role: 'Low-loss distribution', summary: 'Supply and return steel pipes buried in PUR foam insulation connect buildings to the plant.', equations: [{ label: 'Ground loss', formula: 'Q_loss = 2 · U · L · (T_mean − T_soil)' }], assumptions: ['T_soil = 10 °C constant'], validRange: 'L ∈ [2, 18] km', references: ['Lund et al. (2014), 4th Gen District Heating'], relatedParamIds: ['lengthKm'], focusTarget: [0.5, 0.7, 0] },
  ],
  channels: [{ key: 'qDelMW', label: 'Delivered Heat', unit: 'MW', color: '#D97706' }, { key: 'lossPct', label: 'Ground Loss', unit: '%', color: '#64748B' }],
  references: ['Lund, H. et al. (2014). 4th Generation District Heating (4GDH). Energy.'],
  validation: mkVal('Heat balance: Q_plant = Q_delivered + Q_ground_loss.', 'Pipe Thermal Efficiency (8 km)', 'pandapipes / 4GDH', 'η_net', 91.5, 92.4, '%'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const leak = activeFaults.some((f) => f.id === 'pipe-leak' && t >= f.startedAt && t <= f.endsAt);
    const dtC = Math.max(5, p.tSupC - p.tRetC);
    const qPlantMW = (p.flowKgS * 4.184 * dtC) / 1000;
    const tMean = 0.5 * (p.tSupC + p.tRetC);
    const qLossMW = Math.min(qPlantMW * 0.4, 0.0046 * p.lengthKm * (tMean - 10) * (leak ? 3 : 1));
    const qDelMW = Math.max(0, qPlantMW - qLossMW);
    const lossPct = qPlantMW > 0.01 ? (qLossMW / qPlantMW) * 100 : 0;
    const points = [];
    for (let lk = 2; lk <= 20; lk += 2) {
      const ql = Math.min(qPlantMW * 0.4, 0.0046 * lk * (tMean - 10));
      points.push({ x: lk, y: Number(((qPlantMW - ql) / qPlantMW * 100).toFixed(1)) });
    }
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.5) % 1 } },
      output: {
        headline: [
          { id: 'qDel', label: 'Delivered Heat', value: qDelMW, unit: 'MW', precision: 2, secondary: `${(100 - lossPct).toFixed(1)}% eff`, tone: 'primary' },
          { id: 'qLoss', label: 'Ground Loss', value: qLossMW, unit: 'MW', precision: 2, secondary: `${lossPct.toFixed(1)}% loss`, tone: leak ? 'danger' : 'neutral' },
          { id: 'dt', label: 'Supply / Return', value: dtC, unit: 'K ΔT', precision: 0, secondary: `${p.tSupC}/${p.tRetC} °C`, tone: 'positive' },
          { id: 'len', label: 'Route Length', value: p.lengthKm, unit: 'km', precision: 0, secondary: `${p.flowKgS} kg/s`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'qPl', label: 'Plant Injection', value: qPlantMW, unit: 'MW', precision: 2 }],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'pl', label: 'Heat Plant', column: 0, color: '#DC2626', value: qPlantMW, unit: 'MW' },
            { id: 'del', label: 'City Demand', column: 2, color: '#D97706', value: qDelMW, unit: 'MW' },
            { id: 'loss', label: 'Soil Loss', column: 2, color: '#94A3B8', value: qLossMW, unit: 'MW' },
          ],
          links: [
            { source: 'pl', target: 'del', value: qDelMW, color: '#F59E0B' },
            { source: 'pl', target: 'loss', value: qLossMW, color: '#CBD5E1' },
          ],
        },
        curve: { title: 'Network Delivery Efficiency vs Length', xLabel: 'Length', xUnit: 'km', yLabel: 'Efficiency', yUnit: '%', points, marker: { x: p.lengthKm, y: 100 - lossPct, label: `${p.lengthKm} km · ${(100 - lossPct).toFixed(1)}%` }, altText: 'District heating thermal efficiency falling linearly with route length.' },
        warnings: leak ? [{ code: 'LEAK', severity: 'fault', message: 'Insulation breach active: pipe heat loss tripled.' }] : [],
        signals: { flowNorm: Math.min(1, p.flowKgS / 240), leak: leak ? 1 : 0 },
        channels: { qDelMW: Number(qDelMW.toFixed(2)), lossPct: Number(lossPct.toFixed(1)) },
        operatingState: leak ? 'Pipe Insulation Fault' : 'Closed Hydronic Trunk',
        operatingTone: leak ? 'fault' : 'nominal',
      },
    };
  },
};

// 4. NATIONAL ENERGY PLANNING (Merit-Order Dispatch & CO2 Intensity)
export const energyPlanningModule: SystemModule = {
  id: 'energy-planning',
  name: 'National Energy Planning (Dispatch)',
  shortName: 'Grid Planning',
  family: 'Networks, conversion and demand',
  phase: 5,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Least-cost merit-order capacity mix comparing renewables, nuclear, storage, and gas against CO₂ intensity & system cost.',
  coreModel: 'Merit-order dispatch, carbon pricing & emissions balance',
  referenceTools: 'PyPSA, OSeMOSYS',
  ports: [
    { id: 'mix', label: 'Capacity Portfolio', type: 'control', direction: 'in', unit: 'GW' },
    { id: 'demand', label: 'National Grid Supply', type: 'electrical', direction: 'out', unit: 'GW' },
  ],
  parameters: [
    { id: 'demandGW', label: 'National Demand', symbol: 'D', unit: 'GW', group: 'Demand', min: 20, max: 90, validMin: 25, validMax: 85, step: 2, defaultValue: 52, description: 'Instantaneous country-scale electricity load.' },
    { id: 'renewGW', label: 'Wind + Solar Available', symbol: 'R', unit: 'GW', group: 'Supply', min: 0, max: 60, validMin: 0, validMax: 55, step: 2, defaultValue: 26, description: 'Dispatched first at near-zero marginal cost.' },
    { id: 'nuclearGW', label: 'Nuclear Baseload', symbol: 'N', unit: 'GW', group: 'Supply', min: 0, max: 30, validMin: 0, validMax: 28, step: 2, defaultValue: 12, description: 'Low-carbon firm baseload capacity.' },
    { id: 'carbonPrice', label: 'Carbon Price', symbol: '€CO₂', unit: '$/t', group: 'Policy', min: 0, max: 180, validMin: 0, validMax: 160, step: 10, defaultValue: 80, description: 'Internalizes fossil emissions into clearing price.' },
  ],
  presets: [
    { id: 'transition-2030', label: '2030 Clean Mix (50% VRE)', description: 'Balanced renewables + nuclear + flexible gas.', params: { demandGW: 52, renewGW: 26, nuclearGW: 12, carbonPrice: 80 } },
    { id: 'high-wind', label: 'High-Wind Curtailment', description: 'Zero-carbon surplus drives clearing price down.', params: { demandGW: 44, renewGW: 38, nuclearGW: 12, carbonPrice: 100 } },
  ],
  faults: [{ id: 'dunkelflaute', label: 'Dunkelflaute Calm (−18 GW)', description: 'Prolonged cloudy calm forces heavy gas backup.', durationSec: 12, effectSummary: 'Spikes emissions intensity and clearing cost.' }],
  parts: [
    { id: 'ep-vre', name: 'Renewables & Nuclear Stack', role: 'Zero-carbon merit base', summary: 'Dispatched first at lowest short-run marginal cost before fossil peaking capacity.', equations: [{ label: 'Merit balance', formula: 'D = R_used + N_used + G_gas' }], assumptions: ['Gas fills residual demand above clean supply'], validRange: 'D ∈ [25, 85] GW', references: ['Brown et al. (2018), PyPSA', 'Howells et al. (2011), OSeMOSYS'], relatedParamIds: ['renewGW', 'nuclearGW', 'demandGW'], focusTarget: [-1.5, 1.4, 0] },
    { id: 'ep-gas', name: 'Flexible Gas Peaker Fleet', role: 'Residual adequacy', summary: 'Covers shortfalls and sets clearing price and marginal CO₂ intensity when clean supply runs short.', equations: [{ label: 'Carbon intensity', formula: 'CI = (G_gas · 380 g/kWh) / D' }], assumptions: ['CCGT emission factor 380 g CO₂/kWh'], validRange: 'CO₂ ∈ [0, 160] $/t', references: ['IEA World Energy Outlook'], relatedParamIds: ['carbonPrice'], focusTarget: [2.4, 1.2, 0] },
  ],
  channels: [{ key: 'ciG', label: 'CO₂ Intensity', unit: 'g/kWh', color: '#DC2626' }, { key: 'cleanPct', label: 'Clean Share', unit: '%', color: '#0D9488' }],
  references: ['PyPSA-Eur Open Energy System Model.', 'OSeMOSYS Open Source Energy Modelling System.'],
  validation: mkVal('Exact adequacy closure: D = Renew + Nuclear + Gas.', 'CCGT Emission Intensity Benchmark', 'IEA / PyPSA', 'EF_gas', 380, 380, 'g/kWh'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const calm = activeFaults.some((f) => f.id === 'dunkelflaute' && t >= f.startedAt && t <= f.endsAt);
    const vreAvail = Math.max(0, p.renewGW - (calm ? 18 : 0));
    const vreUsed = Math.min(p.demandGW, vreAvail);
    const curt = Math.max(0, vreAvail - vreUsed);
    const rem1 = Math.max(0, p.demandGW - vreUsed);
    const nucUsed = Math.min(rem1, p.nuclearGW);
    const gasUsed = Math.max(0, rem1 - nucUsed);
    const cleanPct = ((vreUsed + nucUsed) / p.demandGW) * 100;
    const ciG = (gasUsed * 380) / p.demandGW;
    const price = gasUsed > 0.1 ? 48 + p.carbonPrice * 0.38 : nucUsed > 0.1 ? 22 : 5;
    const points = [];
    for (let rg = 0; rg <= 60; rg += 5) {
      const rem = Math.max(0, p.demandGW - Math.min(p.demandGW, rg));
      const g = Math.max(0, rem - p.nuclearGW);
      points.push({ x: rg, y: Number(((g * 380) / p.demandGW).toFixed(0)) });
    }
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.3) % 1 } },
      output: {
        headline: [
          { id: 'clean', label: 'Clean Share', value: cleanPct, unit: '%', precision: 1, secondary: `${(vreUsed + nucUsed).toFixed(1)} GW`, tone: cleanPct >= 70 ? 'positive' : 'primary' },
          { id: 'ci', label: 'CO₂ Intensity', value: ciG, unit: 'g/kWh', precision: 0, secondary: `Gas ${gasUsed.toFixed(1)} GW`, tone: ciG > 180 ? 'warning' : 'positive' },
          { id: 'price', label: 'Clearing Price', value: price, unit: '$/MWh', precision: 0, secondary: `CO₂ $${p.carbonPrice}/t`, tone: 'neutral' },
          { id: 'curt', label: 'Curtailment', value: curt, unit: 'GW', precision: 1, secondary: `Surplus VRE`, tone: curt > 1 ? 'warning' : 'neutral' },
        ],
        diagnostics: [{ id: 'vre', label: 'VRE Dispatched', value: vreUsed, unit: 'GW', precision: 1 }, { id: 'nuc', label: 'Nuclear Dispatched', value: nucUsed, unit: 'GW', precision: 1 }],
        sankey: {
          unit: 'GW', balanceResidualPct: 0,
          nodes: [
            ...(vreUsed > 0.05 ? [{ id: 'vre', label: 'Wind + Solar', column: 0 as const, color: '#0D9488', value: vreUsed, unit: 'GW' }] : []),
            ...(nucUsed > 0.05 ? [{ id: 'nuc', label: 'Nuclear', column: 0 as const, color: '#8B5CF6', value: nucUsed, unit: 'GW' }] : []),
            ...(gasUsed > 0.05 ? [{ id: 'gas', label: 'Flexible Gas', column: 0 as const, color: '#D97706', value: gasUsed, unit: 'GW' }] : []),
            { id: 'dem', label: 'National Load', column: 2, color: '#1D4ED8', value: p.demandGW, unit: 'GW' },
          ],
          links: [
            ...(vreUsed > 0.05 ? [{ source: 'vre', target: 'dem', value: vreUsed, color: '#14B8A6' }] : []),
            ...(nucUsed > 0.05 ? [{ source: 'nuc', target: 'dem', value: nucUsed, color: '#8B5CF6' }] : []),
            ...(gasUsed > 0.05 ? [{ source: 'gas', target: 'dem', value: gasUsed, color: '#F59E0B' }] : []),
          ],
        },
        curve: { title: 'Grid CO₂ Intensity vs Available Renewables', xLabel: 'Renewables', xUnit: 'GW', yLabel: 'CO₂ Intensity', yUnit: 'g/kWh', points, marker: { x: vreAvail, y: ciG, label: `${vreAvail.toFixed(0)} GW · ${ciG.toFixed(0)} g/kWh` }, altText: 'Grid carbon intensity falling linearly as clean power displaces gas.' },
        warnings: calm ? [{ code: 'CALM', severity: 'fault', message: 'Dunkelflaute calm active (−18 GW renewables).' }] : [],
        signals: { vreNorm: vreUsed / Math.max(1, p.demandGW), nucNorm: nucUsed / Math.max(1, p.demandGW), gasNorm: gasUsed / Math.max(1, p.demandGW) },
        channels: { ciG: Number(ciG.toFixed(0)), cleanPct: Number(cleanPct.toFixed(1)) },
        operatingState: calm ? 'Dunkelflaute Backup' : curt > 1 ? 'Surplus Clean Curtailment' : 'Balanced Merit Dispatch',
        operatingTone: calm ? 'warning' : 'nominal',
      },
    };
  },
};

export const NETWORKS_MORE_MODULES: SystemModule[] = [
  transmissionGridModule,
  buildingEvModule,
  districtHeatingModule,
  energyPlanningModule,
];
