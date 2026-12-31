import { ComponentAnatomy } from './anatomyTypes';

/**
 * Detailed cutaway anatomy for ALL 15 components across the 6 Thermal & Nuclear systems.
 */
export const THERMAL_NUCLEAR_ANATOMY: Record<string, ComponentAnatomy> = {
  // === STEAM PLANT (3 parts) ===
  'steam-plant:boiler': {
    category: 'High-Pressure Steam Generator',
    operatingEnvelope: 'Steam 540–600 °C · 160–250 bar · Boiler η 86–92%',
    materials: 'SA-213 T22/T91/T92 alloy steel waterwalls, refractory insulation, economizer finned tubes',
    subAssemblies: [
      { name: 'Combustion Furnace & Burners', material: 'Refractory-lined alloy steel', function: 'Burns coal/biomass/waste at ~1200–1450 °C radiant fireball temperatures', stateHere: 'Radiant flue combustion' },
      { name: 'Waterwall Evaporator Tubes', material: 'Rifled T12/T22 steel tubes', function: 'Absorbs furnace heat converting pressurized feedwater into wet steam', stateHere: 'Boiling phase transition' },
      { name: 'Superheater & Reheater Banks', material: 'Austenitic T91/347H steel', function: 'Raises dry steam well above saturation to prevent wet blade erosion', stateHere: 'Dry superheated steam' },
      { name: 'Economizer & Air Preheater', material: 'Carbon steel finned coils', function: 'Recovers tail-end flue gas heat to preheat feedwater and combustion air', stateHere: 'Flue heat recovery' },
    ],
    specs: [
      { label: 'Thermal Efficiency', value: '86 – 92% (LHV)' },
      { label: 'Exit Flue Temp', value: '120 – 150 °C' },
      { label: 'Superheat Margin', value: '+200 – 250 °C' },
      { label: 'Steam Mass Flow', value: '200 – 600 kg/s (500 MW)' },
    ],
    failureModes: [
      { mode: 'Waterwall slagging/fouling', symptom: 'Excessive radiant heat skips into superheater causing creep' },
      { mode: 'Tube wall overheating', symptom: 'Steam starvation triggers localized creep burst' },
    ],
  },
  'steam-plant:steam-turbine': {
    category: 'Multi-Stage Axial Steam Turbine',
    operatingEnvelope: '3000/3600 RPM · HP 165 bar → LP 0.06 bar · η_is 85–90%',
    materials: 'CrMoV forged rotor shaft, 12% Cr stainless twisted blades, cast steel double-shell casing',
    subAssemblies: [
      { name: 'High-Pressure (HP) Impulse Stage', material: 'NiCrMoV alloy rotor', function: 'Drops dense superheated steam from ~165 bar down to ~40 bar reheat pressure', stateHere: 'Ultra-dense high-P steam' },
      { name: 'Intermediate-Pressure (IP) Stage', material: '12% Cr tapered airfoils', function: 'Re-expands reheated 540 °C steam efficiently while maintaining dry vapor', stateHere: 'Reheated expanding vapor' },
      { name: 'Low-Pressure (LP) Double-Flow', material: 'Titanium / stellite-edged', function: 'Handles enormous steam volume expansion down to near-vacuum condenser', stateHere: 'Fast wet exhaust (~0.06 bar)' },
      { name: 'Governing Control Valves', material: 'Forged alloy + hydraulic', function: 'Throttles inlet steam instantly to hold grid frequency locked at 50/60 Hz', stateHere: 'Mass flow regulation' },
    ],
    specs: [
      { label: 'Isentropic η', value: '85 – 90%' },
      { label: 'Exhaust Wetness', value: '≤ 10–12% moisture' },
      { label: 'Rotor Tip Speed', value: '500 – 650 m/s (LP)' },
      { label: 'Net Plant η', value: '36% (sub) – 46% (USC)' },
    ],
    failureModes: [
      { mode: 'Water droplet blade erosion', symptom: 'Leading edges pit on final LP stage blades' },
      { mode: 'Rotor thermal rub/bow', symptom: '1X vibration rises during warm restart ramp' },
    ],
  },
  'steam-plant:cooling-tower': {
    category: 'Condenser & Evaporative Cooling',
    operatingEnvelope: 'Condenser 0.05–0.10 bar · Cooling ΔT 8–12 °C',
    materials: 'Reinforced concrete hyperbolic shell, PVC cross-flow fill packs, titanium/Cu-Ni condenser tubes',
    subAssemblies: [
      { name: 'Surface Condenser Tube Bundle', material: 'Titanium / 316L tubes', function: 'Turns spent LP steam back into liquid condensate creating deep vacuum', stateHere: 'Vapor → liquid condensate' },
      { name: 'Natural-Draft Hyperbolic Shell', material: 'Reinforced thin concrete', function: 'Buoyancy chimney draws massive ambient airflow upward without fans', stateHere: 'Warm moist rising air' },
      { name: 'Splash / Film Fill Packing', material: 'Corrugated PVC sheets', function: 'Spreads hot water into thin sheets maximizing evaporative air cooling', stateHere: 'Evaporative latent transfer' },
      { name: 'Drift Eliminators & Cold Basin', material: 'Chevron louvers + concrete', function: 'Traps liquid mist droplets while recycling chilled water to condenser', stateHere: 'Recirculated cold water' },
    ],
    specs: [
      { label: 'Condenser Vacuum', value: '0.05 – 0.09 bar abs' },
      { label: 'Water Evaporation', value: '1.5 – 2.2 L/kWh' },
      { label: 'Approach to Wet-Bulb', value: '4 – 8 °C' },
      { label: 'Heat Rejected', value: '54 – 64% of fuel LHV' },
    ],
    failureModes: [
      { mode: 'Condenser air in-leakage', symptom: 'Backpressure climbs reducing turbine MW output' },
      { mode: 'Bio-fouling / scale buildup', symptom: 'Lower U-value raises cooling loop ΔT' },
    ],
  },

  // === GAS TURBINE / CCGT (3 parts) ===
  'gas-turbine:gt-comp': {
    category: 'Axial Multi-Stage Compressor',
    operatingEnvelope: 'PR 15–22:1 · Exit 400–450 °C · η_is 86–90%',
    materials: 'Ti-6Al-4V / Inconel 718 airfoil blades, forged steel drum discs, variable inlet guide vanes',
    subAssemblies: [
      { name: 'Variable Inlet Guide Vanes (VIGV)', material: '17-4PH stainless steel', function: 'Controls mass airflow and prevents surge during startup and part-load', stateHere: 'Filtered ambient air' },
      { name: '14–18 Axial Rotor/Stator Stages', material: 'Titanium & nickel alloys', function: 'Accelerates and diffuses air repeatedly raising pressure ~18× cleanly', stateHere: 'Progressively hotter gas' },
      { name: 'Bleed Air Extraction Ports', material: 'Alloy manifold piping', function: 'Taps cool high-P air to cool downstream hot turbine blades', stateHere: 'Film-cooling air bypass' },
      { name: 'Compressor Diffuser Exit', material: 'Cast stainless duct', function: 'Slows high-speed air into calm high-pressure plenum feeding combustor', stateHere: '420 °C, 18 bar dry air' },
    ],
    specs: [
      { label: 'Pressure Ratio (PR)', value: '15 : 1 – 23 : 1' },
      { label: 'Power Share Consumed', value: '50 – 60% of GT work' },
      { label: 'Polytropic η', value: '89 – 92%' },
      { label: 'Exit Air Temp', value: '390 – 460 °C' },
    ],
    failureModes: [
      { mode: 'Compressor fouling', symptom: 'Salt/oil film cuts mass flow & raises heat rate 2–4%' },
      { mode: 'Rotating stall / surge', symptom: 'Violent pressure reversal risks blade fatigue' },
    ],
  },
  'gas-turbine:gt-comb': {
    category: 'DLN Combustor & Hot Turbine',
    operatingEnvelope: 'TIT 1150–1600 °C · NOₓ < 15–25 ppm · η_simple 38–42%',
    materials: 'Single-crystal CMSX-4 Ni superalloy blades, YSZ thermal barrier ceramic coating',
    subAssemblies: [
      { name: 'Dry Low-NOₓ (DLN) Swirl Nozzles', material: 'Inconel / additive alloy', function: 'Premixes fuel and air leanly to avoid peak hot-spots that create NOₓ', stateHere: 'Premixed lean flame' },
      { name: 'Combustor Liner & Film Cooling', material: 'Nimonic alloy + ceramic TBC', function: 'Contains 1500 °C continuous flame using micro-perforated air curtain', stateHere: 'Constant-pressure burning' },
      { name: '1st-Stage Cooled Turbine Blades', material: 'Single-crystal Ni + YSZ', function: 'Withstands gas hotter than its own melting point via internal air channels', stateHere: 'Extreme enthalpy expansion' },
      { name: 'Transition Duct & Exhaust Frame', material: 'Heat-resistant alloy', function: 'Channels expanded 580 °C flue smoothly into HRSG boiler inlet', stateHere: 'Hot exhaust gas (~580 °C)' },
    ],
    specs: [
      { label: 'Firing Temp (TIT)', value: '1200 – 1600 °C (F/H/J)' },
      { label: 'Exhaust Temp', value: '560 – 640 °C' },
      { label: 'Simple-Cycle η', value: '37 – 43%' },
      { label: 'Fuel Flexibility', value: 'NG / up to 30–100% H₂' },
    ],
    failureModes: [
      { mode: 'Combustion dynamics hum', symptom: 'Acoustic pressure waves crack liner seals' },
      { mode: 'TBC ceramic spallation', symptom: 'Bare alloy overheats accelerating creep life loss' },
    ],
  },
  'gas-turbine:gt-hrsg': {
    category: 'Heat Recovery Steam Generator (CCGT)',
    operatingEnvelope: 'Flue 580 °C → 110 °C · Total CCGT η 56–63%',
    materials: 'Serrated-fin carbon/alloy tubes, triple-pressure steam drums, SCR catalyst bed',
    subAssemblies: [
      { name: 'HP/IP/LP Finned Tube Harps', material: 'T91 / carbon finned steel', function: 'Extracts exhaust heat across 3 pressure levels matching gas cooling curve', stateHere: 'Counter-flow heat transfer' },
      { name: 'Steam Drums & Separators', material: 'Thick SA-516 steel', function: 'Separates liquid boiler water cleanly from saturated steam risers', stateHere: 'Two-phase saturation zone' },
      { name: 'SCR De-NOₓ Catalyst Grid', material: 'TiO₂/V₂O₅ honeycomb', function: 'Reacts injected ammonia with remaining NOₓ → harmless N₂ + H₂O', stateHere: 'Emissions polishing' },
      { name: 'Bottoming Steam Turbine Tie', material: 'High-pressure steam header', function: 'Routes recovered steam to add ~50% extra power with zero extra fuel', stateHere: 'Zero-fuel bonus power' },
    ],
    specs: [
      { label: 'Combined Cycle η', value: '56 – 63% (LHV)' },
      { label: 'Stack Exit Temp', value: '85 – 115 °C' },
      { label: 'Pinch Point ΔT', value: '8 – 12 °C' },
      { label: 'SCR NOₓ Reduction', value: '85 – 95%' },
    ],
    failureModes: [
      { mode: 'Flow-accelerated corrosion', symptom: 'Wall thinning at LP economizer tube bends' },
      { mode: 'Condensing acid dew-point', symptom: 'Low stack temp corrodes ducting if sulfur present' },
    ],
  },

  // === IC ENGINE (2 parts) ===
  'ic-engine:ic-cyl': {
    category: 'Reciprocating Combustion Chamber',
    operatingEnvelope: 'CR 9–20:1 · Peak 60–150 bar · Indicated η 40–52%',
    materials: 'Aluminum/cast-iron block, forged Al/steel piston, plasma-coated liner, sodium-filled exhaust valves',
    subAssemblies: [
      { name: 'Cylinder Liner & Cooling Jacket', material: 'Honed gray iron / Nikasil', function: 'Seals expanding gases while shedding ~25% heat into water-glycol jacket', stateHere: 'Cyclic thermal/pressure wall' },
      { name: 'Crown Piston & Compression Rings', material: 'Forged Al / ductile iron', function: 'Translates peak combustion pressure linearly while wiping lube oil cleanly', stateHere: 'High-G reciprocating stroke' },
      { name: 'Intake/Exhaust Poppet Valves & Injector', material: 'Inconel/alloy + piezo tip', function: 'Times fresh air charge, atomized fuel mist, and spent exhaust clearing', stateHere: '4-stroke gas exchange' },
      { name: 'Spark Plug / Diesel Bowl', material: 'Iridium electrode / dish', function: 'Initiates flame propagation (Otto) or compression auto-ignition (Diesel)', stateHere: 'Peak flame kernel (~2200 K)' },
    ],
    specs: [
      { label: 'Compression Ratio', value: '9–12 (Otto) · 15–21 (Diesel)' },
      { label: 'Mean Piston Speed', value: '10 – 18 m/s' },
      { label: 'Brake Thermal η', value: '30–40% (petrol) · 42–50% (diesel)' },
      { label: 'Peak Cylinder Pressure', value: '60 – 180 bar' },
    ],
    failureModes: [
      { mode: 'Knock / detonation', symptom: 'Pressure spikes hammer piston crown causing pitting' },
      { mode: 'Ring blow-by wear', symptom: 'Loss of compression drops torque & raises oil fumes' },
    ],
  },
  'ic-engine:ic-crank': {
    category: 'Cranktrain & Power Delivery',
    operatingEnvelope: '600–6500 RPM · Bearing oil 3–5 bar, 90–105 °C',
    materials: 'Forged 4340 micro-alloy steel crankshaft, titanium/forged steel con-rods, dual-mass flywheel',
    subAssemblies: [
      { name: 'Forged Connecting Rods', material: 'Forged steel / Ti alloy', function: 'Links oscillating wrist pin smoothly to eccentric crank throw journal', stateHere: 'Compression/tension whipping' },
      { name: 'Counterweighted Crankshaft', material: 'Nitrided 4340 steel', function: 'Converts pulsed linear strokes into balanced rotary output shaft torque', stateHere: 'Steady rotating torque' },
      { name: 'Hydrodynamic Main Bearings', material: 'Lead-free Al-Sn overlay', function: 'Floats spinning journals on a pressurized micron-thin oil film', stateHere: 'Zero-contact oil wedge' },
      { name: 'Inertia Flywheel & Damper', material: 'Nodular cast iron / rubber', function: 'Smooths firing-order torque ripples and damps torsional vibrations', stateHere: 'Stored rotational inertia' },
    ],
    specs: [
      { label: 'Mechanical Friction η', value: '82 – 90%' },
      { label: 'Oil Film Thickness', value: '1 – 10 µm' },
      { label: 'Torque Ripple Damp', value: '≥ 70% peak smoothing' },
      { label: 'Exhaust Share Loss', value: '30 – 38% fuel energy' },
    ],
    failureModes: [
      { mode: 'Oil starvation spin', symptom: 'Bearing wipes metal-on-metal causing knock & seize' },
      { mode: 'Torsional fatigue crack', symptom: 'Damaged damper allows shaft resonance cracks' },
    ],
  },

  // === CHP / ORC (2 parts) ===
  'chp-orc:orc-evap': {
    category: 'Organic Evaporator & Expander',
    operatingEnvelope: 'Heat source 120–280 °C · Dry vapor expansion · η_el 12–22%',
    materials: '316L plate/shell HX, siloxane/cyclopentane working fluid, supersonic radial turbine',
    subAssemblies: [
      { name: 'Evaporator / Preheater Bundle', material: '316L stainless plates', function: 'Boils low-boiling organic fluid cleanly using industrial waste heat', stateHere: 'Liquid → dry vapor' },
      { name: 'Dry-Expansion Turbine Wheel', material: 'Precision milled Al/Ti', function: 'Expands heavy organic vapor safely with zero moisture droplets', stateHere: 'Superheated dry expansion' },
      { name: 'High-Speed Seal-Less Generator', material: 'Hermetic PM machine', function: 'Eliminates external shaft seals so organic fluid never leaks out', stateHere: 'Direct electrical export' },
      { name: 'Internal Vapor Recuperator', material: 'Counter-flow plate HX', function: 'Pre-warms liquid organic return from hot expander exhaust vapor', stateHere: 'Internal cycle regen' },
    ],
    specs: [
      { label: 'Fluid Boiling Point', value: '30 – 150 °C (choice)' },
      { label: 'Electrical η (ORC)', value: '12 – 22%' },
      { label: 'Part-Load Range', value: '20 – 100% smoothly' },
      { label: 'Dry Expansion', value: 'Zero erosion droplets' },
    ],
    failureModes: [
      { mode: 'Organic fluid cracking', symptom: 'Excess wall temp forms non-condensable gases' },
      { mode: 'Fouled waste-heat side', symptom: 'Lower pinch ΔT starves turbine inlet pressure' },
    ],
  },
  'chp-orc:orc-cond': {
    category: 'Cogeneration Condenser Loop',
    operatingEnvelope: 'DH water 50 → 75–90 °C · Total CHP η > 85%',
    materials: 'Brazed stainless plate heat exchanger, insulated district piping, multi-stage feed pump',
    subAssemblies: [
      { name: 'Water-Cooled Condenser Plates', material: '316L Cu/Ni-brazed plates', function: 'Rejects organic vapor latent heat directly into useful building water', stateHere: 'Condensing vapor → DH heat' },
      { name: 'District Heating Circulator', material: 'VFD inline centrifugal pump', function: 'Delivers 75–90 °C hot water across campus/city distribution loops', stateHere: 'Hot liquid heat export' },
      { name: 'Organic Feed Pressurization Pump', material: 'Magnetic-drive canned pump', function: 'Returns subcooled liquid back to evaporator high-pressure side', stateHere: 'Hermetic liquid return' },
      { name: 'Bypass Dry-Cooler Trim', material: 'Finned air coil', function: 'Sheds surplus heat in summer when district heating demand drops', stateHere: 'Seasonal heat trim' },
    ],
    specs: [
      { label: 'Total CHP η', value: '82 – 90%' },
      { label: 'Supply Water Temp', value: '70 – 90 °C' },
      { label: 'Exergy Efficiency', value: '45 – 60%' },
      { label: 'Leak-Free Design', value: 'Zero-seal hermetic loop' },
    ],
    failureModes: [
      { mode: 'Condenser non-condensables', symptom: 'Gas blanket hikes condensing pressure & cuts MW' },
      { mode: 'Pump cavitation loss', symptom: 'Subcooling margin lost in hot summer ambient' },
    ],
  },

  // === NUCLEAR PWR (3 parts) ===
  'nuclear:nuc-core': {
    category: 'Pressurized Fission Core & RPV',
    operatingEnvelope: '155 bar · In 290 °C → Out 325 °C · Zero bulk boiling',
    materials: 'SA-508 steel pressure vessel (220 mm thick), Zircaloy-4 fuel cladding, UO₂ ceramic pellets, B₄C control rods',
    subAssemblies: [
      { name: 'UO₂ Ceramic Fuel Pellets & Rods', material: 'Enriched UO₂ in Zircaloy-4', function: 'Sustains controlled ²³⁵U fission chain releasing ~200 MeV per fission', stateHere: 'Solid nuclear heat source' },
      { name: 'Neutron-Absorbing Control Rods', material: 'Ag-In-Cd / B₄C alloy', function: 'Drops into guide tubes to shape flux or scram reactor in <2.5 s', stateHere: 'Reactivity control (pcm)' },
      { name: 'Subcooled Primary Light Water', material: 'Borated deionized H₂O', function: 'Serves as BOTH neutron moderator and closed-loop heat carrier', stateHere: 'Liquid · 155 bar, 310 °C' },
      { name: 'Reactor Pressure Vessel (RPV)', material: '220 mm forged SA-508 steel', function: 'Hermetically contains 155 bar primary loop inside steel-lined concrete', stateHere: 'Primary radiation barrier' },
    ],
    specs: [
      { label: 'Fuel Enrichment', value: '3.5 – 5.0% ²³⁵U' },
      { label: 'Core Power Density', value: '~100 MW_th / m³' },
      { label: 'Doppler Feedback', value: 'Strongly negative (safe)' },
      { label: 'Refueling Cycle', value: '18 – 24 months' },
    ],
    failureModes: [
      { mode: 'Departure from nucleate boiling', symptom: 'Steam film insulates rod, risking cladding overheat' },
      { mode: 'CRUD deposition shift', symptom: 'Boron buildup shifts axial power offset' },
    ],
  },
  'nuclear:nuc-sg': {
    category: 'Primary-to-Secondary Steam Generator',
    operatingEnvelope: 'Primary 155 bar / 325 °C → Secondary 65 bar / 280 °C',
    materials: 'Inconel 690TT U-tube bundle, carbon steel shell, stainless moisture separators',
    subAssemblies: [
      { name: 'Inconel 690 U-Tube Bundle', material: '4,000–10,000 Ni-Cr tubes', function: 'Transfers heat from primary water to clean secondary side with zero mixing', stateHere: 'Radiological isolation wall' },
      { name: 'Secondary Boiling Riser Zone', material: 'Baffled annular shroud', function: 'Converts clean secondary feedwater into saturated 65 bar steam', stateHere: 'Clean liquid → vapor' },
      { name: 'Swirl-Vane Moisture Separators', material: 'Stainless chevron dryers', function: 'Strips water droplets so steam reaches turbine <0.25% moisture', stateHere: 'Steam drying zone' },
      { name: 'Primary Pressurizer Tie-In', material: 'Electric heaters + spray', function: 'Holds steam-water bubble controlling primary loop at exactly 155 bar', stateHere: 'Pressure regulation dome' },
    ],
    specs: [
      { label: 'Secondary Steam', value: '60 – 72 bar (~280 °C)' },
      { label: 'Steam Quality', value: '≥ 99.75% dry' },
      { label: 'Tube Wall Thickness', value: '~1.0 – 1.2 mm' },
      { label: 'Loop Isolation', value: 'Zero primary carryover' },
    ],
    failureModes: [
      { mode: 'Primary-to-secondary tube leak', symptom: 'N-16 / tritium monitor detects trace leakage' },
      { mode: 'Tube support plate fouling', symptom: 'Reduced water level oscillation stability' },
    ],
  },
  'nuclear:nuc-turb': {
    category: 'Saturated Steam Turbine & Containment',
    operatingEnvelope: '1500/1800 RPM (half-speed 4-pole) · Net η 32–35%',
    materials: 'Heavy forged steel rotor, erosion-hardened LP blades, prestressed containment shell',
    subAssemblies: [
      { name: 'HP Saturated Turbine & MSR', material: 'Alloy steel + reheater', function: 'Extracts work then dries & reheats steam between HP and LP stages', stateHere: 'Saturated steam expansion' },
      { name: 'Triple-Flow LP Giant Rotors', material: 'Hardened Cr-Ni steel', function: 'Extracts final work down to 0.05 bar vacuum from massive steam flow', stateHere: 'Low-P high-volume vapor' },
      { name: 'Half-Speed 4-Pole Generator', material: 'H₂-cooled Cu stator', function: 'Generates 1000–1600 MWe steady baseload power synced to grid', stateHere: 'Bulk clean AC export' },
      { name: 'Surface Condenser & Cooling Loop', material: 'Titanium tube bundle', function: 'Condenses clean steam via river/sea or hyperbolic cooling tower', stateHere: 'Condensate recycle + plume' },
    ],
    specs: [
      { label: 'Net Thermal η', value: '32 – 36% (PWR/SMR)' },
      { label: 'Capacity Factor', value: '90 – 95%' },
      { label: 'Lifecycle Carbon', value: '~12 g CO₂eq/kWh' },
      { label: 'Grid Inertia (H)', value: '4.5 – 6.5 s' },
    ],
    failureModes: [
      { mode: 'LP blade moisture erosion', symptom: 'Stellite shield wear during extended cycles' },
      { mode: 'Grid trip turbine overspeed', symptom: 'Fast intercept valves close in <0.2 s' },
    ],
  },

  // === FUSION (2 parts) ===
  'fusion:fus-plasma': {
    category: 'Burning Plasma Torus & Blanket',
    operatingEnvelope: 'T_i 100–200M K · n ≈ 10²⁰ m⁻³ · Q target ≥ 10',
    materials: 'Tungsten armor divertor, beryllium/steel first wall, lithium-ceramic tritium breeding blanket',
    subAssemblies: [
      { name: 'D-T Ionized Plasma Core', material: 'Deuterium-Tritium ions', function: 'Fuses nuclei at 150M K yielding ⁴He (3.5 MeV) + neutron (14.1 MeV)', stateHere: '150M K confined plasma' },
      { name: 'Tungsten Divertor Exhaust Plates', material: 'Monoblock tungsten + CuCrZr', function: 'Exhausts helium ash and extreme heat flux (10–20 MW/m²) safely', stateHere: 'Peak edge thermal exhaust' },
      { name: 'Lithium Breeding Blanket', material: 'Li-6 ceramic / LiPb liquid', function: 'Absorbs 14.1 MeV neutrons as usable heat while breeding new tritium fuel', stateHere: 'Neutron → thermal energy' },
      { name: 'Stainless Vacuum Vessel', material: 'Double-wall 316L(N)', function: 'Maintains ultra-high vacuum (<10⁻⁷ mbar) and primary neutron shielding', stateHere: 'Vacuum plasma boundary' },
    ],
    specs: [
      { label: 'Peak Fusion Temp', value: '~15 keV (150M K)' },
      { label: 'Neutron Energy Share', value: '80% (14.1 MeV)' },
      { label: 'Alpha Heating Share', value: '20% (3.5 MeV ⁴He)' },
      { label: 'Lawson n·T·τ_E', value: '≥ 3×10²¹ keV·s/m³' },
    ],
    failureModes: [
      { mode: 'Plasma disruption quench', symptom: 'Rapid current collapse imposes huge EM wall forces' },
      { mode: 'Edge localized modes (ELMs)', symptom: 'Pulsed plasma bursts erode tungsten divertor armor' },
    ],
  },
  'fusion:fus-coils': {
    category: 'Superconducting Magnet Cage',
    operatingEnvelope: 'Field B₀ 5.3–12 T · Cryo 4.5–20 K · Stored EM ~40 GJ',
    materials: 'Nb₃Sn / REBCO HTS tapes, austenitic steel coil jackets, liquid helium cryoplant',
    subAssemblies: [
      { name: 'Toroidal Field (TF) D-Coils', material: 'Nb₃Sn / REBCO HTS tape', function: 'Creates dominant circular field guiding charged ions around the torus', stateHere: 'Superconducting DC (>10 T)' },
      { name: 'Central Solenoid (CS) Stack', material: 'High-strength steel + Nb₃Sn', function: 'Ramps flux to inductively drive millions of amperes inside plasma ring', stateHere: 'Pulsed magnetic induction' },
      { name: 'Poloidal Field (PF) Rings', material: 'NbTi superconducting cable', function: 'Shapes D-cross-section and holds plasma centered away from walls', stateHere: 'Active feedback shaping' },
      { name: 'Cryostat & Liquid He Shield', material: '80 K LN₂ + 4.5 K LHe panels', function: 'Blocks room-temp radiation heat keeping coils cleanly superconducting', stateHere: 'Deep cryogenic isolation' },
    ],
    specs: [
      { label: 'On-Axis Magnetic Field', value: '5.3 T (ITER) – 12 T (HTS)' },
      { label: 'Ohmic Resistance', value: '0 Ω (below T_c)' },
      { label: 'Max Hoop Stress', value: '600 – 900 MPa' },
      { label: 'Quench Detection', value: '< 1.0 s fast dump' },
    ],
    failureModes: [
      { mode: 'Superconductor quench', symptom: 'Tiny hot zone turns resistive forcing rapid energy dump' },
      { mode: 'Cryo helium leak', symptom: 'Vacuum degrades raising coil thermal load' },
    ],
  },
};
