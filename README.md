# Urja Lab

**Interactive 3D Energy Systems Lab**  
*See it, change it, understand why, and check the source.*

Urja Lab is a browser-based interactive engineering simulator where students, educators, and engineers explore renewable generation, storage, conversion, and network systems in 3D, adjust real SI-unit parameters, inject faults, inspect governing equations, and verify every output against published benchmarks.

---

## Core Capabilities

- **Interactive 3D Lab (`Three.js`)**: Orbit, zoom, cutaway shells, animated physical flows (wind streamlines, solar photon rays, hydraulic penstock flow, refrigerant loops, microgrid bus pulses), and click-to-inspect component picking.
- **Dedicated Web Worker Physics Engine (`src/physics/physicsWorker.ts`)**: Runs time-series buffering, fault timers, and differential equation solvers completely off the main rendering thread. Includes a typed client wrapper (`src/physics/engineClient.ts`) with automatic synchronous fallback if Web Workers are unavailable.
- **Explain Panel (`src/components/ExplainPanel.tsx`)**: Displays active governing equations, live parameter limits (highlighting values outside valid envelopes), Level 1–4 validation status, conservation balance residual, modelling assumptions, research references, and a **Predict, then run** prompt for each system.
- **Scenario Comparison & Faults**: Pin any run as `Run A`, overlay characteristic curves and side-by-side Sankey energy balances against live `Run B`, and inject disturbances (wind gust, grid trip, cloud transient, heat spike, power surge, coolant fault, EV demand surge, pipe blockage, water hammer, evaporator frost).
- **Live Graphs & Sankey Flow**: Accessible SVG energy-flow Sankey diagrams, characteristic physics curves (`P(v)`, single-diode `I–V`, `OCV/V vs SOC`, 24-hour dispatch, Francis efficiency, `COP vs Carnot`), and multi-channel time-series plots.
- **Share & Export**: URL-hash state sharing (`#s=...`), local baseline persistence, and timestamped CSV exports tagged with the model version, solver mode, and active parameters.

---

## Implemented Systems (Phases 1–3)

| System | Core Physics Model | Fidelity | Key Benchmarks |
| :--- | :--- | :--- | :--- |
| **Wind Turbine** | $C_p(\lambda,\beta)$ curve + pitch regulation + rotor inertia ODE ($J\frac{d\omega}{dt} = T_{\text{aero}} - T_{\text{gen}}$) + radius-scaled tip speed (80–95 m/s) | L1 / L2 | NREL 5 MW (11.4 m/s, 90 m hub), IEA 15 MW (10.59 m/s, 150 m hub), Betz ceiling |
| **Solar PV Array** | Single-diode 5-parameter Newton-Raphson solver + NOCT cell thermal model + inverter clipping | L1 | pvlib / De Soto fill factor, IEC 61215 thermal $V_{oc}$ drift |
| **Lithium-Ion Battery** | 2-RC Thevenin ECM + Arrhenius $R(T)$ + lumped thermal balance | L2 | PyBaMM / Chen2020 1C mid-SOC voltage, cold resistance surge |
| **Hybrid Microgrid** | Coupled Wind + PV + Battery + Load + Grid Tie bus dispatch + droop frequency response | L1 / L2 | Kirchhoff nodal closure, IEEE 1547 droop response |
| **Hydroelectric Station** | $P = \rho g Q H \eta$ + Darcy-Weisbach head loss + Joukowsky water hammer surge | L1 / L2 | Analytical $\rho gQH$, IEC 60193 Francis peak efficiency |
| **Heat Pump** | Vapour compression second-law COP vs Kelvin Carnot ceiling + pinch approach | L1 | EN 14511 A7/W35, TESPy R32 cold lift |
| **Steam Rankine Power Plant** | Subcritical, supercritical (>220.64 bar), and ultra-supercritical Rankine cycle balance | L1 | CoolProp / TESPy / ThermoPower efficiency regimes |
| **PEM Electrolyser** | Polarization curve ($V_{\text{rev}} + \eta_{\text{act}} + \eta_{\text{ohm}} + \eta_{\text{conc}}$) + Faraday's law $\text{H}_2$ yield | L1 / L2 | NREL/DOE H2A SEC (48–55 kWh/kg stack), $V_{\text{tn}} = 1.481\text{ V}$ |
| **PEM Fuel Cell** | Larminie & Dicks polarization curve + Faraday $\text{H}_2$ draw + waste heat balance | L1 / L2 | Larminie & Dicks Fig. 3.4, DOE PEMFC HHV efficiency window |

Every live system also declares typed **System Ports** (`electrical`, `fluid`, `heat`, `shaft`, `fuel`, `control`) visible directly in the **Explain** panel for future drag-and-drop builder composition.

The **Library** view displays the complete **Phase 1–5 System Catalogue** planned for future plug-in modules (wind wakes, CSP, geothermal, marine, Brayton/Otto cycles, nuclear point kinetics, fusion 0D concept, flow batteries, district heating, transmission grid, and national planning).

---

## Architecture

```text
src/
├── App.tsx                       # App shell, 3-zone header, playback dock, view router
├── components/
│   ├── ExplainPanel.tsx          # Governing equations, parameter limits, validation, Predict-then-run, references
│   ├── InspectorPanel.tsx        # Controls, Graphs, Explain, Faults tabs
│   ├── SankeyDiagram.tsx         # 3-column proportional energy flow SVG + residual
│   ├── PhysicsCharts.tsx         # Characteristic curve & live multi-channel time-series SVGs
│   ├── LibraryView.tsx           # Interactive 3D cards + full Phase 1–5 catalogue table
│   ├── CompareView.tsx           # Run A vs Run B delta table, overlaid curves, dual Sankey
│   └── ValidationView.tsx        # Level 1–4 validation matrix & citations
├── physics/
│   ├── types.ts                  # Module contracts, typed PortDef, ValidationInfo, SankeyData
│   ├── physicsWorker.ts          # Dedicated Web Worker solver & time-series ring buffer
│   ├── engineClient.ts           # Typed UI-to-Worker client with graceful fallback
│   ├── predictions.ts            # Curated "Predict, then run" learning challenges
│   ├── catalogue.ts              # Live registry + Phase 1–5 PRD catalogue
│   ├── wind.ts                   # Wind turbine (Cp curve + rotor inertia ODE)
│   ├── solarPv.ts                # Single-diode 5-parameter PV array
│   ├── battery.ts                # 2-RC Thevenin Li-ion battery pack
│   ├── microgrid.ts              # Coupled hybrid microgrid
│   ├── hydro.ts                  # Reservoir hydro + water hammer
│   ├── heatPump.ts               # Vapour compression heat pump
│   ├── steamPlant.ts             # Subcritical / supercritical / USC Rankine steam plant
│   ├── electrolyser.ts           # PEM water electrolyser (polarization + Faraday H₂)
│   └── fuelCell.ts               # PEM fuel cell (Larminie & Dicks polarization)
└── scene/
    ├── textures.ts               # Procedural PBR CanvasTextures (sRGB + anisotropy)
    ├── builders.ts               # Composite 3D models, cutaway interiors, animated flows
    └── EnergyViewport.tsx        # Stable Three.js renderer, RoomEnvironment, OrbitControls, raycasting
```

### Data Flow

```text
Parameters → Validation Limits → Web Worker Physics Solver (SI units, ODE sub-stepping)
                                        │
                          ┌─────────────┴─────────────┐
                          ▼                           ▼
                 Time-Series & Curves          3D Scene Signals
                 (Sankey, Plots, CSV)   (Motion, Cutaway, Thermal, Flow)
```

---

## Validation Policy

1. **Level 1 — Physics Bounds**: SI units, mass/energy balance closure, Betz and Carnot limits.
2. **Level 2 — Analytical Check**: Agreement with closed-form textbook equations.
3. **Level 3 — Tool Cross-Check**: Cross-checked against published reference tools (OpenFAST/NREL, IEA Task 37, pvlib, PyBaMM, PyPSA, IEC 60193, EN 14511).
4. **Level 4 — Measured Data**: Comparison with field SCADA or lab datasets (pending per model).

Models are released after passing Levels 1–3 with a target tolerance of ≤ 5% on headline outputs.

---

## Keyboard Shortcuts

- `Space` — Play / Pause simulation
- `H` — Hide / Show bottom playback dock
- `C` — Toggle cutaway view on the 3D model

---

## Local Development

```bash
npm install
npm run dev      # Start dev server on port 3000
npm run lint     # Type-check with TypeScript
npm run build    # Production Vite build
```

---

## Roadmap

- **Phase 1 (Proof)**: Wind, Solar PV, Battery, Explain panel, Web Worker physics, Predict-then-run. *(Done)*
- **Phase 2 (Connected)**: Microgrid, Hydro, Heat Pump, Steam Rankine *(Done)*; Pumped Hydro, Flywheel.
- **Phase 3 (Breadth)**: PEM Electrolyser, PEM Fuel Cell *(Done)*; drag-and-drop typed-port builder, wind wakes, gas cycles, geothermal, IEEE transmission grid.
- **Phase 4 (Advanced)**: Tidal/wave marine, nuclear point kinetics (textbook level), flow batteries, district heating, hydrogen/ammonia chains.
- **Phase 5 (Frontier)**: 0D fusion power balance concept, national energy cost optimisation.

---

## Non-Goals (v1)

Not intended for certified design work, live equipment control, full 3D CFD, neutron transport, or plasma simulation in the browser. Simulation outputs come strictly from deterministic physics models.
