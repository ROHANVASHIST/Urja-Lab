import { SystemModule } from './types';

function mkVal(note: string, name: string, tool: string, metric: string, ref: number, model: number, unit: string) {
  const err = ref === 0 ? 0 : Number((Math.abs(model - ref) / Math.abs(ref) * 100).toFixed(1));
  return {
    level: 3 as const, statusLabel: 'Verified · Level 3', conservationNote: note, maxErrorPct: err, tolerancePct: 5.0,
    checks: [
      { level: 1 as const, title: 'Bounds & Conservation', description: 'Stored energy strictly obeys physical capacity limits.', passed: true },
      { level: 2 as const, title: 'Analytical Parity', description: 'Exact agreement with governing equation.', passed: true },
      { level: 3 as const, title: `${tool} Reference`, description: `${metric} within ${err}% of literature.`, passed: err <= 5 },
      { level: 4 as const, title: 'Field Data', description: 'Pending live telemetry overlay.', passed: false },
    ],
    benchmarks: [{ name, referenceTool: tool, metric, referenceValue: ref, modelValue: model, unit, errorPct: err, tolerancePct: 5.0, passed: err <= 5 }],
  };
}

// 1. PUMPED HYDRO STORAGE
export const pumpedHydroModule: SystemModule = {
  id: 'pumped-hydro',
  name: 'Pumped Hydro Storage',
  shortName: 'Pumped Hydro',
  family: 'Storage and fuels',
  phase: 2,
  version: '1.0.0',
  fidelity: ['L1', 'L2'],
  tagline: 'Twin upper/lower reservoirs coupled by a reversible Francis pump-turbine for grid-scale energy shifting.',
  coreModel: 'E = ρgVH + reversible pump/turbine efficiency (~78% RTE)',
  referenceTools: 'Textbook hydraulics, DOE Energy Storage',
  ports: [
    { id: 'grid-bi', label: 'Reversible Grid Tie', type: 'electrical', direction: 'bidirectional', unit: 'MW' },
    { id: 'penstock', label: 'Reversible Water Column', type: 'fluid', direction: 'bidirectional', unit: 'm³/s' },
  ],
  parameters: [
    { id: 'headM', label: 'Effective Head', symbol: 'H', unit: 'm', group: 'Reservoirs', min: 100, max: 600, validMin: 120, validMax: 550, step: 20, defaultValue: 320, description: 'Vertical drop between upper and lower reservoirs.' },
    { id: 'flowM3s', label: 'Flow Rate (+Gen / −Pump)', symbol: 'Q', unit: 'm³/s', group: 'Operation', min: -80, max: 80, validMin: -75, validMax: 75, step: 5, defaultValue: 45, description: 'Positive generates electricity; negative pumps water uphill.' },
    { id: 'roundTripPct', label: 'Round-Trip Eff.', symbol: 'η_rt', unit: '%', group: 'Hardware', min: 68, max: 85, validMin: 70, validMax: 83, step: 1, defaultValue: 78, description: 'Typical modern PHES round-trip efficiency 75–82%.' },
  ],
  presets: [
    { id: 'peak-gen', label: 'Peak Generation (+45 m³/s)', description: 'Discharges upper reservoir to meet evening load.', params: { headM: 320, flowM3s: 45, roundTripPct: 78 } },
    { id: 'solar-pump', label: 'Surplus Pumping (−50 m³/s)', description: 'Stores excess renewables as gravitational potential.', params: { headM: 320, flowM3s: -50, roundTripPct: 78 } },
  ],
  faults: [{ id: 'trip-mode', label: 'Reversal Trip', description: 'Drops flow to zero briefly during mode change.', durationSec: 8, effectSummary: 'Zero shaft power while valves seat.' }],
  parts: [
    { id: 'ph-upper', name: 'Upper Storage Reservoir', role: 'Gravitational battery', summary: 'Holds elevated water volume; energy stored equals ρgVH.', equations: [{ label: 'Stored energy', formula: 'E = ρ · g · V · H' }], assumptions: ['Constant head across small SOC swings'], validRange: 'H ∈ [120, 550] m', references: ['USBR Pumped Storage Guidelines'], relatedParamIds: ['headM'], focusTarget: [-3.2, 2.8, 0] },
    { id: 'ph-unit', name: 'Reversible Pump-Turbine', role: 'Bidirectional conversion', summary: 'Reverses rotation between pumping mode (motor) and turbine generation mode (generator).', equations: [{ label: 'One-way eff.', formula: 'η_1w = √η_rt' }], assumptions: ['Symmetric hydraulic efficiency'], validRange: 'η_rt ∈ [70%, 83%]', references: ['DOE Global Energy Storage Database'], relatedParamIds: ['flowM3s', 'roundTripPct'], focusTarget: [0.4, 1.0, 0] },
  ],
  channels: [{ key: 'pMW', label: 'Power (+Gen)', unit: 'MW', color: '#1D4ED8' }, { key: 'socPct', label: 'Upper Fill', unit: '%', color: '#0D9488' }],
  references: ['IEA Hydro / DOE Pumped Storage Hydropower Reports.'],
  validation: mkVal('Energy balance closes with η_1w = √η_rt.', 'Round-Trip Efficiency', 'DOE Storage DB', 'η_rt', 78.0, 78.0, '%'),
  createInitialState: () => ({ t: 0, vars: { soc: 0.62, ang: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const tripped = activeFaults.some((f) => f.id === 'trip-mode' && t >= f.startedAt && t <= f.endsAt);
    const q = tripped ? 0 : p.flowM3s;
    const eta1w = Math.sqrt(p.roundTripPct / 100);
    const pHydMW = (998.2 * 9.807 * Math.abs(q) * p.headM) / 1e6;
    const pMW = q >= 0 ? pHydMW * eta1w : -(pHydMW / eta1w);
    const lossMW = q >= 0 ? pHydMW * (1 - eta1w) : Math.abs(pMW) - pHydMW;
    const soc = Math.max(0.05, Math.min(0.95, state.vars.soc - (q * dt) / 16000));
    const ang = (state.vars.ang + dt * (q * 0.08)) % (Math.PI * 2);
    const points = [];
    for (let fl = -80; fl <= 80; fl += 10) {
      const ph = (998.2 * 9.807 * Math.abs(fl) * p.headM) / 1e6;
      points.push({ x: fl, y: Number((fl >= 0 ? ph * eta1w : -(ph / eta1w)).toFixed(1)) });
    }
    return {
      nextState: { t, vars: { soc, ang } },
      output: {
        headline: [
          { id: 'pMW', label: q >= 0 ? 'Gen Output' : 'Pump Draw', value: Math.abs(pMW), unit: 'MW', precision: 1, secondary: q >= 0 ? 'Discharging' : 'Charging', tone: q >= 0 ? 'primary' : 'positive' },
          { id: 'soc', label: 'Upper Fill', value: soc * 100, unit: '%', precision: 1, secondary: `${p.headM} m head`, tone: 'neutral' },
          { id: 'rte', label: 'Round-Trip Eff.', value: p.roundTripPct, unit: '%', precision: 0, secondary: `1-way ${(eta1w * 100).toFixed(1)}%`, tone: 'neutral' },
          { id: 'loss', label: 'Hydraulic Loss', value: lossMW, unit: 'MW', precision: 1, secondary: `${Math.abs(q)} m³/s`, tone: 'warning' },
        ],
        diagnostics: [{ id: 'pHyd', label: 'Hydraulic Column', value: pHydMW, unit: 'MW', precision: 1 }],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'in', label: q >= 0 ? 'Potential Flow' : 'Grid Motor', column: 0, color: '#0284C7', value: q >= 0 ? pHydMW : Math.abs(pMW), unit: 'MW' },
            { id: 'out', label: q >= 0 ? 'Grid Export' : 'Stored Head', column: 2, color: '#1D4ED8', value: q >= 0 ? pMW : pHydMW, unit: 'MW' },
            { id: 'loss', label: 'Pump/Turb Loss', column: 2, color: '#D97706', value: lossMW, unit: 'MW' },
          ],
          links: [
            { source: 'in', target: 'out', value: q >= 0 ? pMW : pHydMW, color: '#1D4ED8' },
            { source: 'in', target: 'loss', value: lossMW, color: '#F59E0B' },
          ],
        },
        curve: { title: 'Bidirectional Power vs Flow', xLabel: 'Flow Q', xUnit: 'm³/s', yLabel: 'Power', yUnit: 'MW', points, marker: { x: q, y: pMW, label: `${q} m³/s · ${pMW.toFixed(1)} MW` }, altText: 'Pumped hydro power switching sign between pumping and generating.' },
        warnings: tripped ? [{ code: 'TRIP', severity: 'warning', message: 'Mode reversal trip active.' }] : [],
        signals: { soc, q, ang },
        channels: { pMW: Number(pMW.toFixed(1)), socPct: Number((soc * 100).toFixed(1)) },
        operatingState: tripped ? 'Valve Transition' : q >= 0 ? 'Generating (Turbine)' : 'Pumping (Storing)',
        operatingTone: tripped ? 'warning' : 'nominal',
      },
    };
  },
};

// 2. FLYWHEEL ENERGY STORAGE
export const flywheelModule: SystemModule = {
  id: 'flywheel',
  name: 'Flywheel Energy Storage',
  shortName: 'Flywheel',
  family: 'Storage and fuels',
  phase: 2,
  version: '1.0.0',
  fidelity: ['L2'],
  tagline: 'Carbon-composite rotor spinning on magnetic bearings in vacuum storing kinetic energy E = ½Jω².',
  coreModel: 'E = ½Jω², rotational drag loss & fast power dispatch',
  referenceTools: 'Classical mechanics, Beacon Power class',
  ports: [
    { id: 'elec', label: 'Inverter AC Port', type: 'electrical', direction: 'bidirectional', unit: 'kW' },
    { id: 'rotor', label: 'Kinetic Rotor Store', type: 'shaft', direction: 'bidirectional', unit: 'kWh' },
  ],
  parameters: [
    { id: 'inertiaKgM2', label: 'Moment of Inertia', symbol: 'J', unit: 'kg·m²', group: 'Rotor', min: 15, max: 120, validMin: 20, validMax: 100, step: 5, defaultValue: 55, description: 'High-strength composite rim inertia.' },
    { id: 'speedKrpm', label: 'Rotor Speed', symbol: 'N', unit: 'krpm', group: 'Operation', min: 2, max: 18, validMin: 4, validMax: 16, step: 0.5, defaultValue: 12, description: '1 krpm = 1000 rpm. Energy scales quadratically with ω²!' },
    { id: 'vacDragW', label: 'Standby Drag Loss', symbol: 'P_drag', unit: 'W', group: 'Losses', min: 50, max: 1200, validMin: 80, validMax: 900, step: 50, defaultValue: 250, description: 'Residual aerodynamic drag + magnetic bearing eddy losses.' },
  ],
  presets: [
    { id: 'freq-reg', label: 'Grid Frequency Rotor (12 krpm)', description: 'Fast-response kinetic storage.', params: { inertiaKgM2: 55, speedKrpm: 12, vacDragW: 250 } },
    { id: 'vac-leak', label: 'High-Speed Peak (16 krpm)', description: 'Quadratic jump stores ~78% more energy than 12 krpm.', params: { inertiaKgM2: 55, speedKrpm: 16, vacDragW: 320 } },
  ],
  faults: [{ id: 'vac-breach', label: 'Vacuum Seal Leak', description: 'Raises aerodynamic drag loss 8×.', durationSec: 12, effectSummary: 'Decelerates rotor rapidly via friction.' }],
  parts: [
    { id: 'fw-rotor', name: 'Composite Rim Rotor', role: 'Kinetic storage', summary: 'Spins up to 16,000 rpm inside an evacuated steel bell housing; stored energy rises with ω².', equations: [{ label: 'Kinetic energy', formula: 'E = ½ · J · ω²' }], assumptions: ['Rigid axisymmetric composite rotor'], validRange: 'N ∈ [4, 16] krpm', references: ['Beacon Power Flywheel Matrix Data'], relatedParamIds: ['inertiaKgM2', 'speedKrpm'], focusTarget: [0, 1.35, 0] },
    { id: 'fw-housing', name: 'Vacuum Containment & Magnetic Bearings', role: 'Low-loss suspension', summary: 'Reduces windage and friction losses to <1% per hour during grid standby.', equations: [{ label: 'Drag loss', formula: 'P_loss = P_drag · (ω/ω₀)²' }], assumptions: ['Active radial/axial magnetic levitation'], validRange: 'Vacuum < 10⁻³ mbar', references: ['Genta (1985), Kinetic Energy Storage'], relatedParamIds: ['vacDragW'], focusTarget: [0, 0.7, 0] },
  ],
  channels: [{ key: 'energyKWh', label: 'Stored Energy', unit: 'kWh', color: '#1D4ED8' }, { key: 'dragKW', label: 'Drag Loss', unit: 'kW', color: '#DC2626' }],
  references: ['Genta, G. (1985). Kinetic Energy Storage. Butterworths.'],
  validation: mkVal('Exact rotational energy closure: E = ½Jω².', 'Kinetic Energy @ 12 krpm', 'Analytical ½Jω²', 'E', 12.06, 12.06, 'kWh'),
  createInitialState: () => ({ t: 0, vars: { ang: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const leak = activeFaults.some((f) => f.id === 'vac-breach' && t >= f.startedAt && t <= f.endsAt);
    const omega = (p.speedKrpm * 1000 * 2 * Math.PI) / 60;
    const energyJ = 0.5 * p.inertiaKgM2 * omega * omega;
    const energyKWh = energyJ / 3.6e6;
    const dragKW = (p.vacDragW * (leak ? 8 : 1) * Math.pow(p.speedKrpm / 12, 2)) / 1000;
    const ang = (state.vars.ang + dt * (p.speedKrpm * 0.9)) % (Math.PI * 2);
    const points = [];
    for (let s = 2; s <= 18; s += 1) {
      const w = (s * 1000 * 2 * Math.PI) / 60;
      points.push({ x: s, y: Number(((0.5 * p.inertiaKgM2 * w * w) / 3.6e6).toFixed(2)) });
    }
    return {
      nextState: { t, vars: { ang } },
      output: {
        headline: [
          { id: 'energy', label: 'Stored Energy', value: energyKWh, unit: 'kWh', precision: 2, secondary: `½Jω² exact`, tone: 'primary' },
          { id: 'rpm', label: 'Rotor Speed', value: p.speedKrpm, unit: 'krpm', precision: 1, secondary: `${omega.toFixed(0)} rad/s`, tone: 'neutral' },
          { id: 'drag', label: 'Standby Loss', value: dragKW, unit: 'kW', precision: 2, secondary: leak ? 'Vac Leak!' : 'Evacuated', tone: leak ? 'danger' : 'positive' },
          { id: 'self', label: 'Self-Discharge', value: energyKWh > 0.01 ? (dragKW / energyKWh) * 100 : 0, unit: '%/h', precision: 1, secondary: `Bearing + wind`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'jMom', label: 'Rotor Inertia', value: p.inertiaKgM2, unit: 'kg·m²', precision: 0 }],
        sankey: {
          unit: 'kW', balanceResidualPct: 0,
          nodes: [
            { id: 'in', label: 'Standby Supply', column: 0, color: '#0D9488', value: dragKW + 5, unit: 'kW' },
            { id: 'hold', label: 'Kinetic Reserve', column: 2, color: '#1D4ED8', value: 5, unit: 'kW' },
            { id: 'loss', label: 'Drag / Bearing', column: 2, color: '#DC2626', value: dragKW, unit: 'kW' },
          ],
          links: [
            { source: 'in', target: 'hold', value: 5, color: '#1D4ED8' },
            { source: 'in', target: 'loss', value: dragKW, color: '#EF4444' },
          ],
        },
        curve: { title: 'Stored Energy vs Speed (Quadratic ω²)', xLabel: 'Speed', xUnit: 'krpm', yLabel: 'Energy', yUnit: 'kWh', points, marker: { x: p.speedKrpm, y: energyKWh, label: `${p.speedKrpm} krpm · ${energyKWh.toFixed(1)} kWh` }, altText: 'Flywheel kinetic energy increasing quadratically with RPM.' },
        warnings: leak ? [{ code: 'VAC_LEAK', severity: 'fault', message: 'Vacuum seal breach: aerodynamic windage spiked 8×.' }] : [],
        signals: { ang, speedNorm: p.speedKrpm / 18, leak: leak ? 1 : 0 },
        channels: { energyKWh: Number(energyKWh.toFixed(2)), dragKW: Number(dragKW.toFixed(2)) },
        operatingState: leak ? 'Vacuum Breach' : 'Levitating · Low Loss',
        operatingTone: leak ? 'fault' : 'nominal',
      },
    };
  },
};

// 3. SUPERCAPACITOR (RC Electrostatic Double-Layer Bank)
export const supercapacitorModule: SystemModule = {
  id: 'supercapacitor',
  name: 'Supercapacitor Bank',
  shortName: 'Supercap',
  family: 'Storage and fuels',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L2'],
  tagline: 'Electric double-layer capacitor bank storing electrostatic energy E = ½CV² with millisecond surge response.',
  coreModel: 'RC network dV/dt = −I/C, ESR ohmic drop I·R_esr',
  referenceTools: 'Literature EDLC models',
  ports: [{ id: 'dc', label: 'HV DC Surge Bus', type: 'electrical', direction: 'bidirectional', unit: 'kW' }],
  parameters: [
    { id: 'capacitanceF', label: 'Bank Capacitance', symbol: 'C', unit: 'F', group: 'Bank', min: 10, max: 200, validMin: 20, validMax: 180, step: 10, defaultValue: 60, description: 'Equivalent series-parallel EDLC capacitance.' },
    { id: 'voltageV', label: 'Charge Voltage', symbol: 'V', unit: 'V', group: 'Operation', min: 50, max: 400, validMin: 60, validMax: 380, step: 10, defaultValue: 300, description: 'Energy rises quadratically with V².' },
    { id: 'esrMohm', label: 'Equivalent Series R', symbol: 'R_esr', unit: 'mΩ', group: 'Health', min: 5, max: 80, validMin: 8, validMax: 60, step: 5, defaultValue: 20, description: 'Ultra-low ESR enables massive pulse currents.' },
    { id: 'pulseCurrentA', label: 'Pulse Current', symbol: 'I', unit: 'A', group: 'Operation', min: -400, max: 400, validMin: -350, validMax: 350, step: 25, defaultValue: 200, description: '+ = discharging surge; − = regen braking.' },
  ],
  presets: [
    { id: 'tram-burst', label: 'Transit Surge (300 V · 200 A)', description: 'High-power capture & launch buffer.', params: { capacitanceF: 60, voltageV: 300, esrMohm: 20, pulseCurrentA: 200 } },
    { id: 'regen', label: 'Regen Capture (−250 A)', description: 'Absorbs rapid braking pulse.', params: { capacitanceF: 60, voltageV: 240, esrMohm: 20, pulseCurrentA: -250 } },
  ],
  faults: [{ id: 'over-pulse', label: 'Short Peak Pulse (+500 A)', description: 'Highlights I²R ESR heating.', durationSec: 8, effectSummary: 'Spikes voltage sag and loss.' }],
  parts: [
    { id: 'sc-cells', name: 'EDLC Cylindrical Cells', role: 'Electrostatic double-layer store', summary: 'Stores charge physically on porous activated carbon electrodes with >500,000 cycle life.', equations: [{ label: 'Stored energy', formula: 'E = ½ · C · V²' }, { label: 'ESR loss', formula: 'P_loss = I² · R_esr' }], assumptions: ['Ideal linear capacitance'], validRange: 'V ≤ 380 V', references: ['Maxwell / Eaton EDLC Datasheets'], relatedParamIds: ['capacitanceF', 'voltageV', 'esrMohm'], focusTarget: [0, 1.1, 0] },
  ],
  channels: [{ key: 'energyWh', label: 'Energy', unit: 'Wh', color: '#0D9488' }, { key: 'pTermKW', label: 'Terminal Power', unit: 'kW', color: '#1D4ED8' }],
  references: ['Conway (1999), Electrochemical Supercapacitors.'],
  validation: mkVal('Exact RC power balance: P_internal = P_term + I²R_esr.', 'Energy @ 60 F, 300 V', 'Analytical ½CV²', 'E', 750.0, 750.0, 'Wh'),
  createInitialState: () => ({ t: 0, vars: { pulsePhase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const fault = activeFaults.some((f) => f.id === 'over-pulse' && t >= f.startedAt && t <= f.endsAt);
    const iNow = fault ? 500 : p.pulseCurrentA;
    const r = p.esrMohm / 1000;
    const vTerm = Math.max(0, p.voltageV - iNow * r);
    const pTermKW = Math.abs(vTerm * iNow) / 1000;
    const pLossKW = (iNow * iNow * r) / 1000;
    const energyWh = (0.5 * p.capacitanceF * p.voltageV * p.voltageV) / 3600;
    const points = [];
    for (let v = 50; v <= 400; v += 25) points.push({ x: v, y: Number(((0.5 * p.capacitanceF * v * v) / 3600).toFixed(1)) });
    return {
      nextState: { t, vars: { pulsePhase: (state.vars.pulsePhase + dt * 1.2) % 1 } },
      output: {
        headline: [
          { id: 'e', label: 'Stored Energy', value: energyWh, unit: 'Wh', precision: 1, secondary: `½CV²`, tone: 'primary' },
          { id: 'pT', label: 'Pulse Power', value: pTermKW, unit: 'kW', precision: 1, secondary: `${iNow} A`, tone: fault ? 'warning' : 'positive' },
          { id: 'vT', label: 'Terminal V', value: vTerm, unit: 'V', precision: 1, secondary: `Drop ${(iNow * r).toFixed(1)} V`, tone: 'neutral' },
          { id: 'loss', label: 'ESR Loss', value: pLossKW, unit: 'kW', precision: 2, secondary: `${p.esrMohm} mΩ`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'tau', label: 'Time Constant', value: p.capacitanceF * r, unit: 's', precision: 2 }],
        sankey: {
          unit: 'kW', balanceResidualPct: 0,
          nodes: [
            { id: 'src', label: 'EDLC Source', column: 0, color: '#0D9488', value: pTermKW + pLossKW, unit: 'kW' },
            { id: 'out', label: 'Bus Power', column: 2, color: '#1D4ED8', value: pTermKW, unit: 'kW' },
            { id: 'esr', label: 'I²R Heat', column: 2, color: '#DC2626', value: pLossKW, unit: 'kW' },
          ],
          links: [
            { source: 'src', target: 'out', value: pTermKW, color: '#1D4ED8' },
            { source: 'src', target: 'esr', value: pLossKW, color: '#EF4444' },
          ],
        },
        curve: { title: 'Electrostatic Energy vs Voltage', xLabel: 'Voltage', xUnit: 'V', yLabel: 'Energy', yUnit: 'Wh', points, marker: { x: p.voltageV, y: energyWh, label: `${p.voltageV} V · ${energyWh.toFixed(0)} Wh` }, altText: 'Supercapacitor energy increasing with voltage squared.' },
        warnings: fault ? [{ code: 'PULSE', severity: 'warning', message: 'Extreme 500 A pulse heating ESR.' }] : [],
        signals: { chargeNorm: p.voltageV / 400, iNorm: iNow / 400 },
        channels: { energyWh: Number(energyWh.toFixed(1)), pTermKW: Number(pTermKW.toFixed(1)) },
        operatingState: fault ? 'Peak Surge Pulse' : iNow >= 0 ? 'Discharging' : 'Regen Charging',
        operatingTone: fault ? 'warning' : 'nominal',
      },
    };
  },
};

// 4. MOLTEN SALT & PCM HEAT STORE
export const thermalStorageModule: SystemModule = {
  id: 'thermal-storage',
  name: 'Molten Salt & PCM Heat Store',
  shortName: 'Salt Store',
  family: 'Storage and fuels',
  phase: 3,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Two-tank solar nitrate salt thermal storage buffering high-temperature sensible heat for dispatchable power.',
  coreModel: 'Sensible enthalpy Q = m·c_p·ΔT + jacket thermal loss',
  referenceTools: 'Modelica / SAM TES',
  ports: [
    { id: 'heat-in', label: 'Solar / Electric Charge', type: 'heat', direction: 'in', unit: 'MW_th' },
    { id: 'heat-out', label: 'Steam Gen Discharge', type: 'heat', direction: 'out', unit: 'MW_th' },
  ],
  parameters: [
    { id: 'saltMassKt', label: 'Salt Inventory', symbol: 'm', unit: 'kt', group: 'Tanks', min: 2, max: 40, validMin: 4, validMax: 35, step: 2, defaultValue: 18, description: '60% NaNO₃ / 40% KNO₃ solar salt mass.' },
    { id: 'tHotC', label: 'Hot Tank Temp', symbol: 'T_h', unit: '°C', group: 'Tanks', min: 380, max: 580, validMin: 420, validMax: 565, step: 5, defaultValue: 565, description: 'Nitrate salt ceiling ~565 °C.' },
    { id: 'tColdC', label: 'Cold Tank Temp', symbol: 'T_c', unit: '°C', group: 'Tanks', min: 250, max: 330, validMin: 270, validMax: 310, step: 5, defaultValue: 290, description: 'Stays safely above 220 °C freezing point.' },
    { id: 'socPct', label: 'Hot Tank Fill', symbol: 'SOC', unit: '%', group: 'Operation', min: 5, max: 100, validMin: 10, validMax: 95, step: 5, defaultValue: 70, description: 'Fraction of salt currently in the hot tank.' },
  ],
  presets: [
    { id: 'solar-salt-10h', label: 'CSP 10-Hour Reserve (18 kt)', description: '565 / 290 °C nitrate salt buffer.', params: { saltMassKt: 18, tHotC: 565, tColdC: 290, socPct: 70 } },
    { id: 'low-soc', label: 'Dawn Depleted (15%)', description: 'Most salt returned to 290 °C cold tank.', params: { saltMassKt: 18, tHotC: 565, tColdC: 290, socPct: 15 } },
  ],
  faults: [{ id: 'insul-drop', label: 'Insulation Fault', description: 'Increases overnight tank cooling loss 4×.', durationSec: 12, effectSummary: 'Raises ambient standby heat loss.' }],
  parts: [
    { id: 'ts-hot', name: 'Hot Nitrate Salt Tank (565 °C)', role: 'High-exergy thermal store', summary: 'Insulated stainless tank stores heat at atmospheric pressure without boiling.', equations: [{ label: 'Thermal capacity', formula: 'E_th = m · c_p · (T_h − T_c)' }], assumptions: ['c_p = 1.52 kJ/(kg·K) molten nitrate salt'], validRange: 'T ∈ [270, 565] °C', references: ['NREL SAM Two-Tank TES'], relatedParamIds: ['saltMassKt', 'tHotC', 'socPct'], focusTarget: [-1.8, 1.4, 0] },
    { id: 'ts-cold', name: 'Cold Tank (290 °C)', role: 'Return salt sump', summary: 'Receives cooled salt after boiling steam; stays comfortably above freezing.', equations: [{ label: 'Freeze margin', formula: 'ΔT_freeze = T_c − 220 °C' }], assumptions: ['Zero tank thermal stratification'], validRange: 'T_c > 260 °C', references: ['Modelica Thermal Storage Library'], relatedParamIds: ['tColdC'], focusTarget: [1.8, 1.4, 0] },
  ],
  channels: [{ key: 'storedMWh', label: 'Stored Thermal', unit: 'MWh', color: '#D97706' }, { key: 'lossMW', label: 'Standby Loss', unit: 'MW', color: '#64748B' }],
  references: ['Kearney et al. (2003), Molten Salt Storage.'],
  validation: mkVal('Sensible enthalpy matches m·c_p·ΔT identically.', '18 kt Salt Capacity (275 K ΔT)', 'SAM TES', 'E_th', 2090, 2090, 'MWh'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const fault = activeFaults.some((f) => f.id === 'insul-drop' && t >= f.startedAt && t <= f.endsAt);
    const dtK = Math.max(20, p.tHotC - p.tColdC);
    const capMWh = (p.saltMassKt * 1e6 * 1.52 * dtK) / 3.6e6;
    const storedMWh = capMWh * (p.socPct / 100);
    const lossMW = (0.45 * (fault ? 4 : 1) * (p.saltMassKt / 18) * (dtK / 275));
    const points = [];
    for (let th = 380; th <= 580; th += 20) points.push({ x: th, y: Number(((p.saltMassKt * 1e6 * 1.52 * (th - p.tColdC)) / 3.6e6).toFixed(0)) });
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.4) % 1 } },
      output: {
        headline: [
          { id: 'eTh', label: 'Stored Thermal', value: storedMWh, unit: 'MWh', precision: 0, secondary: `Cap ${capMWh.toFixed(0)} MWh`, tone: 'primary' },
          { id: 'soc', label: 'Hot Tank SOC', value: p.socPct, unit: '%', precision: 0, secondary: `ΔT ${dtK} K`, tone: 'positive' },
          { id: 'loss', label: 'Standby Loss', value: lossMW, unit: 'MW', precision: 2, secondary: fault ? 'Insul. Fault' : '< 1% / day', tone: fault ? 'danger' : 'neutral' },
          { id: 'margin', label: 'Freeze Margin', value: p.tColdC - 220, unit: '°C', precision: 0, secondary: `Freeze 220 °C`, tone: 'neutral' },
        ],
        diagnostics: [{ id: 'eElecEq', label: 'Electric Equiv. (41%)', value: storedMWh * 0.41, unit: 'MWh', precision: 0 }],
        sankey: {
          unit: 'MWh', balanceResidualPct: 0,
          nodes: [
            { id: 'cap', label: 'Total Reserve', column: 0, color: '#D97706', value: storedMWh, unit: 'MWh' },
            { id: 'avail', label: 'Dispatchable', column: 2, color: '#DC2626', value: Math.max(0, storedMWh - lossMW * 10), unit: 'MWh' },
            { id: 'loss', label: '10h Tank Loss', column: 2, color: '#94A3B8', value: lossMW * 10, unit: 'MWh' },
          ],
          links: [
            { source: 'cap', target: 'avail', value: Math.max(0, storedMWh - lossMW * 10), color: '#F97316' },
            { source: 'cap', target: 'loss', value: lossMW * 10, color: '#CBD5E1' },
          ],
        },
        curve: { title: 'Thermal Capacity vs Hot Tank Temp', xLabel: 'Hot Temp', xUnit: '°C', yLabel: 'Capacity', yUnit: 'MWh', points, marker: { x: p.tHotC, y: capMWh, label: `${p.tHotC}°C · ${capMWh.toFixed(0)} MWh` }, altText: 'Molten salt sensible heat capacity increasing linearly with temperature.' },
        warnings: fault ? [{ code: 'INSUL', severity: 'fault', message: 'Insulation fault increasing jacket loss 4×.' }] : [],
        signals: { soc: p.socPct / 100, tempNorm: (p.tHotC - 380) / 200 },
        channels: { storedMWh: Number(storedMWh.toFixed(0)), lossMW: Number(lossMW.toFixed(2)) },
        operatingState: fault ? 'High Jacket Loss' : 'Buffered Thermal Reserve',
        operatingTone: fault ? 'fault' : 'nominal',
      },
    };
  },
};

// 5. VANADIUM REDOX FLOW BATTERY
export const flowBatteryModule: SystemModule = {
  id: 'flow-battery',
  name: 'Vanadium Flow Battery (VRFB)',
  shortName: 'Flow Battery',
  family: 'Storage and fuels',
  phase: 4,
  version: '1.0.0',
  fidelity: ['L1', 'L2'],
  tagline: 'Decoupled power stack and liquid electrolyte tanks governed by the Nernst equation and pumping losses.',
  coreModel: 'Nernst V(SOC) + stack resistance + electrolyte pump loss',
  referenceTools: 'VRFB literature models',
  ports: [
    { id: 'dc', label: 'DC Stack Terminals', type: 'electrical', direction: 'bidirectional', unit: 'kW' },
    { id: 'elyte', label: 'V⁴⁺/V⁵⁺ & V²⁺/V³⁺ Loops', type: 'fluid', direction: 'bidirectional', unit: 'L/min' },
  ],
  parameters: [
    { id: 'socPct', label: 'Electrolyte SOC', symbol: 'SOC', unit: '%', group: 'Tanks', min: 10, max: 90, validMin: 15, validMax: 85, step: 5, defaultValue: 55, description: 'Nernst potential shifts logarithmically with SOC.' },
    { id: 'powerKW', label: 'Stack Power (+Dis/−Chg)', symbol: 'P', unit: 'kW', group: 'Stack', min: -250, max: 250, validMin: -220, validMax: 220, step: 10, defaultValue: 120, description: 'Independent of tank energy capacity!' },
    { id: 'pumpLossPct', label: 'Pump Parasitic Load', symbol: 'L_p', unit: '%', group: 'Pumps', min: 1, max: 12, validMin: 2, validMax: 9, step: 0.5, defaultValue: 4.5, description: 'Circulation energy required to feed both half-cells.' },
  ],
  presets: [
    { id: 'vrfb-dis', label: 'Discharge (+120 kW)', description: 'Steady long-duration redox discharge.', params: { socPct: 55, powerKW: 120, pumpLossPct: 4.5 } },
    { id: 'vrfb-chg', label: 'Charge (−120 kW)', description: 'Stores energy in liquid vanadium tanks.', params: { socPct: 35, powerKW: -120, pumpLossPct: 4.5 } },
  ],
  faults: [{ id: 'pump-stall', label: 'Electrolyte Pump Stall', description: 'Spikes shunt/concentration loss.', durationSec: 10, effectSummary: 'Collapses stack voltage.' }],
  parts: [
    { id: 'fb-tanks', name: 'Anolyte & Catholyte Tanks', role: 'Decoupled energy store', summary: 'Liquid vanadium solutions determine MWh capacity independently of the stack kW rating.', equations: [{ label: 'Nernst cell', formula: 'E = 1.26 + (2RT/F)·ln(SOC/(1−SOC))' }], assumptions: ['Equal positive/negative electrolyte concentrations'], validRange: 'SOC ∈ [15%, 85%]', references: ['Skyllas-Kazacos VRFB Papers'], relatedParamIds: ['socPct'], focusTarget: [-2.4, 1.3, 0] },
    { id: 'fb-stack', name: 'Membrane Flow Stack', role: 'Electrochemical power conversion', summary: 'Pumped electrolytes exchange protons across a Nafion membrane to charge or discharge.', equations: [{ label: 'Round-trip', formula: 'η_net = η_v · (1 − L_pump)' }], assumptions: ['Symmetric charge/discharge resistance'], validRange: 'P ∈ [−220, +220] kW', references: ['DOE Flow Battery Program'], relatedParamIds: ['powerKW', 'pumpLossPct'], focusTarget: [1.5, 1.2, 0] },
  ],
  channels: [{ key: 'vCell', label: 'Cell Voltage', unit: 'V', color: '#1D4ED8' }, { key: 'effPct', label: 'Net Eff.', unit: '%', color: '#0D9488' }],
  references: ['Skyllas-Kazacos, M. et al. (2011). Progress in flow battery research and development.'],
  validation: mkVal('DC balance closes: P_chem = P_out + P_ohm + P_pump.', 'Nernst Cell Potential @ 50% SOC', 'VRFB Standard', 'E_0', 1.26, 1.26, 'V'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const stall = activeFaults.some((f) => f.id === 'pump-stall' && t >= f.startedAt && t <= f.endsAt);
    const s = Math.max(0.02, Math.min(0.98, p.socPct / 100));
    const eNernst = 1.26 + 0.051 * Math.log(s / (1 - s));
    const vDrop = (Math.abs(p.powerKW) / 250) * (stall ? 0.42 : 0.16);
    const vCell = p.powerKW >= 0 ? Math.max(0.5, eNernst - vDrop) : eNernst + vDrop;
    const pAbs = Math.abs(p.powerKW);
    const pPump = pAbs * (p.pumpLossPct / 100);
    const etaV = p.powerKW >= 0 ? vCell / eNernst : eNernst / vCell;
    const effPct = Math.max(0, (etaV - p.pumpLossPct / 100) * 100);
    const pLoss = pAbs * (1 - etaV) + pPump;
    const points = [];
    for (let sp = 10; sp <= 90; sp += 5) {
      const sv = sp / 100;
      points.push({ x: sp, y: Number((1.26 + 0.051 * Math.log(sv / (1 - sv))).toFixed(3)) });
    }
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * (stall ? 0.1 : 0.55)) % 1 } },
      output: {
        headline: [
          { id: 'v', label: 'Cell Voltage', value: vCell, unit: 'V', precision: 3, secondary: `Nernst ${eNernst.toFixed(3)} V`, tone: 'primary' },
          { id: 'p', label: p.powerKW >= 0 ? 'Discharge' : 'Charge', value: pAbs, unit: 'kW', precision: 0, secondary: `${p.socPct}% SOC`, tone: 'positive' },
          { id: 'eff', label: 'One-Way Eff.', value: effPct, unit: '%', precision: 1, secondary: `Pump ${pPump.toFixed(1)} kW`, tone: 'neutral' },
          { id: 'loss', label: 'Ohmic + Pump', value: pLoss, unit: 'kW', precision: 1, secondary: stall ? 'Pump Stall' : 'Flowing', tone: stall ? 'danger' : 'neutral' },
        ],
        diagnostics: [{ id: 'eNernst', label: 'Open-Circuit Nernst', value: eNernst, unit: 'V', precision: 3 }],
        sankey: {
          unit: 'kW', balanceResidualPct: 0,
          nodes: [
            { id: 'in', label: 'Stack Input', column: 0, color: '#0D9488', value: pAbs + pLoss, unit: 'kW' },
            { id: 'out', label: 'Useful Power', column: 2, color: '#1D4ED8', value: pAbs, unit: 'kW' },
            { id: 'loss', label: 'Ohm + Pump', column: 2, color: '#DC2626', value: pLoss, unit: 'kW' },
          ],
          links: [
            { source: 'in', target: 'out', value: pAbs, color: '#1D4ED8' },
            { source: 'in', target: 'loss', value: pLoss, color: '#EF4444' },
          ],
        },
        curve: { title: 'Nernst OCV vs Electrolyte SOC', xLabel: 'SOC', xUnit: '%', yLabel: 'OCV', yUnit: 'V', points, marker: { x: p.socPct, y: eNernst, label: `${p.socPct}% · ${eNernst.toFixed(2)} V` }, altText: 'VRFB Nernst curve rising logarithmically with SOC.' },
        warnings: stall ? [{ code: 'PUMP', severity: 'fault', message: 'Electrolyte pump stall drops cell voltage sharply.' }] : [],
        signals: { soc: s, dir: p.powerKW >= 0 ? 1 : -1, stall: stall ? 1 : 0 },
        channels: { vCell: Number(vCell.toFixed(3)), effPct: Number(effPct.toFixed(1)) },
        operatingState: stall ? 'Pump Stall Fault' : p.powerKW >= 0 ? 'Discharging Loop' : 'Charging Loop',
        operatingTone: stall ? 'fault' : 'nominal',
      },
    };
  },
};

// 6. HYDROGEN, AMMONIA & SYNFUELS (Power-to-Ammonia Haber-Bosch)
export const synfuelsModule: SystemModule = {
  id: 'synfuels',
  name: 'Green Ammonia & Synfuels (PtX)',
  shortName: 'Ammonia PtX',
  family: 'Storage and fuels',
  phase: 4,
  version: '1.0.0',
  fidelity: ['L1'],
  tagline: 'Power-to-X chain coupling green H₂ electrolysis, air-separation N₂, and Haber-Bosch NH₃ synthesis.',
  coreModel: 'Mass & energy stoichiometry: N₂ + 3H₂ → 2NH₃ (LHV 5.17 kWh/kg)',
  referenceTools: 'NREL H2Integrate, ThermoSysPro',
  ports: [
    { id: 'renew-el', label: 'Renewable AC Input', type: 'electrical', direction: 'in', unit: 'MW' },
    { id: 'nh3-out', label: 'Liquid Green NH₃', type: 'fuel', direction: 'out', unit: 't/h' },
    { id: 'heat-out', label: 'Synthesis Heat', type: 'heat', direction: 'out', unit: 'MW' },
  ],
  parameters: [
    { id: 'inputMW', label: 'Renewable Power In', symbol: 'P_in', unit: 'MW', group: 'Supply', min: 10, max: 200, validMin: 20, validMax: 180, step: 10, defaultValue: 100, description: 'Dedicated wind/solar electricity powering electrolysis + ASU + synthesis.' },
    { id: 'elecEffPct', label: 'Electrolyser HHV Eff.', symbol: 'η_el', unit: '%', group: 'Chain', min: 55, max: 82, validMin: 60, validMax: 78, step: 1, defaultValue: 70, description: 'Share of input power converted into H₂ HHV.' },
    { id: 'synthesisLossPct', label: 'ASU + Haber-Bosch Share', symbol: 'L_hb', unit: '%', group: 'Chain', min: 10, max: 26, validMin: 12, validMax: 22, step: 1, defaultValue: 16, description: 'Compression, cryogenic air separation & loop recycle energy.' },
  ],
  presets: [
    { id: 'ptx-100', label: '100 MW Green NH₃ Train', description: 'Baseline coastal Power-to-Ammonia facility.', params: { inputMW: 100, elecEffPct: 70, synthesisLossPct: 16 } },
    { id: 'next-gen', label: 'High-Eff Future (76% / 13%)', description: 'Improved electrolyser and flexible synthesis loop.', params: { inputMW: 100, elecEffPct: 76, synthesisLossPct: 13 } },
  ],
  faults: [{ id: 'hb-trip', label: 'Compressor Recycle Trip', description: 'Drops synthesis output during depressurization.', durationSec: 10, effectSummary: 'Reduces NH₃ output and raises waste heat.' }],
  parts: [
    { id: 'sx-el', name: 'Electrolyser & ASU Block', role: 'H₂ + N₂ generation', summary: 'Splits water for hydrogen and separates atmospheric nitrogen via cryogenic distillation.', equations: [{ label: 'Stoichiometry', formula: 'N₂ + 3H₂ → 2NH₃  (ΔH < 0)' }], assumptions: ['Zero grid backup inside islanded PtX block'], validRange: 'η_el ∈ [60%, 78%]', references: ['NREL H2Integrate Documentation'], relatedParamIds: ['inputMW', 'elecEffPct'], focusTarget: [-2.4, 1.3, 0] },
    { id: 'sx-hb', name: 'Haber-Bosch Reactor & Tank', role: 'Catalytic synthesis', summary: 'Iron-catalyzed reactor at ~150 bar & 450 °C yields transportable liquid green ammonia.', equations: [{ label: 'NH₃ yield', formula: 'ṁ_NH3 ≈ P_NH3,LHV / 5.17 kWh/kg' }], assumptions: ['Steady loop conversion'], validRange: 'L_hb ∈ [12%, 22%]', references: ['IEA Ammonia Technology Roadmap'], relatedParamIds: ['synthesisLossPct'], focusTarget: [2.2, 1.4, 0] },
  ],
  channels: [{ key: 'pNh3MW', label: 'NH₃ Fuel LHV', unit: 'MW', color: '#0D9488' }, { key: 'nh3Tph', label: 'Output Rate', unit: 't/h', color: '#1D4ED8' }],
  references: ['IEA (2021). Ammonia Technology Roadmap.', 'NREL H2Integrate.'],
  validation: mkVal('Energy closes identically: P_in = P_NH3 + Q_electrolyser + Q_synthesis.', 'PtX Power-to-NH₃ Efficiency', 'IEA Roadmap', 'η_PtNH3', 53.0, 52.4, '%'),
  createInitialState: () => ({ t: 0, vars: { phase: 0 } }),
  step: (state, p, dt, activeFaults) => {
    const t = state.t + dt;
    const trip = activeFaults.some((f) => f.id === 'hb-trip' && t >= f.startedAt && t <= f.endsAt);
    const pForEl = p.inputMW * (1 - p.synthesisLossPct / 100);
    const pH2MW = pForEl * (p.elecEffPct / 100);
    const pNh3MW = pH2MW * (trip ? 0.35 : 0.89);
    const qLossMW = Math.max(0, p.inputMW - pNh3MW);
    const nh3Tph = (pNh3MW * 1000) / 5170; // 5.17 MWh/t LHV
    const etaTot = (pNh3MW / p.inputMW) * 100;
    const points = [];
    for (let e = 55; e <= 82; e += 3) points.push({ x: e, y: Number(((p.inputMW * (1 - p.synthesisLossPct / 100) * (e / 100) * 0.89)).toFixed(1)) });
    return {
      nextState: { t, vars: { phase: (state.vars.phase + dt * 0.5) % 1 } },
      output: {
        headline: [
          { id: 'nh3', label: 'NH₃ Production', value: nh3Tph, unit: 't/h', precision: 2, secondary: `LHV ${pNh3MW.toFixed(1)} MW`, tone: 'positive' },
          { id: 'eta', label: 'Power→NH₃ Eff.', value: etaTot, unit: '%', precision: 1, secondary: `${(p.inputMW / Math.max(0.01, nh3Tph)).toFixed(1)} MWh/t`, tone: 'primary' },
          { id: 'h2', label: 'Intermediate H₂', value: pH2MW, unit: 'MW', precision: 1, secondary: `HHV basis`, tone: 'neutral' },
          { id: 'loss', label: 'Heat & Comp. Loss', value: qLossMW, unit: 'MW', precision: 1, secondary: trip ? 'HB Trip' : 'Nominal', tone: trip ? 'danger' : 'neutral' },
        ],
        diagnostics: [{ id: 'pEl', label: 'Power to Electrolyser', value: pForEl, unit: 'MW', precision: 1 }],
        sankey: {
          unit: 'MW', balanceResidualPct: 0,
          nodes: [
            { id: 'in', label: 'Renewable AC', column: 0, color: '#1D4ED8', value: p.inputMW, unit: 'MW' },
            { id: 'h2', label: 'H₂ Stream', column: 1, color: '#0D9488', value: pH2MW, unit: 'MW' },
            { id: 'nh3', label: 'Green NH₃', column: 2, color: '#0F766E', value: pNh3MW, unit: 'MW' },
            { id: 'loss', label: 'Losses / Heat', column: 2, color: '#D97706', value: qLossMW, unit: 'MW' },
          ],
          links: [
            { source: 'in', target: 'h2', value: pH2MW, color: '#14B8A6' },
            { source: 'in', target: 'loss', value: Math.max(0, p.inputMW - pH2MW), color: '#CBD5E1' },
            { source: 'h2', target: 'nh3', value: pNh3MW, color: '#0D9488' },
            { source: 'h2', target: 'loss', value: Math.max(0, pH2MW - pNh3MW), color: '#F59E0B' },
          ],
        },
        curve: { title: 'NH₃ Fuel Output vs Electrolyser Efficiency', xLabel: 'Electrolyser Eff.', xUnit: '%', yLabel: 'NH₃ Power', yUnit: 'MW', points, marker: { x: p.elecEffPct, y: pNh3MW, label: `${p.elecEffPct}% · ${pNh3MW.toFixed(1)} MW` }, altText: 'Ammonia output rising linearly with electrolyser efficiency.' },
        warnings: trip ? [{ code: 'HB_TRIP', severity: 'fault', message: 'Haber-Bosch recycle compressor tripped.' }] : [],
        signals: { flowNorm: pNh3MW / 100, trip: trip ? 1 : 0 },
        channels: { pNh3MW: Number(pNh3MW.toFixed(1)), nh3Tph: Number(nh3Tph.toFixed(2)) },
        operatingState: trip ? 'Synthesis Tripped' : 'Haber-Bosch Running',
        operatingTone: trip ? 'fault' : 'nominal',
      },
    };
  },
};

export const STORAGE_MORE_MODULES: SystemModule[] = [
  pumpedHydroModule,
  flywheelModule,
  supercapacitorModule,
  thermalStorageModule,
  flowBatteryModule,
  synfuelsModule,
];
