import { ComponentAnatomy } from './anatomyTypes';

/**
 * Detailed cutaway anatomy for ALL 17 components across the 6 Networks, Conversion & Demand systems.
 */
export const NETWORKS_ANATOMY: Record<string, ComponentAnatomy> = {
  // === MICROGRID (5 parts) ===
  'microgrid:mg-wind': {
    category: 'Local Wind Turbine DER',
    operatingEnvelope: 'Cut-in 3 m/s · Rated 11–13 m/s · Grid droop synced',
    materials: 'GFRP blades, steel tower, full-scale IGBT inverter tie-in',
    subAssemblies: [
      { name: '3-Blade Variable-Pitch Rotor', material: 'GFRP composite', function: 'Harvests local campus wind gusts with fast pitch-shed protection', stateHere: 'Air → shaft torque' },
      { name: 'Nacelle Generator & Brake', material: 'PM / induction machine', function: 'Converts rotor rotation into variable-frequency electrical output', stateHere: 'Variable AC generation' },
      { name: 'Back-to-Back AC/DC/AC Converter', material: 'IGBT power stage', function: 'Matches microgrid bus frequency (50 Hz) and reactive power VARs', stateHere: 'Synchronized AC export' },
      { name: 'DER Feeder Protection Relay', material: 'Digital IEEE 1547 relay', function: 'Trips or rides through microgrid voltage/frequency dips cleanly', stateHere: 'Bus tie protection' },
    ],
    specs: [
      { label: 'Frequency Support', value: 'Freq-Watt droop' },
      { label: 'Capacity Factor', value: '25 – 42% (onshore)' },
      { label: 'Power Factor Range', value: '0.90 lag – 0.90 lead' },
      { label: 'Island Ride-Through', value: 'LVRT / HVRT enabled' },
    ],
    failureModes: [
      { mode: 'Rapid wind gust swing', symptom: 'Forces BESS to rapidly absorb surplus bus ramp' },
      { mode: 'Anti-islanding nuisance trip', symptom: 'Drops offline unnecessarily during switching' },
    ],
  },
  'microgrid:mg-solar': {
    category: 'Campus PV Canopy Array',
    operatingEnvelope: 'Daytime irradiance 0–1000 W/m² · MPPT DC/AC',
    materials: 'Mono-Si bifacial panels, steel carport canopy, smart string inverters',
    subAssemblies: [
      { name: 'Bifacial PV Roof Modules', material: 'Glass-glass mono-Si', function: 'Captures direct sun plus reflected parking-lot albedo light', stateHere: 'Solar photons → DC' },
      { name: 'DC Combiner & Rapid Shutdown', material: 'NEC 690.12 MLPE switch', function: 'Drops rooftop DC voltage <80 V within 30 s for firefighter safety', stateHere: 'Safe DC aggregation' },
      { name: 'Smart Grid-Tied String Inverter', material: 'SiC MOSFET stage', function: 'Converts daytime DC to 50 Hz AC with dynamic curtailment control', stateHere: 'Curtailed/full AC output' },
      { name: 'Irradiance & Back-Panel Sensor', material: 'Silicon pyranometer', function: 'Forecasts real-time PV headroom for microgrid dispatch EMS', stateHere: 'EMS telemetry input' },
    ],
    specs: [
      { label: 'Bifacial Gain', value: '+5 – 12% extra yield' },
      { label: 'Inverter η', value: '97.5 – 98.5%' },
      { label: 'Curtailment Speed', value: '< 1 s EMS command' },
      { label: 'Peak Time Match', value: 'High daytime load fit' },
    ],
    failureModes: [
      { mode: 'Cloud edge ramp (−70%/min)', symptom: 'Causes steep net load spike stressing droop bus' },
      { mode: 'Soiling on flat canopy', symptom: 'Reduces midday peak 4–10% between washes' },
    ],
  },
  'microgrid:mg-bess': {
    category: 'Grid-Forming Battery Storage',
    operatingEnvelope: 'SOC 10–95% · Fast response < 50 ms · 50 Hz droop',
    materials: 'LFP/NMC battery racks, liquid chiller, bi-directional grid-forming PCS',
    subAssemblies: [
      { name: 'LFP / NMC Rack Enclosures', material: 'Modular steel cabinets', function: 'Stores surplus renewable energy chemically for evening/night supply', stateHere: 'Li⁺ electrochemical buffer' },
      { name: 'Bi-Directional PCS Inverter', material: 'Grid-forming IGBT bridge', function: 'Sets synthetic voltage & frequency reference during islanded mode', stateHere: 'Virtual inertia source' },
      { name: 'Thermal HVAC & Fire Suppression', material: 'Chiller + clean-agent gas', function: 'Holds rack temp 20–28 °C with NFPA 855 gas detection/venting', stateHere: 'Safety & thermal guard' },
      { name: 'Microgrid EMS Droop Controller', material: 'Real-time PLC / DSP', function: 'Shares active/reactive power via P–f and Q–V droop curves', stateHere: '50 Hz balance brain' },
    ],
    specs: [
      { label: 'Response Time', value: '20 – 100 ms' },
      { label: 'Round-Trip η (AC-AC)', value: '85 – 90%' },
      { label: 'Black-Start Capable', value: 'Yes (grid-forming)' },
      { label: 'SOC Operating Window', value: '10 – 95% nominal' },
    ],
    failureModes: [
      { mode: 'SOC depletion in island', symptom: 'EMS must shed non-critical campus loads' },
      { mode: 'PCS thermal derating', symptom: 'Clips peak charge/discharge during hot spells' },
    ],
  },
  'microgrid:mg-load': {
    category: 'Campus Electrical Demand Hub',
    operatingEnvelope: 'Base + peak AC load · Power factor 0.85–0.98',
    materials: 'LV/MV switchgear, building feeders, programmable load-shed contactors',
    subAssemblies: [
      { name: 'Critical Load Feeder Bus', material: 'Cu switchgear busbars', function: 'Prioritizes labs, servers, and medical/safety power during islanding', stateHere: 'Uninterruptible AC feed' },
      { name: 'Flexible / Sheddable HVAC Bus', material: 'Smart motorized breakers', function: 'Defers chillers/EV charging smoothly when BESS SOC dips low', stateHere: 'Demand-response flexible' },
      { name: 'Power Quality & Harmonic Meter', material: 'Class-A revenue meter', function: 'Tracks kW, kVAR, THD, and voltage sag events continuously', stateHere: 'Load telemetry stream' },
      { name: 'Building Step-Down Transformers', material: 'Dry-type cast-resin', function: 'Converts campus MV feeder down to 230/400 V end-use circuits', stateHere: 'Low-V AC distribution' },
    ],
    specs: [
      { label: 'Load Shed Latency', value: '< 100 ms (Tier 2/3)' },
      { label: 'Voltage Band', value: '±5% nominal (EN 50160)' },
      { label: 'Frequency Band', value: '49.8 – 50.2 Hz normal' },
      { label: 'PF Correction Target', value: '≥ 0.95' },
    ],
    failureModes: [
      { mode: 'Large motor inrush start', symptom: 'Momentary voltage sag dips local lighting' },
      { mode: 'Unbalanced single-phase load', symptom: 'Neutral current heats distribution transformer' },
    ],
  },
  'microgrid:mg-substation': {
    category: 'Utility Point of Common Coupling',
    operatingEnvelope: 'Grid-tied ↔ Islanded seamless transfer · 50 Hz sync',
    materials: 'Oil-filled pad transformer, vacuum circuit breaker, synchrocheck relay',
    subAssemblies: [
      { name: 'Step-Up/Down Power Transformer', material: 'Core steel + Cu + mineral oil', function: 'Couples campus MV bus tightly to regional distribution grid', stateHere: 'Bi-directional voltage tie' },
      { name: 'Vacuum PCC Breaker (Static/Mech)', material: 'Sealed vacuum interrupters', function: 'Disconnects campus cleanly during external utility outage (islanding)', stateHere: 'Grid isolation switch' },
      { name: 'Synchrocheck Reclose Relay', material: 'IEEE 1547 controller', function: 'Matches phase, frequency, and voltage before smoothly reconnecting', stateHere: 'Zero-bump re-sync' },
      { name: 'Utility Revenue Bi-Dir. Meter', material: 'Dual-channel CT/PT meter', function: 'Accounts separately for grid import vs surplus renewable export', stateHere: 'Net energy settlement' },
    ],
    specs: [
      { label: 'Transfer Time (Static)', value: '< 16 ms (1 cycle)' },
      { label: 'Transformer η', value: '98.5 – 99.4%' },
      { label: 'Island Sync Window', value: 'Δf ≤ 0.1 Hz, Δφ ≤ 10°' },
      { label: 'Short-Circuit Withstand', value: '25 – 31.5 kA RMS' },
    ],
    failureModes: [
      { mode: 'External grid fault trip', symptom: 'PCC opens abruptly switching microgrid to island' },
      { mode: 'Phase mismatch reclose', symptom: 'Severe torque spike if synchrocheck bypassed' },
    ],
  },

  // === HEAT PUMP (4 parts) ===
  'heat-pump:evaporator': {
    category: 'Outdoor Air-to-Refrigerant Coil',
    operatingEnvelope: 'R32 evap −15 to +10 °C · Low P (4–11 bar)',
    materials: 'Grooved copper tubes, hydrophilic louvered aluminum fins, EC axial fan',
    subAssemblies: [
      { name: 'Internally Grooved Copper Tubes', material: 'Rifled phosphor-Cu', function: 'Maximizes boiling heat transfer as cold liquid R32 turns to vapor', stateHere: 'Two-phase → dry vapor' },
      { name: 'Hydrophilic Louvered Al Fins', material: 'Coated aluminum fins', function: 'Extracts ambient outdoor heat and drains defrost water smoothly', stateHere: 'Air-side heat capture' },
      { name: 'Low-Noise Axial EC Fan', material: 'Composite swept blades', function: 'Draws high airflow across coil with minimal parasitic watts', stateHere: 'Forced ambient convection' },
      { name: 'Defrost Reversing Valve Port', material: '4-way brass slide valve', function: 'Briefly reverses hot gas in freezing weather to melt ice frost off coil', stateHere: 'Winter frost clearing' },
    ],
    specs: [
      { label: 'Refrigerant (R32)', value: 'GWP 675 (low charge)' },
      { label: 'Boiling Point @ 1 atm', value: '−51.7 °C' },
      { label: 'Coil Approach ΔT', value: '5 – 8 °C' },
      { label: 'Defrost Cycle Duty', value: '~5 – 10% below 2 °C' },
    ],
    failureModes: [
      { mode: 'Frost ice bridging', symptom: 'Blocks airflow causing evaporating temp to plunge' },
      { mode: 'Liquid floodback', symptom: 'Incomplete boiling sends droplets to compressor' },
    ],
  },
  'heat-pump:compressor': {
    category: 'Inverter Scroll Compressor',
    operatingEnvelope: 'PR 2.5–6:1 · Exit 65–95 °C, 25–36 bar · 20–120 Hz',
    materials: 'Hardened forged steel scrolls, brushless PM motor, POE synthetic lubricant',
    subAssemblies: [
      { name: 'Fixed & Orbiting Scroll Spirals', material: 'High-strength cast iron', function: 'Traps vapor pockets and shrinks volume continuously without valves', stateHere: 'Low-P → high-P compression' },
      { name: 'Variable-Speed PM Drive Motor', material: 'NdFeB rotor + Cu stator', function: 'Matches compressor RPM to house load, slashing on/off losses', stateHere: 'Inverter frequency drive' },
      { name: 'POE Oil Sump & Separator', material: 'Miscible synthetic ester', function: 'Lubricates spiral flanks and drains back to crankcase preventing dry wear', stateHere: 'Lubricated pressurized shell' },
      { name: 'Discharge Check & Temp Sensor', material: 'Reed valve + thermistor', function: 'Blocks back-spin on shutoff and guards against superheat >115 °C', stateHere: 'Hot discharge gas (~80 °C)' },
    ],
    specs: [
      { label: 'Isentropic η', value: '68 – 78%' },
      { label: 'Speed Modulation', value: '15 – 100% inverter' },
      { label: 'Discharge Limit', value: '≤ 110 – 120 °C' },
      { label: 'Acoustic Level', value: '45 – 60 dBA (boxed)' },
    ],
    failureModes: [
      { mode: 'Oil slugging / washout', symptom: 'Cold start dilutes oil increasing bearing wear' },
      { mode: 'High-pressure trip', symptom: 'Air-locked water loop spikes discharge >40 bar' },
    ],
  },
  'heat-pump:condenser': {
    category: 'Condensing Plate Heat Exchanger',
    operatingEnvelope: 'Water supply 35–55 °C · High P (22–34 bar) · COP 3–5.5',
    materials: 'Copper-brazed 316L corrugated stainless plates, thick closed-cell insulation',
    subAssemblies: [
      { name: 'Corrugated 316L Plate Pack', material: 'Brazed stainless plates', function: 'Transfers hot R32 latent condensation heat into home heating water', stateHere: 'Vapor → subcooled liquid' },
      { name: 'Subcooling Bottom Zone', material: 'Counter-flow water entry', function: 'Cools liquid R32 slightly below saturation boosting cycle COP +5%', stateHere: 'Extra efficiency recovery' },
      { name: 'Hydronic Variable Pump Tie', material: 'ECM wet-rotor circulator', function: 'Maintains optimal ΔT (~5 °C) across radiators or underfloor loops', stateHere: 'Hot water export (35–55 °C)' },
      { name: 'High-Pressure Relief Switch', material: 'Calibrated cut-out switch', function: 'Shuts compressor safely if water flow halts unexpectedly', stateHere: 'Overpressure safeguard' },
    ],
    specs: [
      { label: 'Heating COP @ A7/W35', value: '4.2 – 5.4' },
      { label: 'Heating COP @ A-7/W55', value: '2.1 – 2.8' },
      { label: 'Approach ΔT', value: '2 – 4 °C (brazed plate)' },
      { label: 'Burst Rating', value: '≥ 45 bar (R32 rated)' },
    ],
    failureModes: [
      { mode: 'Plate scale / sludge', symptom: 'Wider ΔT raises head pressure reducing COP' },
      { mode: 'Freeze burst (water side)', symptom: 'Power loss in subzero weather risks split plate' },
    ],
  },
  'heat-pump:txv': {
    category: 'Electronic Expansion Valve (EEV)',
    operatingEnvelope: 'Isenthalpic drop 30 → 7 bar · Superheat 4–7 K',
    materials: 'Machined brass body, stepper-motor stainless needle cone, suction bulb sensor',
    subAssemblies: [
      { name: 'Precision Throttling Orifice', material: 'Hardened stainless needle', function: 'Drops liquid pressure abruptly via friction (constant enthalpy h=const)', stateHere: 'Liquid → cold 2-phase mist' },
      { name: 'Bipolar Stepper Actuator', material: 'Sealed 500-step coil', function: 'Modulates valve opening finely to maintain exact evaporator superheat', stateHere: 'Digital flow trim' },
      { name: 'Bi-Flow Check Bypass', material: 'Internal ball check', function: 'Permits reverse throttling automatically during summer cooling/defrost', stateHere: 'Reversible flow path' },
      { name: 'Inline Filter-Drier Cartridge', material: 'Desiccant molecular core', function: 'Traps trace moisture & brazing oxide flakes before tiny needle seat', stateHere: 'Clean dry refrigerant' },
    ],
    specs: [
      { label: 'Flash Gas Fraction', value: '15 – 30% on expansion' },
      { label: 'Target Superheat', value: '4 – 7 K (stable)' },
      { label: 'Position Resolution', value: '480 – 500 discrete steps' },
      { label: 'Response Time', value: '1 – 3 seconds full travel' },
    ],
    failureModes: [
      { mode: 'Valve hunting oscillation', symptom: 'Superheat swings wildly cutting COP & wetting gas' },
      { mode: 'Moisture ice plug', symptom: 'Blocks orifice starving evaporator completely' },
    ],
  },

  // === TRANSMISSION GRID (2 parts) ===
  'transmission-grid:tg-b1': {
    category: 'Synchronous Generation Bus 1',
    operatingEnvelope: '50/60 Hz · Inertia H = 4–6 s · Step-up to 230 kV',
    materials: 'Forged synchronous rotor, H₂-cooled stator, oil-immersed 230 kV power transformer',
    subAssemblies: [
      { name: 'Rotating Synchronous Inertia Mass', material: 'Multi-ton forged steel rotor', function: 'Releases/absorbs kinetic energy instantly resisting df/dt rate-of-change', stateHere: 'Stored rotational inertia' },
      { name: 'Automatic Voltage Regulator (AVR)', material: 'Static exciter + thyristors', function: 'Adjusts field current keeping terminal bus voltage tightly at 1.0 pu', stateHere: 'Reactive VAR control' },
      { name: 'Governor Frequency Droop', material: '4–5% speed droop loop', function: 'Opens turbine valves when frequency dips below 50.00 Hz', stateHere: 'Primary frequency reserve' },
      { name: '230 kV Generator Step-Up (GSU)', material: 'Oil-filled Cu/core steel', function: 'Steps 18 kV generator output up to 230 kV cutting line current ~13×', stateHere: 'High-V AC export' },
    ],
    specs: [
      { label: 'Inertia Constant (H)', value: '4.0 – 6.5 MW·s / MVA' },
      { label: 'Frequency Nadir Limit', value: '≥ 49.2 Hz (UFLS 49.0)' },
      { label: 'Droop Setting (R)', value: '4% – 5% nominal' },
      { label: 'GSU Voltage Ratio', value: '18 kV → 230 / 400 kV' },
    ],
    failureModes: [
      { mode: 'Low-inertia fast RoCoF', symptom: 'Sudden trip causes steeper frequency dive (>1 Hz/s)' },
      { mode: 'Loss of synchronism (pole slip)', symptom: 'Rotor angle δ exceeds 90–120° tripping out-of-step' },
    ],
  },
  'transmission-grid:tg-line': {
    category: '230 kV Overhead Line & Bus 3',
    operatingEnvelope: '230 kV AC · Thermal limit 800–1400 A · I²R loss 1–4%',
    materials: 'ACSR aluminum-steel conductors, galvanized lattice towers, porcelain/composite insulators',
    subAssemblies: [
      { name: 'ACSR Bundled Conductors', material: 'Al outer / steel core strands', function: 'Carries bulk 3-phase power with low resistance and high tensile sag strength', stateHere: 'High-V AC + minor I²R heat' },
      { name: 'Composite Suspension Insulators', material: 'Silicone-rubber + FRP core', function: 'Holds energized conductors far from grounded steel lattice tower arms', stateHere: '230 kV dielectric standoff' },
      { name: 'Shield Ground Wires (OPGW)', material: 'Al-clad steel + fiber optics', function: 'Intercepts lightning overhead and routes fast protection telemetry', stateHere: 'Lightning & SCADA shield' },
      { name: 'Bus 3 Step-Down Substation', material: '230 → 33/11 kV transformer', function: 'Steps transmission power down safely to urban distribution feeders', stateHere: 'City load delivery' },
    ],
    specs: [
      { label: 'Power-Angle Law', value: 'P = (V₁V₂/X) sin δ' },
      { label: 'Typical Surge Impedance', value: '~130 – 150 MW/circuit' },
      { label: 'Steady Angle Margin', value: 'δ ≤ 30 – 45° (safe)' },
      { label: 'Sag Temp Rating', value: '75 – 95 °C max' },
    ],
    failureModes: [
      { mode: 'Line trip / N-1 contingency', symptom: 'Parallel lines surge forcing phase angle δ wider' },
      { mode: 'Hot-day conductor sag', symptom: 'Thermal elongation drops clearance over trees' },
    ],
  },

  // === BUILDING & EV (2 parts) ===
  'building-ev:be-house': {
    category: '1R1C Thermal Building Envelope',
    operatingEnvelope: 'Setpoint 20–22 °C · Thermal mass τ = R·C ~15–45 hrs',
    materials: 'Mineral wool / PIR wall insulation, low-E triple glazing, concrete floor thermal mass',
    subAssemblies: [
      { name: 'Insulated Wall & Roof Envelope', material: 'PIR / mineral wool (U≤0.2)', function: 'Slows conductive heat loss (T_in − T_out)/R during cold/hot extremes', stateHere: 'Thermal resistance R' },
      { name: 'High-Mass Concrete Floor Slab', material: 'Dense screed / masonry', function: 'Stores thermal energy (C·dT/dt) damping temperature swings passively', stateHere: 'Thermal capacitance C' },
      { name: 'Low-E Solar Glazing Windows', material: 'Argon-filled triple glass', function: 'Admits beneficial winter solar gain while cutting radiative escape', stateHere: 'Passive solar gain Q_sol' },
      { name: 'Smart Thermostat & HVAC Zone', material: 'PI feedback controller', function: 'Pre-heats or cools building during cheap/solar grid hours', stateHere: 'Thermal demand flex' },
    ],
    specs: [
      { label: 'Time Constant (RC)', value: '15 – 45 hours (insulated)' },
      { label: 'Passive House U-Value', value: '≤ 0.15 W/m²·K (walls)' },
      { label: 'Airtightness (n₅₀)', value: '≤ 0.6 – 3.0 ACH' },
      { label: 'Comfort Deadband', value: '±0.5 – 1.0 °C' },
    ],
    failureModes: [
      { mode: 'Thermal bridging / air leaks', symptom: 'Raises heating load 20–40% above envelope spec' },
      { mode: 'Evening peak coincidence', symptom: 'HVAC + cooking stack onto EV charging peak' },
    ],
  },
  'building-ev:be-ev': {
    category: 'Level-2 Smart EV Charger & Pack',
    operatingEnvelope: '3.7–22 kW AC → DC · Pack 400/800 V · η ~88–94%',
    materials: 'EVSE wallbox relays, Type-2/NACS coupler, onboard SiC rectifier, Li-ion pack',
    subAssemblies: [
      { name: 'EVSE Pilot & Safety Wallbox', material: 'RCD Type-B + PLC controller', function: 'Negotiates max safe amps with home breaker to prevent panel trips', stateHere: 'Dynamic load limit' },
      { name: 'Onboard AC/DC Charger (OBC)', material: 'Compact SiC bidirectional', function: 'Converts single/3-phase AC cleanly into regulated battery DC voltage', stateHere: 'AC → HV DC rectification' },
      { name: 'EV Traction Battery Pack', material: 'NMC / LFP underfloor pack', function: 'Stores 50–100 kWh chemically for mobility or optional V2H backup', stateHere: 'Mobile energy reserve' },
      { name: 'Dynamic Tariff / V2G Link', material: 'ISO 15118 smart comms', function: 'Shifts charging automatically to sunny midday or cheap overnight windows', stateHere: 'Smart grid alignment' },
    ],
    specs: [
      { label: 'Onboard Charger η', value: '88 – 94% (AC→DC)' },
      { label: 'Charge Rate (L2)', value: '7.4 kW (1-ph) – 22 kW (3-ph)' },
      { label: 'Home Panel Limit', value: 'Typically 14 – 23 kW' },
      { label: 'Range Gain @ 11 kW', value: '~55 – 75 km / hour' },
    ],
    failureModes: [
      { mode: 'Main breaker overload', symptom: 'Unmanaged EV + heat pump trips service fuse' },
      { mode: 'Low-temp charging derate', symptom: 'Cold pack (<5 °C) throttles amps to avoid plating' },
    ],
  },

  // === DISTRICT HEATING (2 parts) ===
  'district-heating:dh-plant': {
    category: 'Central District Energy Plant',
    operatingEnvelope: 'Supply 65–100 °C · Return 40–60 °C · Loop 6–16 bar',
    materials: 'Pressurized steel heat exchangers, variable speed pumps, nitrogen expansion vessel',
    subAssemblies: [
      { name: 'Primary Heat Source Header', material: 'CHP / heat pump / waste HX', function: 'Aggregates clean, industrial, or biomass heat into shared hot water', stateHere: 'Multi-source thermal input' },
      { name: 'Nitrogen Pressurization Vessel', material: 'Membrane steel tank', function: 'Holds loop >6–10 bar preventing hot water from boiling on upper hills', stateHere: 'Subcooled liquid guard' },
      { name: 'Variable-Speed Main Circulators', material: 'Redundant VFD centrifugal', function: 'Ramps mass flow (ṁ) smoothly with outdoor weather demand curve', stateHere: 'Closed-loop pumping head' },
      { name: 'Thermal Buffer Accumulator', material: 'Vertical stratified steel tank', function: 'Absorbs morning shower/heating spikes slashing peak boiler starts', stateHere: 'Hot/cold thermocline tank' },
    ],
    specs: [
      { label: 'Design Supply / Return', value: '80 °C / 45 °C (4GDH)' },
      { label: 'Buffer Energy @ ΔT=40°C', value: '~46 kWh_th / m³ water' },
      { label: 'Pump Power Share', value: '0.5 – 2% of heat' },
      { label: 'Weather Reset Curve', value: 'Auto T_sup vs T_out' },
    ],
    failureModes: [
      { mode: 'High return temperature', symptom: 'Poor building valves spoil ΔT raising pump load' },
      { mode: 'Low static pressure trip', symptom: 'Allows flashing/cavitation at elevated loop peaks' },
    ],
  },
  'district-heating:dh-pipes': {
    category: 'Pre-Insulated Buried Piping Network',
    operatingEnvelope: 'Heat loss 5–12% · Twin supply/return · Life 50+ yrs',
    materials: 'Steel carrier pipe, rigid CFC-free PUR foam insulation, HDPE outer casing, leak wire',
    subAssemblies: [
      { name: 'Supply Steel Carrier Main', material: 'Seamless P235GH steel', function: 'Transports pressurized 65–100 °C hot water quietly beneath streets', stateHere: 'Hot forward heat carrier' },
      { name: 'PUR Foam Thermal Jacket', material: 'High-density polyurethane', function: 'Limits radial ground conduction loss to ~5–10 W/m pipe length', stateHere: 'Low-loss buried barrier' },
      { name: 'Embedded Copper Leak Alarm Wire', material: 'Nordic impedance loop', function: 'Pinpoints exact meter location of moisture ingress inside foam jacket', stateHere: 'Online integrity check' },
      { name: 'Cooled Return Pipe & Substation', material: 'Parallel steel main + HX', function: 'Returns spent 40–60 °C water cleanly back to central plant loop', stateHere: 'Closed mass recirculation' },
    ],
    specs: [
      { label: 'Annual Network Loss', value: '5 – 12% (modern 4GDH)' },
      { label: 'Thermal Conductivity', value: '0.025 – 0.028 W/m·K' },
      { label: 'Max Fluid Velocity', value: '1.5 – 3.0 m/s' },
      { label: 'Buried Design Life', value: '40 – 60 years' },
    ],
    failureModes: [
      { mode: 'Casing groundwater breach', symptom: 'Wet foam triples local heat loss & rusts pipe' },
      { mode: 'Thermal expansion bellows', symptom: 'Cyclic hot/cold shifts fatigue unanchored bends' },
    ],
  },

  // === ENERGY PLANNING (2 parts) ===
  'energy-planning:ep-vre': {
    category: 'Zero-Marginal-Cost Clean Fleet',
    operatingEnvelope: 'SRMC ~0 €/MWh · Hourly CF 0–95% · Merit order first',
    materials: 'Aggregated GW portfolio: onshore/offshore wind, utility PV, baseload nuclear',
    subAssemblies: [
      { name: 'Wind Generation Tranche', material: 'Distributed turbine fleet', function: 'Provides zero-fuel variable power stronger in winter & nights', stateHere: 'First merit-order stack' },
      { name: 'Solar PV Generation Tranche', material: 'Utility & rooftop arrays', function: 'Covers daytime peaks cleanly with predictable diurnal curve', stateHere: 'Zero-SRMC daytime supply' },
      { name: 'Baseload Nuclear / Hydro Floor', material: 'Firm low-carbon plants', function: 'Delivers continuous zero-carbon floor shrinking residual gas gap', stateHere: 'Firm clean backbone' },
      { name: 'Curtailment / Surplus Sink', material: 'Storage / export / H₂', function: 'Absorbs clean hours when wind + solar briefly exceed total demand', stateHere: 'Over-generation overflow' },
    ],
    specs: [
      { label: 'Marginal Fuel Cost', value: '~$0 / MWh (VRE)' },
      { label: 'Lifecycle Intensity', value: '10 – 45 g CO₂/kWh' },
      { label: 'Typical Wind+PV Share', value: '30 – 75% (hourly target)' },
      { label: 'Key Metric', value: 'Net Residual Load Curve' },
    ],
    failureModes: [
      { mode: 'Dunkelflaute calm/cloudy', symptom: 'Extended multi-day wind+PV lull requires firm backup' },
      { mode: 'Economic curtailment spike', symptom: 'Adding more PV without storage yields zero value' },
    ],
  },
  'energy-planning:ep-gas': {
    category: 'Dispatchable Peaker / Residual Fleet',
    operatingEnvelope: 'SRMC fuel+carbon · 380 g CO₂/kWh · Ramp 10–30%/min',
    materials: 'Combined-cycle & open-cycle gas turbines, fuel pipelines, grid balancing reserve',
    subAssemblies: [
      { name: 'Residual Gap Dispatch Engine', material: 'CCGT + OCGT mix', function: 'Fills every hourly MW deficit between gross load and clean output', stateHere: 'Load-following marginal' },
      { name: 'Fuel & Carbon Cost Pricer', material: 'SRMC merit formula', function: 'Sets market clearing price whenever fossil backup is running', stateHere: 'System price-setter' },
      { name: 'Emissions Intensity Accounting', material: 'Mass balance tally', function: 'Integrates CO₂ emitted per MWh fuel burned across the full fleet', stateHere: 'CO₂ tracking output' },
      { name: 'Spinning Reserve Headroom', material: 'Fast-ramping capacity', function: 'Guarantees LOLE reliability standard during forecast misses', stateHere: 'Grid adequacy cushion' },
    ],
    specs: [
      { label: 'CCGT Emissions', value: '~360 – 400 g CO₂/kWh' },
      { label: 'OCGT Peaker Emissions', value: '~500 – 600 g CO₂/kWh' },
      { label: 'Fast-Start Ramp', value: '10 – 30 min (CCGT hot)' },
      { label: 'Reliability Target', value: 'LOLE ≤ 3 hrs / year' },
    ],
    failureModes: [
      { mode: 'Fuel price spike volatility', symptom: 'Drives entire system wholesale cost upward sharply' },
      { mode: 'Low-CF capacity economics', symptom: 'Backup plants run few hours needing capacity payments' },
    ],
  },
};
