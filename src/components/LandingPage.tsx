import {
  ArrowRight,
  Eye,
  Layers,
  Scissors,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SYSTEM_LIST, SYSTEM_MODULES } from '../physics/catalogue';
import { SYSTEM_FLOW_STAGES } from '../physics/flowStages';
import { SystemId } from '../physics/types';
import { EnergyViewport } from '../scene/EnergyViewport';

interface LandingPageProps {
  onEnterLab: (systemId?: SystemId) => void;
  onOpenLibrary: () => void;
  onOpenCompare: () => void;
  onOpenValidation: () => void;
}

const FEATURED_SYSTEMS: { id: SystemId; label: string; sliderId: string }[] = [
  { id: 'wind', label: 'Wind Turbine', sliderId: 'windSpeed' },
  { id: 'fuel-cell', label: 'PEM Fuel Cell', sliderId: 'currentDensity' },
  { id: 'nuclear', label: 'Nuclear PWR', sliderId: 'rodReactivityPcm' },
];

export function LandingPage({
  onEnterLab,
  onOpenLibrary,
  onOpenCompare,
  onOpenValidation,
}: LandingPageProps) {
  const [heroSystemId, setHeroSystemId] = useState<SystemId>('wind');
  const [cutaway, setCutaway] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [simClock, setSimClock] = useState(0);

  const heroModule = SYSTEM_MODULES[heroSystemId];
  const featuredMeta = FEATURED_SYSTEMS.find((f) => f.id === heroSystemId) ?? FEATURED_SYSTEMS[0];

  const [heroParams, setHeroParams] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    for (const p of SYSTEM_MODULES.wind.parameters) out[p.id] = p.defaultValue;
    return out;
  });

  // Reset parameters cleanly when switching hero showcase system
  const handlePickHeroSystem = (id: SystemId) => {
    const mod = SYSTEM_MODULES[id];
    const next: Record<string, number> = {};
    for (const p of mod.parameters) next[p.id] = p.defaultValue;
    setHeroSystemId(id);
    setHeroParams(next);
    setHoveredName(null);
    setActiveStageIdx(0);
  };

  // Gentle live tick so hero rotor / flows animate continuously
  useEffect(() => {
    const t = window.setInterval(() => setSimClock((c) => c + 0.08), 80);
    return () => window.clearInterval(t);
  }, []);

  const heroOutput = useMemo(() => {
    const st = heroModule.createInitialState(heroParams);
    st.t = simClock;
    if (heroSystemId === 'wind') {
      const ws = heroParams.windSpeed ?? 11;
      st.vars.rotorAngle = simClock * Math.max(0.6, ws * 0.28);
      st.vars.omega = Math.max(0.4, ws * 0.14);
    } else if (heroSystemId === 'nuclear') {
      st.vars.ang = simClock * 4;
    }
    return heroModule.step(st, heroParams, 0.05, []).output;
  }, [heroModule, heroParams, heroSystemId, simClock]);

  const heroSliderParam =
    heroModule.parameters.find((p) => p.id === featuredMeta.sliderId) ?? heroModule.parameters[0];
  const sliderVal = heroParams[heroSliderParam.id] ?? heroSliderParam.defaultValue;
  const stages = SYSTEM_FLOW_STAGES[heroSystemId] ?? [];

  const families = useMemo(
    () => [
      {
        name: 'Renewable generation',
        count: SYSTEM_LIST.filter((s) => s.family === 'Renewable generation').length,
        desc: 'Wind, solar PV, wakes, CSP, hydro, geothermal, tidal, wave, and biogas.',
        sampleId: 'wind' as SystemId,
      },
      {
        name: 'Thermal and nuclear',
        count: SYSTEM_LIST.filter((s) => s.family === 'Thermal and nuclear').length,
        desc: 'Rankine steam, Brayton CCGT, Otto/Diesel engines, CHP/ORC, PWR fission, and fusion.',
        sampleId: 'nuclear' as SystemId,
      },
      {
        name: 'Storage and fuels',
        count: SYSTEM_LIST.filter((s) => s.family === 'Storage and fuels').length,
        desc: 'Li-ion ECM, electrolyser, fuel cell, pumped hydro, flywheel, molten salt, VRFB, and NH₃.',
        sampleId: 'fuel-cell' as SystemId,
      },
      {
        name: 'Networks, conversion and demand',
        count: SYSTEM_LIST.filter((s) => s.family === 'Networks, conversion and demand').length,
        desc: 'Hybrid microgrid, heat pumps, 230 kV swing equation, building/EV, district heat, and planning.',
        sampleId: 'microgrid' as SystemId,
      },
    ],
    [],
  );

  return (
    <div className="lab-scroll min-h-screen w-full overflow-y-auto bg-[#f4f6f9] text-slate-900">
      {/* Clean 3-Zone Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-6 border-b border-slate-200 bg-white/95 px-6">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Urja Lab
        </span>
        <nav className="hidden items-center gap-6 sm:flex" aria-label="Primary">
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Library
          </button>
          <button
            type="button"
            onClick={() => onEnterLab(heroSystemId)}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Lab
          </button>
          <button
            type="button"
            onClick={onOpenCompare}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Compare
          </button>
          <button
            type="button"
            onClick={onOpenValidation}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Validation
          </button>
        </nav>
        <button
          type="button"
          onClick={() => onEnterLab(heroSystemId)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap"
        >
          Open Dashboard
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Hero Split: Editorial Copy + Live Interactive 3D System */}
      <section className="mx-auto max-w-7xl px-6 pt-10 pb-12 lg:pt-14">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left: Story, Live Mini-Control, CTAs */}
          <div className="lg:col-span-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Interactive 3D Energy Systems Lab
            </div>
            <h1 className="mt-2.5 text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl" style={{ textWrap: 'balance' }}>
              See it, change it, understand why.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              Explore <strong>30 physics-backed 3D energy systems</strong> directly in your browser. Hover any component to identify it, slice shells open with live cutaways, inspect fuels and physical states at every stage, and compare variations side by side.
            </p>

            {/* Live Hero Interactive Control Card */}
            <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-700">
                  Try it live right here:
                </div>
                <div className="flex items-center gap-1">
                  {FEATURED_SYSTEMS.map((fs) => {
                    const active = heroSystemId === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => handlePickHeroSystem(fs.id)}
                        className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {fs.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3.5 space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <label htmlFor="hero-live-slider" className="font-medium text-slate-800">
                    {heroSliderParam.label}{' '}
                    <span className="font-serif italic text-slate-500">({heroSliderParam.symbol})</span>
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-700">
                    {sliderVal} {heroSliderParam.unit}
                  </span>
                </div>
                <input
                  id="hero-live-slider"
                  type="range"
                  min={heroSliderParam.min}
                  max={heroSliderParam.max}
                  step={heroSliderParam.step}
                  value={sliderVal}
                  onChange={(e) =>
                    setHeroParams((prev) => ({
                      ...prev,
                      [heroSliderParam.id]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                {heroOutput.headline.slice(0, 2).map((m) => (
                  <div key={m.id}>
                    <div className="text-[10.5px] text-slate-500">{m.label}</div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                      {m.value.toFixed(m.precision ?? 2)}{' '}
                      <span className="text-[11px] font-normal text-slate-500">
                        {m.unit === '—' ? '' : m.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Primary CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onEnterLab(heroSystemId)}
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 cursor-pointer"
              >
                Launch Full Lab Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer"
              >
                Browse All 30 Systems
              </button>
            </div>
          </div>

          {/* Right: Live Interactive 3D Showcase Canvas */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-[#eaeff4] shadow-md">
              <div className="relative h-[430px] w-full sm:h-[500px]">
                <EnergyViewport
                  systemId={heroSystemId}
                  parts={heroModule.parts}
                  signals={heroOutput.signals}
                  selectedPartId={null}
                  cutaway={cutaway}
                  showFlows={showFlows}
                  playing
                  resetToken={0}
                  focusTarget={null}
                  onSelectPart={(pid) => {
                    if (pid) {
                      const found = heroModule.parts.find((p) => p.id === pid);
                      setHoveredName(found ? found.name : null);
                    } else {
                      setHoveredName(null);
                    }
                  }}
                  onOpenCutout={() => onEnterLab(heroSystemId)}
                />

                {/* Top-left live indicator */}
                <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs">
                  {heroModule.name} · Drag to orbit · Hover any part
                  {hoveredName && (
                    <span className="ml-2 font-semibold text-blue-700">· {hoveredName}</span>
                  )}
                </div>

                {/* Top-right view toggles */}
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCutaway((c) => !c)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                      cutaway
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <Scissors className="h-3 w-3" />
                    Cutaway
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFlows((f) => !f)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                      showFlows
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    Flows
                  </button>
                </div>
              </div>

              {/* Interactive Medium, Fuel & Phase-Change Stage Bar */}
              <div className="border-t border-slate-200 bg-white">
                <div className="flex items-center gap-1.5 overflow-x-auto px-3.5 py-2.5">
                  {stages.map((fs, i, arr) => {
                    const selected = i === activeStageIdx;
                    return (
                      <div key={`${fs.stage}-${i}`} className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onMouseEnter={() => setActiveStageIdx(i)}
                          onClick={() => setActiveStageIdx(i)}
                          className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10.5px] whitespace-nowrap cursor-pointer transition-colors ${
                            selected
                              ? 'border-blue-600 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: fs.color }}
                          />
                          <span className="font-semibold">{fs.medium}</span>
                          <span className="text-slate-400">·</span>
                          <span className={selected ? 'text-blue-700' : 'text-slate-600'}>{fs.state}</span>
                        </button>
                        {i < arr.length - 1 && (
                          <span className="text-[11px] font-bold text-slate-400">→</span>
                        )}
                      </div>
                    );
                  })}
                </div>
                {stages[activeStageIdx] && (() => {
                  const s = stages[activeStageIdx];
                  return (
                    <div className="grid grid-cols-1 gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-[11px] leading-snug sm:grid-cols-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Step {activeStageIdx + 1} Fuel / In
                        </span>
                        <div className="mt-0.5 text-slate-800">{s.fuelIn}</div>
                      </div>
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                          What Changed After Phase
                        </span>
                        <div className="mt-0.5 text-slate-900">{s.whatChanged}</div>
                      </div>
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                          Flowing Out / Next
                        </span>
                        <div className="mt-0.5 text-slate-800">
                          {s.transitionToNext ? `${s.transitionToNext} →` : s.fuelOut}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Key Capabilities Strip */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-6 py-12 md:grid-cols-3">
          <div>
            <Layers className="h-5 w-5 text-blue-700" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">Zoomed Cutaway Inspection</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Double-click any component to open an enlarged interactive cutaway window showing its interior parts, hover labels, active fuel/fluid state, and governing equations.
            </p>
          </div>
          <div>
            <SlidersHorizontal className="h-5 w-5 text-teal-700" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">Side-by-Side Variations</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Modify Variation A (Nominal) and Variation B (Custom) on any system side by side with instant deltas, overlaid characteristic curves, and dual Sankey diagrams.
            </p>
          </div>
          <div>
            <Eye className="h-5 w-5 text-amber-700" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">Documented & Verified Physics</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              All 30 systems execute deterministic SI-unit equations inside a dedicated Web Worker with exact energy closure checks and Level 1–4 validation benchmarks.
            </p>
          </div>
        </div>
      </section>

      {/* Four System Families */}
      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">Complete 30-System Catalogue</h2>
            <p className="mt-1 text-xs text-slate-600">Jump straight into any family inside the Lab dashboard.</p>
          </div>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            View all 30 systems →
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {families.map((fam) => (
            <button
              key={fam.name}
              type="button"
              onClick={() => onEnterLab(fam.sampleId)}
              className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-500 cursor-pointer"
            >
              <div>
                <div className="font-mono text-[11px] font-medium text-blue-700">{fam.count} live models</div>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{fam.name}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{fam.desc}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 group-hover:text-blue-700">
                Launch family <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
