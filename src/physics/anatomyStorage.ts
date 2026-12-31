import { ComponentAnatomy } from './anatomyTypes';

/**
 * Detailed cutaway anatomy for ALL 21 components across the 9 Storage & Fuels systems.
 */
export const STORAGE_ANATOMY: Record<string, ComponentAnatomy> = {
  // === BATTERY (3 parts) ===
  'battery:cell-modules': {
    category: 'Electrochemical Cell Stack',
    operatingEnvelope: '3.0–4.2 V/cell (NMC) · 15–35 °C · C-rate 0.25–2C',
    materials: 'NMC811 cathode foil (Al), graphite/Si anode foil (Cu), LiPF₆ organic electrolyte, PE/ceramic separator',
    subAssemblies: [
      { name: 'NMC / LFP Cathode Coating', material: 'Nickel-Manganese-Cobalt oxide', function: 'Releases Li⁺ ions during charge and re-absorbs them on discharge', stateHere: 'Active intercalation host' },
      { name: 'Graphite Anode Foil', material: 'Copper foil + carbon slurry', function: 'Stores intercalated Li⁺ chemically as LiC₆ while holding electrons', stateHere: 'Low-potential anode (~0.1 V)' },
      { name: 'Porous Polymer Separator', material: 'Ceramic-coated PE/PP film', function: 'Blocks direct electronic short while allowing liquid Li⁺ ion passage', stateHere: 'Ion-permeable insulator' },
      { name: 'Prismatic Cell Busbars', material: 'Laser-welded Al/Cu tabs', function: 'Links cells in series/parallel building pack voltage (400–1500 V)', stateHere: 'DC high-current collector' },
    ],
    specs: [
      { label: 'Round-Trip η (DC)', value: '90 – 95%' },
      { label: 'Pack Energy Density', value: '150 – 260 Wh/kg' },
      { label: 'Cycle Life (80% SOH)', value: '3,000 – 8,000 cycles' },
      { label: 'Self-Discharge', value: '< 1.5% / month' },
    ],
    failureModes: [
      { mode: 'SEI growth & Li plating', symptom: 'Rising internal R₀ cuts usable capacity & power' },
      { mode: 'Thermal runaway onset', symptom: 'Separator melts >130 °C triggering exothermic venting' },
    ],
  },
  'battery:cooling-plate': {
    category: 'Thermal Management Loop',
    operatingEnvelope: 'Coolant 20–35 °C · Max cell ΔT ≤ 5 °C · Glycol 50/50',
    materials: 'Brazed 3003 aluminum serpentine micro-channels, thermal interface gap pad, EPDM manifolds',
    subAssemblies: [
      { name: 'Serpentine Aluminum Cold Plate', material: 'Brazed 3003 Al plate', function: 'Absorbs I²R and entropic reaction heat evenly across module bases', stateHere: 'Liquid conductive sink' },
      { name: 'Dielectric Thermal Gap Pad', material: 'Silicone ceramic-filled pad', function: 'Bridges tiny air gaps between cell cans and plate while isolating HV', stateHere: 'Heat path + HV insulator' },
      { name: 'Water-Glycol Quick Manifolds', material: 'EPDM hose + SS clamps', function: 'Balances uniform flow rate across parallel rack plates', stateHere: '50/50 water-glycol flow' },
      { name: 'Chiller / Heater Valve Block', material: '3-way proportional valve', function: 'Cools during fast charge; warms cells in freezing winter weather', stateHere: 'Active thermal control' },
    ],
    specs: [
      { label: 'Cell-to-Cell ΔT', value: '≤ 3 – 5 °C' },
      { label: 'Coolant Flow Rate', value: '8 – 20 L/min per rack' },
      { label: 'Thermal Conductivity', value: '2.5 – 4.0 W/m·K (pad)' },
      { label: 'Pump Parasitic Load', value: '1 – 2% of throughput' },
    ],
    failureModes: [
      { mode: 'Air pocket / pump drop', symptom: 'Hot module jumps >45 °C forcing power derate' },
      { mode: 'Glycol weeping leak', symptom: 'Pressure drop triggers pack isolation relay' },
    ],
  },
  'battery:bms': {
    category: 'Battery Management & Power Control',
    operatingEnvelope: 'SOC accuracy ±2% · Voltage sense ±2 mV · HV 400–1500 V',
    materials: 'Multilayer FR-4 PCB, HV DC contactors, Hall-effect shunt, isolated CAN/Modbus comms',
    subAssemblies: [
      { name: 'Cell Monitoring ICs (CMU)', material: 'Isolated daisy-chain ASICS', function: 'Measures every series cell group voltage & NTC temp continuously', stateHere: 'mV telemetry sensing' },
      { name: 'Passive/Active Balancing Array', material: 'Switched bleed resistors', function: 'Equalizes slight SOC drift among cells to unlock full pack energy', stateHere: 'Top-end voltage trim' },
      { name: 'HV Precharge & Main Contactors', material: 'Hermetic ceramic relays', function: 'Connects pack safely to inverter DC link without inrush spark', stateHere: 'Bi-directional HV switch' },
      { name: 'EKF SOC/SOH Estimator', material: 'Dual-core safety MCU', function: 'Runs 2-RC equivalent-circuit model estimating real power limits', stateHere: 'Real-time safety envelope' },
    ],
    specs: [
      { label: 'Voltage Accuracy', value: '±1 – 2 mV' },
      { label: 'Fault Trip Time', value: '< 10 – 50 ms' },
      { label: 'Functional Safety', value: 'ISO 26262 / UL 1973' },
      { label: 'Precharge Window', value: '200 – 500 ms' },
    ],
    failureModes: [
      { mode: 'Cell voltage drift / weak cell', symptom: 'Pack cuts out early hitting single low-V cutoff' },
      { mode: 'Welded contactor fault', symptom: 'Loss of safe DC isolation on shutdown' },
    ],
  },

  // === ELECTROLYSER (4 parts) ===
  'electrolyser:pem-stack': {
    category: 'PEM Electrolysis Cell Stack',
    operatingEnvelope: '60–80 °C · 30 bar cathode H₂ · 1.5–2.2 A/cm²',
    materials: 'Nafion PFSA membrane, IrO₂ anode / Pt-C cathode catalyst, Ti sintered PTL, coated Ti bipolar plates',
    subAssemblies: [
      { name: 'IrO₂ Anode & Pt Cathode MEA', material: 'PGM catalysts on Nafion', function: 'Splits H₂O → O₂ + 4H⁺ + 4e⁻ (anode) and recombines H₂ (cathode)', stateHere: 'Active electrochemical split' },
      { name: 'Titanium Porous Transport Layer', material: 'Sintered Ti felt', function: 'Feeds liquid water inward and escapes gas bubbles smoothly outward', stateHere: 'Two-phase gas/liquid zone' },
      { name: 'Flow-Field Bipolar Plates', material: 'Pt/Au-coated Ti plates', function: 'Carries high DC current through series cells while channeling fluids', stateHere: 'High-I, acid-oxidizing' },
      { name: 'Spring-Loaded End Compression', material: 'Stainless tie-rods + plates', function: 'Holds tight gasket seal under 30 bar differential hydrogen pressure', stateHere: 'Mechanical seal preload' },
    ],
    specs: [
      { label: 'Specific Energy', value: '50 – 55 kWh / kg H₂' },
      { label: 'Stack LHV Efficiency', value: '62 – 70% (cell ~1.75–1.9 V)' },
      { label: 'Dynamic Ramp', value: '10 → 100% in < 1 s' },
      { label: 'Stack Lifetime', value: '60,000 – 80,000 hrs' },
    ],
    failureModes: [
      { mode: 'Membrane thinning / pinholes', symptom: 'H₂-in-O₂ crossover sensor spikes >2% LEL' },
      { mode: 'IrO₂ catalyst passivation', symptom: 'Gradual cell voltage rise (+4–10 µV/hr)' },
    ],
  },
  'electrolyser:rectifier': {
    category: 'AC-to-DC High-Current Rectifier',
    operatingEnvelope: 'Low V (100–600 V DC) · Very High I (kA) · η 96–98%',
    materials: 'Oil/dry transformer, thyristor/IGBT bridge modules, water-cooled Cu busbars',
    subAssemblies: [
      { name: 'MV Step-Down Transformer', material: 'Cu windings + core steel', function: 'Drops utility AC (11–33 kV) safely down to stack operating voltage', stateHere: 'AC voltage step-down' },
      { name: 'IGBT / 12-Pulse Thyristor Bridge', material: 'Water-cooled Si semiconductors', function: 'Rectifies AC into smooth low-ripple DC matching electrolyser curve', stateHere: 'High-current DC synthesis' },
      { name: 'DC Ripple Choke Inductors', material: 'Copper-wound iron chokes', function: 'Strips current ripple (<5%) which protects catalyst lifetime', stateHere: 'Smooth steady amperage' },
      { name: 'Heavy Laminated Busbars', material: 'Silver-plated Cu bars', function: 'Transfers kilo-amperes into stack end-plates with tiny I²R drop', stateHere: 'Low-V, multi-kA bus' },
    ],
    specs: [
      { label: 'Rectifier η', value: '95.5 – 98.0%' },
      { label: 'Current Ripple', value: '< 5% RMS' },
      { label: 'Power Factor', value: '> 0.95 (IGBT AFE)' },
      { label: 'Min Load Turn-Down', value: '5 – 10% rated' },
    ],
    failureModes: [
      { mode: 'Excessive DC ripple', symptom: 'Accelerates catalyst dissolution & stack heating' },
      { mode: 'Busbar joint oxidation', symptom: 'Localized voltage drop & overheating' },
    ],
  },
  'electrolyser:water-prep': {
    category: 'Ultra-Pure Water Conditioning',
    operatingEnvelope: 'Conductivity < 0.1 µS/cm · Temp 55–65 °C · Closed recycle',
    materials: 'RO polyamide membranes, mixed-bed ion-exchange resin, 316L plate cooler & polish tank',
    subAssemblies: [
      { name: 'Reverse Osmosis (RO) Skids', material: 'Spiral polyamide membrane', function: 'Removes 99% of raw feed salts, silica, and hardness ions', stateHere: 'Raw → permeate water' },
      { name: 'Mixed-Bed Deionization Polisher', material: 'Cation/anion resin beads', function: 'Strips trace metals (Fe, Ca, Na) preventing stack membrane poisoning', stateHere: 'Ultra-pure ASTM Type I' },
      { name: 'Feedwater Circulation Pump', material: 'Non-leaching 316L SS', function: 'Supplies excess water flow to carry away reaction heat from anode', stateHere: 'Liquid thermal carrier' },
      { name: 'Process Cooling Heat Exchanger', material: '316L brazed plates', function: 'Maintains stable 60 °C stack inlet temperature against waste heat', stateHere: 'Closed thermal trim' },
    ],
    specs: [
      { label: 'Target Conductivity', value: '< 0.1 µS/cm (>10 MΩ·cm)' },
      { label: 'Water Consumed', value: '~9 L pure (10–12 L raw)/kg H₂' },
      { label: 'Inlet Temperature', value: '55 – 65 °C' },
      { label: 'Silica Limit', value: '< 20 ppb' },
    ],
    failureModes: [
      { mode: 'Resin bed exhaustion', symptom: 'Conductivity climbs >0.5 µS/cm poisoning Nafion' },
      { mode: 'Particulate filter clog', symptom: 'Low water flow triggers stack dry-out trip' },
    ],
  },
  'electrolyser:gas-sep': {
    category: 'Gas-Liquid Separation & Drying',
    operatingEnvelope: 'H₂ 30 bar · Purity 99.999% · Dew point < −65 °C',
    materials: '316L stainless pressure drums, Pd catalytic de-oxo bed, dual TSA molecular-sieve dryers',
    subAssemblies: [
      { name: 'H₂ & O₂ Knockout Drums', material: 'ASME 316L pressure vessels', function: 'Gravity + mesh demisters drop liquid water back to feed tank', stateHere: 'Two-phase → wet gas' },
      { name: 'De-Oxo Catalytic Recombiner', material: 'Pt/Pd alumina pellets', function: 'Recombines trace O₂ impurity safely back into harmless H₂O vapor', stateHere: 'Oxygen trace removal' },
      { name: 'Dual TSA Zeolite Dryer Towers', material: 'Molecular sieve beds', function: 'Alternates adsorption & hot-regeneration drying H₂ to −70 °C dew pt', stateHere: 'Dry fuel-cell-grade H₂' },
      { name: 'Back-Pressure Control Valves', material: 'Automated precision trim', function: 'Holds anode/cathode differential pressure stable during dynamic ramps', stateHere: '30 bar regulated export' },
    ],
    specs: [
      { label: 'H₂ Output Purity', value: '99.999% (ISO 14687)' },
      { label: 'Exit Dew Point', value: '≤ −65 °C (dry)' },
      { label: 'O₂ Impurity', value: '< 5 ppm' },
      { label: 'Loss in Regen Purge', value: '1 – 3% of H₂' },
    ],
    failureModes: [
      { mode: 'Dryer saturation breakthrough', symptom: 'Moisture dew-point rises above fuel-cell spec' },
      { mode: 'Level sensor stuck open', symptom: 'Water carryover floods downstream pipeline' },
    ],
  },

  // === FUEL CELL (3 parts) ===
  'fuel-cell:fc-stack': {
    category: 'PEM Fuel Cell Stack',
    operatingEnvelope: '60–80 °C · 0.6–0.85 V/cell · Stack η_el 48–60%',
    materials: 'PFSA proton membrane, Pt/C catalyst layers, carbon-paper GDL, graphite/metal bipolar plates',
    subAssemblies: [
      { name: 'Anode/Cathode Catalyst Layers', material: 'Platinum nanoparticles / C', function: 'Oxidizes H₂ to H⁺/e⁻ and reduces O₂ + H⁺ → pure liquid/vapor H₂O', stateHere: 'Exothermic redox surface' },
      { name: 'Proton Exchange Membrane (PEM)', material: '10–25 µm Nafion film', function: 'Conducts wet H⁺ protons across while blocking H₂ gas & e⁻ electrons', stateHere: 'Hydrated ion bridge' },
      { name: 'Gas Diffusion Layers (GDL)', material: 'PTFE-treated carbon paper', function: 'Spreads gases uniformly and drains reaction water out to channels', stateHere: 'Gas / droplet equilibrium' },
      { name: 'Bipolar Flow-Field Plates', material: 'Molded graphite / coated SS', function: 'Separates cells, feeds H₂/air/coolant, and collects output DC current', stateHere: 'Multi-channel core' },
    ],
    specs: [
      { label: 'Open-Circuit Voltage', value: '~1.0 V/cell (1.23 V rev)' },
      { label: 'Power Density', value: '1.0 – 3.5 W/cm²' },
      { label: 'Net System η (LHV)', value: '45 – 58%' },
      { label: 'Heat-to-Power Ratio', value: '~0.75 – 1.0' },
    ],
    failureModes: [
      { mode: 'Cathode water flooding', symptom: 'Voltage plunges sharply at high current density' },
      { mode: 'Membrane dry-out', symptom: 'High ohmic resistance spikes cell heat loss' },
    ],
  },
  'fuel-cell:h2-tanks': {
    category: 'High-Pressure Hydrogen Storage',
    operatingEnvelope: '350 or 700 bar · Ambient −40 to +85 °C',
    materials: 'Type-IV HDPE plastic liner, filament-wound carbon-fiber/epoxy shell, brass/SS TPRD valve',
    subAssemblies: [
      { name: 'Gas-Impermeable Polymer Liner', material: 'Blow-molded HDPE / PA6', function: 'Stops tiny H₂ molecules permeating through structural shell', stateHere: '350–700 bar pure H₂' },
      { name: 'Carbon-Fiber Overwrap Shell', material: 'Helical CFRP / epoxy', function: 'Takes extreme hoop & axial pressure stress at minimal weight', stateHere: 'High-strength tensile wrap' },
      { name: 'Solenoid Shutoff & Regulator', material: '316L stainless manifold', function: 'Isolates tank on key-off and drops pressure cleanly to ~2 bar stack feed', stateHere: '350 → 2 bar expansion' },
      { name: 'Thermal Pressure Relief (TPRD)', material: 'Glass-bulb fusible plug', function: 'Vents gas safely upward in a vehicle fire preventing burst', stateHere: 'Passive safety vent' },
    ],
    specs: [
      { label: 'Gravimetric Capacity', value: '5.0 – 5.7 wt% H₂ (tank)' },
      { label: 'Volumetric @ 350 bar', value: '~23 kg H₂ / m³ (~0.8 kWh/L)' },
      { label: 'Burst Safety Factor', value: '≥ 2.25× nominal pressure' },
      { label: 'Refill Time', value: '3 – 10 minutes' },
    ],
    failureModes: [
      { mode: 'Fast-fill adiabatic heating', symptom: 'Gas temp spikes >85 °C limiting top-off SOC' },
      { mode: 'Impact delamination', symptom: 'Ultrasonic inspection flags shell fiber cracks' },
    ],
  },
  'fuel-cell:radiator': {
    category: 'Low-Grade Thermal Rejection Loop',
    operatingEnvelope: 'Coolant 55 → 65 °C · Low ΔT ~30 °C to ambient',
    materials: 'Brazed aluminum louvered fin core, deionized water-glycol (ultra-low conductivity)',
    subAssemblies: [
      { name: 'High-Density Louvered Fin Core', material: 'Brazed aluminum tubes', function: 'Oversized surface compensates for small ΔT vs combustion radiators', stateHere: 'Low-grade heat rejection' },
      { name: 'Variable-Speed Cooling Fans', material: 'Shrouded axial EC fans', function: 'Ramps airflow smoothly during hot climbs or peak stack draw', stateHere: 'Forced convection air' },
      { name: 'De-Ionizing Coolant Filter', material: 'Mixed-bed bypass cartridge', function: 'Keeps coolant <1 µS/cm preventing stray short currents across plates', stateHere: 'Dielectric liquid guard' },
      { name: 'Air/Water Exhaust Separator', material: 'Baffled demister pot', function: 'Routes harmless water vapor/droplets cleanly out of exhaust line', stateHere: 'Pure H₂O exit' },
    ],
    specs: [
      { label: 'Coolant Temp In/Out', value: '65 °C / 55 °C' },
      { label: 'Heat Load @ 100 kW_el', value: '~80 – 100 kW_th' },
      { label: 'Coolant Conductivity', value: '< 1 – 5 µS/cm' },
      { label: 'Fan Parasitic Share', value: '2 – 6% of stack power' },
    ],
    failureModes: [
      { mode: 'Hot-ambient heat rejection limit', symptom: '40 °C day cuts ΔT in half, forcing stack derate' },
      { mode: 'Coolant conductivity rise', symptom: 'Leakage current trips HV isolation monitor' },
    ],
  },

  // === PUMPED HYDRO (2 parts) ===
  'pumped-hydro:ph-upper': {
    category: 'Elevated Storage Basin',
    operatingEnvelope: 'Head H 100–600 m · Active volume multi-Mm³',
    materials: 'Rockfill/asphalt-core embankment or lined concrete ring dike, vertical intake gate',
    subAssemblies: [
      { name: 'Watertight Reservoir Liner / Dam', material: 'Asphaltic concrete / geomembrane', function: 'Holds elevated water with negligible seepage loss between cycles', stateHere: 'Gravitational head energy' },
      { name: 'Submerged Intake/Outlet Tower', material: 'Reinforced concrete + racks', function: 'Feeds water smoothly in both pump discharge and turbine intake directions', stateHere: 'Bidirectional water port' },
      { name: 'Surge Shaft & Head-Race Tunnel', material: 'Concrete/steel-lined bore', function: 'Absorbs fast reversible pressure transients during mode reversals', stateHere: 'Transient wave buffer' },
      { name: 'Freeboard & Spillway Weir', material: 'Concrete overflow sill', function: 'Guards embankment crest against over-pumping or storm inflow', stateHere: 'Safety overflow limit' },
    ],
    specs: [
      { label: 'Energy @ 300 m Head', value: '0.82 kWh per m³ water' },
      { label: 'Daily Evaporation', value: '< 0.1% (negligible)' },
      { label: 'Asset Lifetime', value: '60 – 100 years' },
      { label: 'Storage Duration', value: '4 – 24+ hours' },
    ],
    failureModes: [
      { mode: 'Rapid drawdown slope slip', symptom: 'Pore pressure lags inside earthen bank wall' },
      { mode: 'Vortex air entrainment', symptom: 'Low upper level sucks air into penstock' },
    ],
  },
  'pumped-hydro:ph-unit': {
    category: 'Reversible Pump-Turbine House',
    operatingEnvelope: 'η_gen ~90% · η_pump ~88% · Mode switch 60–180 s',
    materials: 'Cast 13Cr-4Ni reversible runner, variable-speed DFIG motor-generator, steel spiral casing',
    subAssemblies: [
      { name: 'Reversible Francis Runner', material: '13Cr-4Ni stainless steel', function: 'Spins forward generating AC or backward pumping water uphill', stateHere: 'Bidirectional hydro energy' },
      { name: 'Adjustable Guide Vanes', material: 'Hardened bronze-bushed vanes', function: 'Throttles flow accurately and shuts watertight before reversal', stateHere: 'Variable flow throttle' },
      { name: 'Motor-Generator Rotor & Stator', material: 'Cu stator + VFD/sync rotor', function: 'Operates seamlessly as electric motor (charge) or AC generator (discharge)', stateHere: 'Grid ↔ shaft conversion' },
      { name: 'Lower Tailrace Basin Interface', material: 'Deep submergence draft tube', function: 'Maintains positive suction head preventing cavitation while pumping', stateHere: 'Atmospheric tailrace' },
    ],
    specs: [
      { label: 'Round-Trip η (AC-AC)', value: '72 – 82%' },
      { label: 'Pump-to-Gen Switch', value: '60 – 180 seconds' },
      { label: 'Start from Standstill', value: '60 – 90 s (grid reserve)' },
      { label: 'Submergence Depth', value: '20 – 60 m below tailrace' },
    ],
    failureModes: [
      { mode: 'Pump-mode cavitation', symptom: 'Bubbles collapse violently inside eye of runner' },
      { mode: 'Thrust bearing wipe', symptom: 'Reversal transition loses hydrostatic oil lift' },
    ],
  },

  // === FLYWHEEL (2 parts) ===
  'flywheel:fw-rotor': {
    category: 'High-Speed Composite Rotor',
    operatingEnvelope: '10,000–50,000 RPM · Tip speed 600–900 m/s',
    materials: 'Filament-wound T1000 carbon-fiber rim, aluminum/titanium hub, permanent-magnet ring',
    subAssemblies: [
      { name: 'Carbon-Fiber Rim Cylinder', material: 'Hoop-wound CFRP/epoxy', function: 'Stores ½Jω² kinetic energy safely at huge specific strength', stateHere: 'High-RPM centrifugal hoop' },
      { name: 'Elastic Hub Flex-Spoke', material: 'Ti-6Al-4V / composite disc', function: 'Accommodates radial rim growth (~1 mm) without detaching from shaft', stateHere: 'Dynamic radial interface' },
      { name: 'PM Motor-Generator Sleeve', material: 'Halbach NdFeB array', function: 'Accelerates rim (charge) or brakes rim electrically (discharge)', stateHere: 'Fast EM torque coupling' },
      { name: 'Touchdown Backup Bearings', material: 'Ceramic hybrid ball bearings', function: 'Catches rotor safely only if magnetic levitation loses power', stateHere: 'Standby safety ring' },
    ],
    specs: [
      { label: 'Round-Trip η (fast)', value: '85 – 92%' },
      { label: 'Response Time', value: '< 4 – 20 ms' },
      { label: 'Full Cycle Life', value: '> 100,000 – 1M cycles' },
      { label: 'Specific Energy', value: '30 – 100 Wh/kg (rim)' },
    ],
    failureModes: [
      { mode: 'Composite matrix creep/delam', symptom: 'Subtle unbalance shifts shaft orbit signature' },
      { mode: 'Rotor eddy-current heating', symptom: 'Overheated magnets risk thermal demagnetization' },
    ],
  },
  'flywheel:fw-housing': {
    category: 'Vacuum Containment & Mag Bearings',
    operatingEnvelope: 'Vacuum 10⁻⁴ – 10⁻² mbar · Containment burst rated',
    materials: 'Thick forged steel outer shell, active electromagnetic stator bearings, roughing/turbo pump',
    subAssemblies: [
      { name: 'Active Magnetic Bearings (AMB)', material: 'Laminated coils + sensors', function: 'Levitates spinning rotor frictionlessly with zero physical contact', stateHere: 'Active EM air-gap' },
      { name: 'Vacuum Containment Drum', material: 'Reinforced thick steel', function: 'Removes air drag (windage ∝ ρ) and encloses rotor safely', stateHere: 'Hard vacuum cavity' },
      { name: 'Eddy-Current / Vacuum Pump', material: 'Turbomolecular pump', function: 'Continuously scavenges tiny outgassing molecules from composite resin', stateHere: 'Low-pressure maintenance' },
      { name: 'Radial Position Hall Sensors', material: 'High-speed optical/inductive', function: 'Measures rotor eccentricity thousands of times per second for AMB loop', stateHere: 'µm feedback stabilization' },
    ],
    specs: [
      { label: 'Standby Drag Loss', value: '0.1 – 1% / hr (vacuum)' },
      { label: 'Air Gap Clearance', value: '0.3 – 1.0 mm' },
      { label: 'Burst Containment', value: 'Below-grade vault / steel' },
      { label: 'Vacuum Level', value: '< 10⁻³ mbar target' },
    ],
    failureModes: [
      { mode: 'Vacuum seal leak', symptom: 'Air drag heats rim rapidly draining kinetic energy' },
      { mode: 'AMB controller drop', symptom: 'Rotor lands on backup touchdown bearings' },
    ],
  },

  // === SUPERCAPACITOR (1 part) ===
  'supercapacitor:sc-cells': {
    category: 'EDLC Electrostatic Storage Bank',
    operatingEnvelope: '2.7–3.0 V/cell · −40 to +65 °C · Peak 10 kW/kg',
    materials: 'High-surface activated carbon (2000 m²/g), acetonitrile/TEA-BF₄ electrolyte, Al foil collectors',
    subAssemblies: [
      { name: 'Activated-Carbon Electrodes', material: 'Microporous carbon + PTFE', function: 'Provides immense surface area letting ions adsorb without chemistry', stateHere: 'Electrostatic double layer' },
      { name: 'Ion-Permeable Cellulose Separator', material: 'Thin porous paper/film', function: 'Prevents electrode touch across Angstrom-scale charge separation', stateHere: 'Solvated ion channel' },
      { name: 'Low-ESR Aluminum Current Tabs', material: 'Welded Al foils + busbars', function: 'Handles huge pulse currents (kA) with minimal ohmic heating', stateHere: 'Low-resistance surge path' },
      { name: 'Active Voltage Balancing PCB', material: 'Zener/switch balancer', function: 'Prevents single over-voltage cell degrading electrolyte >3.0 V', stateHere: 'Series voltage clamp' },
    ],
    specs: [
      { label: 'Round-Trip η', value: '95 – 98%' },
      { label: 'Power Density', value: '5 – 15 kW/kg (huge)' },
      { label: 'Energy Density', value: '5 – 10 Wh/kg (low)' },
      { label: 'Cycle Life', value: '500,000 – 1,000,000+' },
    ],
    failureModes: [
      { mode: 'Electrolyte gas swelling', symptom: 'Over-voltage decomposes solvent raising ESR' },
      { mode: 'Thermal drying at >65 °C', symptom: 'Capacitance fades 20% halving module life' },
    ],
  },

  // === THERMAL STORAGE (2 parts) ===
  'thermal-storage:ts-hot': {
    category: 'Hot Molten-Salt Tank & HX',
    operatingEnvelope: '565 °C (solar salt) · 1 atm · Daily loss < 1%',
    materials: '347H stainless steel shell, 400 mm mineral wool insulation, ceramic firebrick floor',
    subAssemblies: [
      { name: 'Hot Nitrate Salt Liquid Inventory', material: '60% NaNO₃ / 40% KNO₃', function: 'Stores sensible thermal energy (m·cp·ΔT) at atmospheric pressure', stateHere: 'Liquid · 565 °C' },
      { name: 'Submerged Cantilever Discharge Pump', material: 'Long-shaft high-temp alloy', function: 'Lifts 565 °C salt cleanly to steam HX with zero shaft seals below liquid', stateHere: 'High-T liquid pumping' },
      { name: 'Multi-Layer Thermal Insulation', material: 'Mineral wool + calcium sil.', function: 'Limits radial/roof heat leak keeping standby loss under 1%/day', stateHere: 'Low-loss thermal barrier' },
      { name: 'Ullage Dry-Air Purge Dome', material: 'Insulated floating dome', function: 'Accommodates salt expansion (+10%) while blocking humid air', stateHere: 'Thermal expansion space' },
    ],
    specs: [
      { label: 'Thermal η (Round-Trip)', value: '97 – 99%' },
      { label: 'Specific Heat (cp)', value: '~1.53 kJ/kg·K' },
      { label: 'Freeze Temperature', value: '220 °C (solar salt)' },
      { label: 'Energy Density', value: '~210 kWh_th / m³ (ΔT=275°C)' },
    ],
    failureModes: [
      { mode: 'Foundation moisture heave', symptom: 'Base ceramic insulation overheats concrete slab' },
      { mode: 'Nozzle thermal fatigue', symptom: 'Hot/cold transients crack fillet welds' },
    ],
  },
  'thermal-storage:ts-cold': {
    category: 'Cold Molten-Salt Return Tank',
    operatingEnvelope: '290 °C (70 °C above freeze point) · 1 atm',
    materials: 'A516 Gr70 carbon steel shell, calcium-silicate insulation, immersion backup heaters',
    subAssemblies: [
      { name: 'Cooled Liquid Salt Pool', material: '60% NaNO₃ / 40% KNO₃', function: 'Buffers heat-depleted salt returned from steam generator until recharge', stateHere: 'Liquid · 290 °C' },
      { name: 'Cold-Salt Charge Pump', material: 'Vertical submerged pump', function: 'Pushes cool salt back up tower receiver or electric resistance heater', stateHere: 'Return pumping head' },
      { name: 'Anti-Freeze Electric Trace Heaters', material: 'Immersion bayonet tubes', function: 'Activates automatically if extended cloudiness drops pool <260 °C', stateHere: 'Freeze protection standby' },
      { name: 'Level & Thermal Stratification Probes', material: 'Multipoint Type-K array', function: 'Tracks exact stored energy inventory (MWh_th) and floor temperatures', stateHere: 'Inventory telemetry' },
    ],
    specs: [
      { label: 'Standby Temp Margin', value: '+70 °C above freeze' },
      { label: 'Steel Cost Advantage', value: 'Carbon steel (vs 347H hot)' },
      { label: 'Tank Loss / 24 hr', value: '< 0.5 – 1.0 °C' },
      { label: 'Pump Flow Control', value: 'VFD 10 – 100% flow' },
    ],
    failureModes: [
      { mode: 'Local freeze blockage', symptom: 'Cold weather chills poorly traced pump suction line' },
      { mode: 'Salt creep contamination', symptom: 'Elevated chloride impurities corrode carbon steel' },
    ],
  },

  // === FLOW BATTERY (2 parts) ===
  'flow-battery:fb-tanks': {
    category: 'External Redox Electrolyte Tanks',
    operatingEnvelope: '15–40 °C · Aqueous H₂SO₄ + V ions · Decoupled MWh',
    materials: 'HDPE / FRP corrosion-proof tanks, magnetically driven PVDF pumps, N₂ headspace blanket',
    subAssemblies: [
      { name: 'Negative Anolyte Reservoir (V²⁺/V³⁺)', material: 'FRP / HDPE lined tank', function: 'Stores liquid chemical charge independently of stack power sizing', stateHere: 'Violet/green acidic liquid' },
      { name: 'Positive Catholyte Reservoir (VO²⁺/VO₂⁺)', material: 'FRP / HDPE lined tank', function: 'Stores oxidized vanadium sulfate balancing opposite redox half-cell', stateHere: 'Blue/yellow acidic liquid' },
      { name: 'Magnetic-Drive Circulation Pumps', material: 'PVDF / SiC ceramic shaft', function: 'Pumps liquid electrolyte continuously across stack carbon felt', stateHere: 'Low-head liquid loop' },
      { name: 'Nitrogen Headspace Blanket', material: 'Sealed vent + N₂ regulator', function: 'Blocks oxygen from oxidizing charged V²⁺ solution prematurely', stateHere: 'Inert anti-oxidation cap' },
    ],
    specs: [
      { label: 'Concentration', value: '1.5 – 2.0 M vanadium' },
      { label: 'Energy Density', value: '20 – 35 Wh/L (non-flamm.)' },
      { label: 'Calendar Life', value: '20+ yrs (>20,000 cycles)' },
      { label: 'Thermal Risk', value: 'Zero fire / non-flammable' },
    ],
    failureModes: [
      { mode: 'Electrolyte imbalance drift', symptom: 'Osmotic water crossover shifts tank volumes' },
      { mode: 'V₂O₅ precipitation >45 °C', symptom: 'Solids clog felt pores reducing stack flow' },
    ],
  },
  'flow-battery:fb-stack': {
    category: 'Vanadium Redox PEM Stack',
    operatingEnvelope: '1.15–1.55 V/cell · 80–200 mA/cm² · η_DC 75–82%',
    materials: 'Carbon graphite felt electrodes, Nafion/hydrocarbon membrane, conductive polymer bipolar plates',
    subAssemblies: [
      { name: 'Porous Carbon-Felt Electrodes', material: 'Thermally activated PAN felt', function: 'Provides high surface area for fast liquid V-ion electron exchange', stateHere: 'Flow-through redox zone' },
      { name: 'Ion-Exchange Separator Membrane', material: 'Sulfonated PFSA film', function: 'Shuttles H⁺ protons cleanly while keeping V²⁺/VO₂⁺ solutions apart', stateHere: 'Charge-balance ion wall' },
      { name: 'Composite Bipolar Plates', material: 'Graphite-polypropylene', function: 'Resists strong sulfuric acid while conducting DC across series cells', stateHere: 'Acid-proof current plate' },
      { name: 'Distribution Manifold Frame', material: 'PVC / PP flow gasket', function: 'Suppresses parasitic shunt currents across parallel cell ports', stateHere: 'Hydraulic manifold seal' },
    ],
    specs: [
      { label: 'Round-Trip η (AC-AC)', value: '68 – 78%' },
      { label: 'Shunt Current Loss', value: '1 – 4%' },
      { label: 'Open-Circuit @ 50% SOC', value: '~1.40 V/cell (Nernst)' },
      { label: 'Rebalance Capability', value: '100% recoverable remix' },
    ],
    failureModes: [
      { mode: 'Vanadium crossover loss', symptom: 'Gradual capacity fade (easily chemically reset)' },
      { mode: 'Pump parasitic rise', symptom: 'High viscosity in cold ambient (<10 °C)' },
    ],
  },

  // === SYNFUELS (2 parts) ===
  'synfuels:sx-el': {
    category: 'Electrolyser & Air Separation Unit',
    operatingEnvelope: 'H₂O + Air → H₂ (30 bar) + N₂ (10–30 bar)',
    materials: 'PEM/alkaline stack skids, cryogenic distillation column, molecular sieve pre-purifiers',
    subAssemblies: [
      { name: 'Green H₂ Electrolyser Bank', material: 'Multi-MW PEM/AEM stacks', function: 'Splits purified water using renewable electricity into green H₂ gas', stateHere: 'Electrochemical H₂ source' },
      { name: 'Air Separation Unit (ASU)', material: 'Cryo Al plate-fin column', function: 'Separates pure nitrogen (N₂) from ambient air (78% N₂) at −196 °C', stateHere: 'High-purity N₂ source' },
      { name: 'H₂ Intermediate Gas Buffer', material: 'High-pressure steel bullets', function: 'Smooths intermittent wind/solar swings feeding steady Haber-Bosch loop', stateHere: 'Flexible feed decoupling' },
      { name: '3:1 Stoichiometric Gas Compressor', material: 'Multi-stage centrifugal', function: 'Raises dry H₂ + N₂ mixture cleanly up to 150–200 bar synthesis pressure', stateHere: 'Compressed 3H₂ + N₂ feed' },
    ],
    specs: [
      { label: 'Feed Ratio Target', value: '3 mol H₂ : 1 mol N₂' },
      { label: 'Electricity / t NH₃', value: '9.5 – 11.5 MWh_el' },
      { label: 'H₂ Share of Energy', value: '~85 – 90% of plant load' },
      { label: 'N₂ Purity Spec', value: '≥ 99.995% (O₂-free)' },
    ],
    failureModes: [
      { mode: 'O₂ poison slip from ASU', symptom: 'Trace oxygen rapidly deactivates iron synthesis catalyst' },
      { mode: 'Buffer depletion ramp-down', symptom: 'Forces synthesis reactor to idle hot on standby' },
    ],
  },
  'synfuels:sx-hb': {
    category: 'Haber-Bosch Reactor & Cryo Storage',
    operatingEnvelope: '150–200 bar · 400–480 °C · Liquid NH₃ −33 °C',
    materials: 'Thick forged Cr-Mo converter shell, promoted Fe catalyst beds, refrigerated spherical tank',
    subAssemblies: [
      { name: 'Multi-Bed Iron Catalyst Converter', material: 'Fe₃O₄ + K₂O/Al₂O₃ promoted', function: 'Drives 3H₂ + N₂ ⇌ 2NH₃ exothermically (~15–25% conversion per pass)', stateHere: '150 bar, 450 °C catalytic' },
      { name: 'Inter-Bed Heat Exchangers', material: 'Alloy tube bundle', function: 'Captures exothermic reaction heat (ΔH = −92 kJ/mol) generating steam', stateHere: 'Thermal quench & recovery' },
      { name: 'Recycle Loop & Ammonia Chiller', material: 'Compressor + NH₃ evaporator', function: 'Condenses product NH₃ out while looping unreacted H₂/N₂ back to bed', stateHere: 'Gas → liquid separation' },
      { name: 'Double-Wall Cryo NH₃ Sphere', material: 'Low-temp steel + perlite', function: 'Stores liquid zero-carbon fuel densely at −33 °C near 1 atm', stateHere: 'Liquid ammonia reserve' },
    ],
    specs: [
      { label: 'Overall Power→NH₃ η', value: '50 – 58% (LHV)' },
      { label: 'Liquid NH₃ Energy Dens.', value: '12.7 MJ/L (3.5 kWh/L)' },
      { label: 'Boiling Point (1 atm)', value: '−33.3 °C' },
      { label: 'Min Loop Load', value: '20 – 40% steady turndown' },
    ],
    failureModes: [
      { mode: 'Catalyst thermal runaway', symptom: 'Hot-spot exceeds 530 °C sintering iron pores' },
      { mode: 'Inert argon accumulation', symptom: 'Loop purge rises lowering net hydrogen yield' },
    ],
  },
};
