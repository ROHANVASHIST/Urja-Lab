import { ComponentAnatomy } from './anatomyTypes';

/**
 * Detailed cutaway anatomy, internal sub-assemblies, materials, specs,
 * and failure modes for ALL 27 components across the 9 Renewable systems.
 */
export const RENEWABLES_ANATOMY: Record<string, ComponentAnatomy> = {
  // === WIND (6 parts) ===
  'wind:blades': {
    category: 'Aerodynamic Rotor',
    operatingEnvelope: 'Tip speed 65–85 m/s · Pitch −2° to +90° · Re ~ 10⁶–10⁷',
    materials: 'Glass-fiber / carbon-spar epoxy laminate, foam core, lightning copper mesh, polyurethane leading-edge protection',
    subAssemblies: [
      { name: 'Main Carbon Shear Spar', material: 'Unidirectional CFRP', function: 'Carries flapwise bending moments along the blade span', stateHere: 'High cyclic tension/compression' },
      { name: 'Aerodynamic Airfoil Skin', material: 'GFRP + Gelcoat', function: 'Shapes lift/drag pressure profile from DU-thick root to NACA-thin tip', stateHere: 'External airflow boundary layer' },
      { name: 'Leading-Edge Erosion Shield', material: 'Polyurethane elastomer', function: 'Resists rain, dust, and hail impact at 80 m/s tip speed', stateHere: 'Stagnation high-pressure air' },
      { name: 'Lightning Receptor Tip', material: 'Copper-tungsten alloy', function: 'Safely grounds strike current down internal copper cable to tower', stateHere: 'Ambient static potential' },
    ],
    specs: [
      { label: 'Max Betz Cp', value: '0.593 (real ~0.48)' },
      { label: 'Optimum TSR (λ)', value: '7.0 – 8.5' },
      { label: 'Airfoil L/D Ratio', value: '80 – 130' },
      { label: 'Design Life', value: '20–25 years (~10⁸ cycles)' },
    ],
    failureModes: [
      { mode: 'Leading-edge erosion', symptom: 'Roughness trips laminar flow → 2–5% annual energy loss' },
      { mode: 'Spar cap delamination', symptom: 'Vibration shift detected by hub strain gauges' },
    ],
  },
  'wind:hub': {
    category: 'Mechanical Coupling',
    operatingEnvelope: '8–15 RPM · Pitch torque 50–300 kNm · Temp −30 to +50 °C',
    materials: 'Cast spheroidal-graphite ductile iron (EN-GJS-400-18-LT), alloy-steel pitch slewing bearings',
    subAssemblies: [
      { name: 'Cast Ductile-Iron Hub Core', material: 'EN-GJS-400-18-LT', function: 'Unites all three blade root loads onto the main shaft flange', stateHere: 'Rotating high-torque hub' },
      { name: 'Electric/Hydraulic Pitch Drives', material: 'Servo motor + pinion', function: 'Rotates each blade around its axis to cap power above rated wind', stateHere: 'Closed-loop torque regulation' },
      { name: 'Double-Row Pitch Bearings', material: 'Hardened 42CrMo4 steel', function: 'Absorbs massive overturning root moments while allowing feathering', stateHere: 'Grease-lubricated rolling contact' },
      { name: 'Fiberglass Spinner Nose', material: 'GFRP fairing', function: 'Guides incoming air smoothly around hub bolts into nacelle cooling inlets', stateHere: 'Free-stream stagnation nose' },
    ],
    specs: [
      { label: 'Feather Pitch Rate', value: '6 – 10 °/s' },
      { label: 'Bearing Bolts', value: '64–96 × M36–M48' },
      { label: 'Safety Backup', value: 'Battery/cap emergency feather' },
      { label: 'Hub Height Range', value: '80 – 150 m' },
    ],
    failureModes: [
      { mode: 'Pitch bearing brinelling', symptom: 'Elevated pitch motor current or jerky feathering' },
      { mode: 'Pitch battery failure', symptom: 'Loss of aerodynamic braking reserve during grid trip' },
    ],
  },
  'wind:nacelle': {
    category: 'Drivetrain Enclosure',
    operatingEnvelope: 'Gear ratio ~1:97 · Oil 55–75 °C · Yaw ±180°/min',
    materials: 'Welded structural steel bedplate, fiberglass aerodynamic shell, case-hardened 18CrNiMo7-6 gear steel',
    subAssemblies: [
      { name: 'Main Shaft & Spherical Bearing', material: 'Forged 34CrNiMo6 steel', function: 'Transfers low-RPM rotor torque and absorbs axial wind thrust', stateHere: '10–15 RPM, MNm torque' },
      { name: 'Planetary Stage Gearbox', material: 'Carburized alloy steel', function: 'Splits high torque across 3–5 planet gears for first speed jump (~1:5)', stateHere: 'Forced splash-lubricated oil' },
      { name: 'Helical High-Speed Stage', material: 'Precision-ground steel', function: 'Steps intermediate shaft up to 1200–1800 RPM for the generator', stateHere: 'High-speed rolling contact' },
      { name: 'Disc Brake & Yaw Ring', material: 'Steel disc + sintered pads', function: 'Parking brake locks rotor for maintenance; yaw motors face wind', stateHere: 'Standby / slow alignment' },
    ],
    specs: [
      { label: 'Drivetrain η', value: '95 – 97.5%' },
      { label: 'Oil Filtration', value: '10 µm inline loop' },
      { label: 'Yaw Error Target', value: '< ±5°' },
      { label: 'Gearbox Mass', value: '30 – 65 tonnes (5 MW)' },
    ],
    failureModes: [
      { mode: 'White etching cracks (WEC)', symptom: 'High-frequency vibration spike on HSS bearing' },
      { mode: 'Gearbox oil overheating', symptom: 'Cooler bypass trips derating power output' },
    ],
  },
  'wind:generator': {
    category: 'Electrical Machine',
    operatingEnvelope: '1000–1800 RPM · 690 V AC · Copper class H (180 °C)',
    materials: 'Laminated electrical silicon steel, enamelled copper windings, NdFeB permanent magnets (or DFIG slip rings)',
    subAssemblies: [
      { name: 'Laminated Stator Core', material: 'M270-50A silicon steel', function: 'Channels rotating magnetic flux with minimal eddy-current loss', stateHere: 'Alternating 50/60 Hz flux' },
      { name: '3-Phase Copper Windings', material: 'Class-H insulated copper', function: 'Generates induced AC voltage via Faraday’s law of induction', stateHere: 'High current + I²R heat' },
      { name: 'Rotor Magnetic Poles', material: 'Wound rotor / NdFeB magnets', function: 'Creates synchronous rotating field driven by gearbox shaft', stateHere: 'High-RPM spinning field' },
      { name: 'Air-to-Air / Water Heat Exchanger', material: 'Finned aluminum tubes', function: 'Rejects winding copper & iron core losses to ambient air', stateHere: 'Forced cooling loop' },
    ],
    specs: [
      { label: 'Electrical η', value: '95 – 98%' },
      { label: 'Output Voltage', value: '690 V / 3.3 kV AC' },
      { label: 'Power Factor', value: '0.95 lag – 0.95 lead' },
      { label: 'Cooling Type', value: 'IC611 / liquid jacket' },
    ],
    failureModes: [
      { mode: 'Bearing fluting (EDM)', symptom: 'Shaft voltage arcs pit raceways causing hum' },
      { mode: 'Stator winding short', symptom: 'Phase imbalance & differential relay trip' },
    ],
  },
  'wind:tower': {
    category: 'Structural Support',
    operatingEnvelope: '1st natural frequency f₁ between 1P and 3P bands',
    materials: 'Rolled S355J2+N structural steel plates, bolted internal ring flanges, polyurethane marine coating',
    subAssemblies: [
      { name: 'Tapered Tubular Steel Cans', material: 'S355 structural steel', function: 'Resists overturning wind thrust and dynamic vortex shedding', stateHere: 'Cyclic bending stress' },
      { name: 'High-Strength Flange Bolts', material: 'Grade 10.9 zinc-flaked', function: 'Joins 3–5 modular tower sections with pre-tensioned friction grip', stateHere: 'High axial preload' },
      { name: 'HV Power Cable Drop & Ladder', material: 'Cu/Al MV cables + busbar', function: 'Twists safely with nacelle yaw down to base switchgear', stateHere: 'Medium-voltage AC export' },
      { name: 'Base Transformer & Converter Bay', material: 'Dry-type step-up / IGBT', function: 'Converts generator output to 20–33 kV grid-synchronized AC', stateHere: '50/60 Hz grid interface' },
    ],
    specs: [
      { label: 'Wall Thickness', value: '18 – 55 mm (base)' },
      { label: 'Top Deflection', value: '0.5 – 1.5 m at extreme gust' },
      { label: 'Soft-Stiff Band', value: '0.22 – 0.30 Hz' },
      { label: 'Corrosion Life', value: 'C4/C5-M offshore coating' },
    ],
    failureModes: [
      { mode: 'Flange bolt fatigue loss', symptom: 'Gap opens under storm cycles; ultrasonic check flags' },
      { mode: 'Resonant 3P excitation', symptom: 'Sustained fore-aft oscillation trips accelerometer' },
    ],
  },
  'wind:foundation': {
    category: 'Geotechnical Substructure',
    operatingEnvelope: 'Extreme overturning moment 80–250 MNm · Zero uplift target',
    materials: 'C40/50 reinforced Portland concrete, B500B rebar cage, post-tensioned anchor bolts',
    subAssemblies: [
      { name: 'Reinforced Gravity Spread Footing', material: 'C40/50 concrete + rebar', function: 'Distributes massive overturning moment safely into bearing soil', stateHere: 'Static compression/shear' },
      { name: 'Anchor Bolt Cage & Grout Ring', material: 'High-tensile steel + epoxy grout', function: 'Clamps bottom tower flange flat to ±1 mm leveling tolerance', stateHere: 'Extreme cyclic tension' },
      { name: 'Earthing Ring Electrode', material: 'Bare copper tape', function: 'Dissipates lightning strikes safely into surrounding ground', stateHere: 'Ground reference (0 V)' },
      { name: 'Drainage & Scour Apron', material: 'Compacted gravel / riprap', function: 'Prevents groundwater softening or offshore seabed scour', stateHere: 'Hydrostatic soil interface' },
    ],
    specs: [
      { label: 'Concrete Volume', value: '350 – 750 m³ (onshore)' },
      { label: 'Footprint Diameter', value: '18 – 26 m' },
      { label: 'Overturning Safety', value: 'SF ≥ 1.5 (design storm)' },
      { label: 'Leveling Tolerance', value: '≤ 1.0 mm/m' },
    ],
    failureModes: [
      { mode: 'Grout ring cracking', symptom: 'Moisture ingress & differential stiffness shift' },
      { mode: 'Differential settlement', symptom: 'Permanent tower tilt exceeding 0.25°' },
    ],
  },

  // === SOLAR PV (4 parts) ===
  'solar-pv:pv-modules': {
    category: 'Photovoltaic Generator',
    operatingEnvelope: 'Cell temp −20 to +75 °C · V_oc ~45–50 V/module · 1000 W/m² STC',
    materials: 'Low-iron tempered glass, EVA/POE encapsulant, mono-Si PERC/TOPCon wafer, Ag busbars, anodized Al frame',
    subAssemblies: [
      { name: 'Anti-Reflective Tempered Glass', material: '3.2 mm low-iron glass', function: 'Protects wafers from hail/wind while transmitting >93% solar photons', stateHere: 'Photon entry interface' },
      { name: 'Monocrystalline Si Cell Matrix', material: 'n-type / p-type Si + SiNₓ', function: 'p-n junction separates photon-excited electron-hole pairs into DC', stateHere: 'Solid-state DC (~0.6 V/cell)' },
      { name: 'POE Encapsulant & Backsheet', material: 'Polyolefin elastomer', function: 'Seals cells against moisture ingress and prevents PID leakage', stateHere: 'Electrically insulated layer' },
      { name: 'Bypass Diodes & Junction Box', material: 'IP68 box + Schottky diodes', function: 'Bypasses shaded cell strings to prevent destructive hot-spots', stateHere: 'Module DC output terminal' },
    ],
    specs: [
      { label: 'Module η (STC)', value: '20.5 – 23.0%' },
      { label: 'Temp Coeff. P_mp', value: '−0.29 to −0.35 %/°C' },
      { label: 'Degradation Rate', value: '0.4 – 0.55 %/yr' },
      { label: 'Hail Rating', value: '25 mm ice @ 23 m/s' },
    ],
    failureModes: [
      { mode: 'Hot-spot shading stress', symptom: 'Bypass diode heats up, localized cell browning' },
      { mode: 'PID (potential induced deg.)', symptom: 'Strings near negative pole lose shunt resistance' },
    ],
  },
  'solar-pv:racking': {
    category: 'Mounting & Tracker Structure',
    operatingEnvelope: 'Wind load ≤ 2400 Pa · Snow load ≤ 5400 Pa · Tilt 0–60°',
    materials: 'Hot-dip galvanized S350GD steel torque tube, extruded 6005-T5 aluminum rails, stainless A2 fasteners',
    subAssemblies: [
      { name: 'Purlin Rails & Mid-Clamps', material: 'Anodized 6005-T5 aluminum', function: 'Secures module frames against uplift while permitting thermal expansion', stateHere: 'Static wind/snow load path' },
      { name: 'Galvanized Torque Tube / Post', material: 'Hot-dip galvanized steel', function: 'Transfers wind drag and array weight down to driven pile foundation', stateHere: 'Torsional & bending load' },
      { name: 'Thermal Expansion & Bonding Clips', material: 'Stainless steel teeth', function: 'Bites through anodizing for continuous equipment grounding', stateHere: 'Ground fault safety path' },
      { name: 'Single-Axis Tracker Actuator', material: 'DC slew gear drive', function: 'Tilts panels ±55° east-to-west tracking the sun (if tracker site)', stateHere: 'Slow daily angle tracking' },
    ],
    specs: [
      { label: 'Tracker Energy Gain', value: '+15 – 22% vs fixed tilt' },
      { label: 'Stow Wind Speed', value: '15 – 22 m/s' },
      { label: 'Galv. Coating', value: 'Z275 – Z600 (≥ 25 yr)' },
      { label: 'Ground Clearance', value: '0.5 – 1.5 m' },
    ],
    failureModes: [
      { mode: 'Tracker stow failure', symptom: 'Panels stuck at steep angle risk wind torsional buckle' },
      { mode: 'Fastener corrosion/loosening', symptom: 'Rattling frames under gust reversals' },
    ],
  },
  'solar-pv:combiner': {
    category: 'DC Aggregation & Protection',
    operatingEnvelope: '600–1500 V DC · 150–400 A bus · IP65 outdoor enclosure',
    materials: 'Tin-plated electrolytic copper busbars, gPV ceramic fuses, Type-II DC surge arresters',
    subAssemblies: [
      { name: 'String gPV Fuse Holders', material: 'Ceramic body + Ag link', function: 'Isolates faulted reverse-fed PV string before fire can start', stateHere: 'Per-string DC current' },
      { name: 'Copper Collector Busbars', material: 'Tin-plated Cu bar', function: 'Sums 8–24 parallel DC strings cleanly with minimal I²R loss', stateHere: 'Consolidated 1000–1500 V DC' },
      { name: 'DC Surge Protective Device (SPD)', material: 'MOV zinc-oxide varistor', function: 'Clamps induced lightning transients harmlessly to ground', stateHere: 'Standby transient clamp' },
      { name: 'String Current Hall Sensors', material: 'Closed-loop magnetic core', function: 'Measures individual string amperes to flag underperforming rows', stateHere: 'Telemetry monitoring' },
    ],
    specs: [
      { label: 'Max System Voltage', value: '1000 V / 1500 V DC' },
      { label: 'DC Disconnect Rating', value: 'Load-break 1.25× I_sc' },
      { label: 'Enclosure Rating', value: 'IP65 / NEMA 4X' },
      { label: 'Bus Loss Target', value: '< 0.5% I²R' },
    ],
    failureModes: [
      { mode: 'Blown string fuse', symptom: 'Zero current reported on one string; others normal' },
      { mode: 'Loose lug thermal runaway', symptom: 'IR thermography flags hot terminal >90 °C' },
    ],
  },
  'solar-pv:inverter': {
    category: 'Power Electronics Conversion',
    operatingEnvelope: 'η_peak 98.5–99% · Grid 50/60 Hz · Temp −25 to +60 °C',
    materials: 'SiC/Si IGBT half-bridge modules, laminated film DC-link capacitors, copper LCL filter inductors',
    subAssemblies: [
      { name: 'MPPT Boost Controller', material: 'High-freq SiC MOSFETs', function: 'Continuously adjusts DC voltage to track peak P = V×I on changing clouds', stateHere: 'Dynamic DC optimization' },
      { name: 'DC-Link Film Capacitors', material: 'Metallized polypropylene', function: 'Buffers instantaneous 2× line-frequency AC power ripple', stateHere: 'High-voltage DC buffer' },
      { name: '3-Phase H-Bridge IGBT Stage', material: 'Silicone-potted power modules', function: 'Switches DC at 8–20 kHz PWM to synthesize clean sinusoidal AC', stateHere: 'High-speed PWM switching' },
      { name: 'LCL Harmonic Output Filter', material: 'Ferrite/iron inductors + caps', function: 'Strips switching ripple so THD < 3% enters the utility transformer', stateHere: 'Clean 50/60 Hz AC export' },
    ],
    specs: [
      { label: 'Euro / CEC η', value: '98.0 – 98.7%' },
      { label: 'Output THD', value: '< 3.0% (IEEE 1547)' },
      { label: 'Grid Support', value: 'Volt-VAR & Freq-Watt' },
      { label: 'Night Tare Loss', value: '< 0.1% rated power' },
    ],
    failureModes: [
      { mode: 'Cooling fan / heatsink fouling', symptom: 'Thermal derating clips midday solar peak' },
      { mode: 'DC-link capacitor aging', symptom: 'Increased ripple voltage trips overvoltage fault' },
    ],
  },

  // === HYDRO (3 parts) ===
  'hydro:dam-reservoir': {
    category: 'Civil Impoundment & Intake',
    operatingEnvelope: 'Static head H 20–300 m · Flood spillway reserve',
    materials: 'Mass concrete gravity/arch dam, steel radial Tainter gates, epoxy-coated trash racks',
    subAssemblies: [
      { name: 'Mass Concrete Dam Wall', material: 'Low-heat Portland concrete', function: 'Withstands hydrostatic water pressure (ρgH) across full impoundment', stateHere: 'High static water head' },
      { name: 'Intake Trash Rack & Bellmouth', material: 'Structural steel grating', function: 'Blocks logs/debris and accelerates water smoothly without vortex suction', stateHere: 'Low-velocity liquid entry' },
      { name: 'Radial Spillway Gates', material: 'Welded steel + hydraulic rams', function: 'Safely discharges excess floodwater to protect dam crest', stateHere: 'Flood control standby' },
      { name: 'Intake Isolation Gate', material: 'Vertical roller steel gate', function: 'Seals penstock for inspection or emergency runaway shutdown', stateHere: 'Open / full flow' },
    ],
    specs: [
      { label: 'Energy Density', value: '2.72 Wh/m³ per 10 m head' },
      { label: 'Intake Velocity', value: '0.8 – 1.5 m/s (racks)' },
      { label: 'Gate Close Time', value: '15 – 45 s emergency' },
      { label: 'Design Flood', value: 'PMF / 1-in-10,000 yr' },
    ],
    failureModes: [
      { mode: 'Trash rack debris clogging', symptom: 'Measured ΔH head drop rises, starving turbine' },
      { mode: 'Concrete uplift seepage', symptom: 'Piezometer pressure rises in foundation gallery' },
    ],
  },
  'hydro:penstock': {
    category: 'High-Pressure Fluid Conduit',
    operatingEnvelope: 'Velocity 3–7 m/s · Water hammer spike ≤ 1.3–1.5× P_static',
    materials: 'High-strength welded steel (S355/S460) or steel-lined rock tunnel, coal-tar/epoxy internal liner',
    subAssemblies: [
      { name: 'Welded Steel Pressure Shell', material: 'High-tensile rolled steel', function: 'Contains hoop stress (σ = PD/2t) rising with vertical head', stateHere: 'High-pressure liquid flow' },
      { name: 'Expansion Joints & Thrust Blocks', material: 'Concrete anchors + rubber seals', function: 'Absorbs thermal steel growth and bend momentum forces', stateHere: 'Axial fluid thrust load' },
      { name: 'Surge Tank / Air Valve Assembly', material: 'Vertical steel riser shaft', function: 'Cushions violent water hammer waves during sudden valve closures', stateHere: 'Pressure transient buffer' },
      { name: 'Internal Low-Roughness Lining', material: 'Smooth epoxy coating', function: 'Minimizes Darcy-Weisbach friction loss (h_f = fLV²/2gD)', stateHere: 'High-Re turbulent boundary' },
    ],
    specs: [
      { label: 'Friction Loss', value: '1 – 4% of gross head' },
      { label: 'Wave Speed (a)', value: '900 – 1200 m/s (steel)' },
      { label: 'Hoop Stress Limit', value: '≤ 60% yield (API/ASME)' },
      { label: 'Typical Diameter', value: '1.5 – 8.0 m' },
    ],
    failureModes: [
      { mode: 'Water hammer overpressure', symptom: 'Sharp pressure oscillation after rapid load rejection' },
      { mode: 'Internal liner blistering', symptom: 'Higher friction head loss & corrosion pitting' },
    ],
  },
  'hydro:turbine-house': {
    category: 'Hydro-Mechanical Powerhouse',
    operatingEnvelope: 'Francis η 90–94% · Synchronous 50/60 Hz · 100–600 RPM',
    materials: 'Cast stainless 13Cr-4Ni runner, steel spiral case, forged shaft, synchronous Cu stator',
    subAssemblies: [
      { name: 'Spiral Case & Wicket Gates', material: 'Welded steel + bronze bushings', function: 'Distributes water uniformly and pivots vanes to throttle flow Q', stateHere: 'Swirling high-P water' },
      { name: 'Francis Reaction Runner', material: '13Cr-4Ni stainless steel', function: 'Converts both water pressure drop and angular momentum into torque', stateHere: 'Accelerating shaft spin' },
      { name: 'Draft Tube Diffuser', material: 'Steel-lined curved concrete', function: 'Recovers exit kinetic head smoothly to atmospheric tailrace', stateHere: 'Sub-atmospheric recovery' },
      { name: 'Synchronous Vertical Generator', material: 'Salient-pole rotor + Cu stator', function: 'Turns slow massive shaft torque into grid-synchronized AC power', stateHere: 'Grid frequency export' },
    ],
    specs: [
      { label: 'Peak Turbine η', value: '91 – 94.5%' },
      { label: 'Head Range (Francis)', value: '40 – 500 m' },
      { label: 'Ramp Rate', value: '10 – 30% / min' },
      { label: 'Runaway Speed', value: '1.7 – 1.9× rated RPM' },
    ],
    failureModes: [
      { mode: 'Cavitation pitting', symptom: 'Crackling noise & runner blade trailing-edge erosion' },
      { mode: 'Draft tube vortex rope', symptom: 'Low-frequency pressure surge at 40–60% part load' },
    ],
  },

  // === WIND FARM (3 parts) ===
  'wind-farm:wf-row1': {
    category: 'Upstream Array Row',
    operatingEnvelope: 'Free-stream v₀ · Undisturbed TI ~6–10% · Ct ~0.7–0.85',
    materials: 'Offshore/onshore multi-MW rotor, monopile/tubular tower, submarine array cable',
    subAssemblies: [
      { name: 'Lead Rotor Disks', material: 'CFRP/GFRP composite blades', function: 'Harvest full clean wind momentum before wake interference begins', stateHere: 'Peak rated wind flux' },
      { name: 'Wake Shedding Shear Layer', material: 'Aerodynamic vortex sheet', function: 'Triggers turbulent mixing behind rotor rim pulling free-stream energy down', stateHere: 'Expanding turbulent wake' },
      { name: 'Array Collector Cable String', material: '33/66 kV XLPE armored', function: 'Routes Row 1 AC generation toward offshore substation', stateHere: 'Subsea AC power' },
      { name: 'LIDAR / Nacelle Anemometer', material: 'Optical Doppler sensor', function: 'Measures undisturbed inflow v₀ for wake steering control', stateHere: 'Reference wind telemetry' },
    ],
    specs: [
      { label: 'Row Power Share', value: '100% (reference)' },
      { label: 'Thrust Coeff. Ct', value: '0.75 – 0.85 (below rated)' },
      { label: 'Spacing', value: '6 – 9 rotor diameters (D)' },
      { label: 'Yaw Offset Option', value: '±15–20° wake steering' },
    ],
    failureModes: [
      { mode: 'Excessive thrust loading', symptom: 'Tower base fatigue accumulates faster than expected' },
      { mode: 'Yaw bias misalignment', symptom: 'Directs wake squarely onto Row 2 downstream' },
    ],
  },
  'wind-farm:wf-row2': {
    category: 'Mid-Array Wake Zone',
    operatingEnvelope: 'Velocity deficit 10–25% · Elevated TI ~12–18%',
    materials: 'Heavy-duty fatigue-rated rotor bearings, steel tubular tower, array switchgear',
    subAssemblies: [
      { name: 'Wake-Affected Rotor Plane', material: 'Fatigue-rated GFRP blades', function: 'Operates in slower, more gusty air requiring tighter pitch damping', stateHere: 'Deficit air (v₂ < v₀)' },
      { name: 'Turbulence Mixing Core', material: 'Air shear boundary', function: 'Draws momentum downward from aloft atmosphere to partially replenish wind', stateHere: 'High-TI turbulent eddy flow' },
      { name: 'Power Electronics Damper', material: 'Torque/pitch loop', function: 'Smooths power fluctuations caused by partial wake sweeping', stateHere: 'Variable AC export' },
      { name: 'Substation String Tap', material: '66 kV GIS switchgear', function: 'Parallels Row 2 output with Row 1 feeder bus', stateHere: 'Combined array power' },
    ],
    specs: [
      { label: 'Typical Power Ratio', value: '55 – 82% of Row 1' },
      { label: 'Wake Expansion (k)', value: '0.04 (offshore) – 0.075' },
      { label: 'Fatigue Load Factor', value: '+15–30% DEL vs Row 1' },
      { label: 'TI Increase', value: '+5–10% added turbulence' },
    ],
    failureModes: [
      { mode: 'Partial wake fatigue', symptom: 'Asymmetric rotor bending excites 1P yaw moments' },
      { mode: 'Pitch actuator wear', symptom: 'Elevated duty cycles inside gusty wake' },
    ],
  },
  'wind-farm:wf-row3': {
    category: 'Downstream Array Row',
    operatingEnvelope: 'Merged wakes · Deficit 15–35% · Far-wake recovery zone',
    materials: 'Standard turbine drivetrain + array-level SCADA curtailment interface',
    subAssemblies: [
      { name: 'Merged-Wake Rotor', material: 'GFRP/CFRP blades', function: 'Captures remaining velocity profile from overlapped upstream wakes', stateHere: 'Deepest velocity deficit' },
      { name: 'Far-Wake Recovery Layer', material: 'Atmospheric boundary layer', function: 'Re-energizes slowly over 15–20D downwind via vertical momentum flux', stateHere: 'Mixed slower air' },
      { name: 'Array Export Substation Tie', material: 'Step-up transformer (220 kV)', function: 'Bundles full wind-farm power for HVDC or HVAC shore export', stateHere: 'Bulk clean AC export' },
      { name: 'Wake Recovery Monitor', material: 'SCADA power curve tracker', function: 'Validates Gaussian/Jensen wake deficit predictions in real time', stateHere: 'Performance KPI loop' },
    ],
    specs: [
      { label: 'Array η (Aligned)', value: '60 – 75% (7D spacing)' },
      { label: 'Array η (Staggered)', value: '82 – 92%' },
      { label: 'Power Cube Law', value: 'P₂/P₁ ≈ (v₂/v₁)³' },
      { label: 'Deep-Wake Recovery', value: '~15–20 D downstream' },
    ],
    failureModes: [
      { mode: 'Deep-array deficit error', symptom: 'Measured farm yield lags pre-construction forecast' },
      { mode: 'Subsea cable heating', symptom: 'High reactive export limits max farm ampacity' },
    ],
  },

  // === CSP (3 parts) ===
  'csp:csp-mirrors': {
    category: 'Solar Optical Collector Field',
    operatingEnvelope: 'Concentration 500–1000 suns · Pointing ±0.1° · DNI 400–1050 W/m²',
    materials: 'Low-iron silvered mirror facets (R > 93.5%), galvanized steel pedestal, dual-axis worm drives',
    subAssemblies: [
      { name: 'Silvered Low-Iron Mirror Facets', material: '4 mm silvered float glass', function: 'Canted slightly concave to focus sunlight onto small receiver aperture', stateHere: 'Specular optical reflection' },
      { name: 'Azimuth-Elevation Drive Unit', material: 'Slew-ring worm gear', function: 'Continuously bisects sun-to-tower angle with milliradian precision', stateHere: 'Dual-axis tracking' },
      { name: 'Galvanized Pedestal & Torque Arm', material: 'Structural steel tube', function: 'Resists optical wind defocus even in 10–14 m/s crosswinds', stateHere: 'Static wind torque' },
      { name: 'Local Wireless Controller', material: 'Solar-powered MCU node', function: 'Receives aiming coordinates and stows field flat during storms', stateHere: 'Optical aiming loop' },
    ],
    specs: [
      { label: 'Reflectance', value: '93.5 – 95.5%' },
      { label: 'Annual Optical η', value: '52 – 62% (incl. cosine)' },
      { label: 'Tracking Accuracy', value: '< 1.5 mrad RMS' },
      { label: 'Mirror Area / Unit', value: '20 – 150 m²' },
    ],
    failureModes: [
      { mode: 'Mirror soiling dust', symptom: 'Optical reflectance drops 0.3–1.0%/day in desert' },
      { mode: 'Aim-point drift', symptom: 'Receiver hot-spots risk thermal fatigue cracks' },
    ],
  },
  'csp:csp-tower': {
    category: 'Central Thermal Receiver',
    operatingEnvelope: 'Salt in 290 °C → out 565 °C · Peak flux 0.8–1.2 MW/m²',
    materials: 'Alloy 800H / Inconel 625 thin-wall tubes, Pyromark 2500 high-absorptance black coating, insulated risers',
    subAssemblies: [
      { name: 'Pyromark-Coated Absorber Panels', material: 'Inconel 625 / Alloy 800H', function: 'Absorbs ~95% focused solar radiation and conducts heat into salt', stateHere: 'Extreme solar flux wall' },
      { name: 'Molten Nitrate Salt Risers', material: '316H/347H stainless steel', function: 'Pumps cold 290 °C salt up tower and drains hot 565 °C salt to tank', stateHere: 'Liquid salt (1 atm)' },
      { name: 'Ceramic Thermal Shielding', material: 'Refractory board', function: 'Protects tower structural steel and cabling from spilled solar beam', stateHere: 'High radiative heat edge' },
      { name: 'Drainage & Freeze-Trace Heaters', material: 'Electric resistance tape', function: 'Prevents salt solidification below 220 °C during night shutdown', stateHere: 'Standby thermal protection' },
    ],
    specs: [
      { label: 'Receiver Thermal η', value: '86 – 90%' },
      { label: 'Salt Working ΔT', value: '275 °C (290 → 565 °C)' },
      { label: 'Solar Absorptance', value: '95% (fresh Pyromark)' },
      { label: 'Tower Height', value: '120 – 250 m' },
    ],
    failureModes: [
      { mode: 'Coating oxidation/fading', symptom: 'Reflective spots cut thermal efficiency 2–4%' },
      { mode: 'Salt freeze plug', symptom: 'Cold night wind freezes salt (<220 °C) inside header' },
    ],
  },
  'csp:csp-block': {
    category: 'Molten-Salt Rankine Power Block',
    operatingEnvelope: 'Steam 540 °C / 125 bar · Cycle η 40–43% · Storage 6–15 hr',
    materials: 'Stainless molten-salt HX, chrome-moly steam turbine casing, dry/wet condenser',
    subAssemblies: [
      { name: 'Two-Tank Salt Thermal Buffer', material: 'Insulated carbon/SS tanks', function: 'Decouples solar heat capture from electricity generation through night', stateHere: '565 °C hot / 290 °C cold' },
      { name: 'Salt-to-Steam Generator (SGS)', material: 'Alloy steel shell & tube', function: 'Preheats, boils, and superheats feedwater using 565 °C liquid salt', stateHere: 'Sensible → latent transfer' },
      { name: 'Reheat Steam Turbine & Gen.', material: 'CrMoV rotor + Cu stator', function: 'Expands superheated steam smoothly to export dispatchable AC', stateHere: 'Rankine vapor → AC' },
      { name: 'Air-Cooled Condenser (ACC)', material: 'Finned steel A-frame bays', function: 'Condenses turbine exhaust using desert air instead of scarce water', stateHere: 'Vapor → liquid condensate' },
    ],
    specs: [
      { label: 'Net Cycle η', value: '39 – 42.5%' },
      { label: 'Storage Capacity', value: '6 – 15 full-load hours' },
      { label: 'Dry Cooling Penalty', value: '−1.5 to −3% η (hot day)' },
      { label: 'Salt Freeze Point', value: '220 °C (solar salt)' },
    ],
    failureModes: [
      { mode: 'SGS thermal shock fatigue', symptom: 'Rapid cloudy-day ramp stresses tube-to-sheets' },
      { mode: 'Hot tank floor insulation loss', symptom: 'Foundation concrete exceeds design temp' },
    ],
  },

  // === GEOTHERMAL (2 parts) ===
  'geothermal:geo-res': {
    category: 'Deep Subsurface Reservoir & Wells',
    operatingEnvelope: 'Depth 1.5–4.0 km · Brine 150–240 °C · 15–40 bar wellhead',
    materials: 'API K55/L80 carbon steel casing, high-temp geothermal cement, downhole submersible pump',
    subAssemblies: [
      { name: 'Production Well Casing & Liner', material: 'Corrosion-resistant steel', function: 'Isolates hot upward brine flow from shallow freshwater aquifers', stateHere: 'Hot pressurized liquid brine' },
      { name: 'Fractured Host Rock Matrix', material: 'Granite / volcanic / sandstone', function: 'Transfers continuous earth mantle/radiogenic heat into circulating fluid', stateHere: 'Geothermal reservoir zone' },
      { name: 'Downhole Line-Shaft / ESP Pump', material: 'High-temp sealed alloy', function: 'Keeps brine pressurized above saturation point to stop flashing/scaling', stateHere: 'Liquid head boost' },
      { name: 'Reinjection Well Return Path', material: 'Steel-cased return bore', function: 'Returns cooled brine (70–85 °C) underground to sustain pressure', stateHere: 'Cooled closed-loop brine' },
    ],
    specs: [
      { label: 'Well Flow Rate', value: '40 – 120 kg/s per well' },
      { label: 'Thermal Gradient', value: '30 – 80 °C/km (sites)' },
      { label: 'Capacity Factor', value: '88 – 96% baseload' },
      { label: 'Brine TDS Salinity', value: '1,000 – 100,000+ ppm' },
    ],
    failureModes: [
      { mode: 'Silica / calcite scaling', symptom: 'Gradual flow restriction drops wellhead pressure' },
      { mode: 'Thermal breakthrough', symptom: 'Cold reinjection short-circuits directly to prod. well' },
    ],
  },
  'geothermal:geo-plant': {
    category: 'Binary ORC Surface Plant',
    operatingEnvelope: 'Binary η 10–18% · Closed organic fluid (isobutane / isopentane)',
    materials: 'Titanium/SS plate heat exchangers, radial inflow turbine, air-cooled condenser banks',
    subAssemblies: [
      { name: 'Brine Preheater & Vaporizer', material: '316L / duplex SS tubes', function: 'Transfers brine heat to organic working fluid with zero mixing', stateHere: 'Liquid → organic vapor' },
      { name: 'Organic Vapor Turbine', material: 'Machined alloy wheel', function: 'Expands dense dry organic vapor to drive synchronous generator', stateHere: 'High-density vapor → shaft' },
      { name: 'Internal Recuperator HX', material: 'Brazed plate exchanger', function: 'Preheats cold liquid organic fluid using warm turbine exhaust vapor', stateHere: 'Efficiency recovery loop' },
      { name: 'Air-Cooled Condenser Bank', material: 'Finned tubes + axial fans', function: 'Rejects low-grade heat cleanly to ambient air (zero plume/CO₂)', stateHere: 'Vapor → liquid return' },
    ],
    specs: [
      { label: 'Net Binary η', value: '11 – 16% (160–200 °C)' },
      { label: 'Parasitic Fan/Pump', value: '15 – 25% of gross' },
      { label: 'Direct Emissions', value: '~0 g CO₂/kWh (closed)' },
      { label: 'Carnot Limit @ 180 °C', value: '~34% (real ~45% of Carnot)' },
    ],
    failureModes: [
      { mode: 'HX tube fouling', symptom: 'Approach ΔT widens reducing turbine vapor pressure' },
      { mode: 'Ambient hot-day derate', symptom: 'Air condenser pressure rises, cutting output 15–25%' },
    ],
  },

  // === TIDAL (2 parts) ===
  'tidal:tid-rotor': {
    category: 'Subsea Hydrokinetic Rotor',
    operatingEnvelope: 'Flow 1.0–3.5 m/s · 8–20 RPM · Seawater 1025 kg/m³',
    materials: 'Solid carbon-fiber blades, duplex stainless hub, ceramic subsea shaft seals',
    subAssemblies: [
      { name: 'Thick High-Strength Hydro Blades', material: 'CFRP / marine epoxy', function: 'Withstands dense seawater bending loads (835× denser than air)', stateHere: 'Submerged lift/drag' },
      { name: 'Bi-Directional Pitch Hub', material: 'Duplex 2205 stainless', function: 'Rotates blades 180° to harvest both incoming flood and outgoing ebb tides', stateHere: 'Reversible torque coupling' },
      { name: 'Triple-Barrier Shaft Seal', material: 'SiC mechanical face seals', function: 'Blocks high-pressure abrasive seawater from entering oil/generator cavity', stateHere: 'Dry-wet pressure barrier' },
      { name: 'Flooded/Sealed PM Generator', material: 'NdFeB + marine potting', function: 'Generates smooth AC power cooled naturally by surrounding ocean water', stateHere: 'Low-RPM seawater cooled' },
    ],
    specs: [
      { label: 'Seawater Density', value: '1025 kg/m³' },
      { label: 'Rotor Cp Peak', value: '0.42 – 0.48' },
      { label: 'Power Density @ 2.5 m/s', value: '~8 kW/m² swept area' },
      { label: 'Predictability', value: 'Exact astronomic cycles' },
    ],
    failureModes: [
      { mode: 'Biofouling (barnacles)', symptom: 'Surface roughness degrades hydro Cp by 5–15%' },
      { mode: 'Cavitation tip bubbles', symptom: 'Erodes blade tip coatings during spring peak tide' },
    ],
  },
  'tidal:tid-monopile': {
    category: 'Marine Gravity / Monopile Base',
    operatingEnvelope: 'Water depth 25–50 m · Extreme thrust 2–6 MN',
    materials: 'S355ML marine steel, cathodic zinc/aluminum anodes, rock-socket grout',
    subAssemblies: [
      { name: 'Steel Monopile / Gravity Tripod', material: 'Marine S355ML steel', function: 'Anchors turbine rigidly against reversing flood/ebb tidal thrust', stateHere: 'Alternating fatigue load' },
      { name: 'Sacrificial Anode Array', material: 'Al-Zn-In alloy blocks', function: 'Prevents saltwater electrochemical corrosion of submerged steel hull', stateHere: 'Cathodic protection' },
      { name: 'Wet-Mate Subsea Connector', material: 'Oil-filled HV plug', function: 'Allows nacelle retrieval for overhaul without pulling seabed cable', stateHere: 'Medium-voltage subsea tie' },
      { name: 'Armored Dynamic Export Cable', material: 'Double-wire armored XLPE', function: 'Resists seabed rock abrasion while carrying AC power to shore', stateHere: 'Grid export trunk' },
    ],
    specs: [
      { label: 'Corrosion Allowance', value: '6 – 10 mm steel reserve' },
      { label: 'Retrieval Interval', value: '5 – 7 years nacelle swap' },
      { label: 'Base Mass (Gravity)', value: '1000 – 2500 tonnes' },
      { label: 'Peak Current Rating', value: '3.5 – 4.5 m/s survival' },
    ],
    failureModes: [
      { mode: 'Seabed cable abrasion', symptom: 'Insulation resistance drops across armor jacket' },
      { mode: 'Anode depletion', symptom: 'Hull potential shifts positive risking pitting' },
    ],
  },

  // === WAVE (2 parts) ===
  'wave:wec-buoy': {
    category: 'Hydrodynamic Point Absorber',
    operatingEnvelope: 'Heave stroke ±1–3 m · Wave period 6–12 s',
    materials: 'Marine-grade steel/HDPE hull, synthetic mooring tether, internal ballast ring',
    subAssemblies: [
      { name: 'Surface Float Hull', material: 'Marine steel / HDPE foam', function: 'Captures oscillating hydrostatic wave buoyancy forces across waterplane', stateHere: 'Heave/pitch wave interface' },
      { name: 'Submerged Heave Plate / Spar', material: 'Ballasted steel disc', function: 'Traps entrained water mass to act as a stationary vertical reaction anchor', stateHere: 'High added-mass inertia' },
      { name: 'Synthetic Elastic Mooring', material: 'Nylon / polyester rope', function: 'Keeps buoy on station while flexing smoothly under extreme storm crests', stateHere: 'Dynamic tension mooring' },
      { name: 'Resonance Ballast Trim', material: 'Seawater flood chambers', function: 'Tunes natural heave period close to incoming swell for peak capture', stateHere: 'Tuned mechanical mass' },
    ],
    specs: [
      { label: 'Capture Width Ratio', value: '0.3 – 1.2 (resonant)' },
      { label: 'Float Diameter', value: '6 – 16 m' },
      { label: 'Wave Flux (~H=2m, T=9s)', value: '~18 kW/m wave front' },
      { label: 'Survival Wave H_max', value: '12 – 18 m storm' },
    ],
    failureModes: [
      { mode: 'Extreme end-stop slamming', symptom: 'Peak shock forces exceed PTO stroke limit' },
      { mode: 'Mooring fatigue snap', symptom: 'Load-cell drop flags drift event' },
    ],
  },
  'wave:wec-pto': {
    category: 'Power Take-Off (Linear / Hydraulic)',
    operatingEnvelope: 'Pulsed force 100–900 kN · Peak-to-avg ratio 5–10×',
    materials: 'Hard-chrome piston rod, linear NdFeB translator, accumulator bladder',
    subAssemblies: [
      { name: 'Linear Translator / Piston Rod', material: 'Hard-chrome stainless', function: 'Drives relative heave velocity directly into EM coils or hydraulic oil', stateHere: 'Reciprocating mechanical work' },
      { name: 'Damping Control Coils / Valves', material: 'Cu stator or servo valves', function: 'Applies optimal velocity-proportional damping force (b_pto) to extract energy', stateHere: 'Pulsed electrical damping' },
      { name: 'Gas-Hydraulic Accumulator', material: 'Steel vessel + N₂ bladder', function: 'Smooths huge wave-by-wave power spikes into steady turbine flow', stateHere: 'Short-term energy buffer' },
      { name: 'Rectifier & Supercap Buffer', material: 'IGBT converter + EDLC', function: 'Converts fluctuating low-freq pulses to clean 50/60 Hz grid export', stateHere: 'Smoothed AC grid tie' },
    ],
    specs: [
      { label: 'PTO Efficiency', value: '65 – 85%' },
      { label: 'Peak/Avg Ratio', value: '5× – 12×' },
      { label: 'Damping Mode', value: 'Passive / Latching' },
      { label: 'Seal Life Target', value: '> 10⁷ stroke reversals' },
    ],
    failureModes: [
      { mode: 'Rod seal seawater ingress', symptom: 'Oil emulsion or coil insulation drop' },
      { mode: 'Detuned damping loss', symptom: 'Buoy out of phase cuts energy yield by 40%+' },
    ],
  },

  // === BIOMASS (2 parts) ===
  'biomass:bio-tank': {
    category: 'Anaerobic Digester Reactor',
    operatingEnvelope: 'Temp 37–42 °C (mesophilic) · HRT 25–45 days · pH 6.8–7.4',
    materials: 'Glass-fused-to-steel bolted tank, EPDM double-membrane gas dome, 316L heating coils',
    subAssemblies: [
      { name: 'Submerged Agitator Mixers', material: '316L stainless paddles', function: 'Prevents crusting/sediment and keeps microbes in uniform feedstock contact', stateHere: 'Slurry mixing (~8–12% TS)' },
      { name: 'Internal Hot-Water Heating Wall', material: 'Insulated SS pipe loops', function: 'Maintains stable 38 °C mesophilic biology using CHP waste heat', stateHere: 'Isothermal biological core' },
      { name: 'Double-Membrane Gas Dome', material: 'UV-stabilized EPDM fabric', function: 'Expands smoothly to buffer variable CH₄/CO₂ gas flow at low pressure', stateHere: 'Biogas (~60% CH₄, 40% CO₂)' },
      { name: 'H₂S Desulfurization Filter', material: 'Activated carbon / Fe₂O₃', function: 'Strips toxic corrosive hydrogen sulfide before engine combustion', stateHere: 'Gas conditioning outlet' },
    ],
    specs: [
      { label: 'Biogas CH₄ Content', value: '52 – 65% vol' },
      { label: 'Biogas LHV', value: '20 – 23 MJ/Nm³' },
      { label: 'Volatile Solids Dest.', value: '50 – 70%' },
      { label: 'Operating Pressure', value: '15 – 40 mbar (dome)' },
    ],
    failureModes: [
      { mode: 'Acidosis / pH crash', symptom: 'VFA spikes above 4 g/L halt methanogens' },
      { mode: 'Foaming & scum layer', symptom: 'Blocks gas dome vents raising tank pressure' },
    ],
  },
  'biomass:bio-chp': {
    category: 'Biogas CHP Engine-Generator',
    operatingEnvelope: 'η_el 38–43% · η_th 42–46% · Exhaust 450–500 °C',
    materials: 'Cast-iron engine block, corrosion-hardened valves, stainless plate/exhaust heat exchangers',
    subAssemblies: [
      { name: 'Lean-Burn Spark Ignition Core', material: 'Hardened cast iron + alloy', function: 'Burns scrubbed biogas cleanly at high compression ratio (~12:1)', stateHere: 'Hot combustion expansion' },
      { name: 'Jacket Water & Oil Coolers', material: 'Plate heat exchangers', function: 'Recovers engine block cooling heat into 85 °C hot-water loop', stateHere: 'Low-temp heat capture' },
      { name: 'Exhaust Gas Heat Exchanger', material: '316L shell & tube', function: 'Chills 470 °C exhaust to ~120 °C boosting total CHP efficiency >82%', stateHere: 'High-grade heat recovery' },
      { name: 'Synchronous AC Alternator', material: 'Copper-wound 4-pole', function: 'Exports grid-synced electrical power while supplying digester pumps', stateHere: 'Electricity output' },
    ],
    specs: [
      { label: 'Total CHP η', value: '82 – 88%' },
      { label: 'Hot Water Supply', value: '80 – 90 °C' },
      { label: 'NOₓ Limit (TA-Luft)', value: '≤ 250–500 mg/Nm³' },
      { label: 'Oil Change Interval', value: '600 – 1,500 op hrs' },
    ],
    failureModes: [
      { mode: 'Siloxane glassy deposits', symptom: 'Abrasive silica buildup damages spark plugs & heads' },
      { mode: 'H₂S acid oil degradation', symptom: 'Drop in oil TBN triggers premature bearing wear' },
    ],
  },
};
