import { batteryModule } from './battery';
import { electrolyserModule } from './electrolyser';
import { fuelCellModule } from './fuelCell';
import { heatPumpModule } from './heatPump';
import { hydroModule } from './hydro';
import { microgridModule } from './microgrid';
import { NETWORKS_MORE_MODULES } from './networksMore';
import { RENEWABLES_MORE_MODULES } from './renewablesMore';
import { solarPvModule } from './solarPv';
import { steamPlantModule } from './steamPlant';
import { STORAGE_MORE_MODULES } from './storageMore';
import { THERMAL_NUCLEAR_MODULES } from './thermalNuclear';
import { CatalogEntry, SystemId, SystemModule } from './types';
import { windModule } from './wind';

export const SYSTEM_LIST: SystemModule[] = [
  // Renewable generation (9)
  windModule,
  solarPvModule,
  hydroModule,
  ...RENEWABLES_MORE_MODULES,
  // Thermal and nuclear (6)
  steamPlantModule,
  ...THERMAL_NUCLEAR_MODULES,
  // Storage and fuels (9)
  batteryModule,
  electrolyserModule,
  fuelCellModule,
  ...STORAGE_MORE_MODULES,
  // Networks, conversion and demand (6)
  microgridModule,
  heatPumpModule,
  ...NETWORKS_MORE_MODULES,
];

export const SYSTEM_MODULES: Record<SystemId, SystemModule> = Object.fromEntries(
  SYSTEM_LIST.map((mod) => [mod.id, mod]),
) as Record<SystemId, SystemModule>;

/**
 * Full PRD System Catalogue (Phases 1–5).
 * Every single entry is now live and interactive in 3D.
 */
export const FULL_CATALOGUE: CatalogEntry[] = [
  // Renewable generation
  { name: 'Onshore and offshore wind', family: 'Renewable generation', coreModel: 'Cp curve, blade element momentum', referenceTools: 'OpenFAST, IEA reference turbines', phase: 1, systemId: 'wind' },
  { name: 'Solar PV', family: 'Renewable generation', coreModel: 'Single-diode, NOCT cell temperature', referenceTools: 'pvlib, PySAM', phase: 1, systemId: 'solar-pv' },
  { name: 'Reservoir, run-of-river hydro', family: 'Renewable generation', coreModel: 'P = ρgQHη, penstock losses, water hammer', referenceTools: 'Textbook hydraulics', phase: 2, systemId: 'hydro' },
  { name: 'Wind farm wakes', family: 'Renewable generation', coreModel: 'Jensen or Gaussian wake', referenceTools: 'FLORIS', phase: 3, systemId: 'wind-farm' },
  { name: 'Solar thermal & CSP', family: 'Renewable generation', coreModel: 'Optics plus receiver heat balance', referenceTools: 'SAM, ThermoSysPro', phase: 3, systemId: 'csp' },
  { name: 'Geothermal', family: 'Renewable generation', coreModel: 'Reservoir, wellbore & surface plant', referenceTools: 'GEOPHIRES', phase: 3, systemId: 'geothermal' },
  { name: 'Tidal stream & ocean current', family: 'Renewable generation', coreModel: 'Rotor power coefficient', referenceTools: 'MHKiT, OpenFAST-type', phase: 4, systemId: 'tidal' },
  { name: 'Wave energy', family: 'Renewable generation', coreModel: 'Floating-body equation of motion', referenceTools: 'WEC-Sim', phase: 4, systemId: 'wave' },
  { name: 'Biomass and biogas', family: 'Renewable generation', coreModel: 'Combustion balance, digestion kinetics', referenceTools: 'ADM1', phase: 4, systemId: 'biomass' },

  // Thermal and nuclear
  { name: 'Coal, biomass or waste steam plant', family: 'Thermal and nuclear', coreModel: 'Rankine cycle', referenceTools: 'CoolProp, TESPy, ThermoPower', phase: 2, systemId: 'steam-plant' },
  { name: 'Gas turbine & combined cycle', family: 'Thermal and nuclear', coreModel: 'Brayton cycle with component maps', referenceTools: 'Cantera, ThermoSysPro', phase: 3, systemId: 'gas-turbine' },
  { name: 'Diesel and petrol engines', family: 'Thermal and nuclear', coreModel: 'Otto, Diesel cycles', referenceTools: 'Cantera', phase: 3, systemId: 'ic-engine' },
  { name: 'Combined heat & power / ORC', family: 'Thermal and nuclear', coreModel: 'Energy and exergy balance', referenceTools: 'TESPy', phase: 3, systemId: 'chp-orc' },
  { name: 'Nuclear fission (PWR, BWR, SMR)', family: 'Thermal and nuclear', coreModel: 'Point kinetics with thermal feedback', referenceTools: 'OpenMC (offline constants)', phase: 4, systemId: 'nuclear' },
  { name: 'Fusion (concept)', family: 'Thermal and nuclear', coreModel: '0D power balance, Lawson criterion', referenceTools: 'cfspopcon, FreeGS', phase: 5, systemId: 'fusion' },

  // Storage and fuels
  { name: 'Lithium-ion batteries', family: 'Storage and fuels', coreModel: '2-RC equivalent circuit, thermal balance', referenceTools: 'PyBaMM, Doyle-Fuller-Newman', phase: 1, systemId: 'battery' },
  { name: 'Pumped hydro storage', family: 'Storage and fuels', coreModel: 'Reversible pump-turbine', referenceTools: 'Textbook hydraulics', phase: 2, systemId: 'pumped-hydro' },
  { name: 'Flywheel', family: 'Storage and fuels', coreModel: 'E = ½Jω², friction losses', referenceTools: 'Mechanics', phase: 2, systemId: 'flywheel' },
  { name: 'Supercapacitor', family: 'Storage and fuels', coreModel: 'RC network', referenceTools: 'Literature', phase: 3, systemId: 'supercapacitor' },
  { name: 'Molten salt & PCM heat store', family: 'Storage and fuels', coreModel: 'Stratified tank, enthalpy method', referenceTools: 'Modelica libraries', phase: 3, systemId: 'thermal-storage' },
  { name: 'Electrolysers', family: 'Storage and fuels', coreModel: 'Polarisation curve, Faraday’s law', referenceTools: 'NLR electrolysis datasets', phase: 3, systemId: 'electrolyser' },
  { name: 'Fuel cells', family: 'Storage and fuels', coreModel: 'Polarisation and heat balance', referenceTools: 'Larminie & Dicks, Cantera', phase: 3, systemId: 'fuel-cell' },
  { name: 'Flow batteries', family: 'Storage and fuels', coreModel: 'Nernst equation, pumping losses', referenceTools: 'Literature', phase: 4, systemId: 'flow-battery' },
  { name: 'Hydrogen, ammonia & synfuels', family: 'Storage and fuels', coreModel: 'Mass and energy balance', referenceTools: 'H2Integrate, ThermoSysPro', phase: 4, systemId: 'synfuels' },

  // Networks, conversion and demand
  { name: 'Microgrid', family: 'Networks, conversion and demand', coreModel: 'Dispatch, bus balance & frequency droop', referenceTools: 'pandapower, PyPSA', phase: 2, systemId: 'microgrid' },
  { name: 'Heat pumps & refrigeration', family: 'Networks, conversion and demand', coreModel: 'Vapour compression cycle, Carnot limit', referenceTools: 'CoolProp, TESPy', phase: 2, systemId: 'heat-pump' },
  { name: 'Transmission grid & frequency', family: 'Networks, conversion and demand', coreModel: 'Power flow, swing equation', referenceTools: 'pandapower, MATPOWER, IEEE', phase: 3, systemId: 'transmission-grid' },
  { name: 'Building & EV loads', family: 'Networks, conversion and demand', coreModel: 'Thermal RC model, charging profile', referenceTools: 'Modelica libraries', phase: 3, systemId: 'building-ev' },
  { name: 'District heating & cooling', family: 'Networks, conversion and demand', coreModel: 'Pipe flow and heat loss', referenceTools: 'ThermoSysPro', phase: 4, systemId: 'district-heating' },
  { name: 'National energy planning', family: 'Networks, conversion and demand', coreModel: 'Cost optimisation', referenceTools: 'PyPSA, OSeMOSYS', phase: 5, systemId: 'energy-planning' },
];
