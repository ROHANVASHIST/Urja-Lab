# Urja Lab

**Interactive 3D Energy Systems Lab**  
*See it, change it, understand why, and check the source.*

Urja Lab is a browser-based interactive engineering simulator where students, educators, and engineers explore **30 live energy systems in 3D** across renewable generation, thermal & nuclear power, storage & synthetic fuels, and grids & demand. Adjust real SI-unit parameters, slice models with cutaway views, inject faults, inspect governing equations, and verify every output against published references.

---

## Core Capabilities

- **30 Interactive 3D Systems (`Three.js`)**: Every single system in the Phases 1–5 PRD catalogue is live with composite PBR geometry, cutaway interiors (planetary gearbox, electrode stacks, scroll vanes, molten salt levels, tokamak plasma, moving engine pistons, nuclear control rods), animated energy/mass flow streamlines, and click-to-inspect part picking.
- **Dedicated Web Worker Physics Engine (`src/physics/physicsWorker.ts`)**: Runs ODE integration, time-series buffering, and fault timers off the main rendering thread with a synchronous fallback client (`src/physics/engineClient.ts`).
- **Explain Panel (`src/components/ExplainPanel.tsx`)**: Displays active governing equations, typed system ports (`electrical`, `fluid`, `heat`, `shaft`, `fuel`, `control`), live parameter validity envelopes, Level 1–4 validation status, conservation balance residual, research references, and a **Predict, then run** prompt for all 30 systems.
- **Grouped Quick Switcher & Searchable Library**: Jump between all 30 systems directly from the top-left grouped family selector (with prev/next buttons) or search by model, tool, or family in the **Library** view.
- **Scenario Comparison & Fault Injection**: Pin any run as `Run A`, overlay characteristic curves and side-by-side Sankey energy balances against live `Run B`, and inject disturbances across every system.
- **Live Graphs & Sankey Flow**: Proportional SVG energy-flow Sankey diagrams, characteristic physics curves, and multi-channel time-series plots.
- **Interactive Typed-Port System Builder (`src/components/BuilderView.tsx`)**: Connect any of the 30 systems across `electrical`, `fluid`, `heat`, `shaft`, `fuel`, and `control` ports with real coupled flow evaluation, starter blueprints, mismatch warnings, and saved builds in `localStorage`.
- **Advanced 3D Cutaways & Visuals**: Live **Thermal** stress color overlay, pinned **On-Canvas Gauges**, **X/Y/Z cross-section slicing**, **Exploded Assembly slider**, and clickable numbered **3D Callout Pins** inside every zoomed component cutout (80/80 parts across all 30 systems).
- **Fuel & Phase Flow Tracing (`src/physics/flowStages.ts`)**: Stage-by-stage breakdown of entering fuel, physical/chemical change, exiting stream, and transition to the next phase—available on hover, in the bottom flow strip, and in the `Flow` inspector tab.
- **Saved Runs Notebook & Interactive Tour**: Save multiple named experiments to browser `localStorage`, reload or pin any run for side-by-side comparison, and step through the built-in Lab onboarding tour anytime via **Tour**.
- **Share & Export**: URL-hash state sharing (`#s=...`), local baseline persistence, and timestamped CSV exports tagged with model version, solver mode, and parameters.

---

## Implemented Systems (All 30 · Phases 1–5)

### Renewable generation (9)
- **Wind Turbine** (`wind`) — $C_p(\lambda,\beta)$ curve, pitch control, rotor inertia ODE (NREL 5 MW / IEA 15 MW)
- **Solar PV Array** (`solar-pv`) — Single-diode 5-parameter Newton–Raphson solver + NOCT cell temperature
- **Hydroelectric Station** (`hydro`) — $P = \rho g Q H \eta$, Darcy–Weisbach penstock losses, Joukowsky water hammer
- **Wind Farm Wakes** (`wind-farm`) — Jensen top-hat wake deficit across a 2×3 array (FLORIS)
- **Solar Thermal & CSP** (`csp`) — Heliostat optics + molten-salt central receiver heat balance (SAM)
- **Geothermal** (`geothermal`) — Reservoir, dual wellbore loop, and binary/flash plant (GEOPHIRES)
- **Tidal Stream Turbine** (`tidal`) — Submerged rotor power coefficient in high-density seawater (MHKiT)
- **Wave Energy Converter** (`wave`) — Point-absorber heave equation of motion & Airy wave flux (WEC-Sim)
- **Biomass & Biogas** (`biomass`) — Anaerobic digestion kinetics & CHP heat/power balance (ADM1)

### Thermal and nuclear (6)
- **Steam Rankine Power Plant** (`steam-plant`) — Subcritical, supercritical (>220.64 bar), and ultra-supercritical cycle
- **Gas Turbine & Combined Cycle** (`gas-turbine`) — Brayton cycle + toggleable HRSG bottoming steam cycle (OCGT/CCGT)
- **Diesel & Petrol Engines** (`ic-engine`) — Otto & Diesel ideal/real cycles with animated cutaway piston & crank
- **CHP / Organic Rankine Cycle** (`chp-orc`) — Low-temperature organic heat recovery & district exergy balance
- **Nuclear Fission PWR** (`nuclear`) — Point kinetics, thermal reactivity feedback, SCRAM decay heat & control rods
- **Fusion Concept (Tokamak)** (`fusion`) — 0D D–T power balance, Lawson triple product, gain $Q$, quench fault

### Storage and fuels (9)
- **Lithium-Ion Battery** (`battery`) — 2-RC Thevenin ECM, Arrhenius $R(T)$, lumped thermal balance
- **PEM Electrolyser** (`electrolyser`) — Polarization curve + Faraday $\text{H}_2$ yield & stack SEC
- **PEM Fuel Cell** (`fuel-cell`) — Larminie & Dicks polarization + flooding cliff & heat rejection
- **Pumped Hydro Storage** (`pumped-hydro`) — Reversible pump-turbine with bidirectional reservoir & flow reversal
- **Flywheel** (`flywheel`) — $E = \frac{1}{2}J\omega^2$, vacuum drag & magnetic levitation bearings
- **Supercapacitor** (`supercapacitor`) — EDLC RC network & $I^2 R_{\text{esr}}$ surge loss
- **Molten Salt Thermal Storage** (`thermal-storage`) — Two-tank nitrate salt sensible heat store (290–565 °C)
- **Flow Battery (VRFB)** (`flow-battery`) — Nernst cell voltage, decoupled tanks & pumping loss
- **Hydrogen, Ammonia & Synfuels** (`synfuels`) — Electrolysis + ASU + Haber–Bosch green $\text{NH}_3$ chain

### Networks, conversion and demand (6)
- **Hybrid Microgrid** (`microgrid`) — Coupled Wind + PV + Battery + Load + Grid Tie bus & droop frequency
- **Heat Pump** (`heat-pump`) — Vapour compression cycle, Kelvin Carnot ceiling & defrost fault
- **Transmission Grid & Frequency** (`transmission-grid`) — 230 kV line $I^2R$ loss & swing equation dynamics
- **Building & EV Loads** (`building-ev`) — 1R1C thermal envelope model & Level-2 EV charging load
- **District Heating** (`district-heating`) — Pre-insulated twin supply/return pipe heat delivery & ground loss
- **National Energy Planning** (`energy-planning`) — Least-cost merit-order dispatch & $\text{CO}_2$ intensity diorama

---

## Architecture

```text
src/
├── App.tsx                       # App shell, grouped 30-system switcher, playback dock, view router
├── components/
│   ├── ExplainPanel.tsx          # Governing equations, typed ports, limits, validation, Predict-then-run
│   ├── InspectorPanel.tsx        # Controls, Graphs, Explain, Faults tabs
│   ├── SankeyDiagram.tsx         # Proportional energy flow SVG + residual
│   ├── PhysicsCharts.tsx         # Characteristic curve & live multi-channel time-series SVGs
│   ├── LibraryView.tsx           # Searchable 30-system card grid + full PRD catalogue table
│   ├── BuilderView.tsx           # Typed-port multi-system network builder & blueprints
│   ├── ComponentCutoutModal.tsx  # Fullscreen cutaway modal with slicing, explode slider & callout pins
│   ├── OnboardingTour.tsx        # Interactive 6-step Lab tour
│   ├── ProcessFlowPanel.tsx      # Stage-by-stage fuel, phase change & transition breakdown
│   ├── CompareView.tsx           # Run A vs Run B delta table, overlaid curves, dual Sankey
│   └── ValidationView.tsx        # Level 1–4 validation matrix & citations
├── physics/
│   ├── types.ts                  # Module contracts, SystemId (30), PortDef, ValidationInfo
│   ├── storage.ts                # localStorage persistence for runs, baselines, builder topologies & tour
│   ├── builderEngine.ts          # Typed-port compatibility, network evaluator & starter blueprints
│   ├── flowStages.ts             # Fuel/working-fluid phase changes for all 30 systems
│   ├── physicsWorker.ts          # Dedicated Web Worker solver & time-series ring buffer
│   ├── engineClient.ts           # Typed UI-to-Worker client with graceful fallback
│   ├── predictions.ts            # "Predict, then run" learning challenges for all 30 systems
│   ├── catalogue.ts              # Live registry (30/30) + Phase 1–5 PRD catalogue
│   ├── wind.ts, solarPv.ts, battery.ts, microgrid.ts, hydro.ts,
│   │   heatPump.ts, steamPlant.ts, electrolyser.ts, fuelCell.ts
│   ├── renewablesMore.ts         # Wind farm wakes, CSP, geothermal, tidal, wave, biomass
│   ├── thermalNuclear.ts         # Gas turbine/CCGT, IC engine, CHP/ORC, nuclear PWR, fusion
│   ├── storageMore.ts            # Pumped hydro, flywheel, supercap, molten salt, VRFB, synfuels
│   └── networksMore.ts           # Transmission grid, building/EV, district heating, energy planning
└── scene/
    ├── textures.ts               # Procedural PBR CanvasTextures (sRGB + anisotropy)
    ├── thermalMap.ts             # Live temperature & load stress color mapping helpers
    ├── helpers.ts                # Shared SceneHandle, tagPart, highlight & curve flow dot helpers
    ├── builders.ts               # Core 9 composite 3D models (deepened cutaways/flows) + router
    ├── buildersMoreA.ts          # 11 new 3D models (renewables, thermal, nuclear, fusion)
    ├── buildersMoreB.ts          # 10 new 3D models (storage, synfuels, networks, planning)
    └── EnergyViewport.tsx        # Stable Three.js renderer, RoomEnvironment, OrbitControls, gauges & thermal overlay
```

---

## Keyboard Shortcuts

- `Space` — Play / Pause simulation
- `H` — Hide / Show bottom playback dock
- `C` — Toggle cutaway shell on the 3D model

---

## Local Development

```bash
npm install
npm run dev      # Start dev server on port 3000
npm run lint     # Type-check with TypeScript
npm run build    # Production Vite build
```

---

## Non-Goals (v1)

Not intended for certified design work, live equipment control, full 3D CFD, neutron transport, or plasma simulation in the browser. Simulation outputs come strictly from deterministic physics models.
