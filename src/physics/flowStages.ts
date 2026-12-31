import { SystemId } from './types';

export interface FlowStage {
  stage: string;
  medium: string;
  state: string;
  color: string;
  partId: string;
  kind: 'in' | 'process' | 'out';
}

/**
 * Stage-by-stage fuel, working fluid, ion, and energy-state flow map
 * for every single one of the 30 live energy systems in Urja Lab.
 */
export const SYSTEM_FLOW_STAGES: Record<SystemId, FlowStage[]> = {
  'fuel-cell': [
    { stage: 'Anode Feed', medium: 'H₂ Hydrogen', state: 'Gas · 350 bar', color: '#14b8a6', partId: 'h2-tanks', kind: 'in' },
    { stage: 'Cathode Air', medium: 'O₂ / Air (21%)', state: 'Gas · Humidified', color: '#38bdf8', partId: 'fc-stack', kind: 'in' },
    { stage: 'PEM Core', medium: 'H⁺ Protons & e⁻', state: 'Ion Exchange · 65 °C', color: '#1d4ed8', partId: 'fc-stack', kind: 'process' },
    { stage: 'Exhaust & Heat', medium: 'H₂O Water + Heat', state: 'Liquid / Vapor · 65 °C', color: '#ef4444', partId: 'radiator', kind: 'out' },
  ],
  electrolyser: [
    { stage: 'Power Supply', medium: 'DC Current', state: 'Rectified · Low-V High-I', color: '#38bdf8', partId: 'rectifier', kind: 'in' },
    { stage: 'Feed Water', medium: 'Deionized H₂O', state: 'Liquid · 60 °C', color: '#0ea5e9', partId: 'water-prep', kind: 'in' },
    { stage: 'PEM Split', medium: '2H₂O → 2H₂ + O₂', state: 'Electrochemical · 30 bar', color: '#0d9488', partId: 'pem-stack', kind: 'process' },
    { stage: 'Gas Output', medium: 'H₂ Fuel / O₂ Vent', state: 'Compressed Gas · 30 bar', color: '#14b8a6', partId: 'gas-sep', kind: 'out' },
  ],
  wind: [
    { stage: 'Inflow', medium: 'Ambient Air', state: 'Gas · Free Stream', color: '#0d9488', partId: 'blades', kind: 'in' },
    { stage: 'Rotor Torque', medium: 'Kinetic → Shaft', state: 'Mechanical · Low RPM', color: '#64748b', partId: 'hub', kind: 'process' },
    { stage: 'Gearbox', medium: 'Step-Up Drive', state: 'Mechanical · High RPM', color: '#eab308', partId: 'nacelle', kind: 'process' },
    { stage: 'Stator Export', medium: '3-Phase AC', state: 'Electrical · Grid Sync', color: '#1d4ed8', partId: 'generator', kind: 'out' },
  ],
  'solar-pv': [
    { stage: 'Irradiance', medium: 'Solar Photons', state: 'EM Radiation · POA', color: '#f59e0b', partId: 'pv-modules', kind: 'in' },
    { stage: 'Si Wafer', medium: 'e⁻ / Hole Pairs', state: 'Solid-State DC · ~45 °C', color: '#1d4ed8', partId: 'pv-modules', kind: 'process' },
    { stage: 'String Bus', medium: 'Combined DC', state: 'Electrical · 600–1500 V', color: '#d97706', partId: 'combiner', kind: 'process' },
    { stage: 'Inverter', medium: 'Grid AC Power', state: 'Electrical · 50/60 Hz', color: '#0d9488', partId: 'inverter', kind: 'out' },
  ],
  battery: [
    { stage: 'DC Terminals', medium: 'Electrical Current', state: 'Bi-Directional DC', color: '#2563eb', partId: 'bms', kind: 'in' },
    { stage: 'Electrode Stack', medium: 'Li⁺ Ions (NMC)', state: 'Intercalation · Solid/Liq', color: '#0d9488', partId: 'cell-modules', kind: 'process' },
    { stage: 'Cold Plate', medium: 'Water-Glycol', state: 'Liquid Coolant · 20–35 °C', color: '#0ea5e9', partId: 'cooling-plate', kind: 'out' },
  ],
  microgrid: [
    { stage: 'Wind Gen', medium: 'Air → AC Power', state: 'Variable Renewable', color: '#0d9488', partId: 'mg-wind', kind: 'in' },
    { stage: 'PV Canopy', medium: 'Solar → DC/AC', state: 'Variable Renewable', color: '#d97706', partId: 'mg-solar', kind: 'in' },
    { stage: 'BESS Buffer', medium: 'Li⁺ Stored Energy', state: 'Bi-Directional Bus', color: '#0284c7', partId: 'mg-bess', kind: 'process' },
    { stage: 'Utility Tie', medium: 'Grid Exchange', state: '50 Hz AC · Droop', color: '#64748b', partId: 'mg-substation', kind: 'process' },
    { stage: 'Campus Load', medium: 'Delivered AC', state: 'Electrical Demand', color: '#1e293b', partId: 'mg-load', kind: 'out' },
  ],
  hydro: [
    { stage: 'Head Pond', medium: 'Stored Water', state: 'Liquid · Static Head H', color: '#0284c7', partId: 'dam-reservoir', kind: 'in' },
    { stage: 'Penstock', medium: 'Pressurized Water', state: 'Liquid · High Velocity', color: '#38bdf8', partId: 'penstock', kind: 'process' },
    { stage: 'Francis Runner', medium: 'Water → Shaft AC', state: 'Hydro-Mechanical → Grid', color: '#0d9488', partId: 'turbine-house', kind: 'out' },
  ],
  'heat-pump': [
    { stage: 'Outdoor Coil', medium: 'Ambient Air → R32', state: 'Low-P Evaporating Vapor', color: '#0d9488', partId: 'evaporator', kind: 'in' },
    { stage: 'Scroll Comp.', medium: 'R32 Refrigerant', state: 'High-P Hot Vapor', color: '#ef4444', partId: 'compressor', kind: 'process' },
    { stage: 'Condenser', medium: 'R32 → Water Loop', state: 'Condensing Liq · 35–55 °C', color: '#d97706', partId: 'condenser', kind: 'out' },
    { stage: 'TXV Valve', medium: 'R32 Expansion', state: 'Cold Two-Phase Flash', color: '#0ea5e9', partId: 'txv', kind: 'process' },
  ],
  'steam-plant': [
    { stage: 'Boiler', medium: 'Feedwater → Steam', state: 'Superheated / Supercritical', color: '#f97316', partId: 'boiler', kind: 'in' },
    { stage: 'HP/LP Turbine', medium: 'Expanding Steam', state: 'Vapor → Shaft Torque', color: '#ef4444', partId: 'steam-turbine', kind: 'process' },
    { stage: 'Cooling Tower', medium: 'Condensate + Plume', state: 'Wet Exhaust → Liquid H₂O', color: '#0ea5e9', partId: 'cooling-tower', kind: 'out' },
  ],
  'wind-farm': [
    { stage: 'Row 1 Inflow', medium: 'Undisturbed Air', state: 'Gas · Free Stream v₀', color: '#0d9488', partId: 'wf-row1', kind: 'in' },
    { stage: 'Row 2 Wake', medium: 'Expanded Wake Air', state: 'Turbulent · Deficit v₂', color: '#0ea5e9', partId: 'wf-row2', kind: 'process' },
    { stage: 'Row 3 Array', medium: 'Merged Wake Air', state: 'Slower Mixed Flow v₃', color: '#14b8a6', partId: 'wf-row3', kind: 'out' },
  ],
  csp: [
    { stage: 'Heliostats', medium: 'Concentrated DNI', state: 'Reflected Solar Flux', color: '#fbbf24', partId: 'csp-mirrors', kind: 'in' },
    { stage: 'Tower Receiver', medium: 'Molten Nitrate Salt', state: 'Liquid · 290 → 565 °C', color: '#f97316', partId: 'csp-tower', kind: 'process' },
    { stage: 'Power Block', medium: 'Superheated Steam', state: 'Rankine Vapor → AC', color: '#dc2626', partId: 'csp-block', kind: 'out' },
  ],
  geothermal: [
    { stage: 'Prod. Well', medium: 'Hot Geo Brine', state: 'Pressurized Liq · 150–240 °C', color: '#dc2626', partId: 'geo-res', kind: 'in' },
    { stage: 'Binary ORC', medium: 'Organic Vapor', state: 'Closed Rankine → AC', color: '#f97316', partId: 'geo-plant', kind: 'process' },
    { stage: 'Reinjection', medium: 'Cooled Brine', state: 'Liquid · 70–85 °C', color: '#0284c7', partId: 'geo-res', kind: 'out' },
  ],
  tidal: [
    { stage: 'Tidal Stream', medium: 'Dense Seawater', state: 'Liquid · 1025 kg/m³', color: '#0284c7', partId: 'tid-monopile', kind: 'in' },
    { stage: 'Subsea Rotor', medium: 'Hydro Torque → AC', state: 'Low-RPM Shaft Power', color: '#0d9488', partId: 'tid-rotor', kind: 'out' },
  ],
  wave: [
    { stage: 'Ocean Swell', medium: 'Surface Wave Flux', state: 'Airy Heave · Seawater', color: '#0284c7', partId: 'wec-buoy', kind: 'in' },
    { stage: 'Heave Buoy', medium: 'Oscillating Motion', state: 'Vertical Mechanical Stroke', color: '#eab308', partId: 'wec-buoy', kind: 'process' },
    { stage: 'Linear PTO', medium: 'Damped Generator', state: 'Pulsed Electrical AC', color: '#475569', partId: 'wec-pto', kind: 'out' },
  ],
  biomass: [
    { stage: 'Digester', medium: 'Organic Slurry → CH₄', state: 'Anaerobic Liq / Biogas', color: '#713f12', partId: 'bio-tank', kind: 'in' },
    { stage: 'Gas Dome', medium: 'CH₄ / CO₂ Biogas', state: 'Low-P Gas · ~60% CH₄', color: '#eab308', partId: 'bio-tank', kind: 'process' },
    { stage: 'CHP Engine', medium: 'Power + Hot Water', state: 'AC + 85 °C Heat Recovery', color: '#1d4ed8', partId: 'bio-chp', kind: 'out' },
  ],
  'gas-turbine': [
    { stage: 'Compressor', medium: 'Pressurized Air', state: 'Gas · 15–22 bar', color: '#38bdf8', partId: 'gt-comp', kind: 'in' },
    { stage: 'Combustor', medium: 'Natural Gas + Air', state: 'Hot Flue · 1150–1600 °C', color: '#f97316', partId: 'gt-comb', kind: 'process' },
    { stage: 'HRSG Steam', medium: 'Exhaust → Steam', state: '580 °C Flue → CCGT AC', color: '#1d4ed8', partId: 'gt-hrsg', kind: 'out' },
  ],
  'ic-engine': [
    { stage: 'Cylinder Charge', medium: 'Air + Fuel Vapor', state: 'Compressed Gas · 9–20:1', color: '#38bdf8', partId: 'ic-cyl', kind: 'in' },
    { stage: 'Ignition Stroke', medium: 'Combustion Gas', state: 'High-P Hot Expanding Gas', color: '#f59e0b', partId: 'ic-cyl', kind: 'process' },
    { stage: 'Crankshaft', medium: 'Torque & Exhaust', state: 'Mechanical Shaft + Flue', color: '#64748b', partId: 'ic-crank', kind: 'out' },
  ],
  'chp-orc': [
    { stage: 'Evaporator', medium: 'Waste Heat → Fluid', state: 'Organic Vapor · 120–240 °C', color: '#ea580c', partId: 'orc-evap', kind: 'in' },
    { stage: 'Expander', medium: 'Dry Organic Vapor', state: 'Vapor → Shaft AC', color: '#1d4ed8', partId: 'orc-evap', kind: 'process' },
    { stage: 'Condenser', medium: 'Liquid Return + DH', state: 'District Water · 75 °C', color: '#0d9488', partId: 'orc-cond', kind: 'out' },
  ],
  nuclear: [
    { stage: 'Reactor Core', medium: 'UO₂ Fission Heat', state: 'Subcooled H₂O · 155 bar', color: '#0284c7', partId: 'nuc-core', kind: 'in' },
    { stage: 'Steam Gen.', medium: 'Primary → Clean Steam', state: 'Saturated Vapor · 65 bar', color: '#ef4444', partId: 'nuc-sg', kind: 'process' },
    { stage: 'Turbine & CT', medium: 'AC + Cooling Plume', state: 'Grid AC + H₂O Cond.', color: '#1d4ed8', partId: 'nuc-turb', kind: 'out' },
  ],
  fusion: [
    { stage: 'Magnet Cage', medium: 'Cryo TF Coils', state: 'Superconducting · 4–20 K', color: '#64748b', partId: 'fus-coils', kind: 'in' },
    { stage: 'Plasma Torus', medium: 'D + T → He + n', state: 'Ionized Plasma · 150M K', color: '#e879f9', partId: 'fus-plasma', kind: 'process' },
    { stage: 'Neutron Wall', medium: '14.1 MeV Neutrons', state: 'Fast Flux → Thermal Heat', color: '#f97316', partId: 'fus-plasma', kind: 'out' },
  ],
  'pumped-hydro': [
    { stage: 'Upper Basin', medium: 'Stored Water', state: 'Liquid · Head Potential', color: '#0284c7', partId: 'ph-upper', kind: 'in' },
    { stage: 'Pump-Turbine', medium: 'Bidirectional H₂O', state: 'Pump ↑ / Generate ↓', color: '#1d4ed8', partId: 'ph-unit', kind: 'process' },
    { stage: 'Lower Basin', medium: 'Tailrace Water', state: 'Liquid · Atmospheric', color: '#38bdf8', partId: 'ph-unit', kind: 'out' },
  ],
  flywheel: [
    { stage: 'Mag Bearings', medium: 'EM Suspension', state: 'Hard Vacuum < 10⁻³ mbar', color: '#0ea5e9', partId: 'fw-housing', kind: 'in' },
    { stage: 'Carbon Rotor', medium: 'Kinetic Energy', state: 'High-Speed Rotation ½Jω²', color: '#1d4ed8', partId: 'fw-rotor', kind: 'process' },
  ],
  supercapacitor: [
    { stage: 'Copper Bus', medium: 'Surge Current', state: 'Fast DC Pulse', color: '#c2692a', partId: 'sc-cells', kind: 'in' },
    { stage: 'EDLC Cells', medium: 'Double-Layer Charge', state: 'Electrostatic Ion Film', color: '#0ea5e9', partId: 'sc-cells', kind: 'process' },
  ],
  'thermal-storage': [
    { stage: 'Hot Tank', medium: 'Molten Nitrate Salt', state: 'Liquid · 565 °C', color: '#f97316', partId: 'ts-hot', kind: 'in' },
    { stage: 'Steam HX', medium: 'Salt → Steam Transfer', state: 'Sensible Heat ΔT', color: '#fbbf24', partId: 'ts-hot', kind: 'process' },
    { stage: 'Cold Tank', medium: 'Cooled Salt Return', state: 'Liquid · 290 °C', color: '#0284c7', partId: 'ts-cold', kind: 'out' },
  ],
  'flow-battery': [
    { stage: 'Anolyte Tank', medium: 'V²⁺/V³⁺ Electrolyte', state: 'Aqueous Acidic Liquid', color: '#7c3aed', partId: 'fb-tanks', kind: 'in' },
    { stage: 'Catholyte Tank', medium: 'VO²⁺/VO₂⁺ Electrolyte', state: 'Aqueous Acidic Liquid', color: '#0ea5e9', partId: 'fb-tanks', kind: 'in' },
    { stage: 'PEM Stack', medium: 'H⁺ Ion Exchange', state: 'Reversible Charge/Disch.', color: '#1d4ed8', partId: 'fb-stack', kind: 'process' },
  ],
  synfuels: [
    { stage: 'Electrolyser/ASU', medium: 'H₂O + Air → H₂ + N₂', state: 'Compressed Gases', color: '#0d9488', partId: 'sx-el', kind: 'in' },
    { stage: 'Haber-Bosch', medium: '3H₂ + N₂ → 2NH₃', state: 'Catalytic · 150 bar, 450 °C', color: '#1d4ed8', partId: 'sx-hb', kind: 'process' },
    { stage: 'Cryo Sphere', medium: 'Liquid NH₃ Fuel', state: 'Liquid Ammonia · −33 °C', color: '#14b8a6', partId: 'sx-hb', kind: 'out' },
  ],
  'transmission-grid': [
    { stage: 'Bus 1 Plant', medium: 'Sync Inertia Power', state: 'AC 50 Hz · Rotating Mass', color: '#1d4ed8', partId: 'tg-b1', kind: 'in' },
    { stage: '230 kV Line', medium: 'High-V AC Current', state: 'Bulk Power · I²R Loss', color: '#f59e0b', partId: 'tg-line', kind: 'process' },
    { stage: 'Bus 3 City', medium: 'Delivered AC Load', state: 'Step-Down Substation', color: '#475569', partId: 'tg-line', kind: 'out' },
  ],
  'building-ev': [
    { stage: 'Thermal Core', medium: 'Indoor Air Heat', state: '1R1C Envelope · 21 °C', color: '#f97316', partId: 'be-house', kind: 'in' },
    { stage: 'EV Wallbox', medium: 'Level-2 AC → DC', state: 'Battery Charge · ≤22 kW', color: '#2dd4bf', partId: 'be-ev', kind: 'out' },
  ],
  'district-heating': [
    { stage: 'Heat Plant', medium: 'Heated Loop Water', state: 'Liquid · 65–100 °C Supply', color: '#dc2626', partId: 'dh-plant', kind: 'in' },
    { stage: 'Supply Pipe', medium: 'Insulated Hot Water', state: 'Pressurized Liq · Buried', color: '#f97316', partId: 'dh-pipes', kind: 'process' },
    { stage: 'Return Pipe', medium: 'Cooled Return Water', state: 'Liquid · 40–60 °C', color: '#0284c7', partId: 'dh-pipes', kind: 'out' },
  ],
  'energy-planning': [
    { stage: 'Clean Base', medium: 'Wind + Solar + Nuclear', state: 'Low-SRMC Dispatch', color: '#0d9488', partId: 'ep-vre', kind: 'in' },
    { stage: 'Gas Peakers', medium: 'Natural Gas CCGT', state: 'Residual · 380 g CO₂/kWh', color: '#f59e0b', partId: 'ep-gas', kind: 'out' },
  ],
};

export function getPartFlowStages(systemId: SystemId, partId: string): FlowStage[] {
  const all = SYSTEM_FLOW_STAGES[systemId] ?? [];
  const exact = all.filter((s) => s.partId === partId);
  return exact.length > 0 ? exact : all;
}
