import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  Flame,
  Gauge,
  Pause,
  Play,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import imgNetworks from '../assets/images/family_networks_demand_1798759873109.jpg';
import imgRenewables from '../assets/images/family_renewables_1798759872443.jpg';
import imgStorage from '../assets/images/family_storage_hydrogen_1798759873995.jpg';
import imgThermal from '../assets/images/family_thermal_nuclear_1798759873007.jpg';
import { getWeatherProfile, simulateBuilder24h } from '../physics/builderDispatch';
import { STARTER_BLUEPRINTS } from '../physics/builderEngine';
import { SYSTEM_LIST, SYSTEM_MODULES } from '../physics/catalogue';
import { SYSTEM_FLOW_STAGES } from '../physics/flowStages';
import {
  DEFAULT_ECON_ASSUMPTIONS,
  DEFAULT_MONTE_CARLO_CONFIG,
  evaluateNetworkEconomics,
  runMonteCarloSimulation,
} from '../physics/technoEconomics';
import { SystemId } from '../physics/types';
import { EnergyViewport } from '../scene/EnergyViewport';
import { OverlayMode } from '../scene/thermalMap';
import { EnergyCarrier, HeroEnergyFlowCanvas } from './HeroEnergyFlowCanvas';
import { HeroMiniPreviewCards, MiniPreviewSelection } from './HeroMiniPreviewCards';
import { UrjaLabLogo } from './UrjaLabLogo';

interface LandingPageProps {
  onEnterLab: (systemId?: SystemId, initialOverlay?: OverlayMode, initialParams?: Record<string, number>) => void;
  onOpenBuilder: () => void;
  onOpenLibrary: () => void;
  onOpenCompare: () => void;
  onOpenValidation: () => void;
}

const CAROUSEL_INTERVAL_MS = 7500;

const FEATURED_SYSTEMS: {
  id: SystemId;
  label: string;
  familyShort: string;
  sliderId: string;
  carrier: EnergyCarrier;
  note: string;
}[] = [
  { id: 'wind', label: 'Wind Turbine', familyShort: 'Renewables', sliderId: 'windSpeed', carrier: 'electric', note: 'BEM aerodynamics & torque balance' },
  { id: 'solar-pv', label: 'Solar PV', familyShort: 'Renewables', sliderId: 'ghi', carrier: 'electric', note: 'Single-diode I–V & thermal derate' },
  { id: 'gas-turbine', label: 'Gas Turbine', familyShort: 'Thermal', sliderId: 'titC', carrier: 'thermal', note: 'Brayton cycle & HRSG heat recovery' },
  { id: 'nuclear', label: 'Nuclear PWR', familyShort: 'Nuclear', sliderId: 'rodReactivityPcm', carrier: 'thermal', note: 'Point kinetics & core thermal loop' },
  { id: 'fuel-cell', label: 'PEM Fuel Cell', familyShort: 'Hydrogen', sliderId: 'currentDensity', carrier: 'fluid', note: 'Nernst voltage & activation loss' },
  { id: 'battery', label: 'Li-ion Battery', familyShort: 'Storage', sliderId: 'cRate', carrier: 'fluid', note: 'ECM polarization & thermal rise' },
];

const CARRIER_META: Record<EnergyCarrier, { label: string; colorClass: string; swatchHex: string }> = {
  electric: { label: 'Electric flow', colorClass: 'text-blue-700', swatchHex: '#1d4ed8' },
  thermal: { label: 'Thermal flux', colorClass: 'text-orange-700', swatchHex: '#ea580c' },
  fluid: { label: 'H₂ / Storage', colorClass: 'text-teal-700', swatchHex: '#0d9488' },
};

export function LandingPage({
  onEnterLab,
  onOpenBuilder,
  onOpenLibrary,
  onOpenCompare,
  onOpenValidation,
}: LandingPageProps) {
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const [heroSystemId, setHeroSystemId] = useState<SystemId>('wind');
  const [cutaway, setCutaway] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('thermal');
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [simClock, setSimClock] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [carouselProgress, setCarouselProgress] = useState(0);

  const heroModule = SYSTEM_MODULES[heroSystemId];
  const featuredIdx = Math.max(0, FEATURED_SYSTEMS.findIndex((f) => f.id === heroSystemId));
  const featuredMeta = FEATURED_SYSTEMS[featuredIdx] ?? FEATURED_SYSTEMS[0];

  const [heroParams, setHeroParams] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    for (const p of SYSTEM_MODULES.wind.parameters) out[p.id] = p.defaultValue;
    return out;
  });

  const handlePickHeroSystem = useCallback((id: SystemId, keepAuto?: boolean) => {
    const mod = SYSTEM_MODULES[id];
    const next: Record<string, number> = {};
    for (const p of mod.parameters) next[p.id] = p.defaultValue;
    setHeroSystemId(id);
    setHeroParams(next);
    setHoveredName(null);
    setActiveStageIdx(0);
    setCarouselProgress(0);
    if (!keepAuto) {
      setAutoRotate(false);
    }
  }, []);

  const handleSyncMiniPreview = useCallback((sel: MiniPreviewSelection) => {
    setHeroSystemId(sel.systemId);
    setHeroParams({ ...sel.params });
    setHoveredName(null);
    setActiveStageIdx(0);
    setCarouselProgress(0);
    setAutoRotate(false);
  }, []);

  const stepCarousel = useCallback(
    (delta: number) => {
      const nextIdx = (featuredIdx + delta + FEATURED_SYSTEMS.length) % FEATURED_SYSTEMS.length;
      handlePickHeroSystem(FEATURED_SYSTEMS[nextIdx].id, false);
    },
    [featuredIdx, handlePickHeroSystem],
  );

  // Respect prefers-reduced-motion for auto-rotation default
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAutoRotate(false);
    }
  }, []);

  // Gentle live animation tick for hero rotor, flows, and thermal map
  useEffect(() => {
    const t = window.setInterval(() => setSimClock((c) => c + 0.08), 80);
    return () => window.clearInterval(t);
  }, []);

  // Auto-rotating live system preview carousel timer
  const carouselElapsedRef = useRef(0);
  useEffect(() => {
    carouselElapsedRef.current = 0;
    setCarouselProgress(0);
  }, [heroSystemId, autoRotate]);

  useEffect(() => {
    if (!autoRotate || hoverPaused) return;
    const stepMs = 100;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      carouselElapsedRef.current += stepMs;
      const ratio = carouselElapsedRef.current / CAROUSEL_INTERVAL_MS;
      if (ratio >= 1) {
        carouselElapsedRef.current = 0;
        setCarouselProgress(0);
        const nextIdx = (featuredIdx + 1) % FEATURED_SYSTEMS.length;
        handlePickHeroSystem(FEATURED_SYSTEMS[nextIdx].id, true);
      } else {
        setCarouselProgress(ratio);
      }
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [autoRotate, hoverPaused, featuredIdx, handlePickHeroSystem]);

  const heroOutput = useMemo(() => {
    const st = heroModule.createInitialState(heroParams);
    st.t = simClock;
    if (heroSystemId === 'wind') {
      const ws = heroParams.windSpeed ?? 11;
      st.vars.rotorAngle = simClock * Math.max(0.6, ws * 0.28);
      st.vars.omega = Math.max(0.4, ws * 0.14);
    } else if (heroSystemId === 'nuclear' || heroSystemId === 'gas-turbine') {
      st.vars.ang = simClock * 4;
    }
    return heroModule.step(st, heroParams, 0.05, []).output;
  }, [heroModule, heroParams, heroSystemId, simClock]);

  const heroSliderParam =
    heroModule.parameters.find((p) => p.id === featuredMeta.sliderId) ?? heroModule.parameters[0];
  const sliderVal = heroParams[heroSliderParam.id] ?? heroSliderParam.defaultValue;
  const sliderNorm =
    heroSliderParam.max > heroSliderParam.min
      ? (sliderVal - heroSliderParam.min) / (heroSliderParam.max - heroSliderParam.min)
      : 0.5;
  const stages = SYSTEM_FLOW_STAGES[heroSystemId] ?? [];

  // Genuine computed preview from the Builder & Project Finance engine (zero mock data)
  const financePreview = useMemo(() => {
    const bp = STARTER_BLUEPRINTS[2] ?? STARTER_BLUEPRINTS[0]; // Clean Grid Reserve
    const prof = getWeatherProfile('summer-peak');
    const sim = simulateBuilder24h(bp.nodes, bp.edges, prof);
    const econ = evaluateNetworkEconomics(bp.nodes, bp.edges, sim, DEFAULT_ECON_ASSUMPTIONS);
    const mc = runMonteCarloSimulation(econ, DEFAULT_ECON_ASSUMPTIONS, {
      ...DEFAULT_MONTE_CARLO_CONFIG,
      trials: 500,
    });
    return { name: bp.name, econ, mc };
  }, []);

  const families = useMemo(
    () => [
      {
        name: 'Renewable generation',
        count: SYSTEM_LIST.filter((s) => s.family === 'Renewable generation').length,
        desc: 'Wind turbines, wakes, solar PV, CSP towers, hydro, geothermal, tidal, wave, and biogas.',
        sampleId: 'wind' as SystemId,
        image: imgRenewables,
        alt: 'Offshore wind turbines beside utility-scale floating solar PV panels in morning coastal light',
      },
      {
        name: 'Thermal and nuclear',
        count: SYSTEM_LIST.filter((s) => s.family === 'Thermal and nuclear').length,
        desc: 'Rankine steam, Brayton CCGT, Otto/Diesel engines, CHP/ORC, PWR fission, and tokamak fusion.',
        sampleId: 'nuclear' as SystemId,
        image: imgThermal,
        alt: 'Cutaway architectural view of a modern stainless steel steam turbine hall and piping manifolds',
      },
      {
        name: 'Storage and fuels',
        count: SYSTEM_LIST.filter((s) => s.family === 'Storage and fuels').length,
        desc: 'Li-ion ECM, PEM electrolyser, fuel cells, pumped hydro, flywheel, molten salt, VRFB, and NH₃.',
        sampleId: 'fuel-cell' as SystemId,
        image: imgStorage,
        alt: 'Grid-scale lithium-ion battery enclosures beside white PEM hydrogen electrolyser stacks',
      },
      {
        name: 'Networks and demand',
        count: SYSTEM_LIST.filter((s) => s.family === 'Networks, conversion and demand').length,
        desc: 'Hybrid microgrids, heat pumps, 230 kV swing equation, building/EV loads, and district heat.',
        sampleId: 'microgrid' as SystemId,
        image: imgNetworks,
        alt: 'High-voltage 230 kV electrical substation, district heating manifolds, and campus microgrid buildings',
      },
    ],
    [],
  );

  // Mini SVG geometry for Carbon Price vs LCOE preview
  const sweepMax = Math.max(
    140,
    ...financePreview.econ.carbonSweep.map((p) => Math.max(p.buildLcoe, p.fossilLcoe)),
  );
  const sweepPath = (key: 'buildLcoe' | 'fossilLcoe') =>
    financePreview.econ.carbonSweep
      .map((p, i) => {
        const x = 18 + (p.price / 250) * 264;
        const y = 104 - (p[key] / sweepMax) * 84;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  const histMax = Math.max(1, ...financePreview.mc.npv.histogram.map((b) => b.count));

  return (
    <div className="lab-scroll min-h-screen w-full overflow-y-auto bg-[#f4f6f9] text-slate-900">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-8 border-b border-slate-200/85 bg-white/90 px-6 backdrop-blur-md">
        <div className="shrink-0 whitespace-nowrap">
          <UrjaLabLogo size={28} />
        </div>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
          <button
            type="button"
            onClick={() => onEnterLab(heroSystemId)}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
          >
            3D Lab
          </button>
          <button
            type="button"
            onClick={onOpenBuilder}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
          >
            Builder
          </button>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
          >
            Library
          </button>
          <button
            type="button"
            onClick={onOpenCompare}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
          >
            Compare
          </button>
          <button
            type="button"
            onClick={onOpenValidation}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
          >
            Validation
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onEnterLab(heroSystemId)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Lab
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Hero Split Section with Atmospheric Studio CAD Grid + Interactive Particle Energy Flow Canvas */}
      <section
        ref={heroSectionRef}
        className="cad-hero-surface relative overflow-hidden border-b border-slate-200/90"
      >
        <HeroEnergyFlowCanvas
          containerRef={heroSectionRef}
          accentCarrier={featuredMeta.carrier}
          intensity={sliderNorm}
          overlayMode={overlayMode}
        />

        <div className="relative z-10 mx-auto max-w-[1380px] px-6 pt-10 pb-10 lg:pt-12 lg:pb-12">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Left Column: Editorial Headline + Live Interactive Control Deck */}
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  Interactive 3D Energy Engineering Workbench
                </p>
                <h1
                  className="mt-3 text-[clamp(2.35rem,4.1vw,3.65rem)] font-bold leading-[1.06] tracking-tight text-slate-900"
                  style={{ textWrap: 'balance' }}
                >
                  Model, wire, and price real energy physics.
                </h1>
                <p className="mt-4 max-w-[54ch] text-[15px] leading-relaxed text-slate-600">
                  Inspect 30 deterministic 3D energy systems with live thermal and stress cutaways,
                  couple them with typed ports across a 24-hour dispatch cycle, and stress-test
                  20-year cashflows with Monte Carlo risk analysis.
                </p>

                {/* Primary + Secondary CTAs */}
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onEnterLab(heroSystemId, overlayMode)}
                    className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    Launch 3D Lab
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenBuilder}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-blue-500 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                  >
                    Open System Builder
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>
                {/* Interactive Engineering Badge Highlights */}
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onOpenLibrary}
                    className="group flex items-center gap-2 rounded-md border border-slate-200/90 bg-white/90 px-2.5 py-2 text-left transition-colors hover:border-blue-400 cursor-pointer"
                  >
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold text-slate-900">SI-Unit Solvers</div>
                      <div className="truncate text-[10px] text-slate-500">30 Web Worker models</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenValidation}
                    className="group flex items-center gap-2 rounded-md border border-slate-200/90 bg-white/90 px-2.5 py-2 text-left transition-colors hover:border-teal-500 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold text-slate-900">Conservation Checks</div>
                      <div className="truncate text-[10px] text-slate-500">1st-law residual proofs</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayMode((o) => (o === 'thermal' ? 'stress' : o === 'stress' ? 'off' : 'thermal'))}
                    className="group flex items-center gap-2 rounded-md border border-slate-200/90 bg-white/90 px-2.5 py-2 text-left transition-colors hover:border-orange-400 cursor-pointer"
                  >
                    <Flame className="h-3.5 w-3.5 shrink-0 text-orange-600" />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold text-slate-900">Live Field Overlays</div>
                      <div className="truncate text-[10px] text-slate-500">Thermal & yield stress</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenBuilder}
                    className="group flex items-center gap-2 rounded-md border border-slate-200/90 bg-white/90 px-2.5 py-2 text-left transition-colors hover:border-blue-400 cursor-pointer"
                  >
                    <TrendingUp className="h-3.5 w-3.5 shrink-0 text-slate-800" />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold text-slate-900">20-Yr Project Finance</div>
                      <div className="truncate text-[10px] text-slate-500">DSCR & Monte Carlo</div>
                    </div>
                  </button>
                </div>
              </div>

                {/* Live Rotating System Preview Carousel Control Deck */}
              <div
                onMouseEnter={() => setHoverPaused(true)}
                onMouseLeave={() => setHoverPaused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') stepCarousel(-1);
                  if (e.key === 'ArrowRight') stepCarousel(1);
                }}
                tabIndex={-1}
                className="studio-card relative mt-6 overflow-hidden rounded-xl p-5 backdrop-blur-sm"
              >
                {/* Smooth compositor-only carousel progress bar */}
                <div className="absolute inset-x-0 top-0 h-[2.5px] bg-slate-100" aria-hidden="true">
                  <div
                    className="h-full origin-left transition-transform duration-100 ease-linear"
                    style={{
                      transform: `scaleX(${autoRotate ? carouselProgress : 1})`,
                      backgroundColor: CARRIER_META[featuredMeta.carrier].swatchHex,
                      opacity: autoRotate ? 0.9 : 0.25,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                        Live preview carousel
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-slate-400">
                        {featuredIdx + 1} / {FEATURED_SYSTEMS.length}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {featuredMeta.familyShort} · {featuredMeta.note}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => stepCarousel(-1)}
                      aria-label="Previous energy system"
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoRotate((r) => !r);
                        setCarouselProgress(0);
                      }}
                      aria-label={autoRotate ? 'Pause auto-rotation' : 'Resume auto-rotation'}
                      className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        autoRotate
                          ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                          : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {autoRotate ? 'Auto' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => stepCarousel(1)}
                      aria-label="Next energy system"
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 cursor-pointer"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* System Carousel Selector (6 systems across all 4 engineering families) */}
                <div className="mt-3 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1 sm:grid-cols-3">
                  {FEATURED_SYSTEMS.map((fs) => {
                    const active = heroSystemId === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => handlePickHeroSystem(fs.id, false)}
                        className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: active ? CARRIER_META[fs.carrier].swatchHex : '#cbd5e1',
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{fs.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Live Parameter Slider */}
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <label htmlFor="hero-live-slider" className="font-medium text-slate-800">
                      {heroSliderParam.label}{' '}
                      <span className="font-serif italic text-slate-500">
                        ({heroSliderParam.symbol})
                      </span>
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
                    className="lab-slider"
                  />
                </div>

                {/* Headline Outputs */}
                <div className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-100 pt-3.5">
                  {heroOutput.headline.slice(0, 2).map((m) => (
                    <div key={m.id}>
                      <div className="text-[11px] text-slate-500">{m.label}</div>
                      <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                        {m.value.toFixed(m.precision ?? 2)}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          {m.unit === '—' ? '' : m.unit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Quick Live Viewport Overlay Toggles */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => setCutaway((c) => !c)}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      cutaway
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Scissors className="h-3 w-3" />
                    Cutaway
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayMode((o) => (o === 'thermal' ? 'off' : 'thermal'))}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      overlayMode === 'thermal'
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Flame className="h-3 w-3" />
                    Thermal
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayMode((o) => (o === 'stress' ? 'off' : 'stress'))}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      overlayMode === 'stress'
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Gauge className="h-3 w-3" />
                    Stress
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFlows((f) => !f)}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      showFlows
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    Flows
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Live Interactive 3D Viewport */}
            <div
              onMouseEnter={() => setHoverPaused(true)}
              onMouseLeave={() => setHoverPaused(false)}
              className="studio-bezel flex flex-col overflow-hidden rounded-xl border border-slate-300/90 bg-[#eaeff4] lg:col-span-7"
            >
              <div className="relative min-h-[420px] flex-1 w-full sm:min-h-[490px]">
                <EnergyViewport
                  systemId={heroSystemId}
                  parts={heroModule.parts}
                  signals={heroOutput.signals}
                  selectedPartId={null}
                  cutaway={cutaway}
                  showFlows={showFlows}
                  overlayMode={overlayMode}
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
                  onOpenCutout={() => onEnterLab(heroSystemId, overlayMode)}
                />

                {/* Minimal unboxed top-left viewport caption */}
                <div className="pointer-events-none absolute top-3 left-3 rounded border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] text-slate-700">
                  <span className="font-semibold text-slate-900">{heroModule.name}</span>
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                  <span className={CARRIER_META[featuredMeta.carrier].colorClass}>
                    {CARRIER_META[featuredMeta.carrier].label}
                  </span>
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                  <span>Drag to orbit</span>
                  {hoveredName && (
                    <>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                      <span className="font-medium text-blue-700">{hoveredName}</span>
                    </>
                  )}
                </div>

                {/* Clickable bottom-right carousel step dots */}
                <div className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded border border-slate-200 bg-white/92 px-2 py-1">
                  {FEATURED_SYSTEMS.map((fs) => {
                    const active = heroSystemId === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => handlePickHeroSystem(fs.id, false)}
                        aria-label={`Preview ${fs.label}`}
                        title={fs.label}
                        className="h-2 rounded-full transition-all duration-200 cursor-pointer"
                        style={{
                          width: active ? 18 : 7,
                          backgroundColor: active ? CARRIER_META[fs.carrier].swatchHex : '#cbd5e1',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Interactive Process & Phase-Change Ribbon */}
              <div className="border-t border-slate-200 bg-white">
                <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-2.5">
                  {stages.map((fs, i, arr) => {
                    const selected = i === activeStageIdx;
                    return (
                      <div key={`${fs.stage}-${i}`} className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onMouseEnter={() => setActiveStageIdx(i)}
                          onClick={() => setActiveStageIdx(i)}
                          className={`rounded border px-2.5 py-1 text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                            selected
                              ? 'border-blue-700 bg-blue-50 font-semibold text-blue-900'
                              : 'border-slate-200 bg-slate-50 font-medium text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {fs.medium}
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                          <span className={selected ? 'text-blue-700 font-normal' : 'text-slate-500 font-normal'}>
                            {fs.state}
                          </span>
                        </button>
                        {i < arr.length - 1 && (
                          <span className="text-xs text-slate-400" aria-hidden="true">→</span>
                        )}
                      </div>
                    );
                  })}
                </div>
                {stages[activeStageIdx] && (() => {
                  const s = stages[activeStageIdx];
                  return (
                    <div className="grid grid-cols-1 gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-[11.5px] leading-snug sm:grid-cols-3">
                      <div>
                        <div className="text-[10.5px] font-medium text-slate-500">
                          Stage {activeStageIdx + 1} input
                        </div>
                        <div className="mt-0.5 text-slate-800">{s.fuelIn}</div>
                      </div>
                      <div>
                        <div className="text-[10.5px] font-medium text-teal-700">
                          Physical change
                        </div>
                        <div className="mt-0.5 text-slate-900">{s.whatChanged}</div>
                      </div>
                      <div>
                        <div className="text-[10.5px] font-medium text-blue-700">
                          Output / next stage
                        </div>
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

          {/* Interactive Mini-Preview Cards for instant parameter testing */}
          <HeroMiniPreviewCards
            activeHeroSystemId={heroSystemId}
            onSyncToHero={handleSyncMiniPreview}
            onOpenInLab={(sel) => onEnterLab(sel.systemId, overlayMode, sel.params)}
          />

          {/* Subtle interactive canvas carrier legend + 4 crisp proof metrics */}
          <div className="mt-7 border-t border-slate-200 pt-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>Move cursor across the backdrop to deflect carrier flow lines · click empty canvas to pulse</span>
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-blue-700" aria-hidden="true" />
                  Electric
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-orange-600" aria-hidden="true" />
                  Thermal
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-teal-600" aria-hidden="true" />
                  H₂ & Storage
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-slate-900">30</div>
                <div className="mt-0.5 text-xs text-slate-600">
                  Live 3D systems · Web Worker SI solvers
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-slate-900">80</div>
                <div className="mt-0.5 text-xs text-slate-600">
                  Inspectable sub-parts · cutaway & callouts
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-blue-700">24 hr</div>
                <div className="mt-0.5 text-xs text-slate-600">
                  Weather & demand dispatch with storage SOC
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-teal-700">20 yr</div>
                <div className="mt-0.5 text-xs text-slate-600">
                  Monthly cashflow, DSCR & Monte Carlo risk
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Workflow Bento: Everything Urja Lab Unlocks */}
      <section className="mx-auto max-w-[1380px] px-6 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              End-to-end engineering workflow
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              From internal physics to bankable risk.
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-600">
            One seamless environment connects 3D mechanical inspection, coupled multi-carrier
            networks, and 20-year project finance.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* 01. Live Thermal & Stress Cutaways */}
          <div className="studio-card studio-card-hover flex flex-col justify-between rounded-xl p-6 lg:col-span-7">
            <div>
              <div className="text-xs font-mono text-slate-500">01. Spatial inspection</div>
              <h3 className="mt-1.5 text-xl font-semibold text-slate-900">
                Cutaways with live temperature & stress fields
              </h3>
              <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-slate-600">
                Slice casings open to see interior rotors, cores, membranes, and heat exchangers.
                Switch between calibrated °C thermal maps and % yield stress overlays that react
                immediately under peak loads and injected faults.
              </p>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onEnterLab('gas-turbine', 'thermal')}
                className="group rounded-md border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-orange-400 cursor-pointer"
              >
                <Flame className="h-4 w-4 text-orange-600" />
                <div className="mt-2 text-xs font-semibold text-slate-900">Gas Turbine · Thermal</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Combustor & blade hotspot gradient
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full" style={{ background: 'linear-gradient(90deg, #1d4ed8, #0d9488, #f59e0b, #dc2626)' }} />
              </button>
              <button
                type="button"
                onClick={() => onEnterLab('wind', 'stress')}
                className="group rounded-md border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-blue-400 cursor-pointer"
              >
                <Gauge className="h-4 w-4 text-blue-700" />
                <div className="mt-2 text-xs font-semibold text-slate-900">Wind Rotor · Stress</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Shaft torque & blade root yield %
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full" style={{ background: 'linear-gradient(90deg, #0d9488, #3b82f6, #f59e0b, #dc2626)' }} />
              </button>
              <button
                type="button"
                onClick={onOpenCompare}
                className="group rounded-md border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-teal-500 cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4 text-teal-700" />
                <div className="mt-2 text-xs font-semibold text-slate-900">A/B Variations</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Dual Sankey & overlaid curves
                </div>
                <div className="mt-2 flex items-center gap-1 text-[11px] font-medium text-teal-700">
                  Open Compare <ArrowRight className="h-3 w-3" />
                </div>
              </button>
            </div>
          </div>

          {/* 02. Typed-Port System Builder */}
          <div className="studio-card studio-card-hover flex flex-col justify-between rounded-xl p-6 lg:col-span-5">
            <div>
              <div className="text-xs font-mono text-slate-500">02. Coupled networks</div>
              <h3 className="mt-1.5 text-xl font-semibold text-slate-900">
                Typed-port System Builder
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Wire electrical, heat, fluid, shaft, and fuel ports across any of the 30 systems,
                play back custom 24-hour weather curves, auto-size overloaded links, and export
                printable reports.
              </p>
            </div>

            {/* Clean Inline Schematic Diagram */}
            <div className="mt-5 rounded-md border border-slate-200 bg-[#eaeff4] p-3">
              <svg viewBox="0 0 360 118" className="h-[112px] w-full" aria-label="Typed-port energy network schematic">
                {/* Edges */}
                <path d="M 96 34 C 128 34, 128 58, 154 58" fill="none" stroke="#1d4ed8" strokeWidth={2.2} />
                <path d="M 96 86 C 128 86, 128 66, 154 66" fill="none" stroke="#0d9488" strokeWidth={2.2} />
                <path d="M 226 56 C 248 56, 248 34, 266 34" fill="none" stroke="#1d4ed8" strokeWidth={2.2} />
                <path d="M 226 68 C 248 68, 248 86, 266 86" fill="none" stroke="#ea580c" strokeWidth={2.2} />
                {/* Nodes */}
                <rect x="8" y="16" width="88" height="36" rx="5" fill="#ffffff" stroke="#cbd5e1" />
                <text x="52" y="38" textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold">Wind Farm</text>
                <rect x="8" y="68" width="88" height="36" rx="5" fill="#ffffff" stroke="#cbd5e1" />
                <text x="52" y="90" textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold">Battery</text>
                <rect x="154" y="42" width="72" height="40" rx="5" fill="#1d4ed8" />
                <text x="190" y="66" textAnchor="middle" className="fill-white text-[10px] font-semibold">Electrolyser</text>
                <rect x="266" y="16" width="86" height="36" rx="5" fill="#ffffff" stroke="#cbd5e1" />
                <text x="309" y="38" textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold">Microgrid</text>
                <rect x="266" y="68" width="86" height="36" rx="5" fill="#ffffff" stroke="#cbd5e1" />
                <text x="309" y="90" textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold">District Heat</text>
                {/* Port dots */}
                <circle cx="96" cy="34" r="3.5" fill="#1d4ed8" />
                <circle cx="96" cy="86" r="3.5" fill="#0d9488" />
                <circle cx="226" cy="56" r="3.5" fill="#1d4ed8" />
                <circle cx="226" cy="68" r="3.5" fill="#ea580c" />
              </svg>
            </div>

            <button
              type="button"
              onClick={onOpenBuilder}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer self-start"
            >
              Launch System Builder
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 03. Live Techno-Economics, 20-Yr DSCR & Monte Carlo Preview */}
          <div className="studio-card rounded-xl p-6 lg:col-span-12">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <div className="text-xs font-mono text-slate-500">03. Project finance & risk</div>
                <h3 className="mt-1.5 text-xl font-semibold text-slate-900">
                  CapEx, 20-year DSCR, and Monte Carlo percentiles
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Every Builder network updates live financial metrics across carbon pricing
                  ($0–$250/tCO₂), 240-month debt amortization, 2D sensitivity heatmaps, and
                  2,000-trial probabilistic risk distributions.
                </p>

                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 font-mono tabular-nums">
                  <div>
                    <div className="font-sans text-[10.5px] text-slate-500">Sample CapEx</div>
                    <div className="text-base font-bold text-slate-900">
                      ${financePreview.econ.totalCapexMUSD.toFixed(0)}M
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[10.5px] text-slate-500">Base LCOE</div>
                    <div className="text-base font-bold text-blue-700">
                      ${financePreview.econ.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[10.5px] text-slate-500">MC Trials</div>
                    <div className="text-base font-bold text-teal-700">2,000</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenBuilder}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Explore Finance & Risk Tools
                </button>
              </div>

              {/* Live computed mini visualizations */}
              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      Carbon Price vs LCOE
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {financePreview.name}
                    </span>
                  </div>
                  <svg viewBox="0 0 300 120" className="mt-2 h-[118px] w-full">
                    <line x1="18" x2="282" y1="104" y2="104" stroke="#cbd5e1" />
                    <path d={sweepPath('fossilLcoe')} fill="none" stroke="#ea580c" strokeWidth="2" strokeDasharray="4 3" />
                    <path d={sweepPath('buildLcoe')} fill="none" stroke="#1d4ed8" strokeWidth="2.4" />
                    <text x="18" y="116" className="fill-slate-500 font-mono text-[8.5px]">$0/tCO₂</text>
                    <text x="282" y="116" textAnchor="end" className="fill-slate-500 font-mono text-[8.5px]">$250/tCO₂</text>
                  </svg>
                  <div className="mt-1 flex items-center gap-4 text-[10.5px] text-slate-600">
                    <span>Blue: build LCOE</span>
                    <span aria-hidden="true">·</span>
                    <span>Orange dashed: fossil grid</span>
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      20-Yr Equity NPV Distribution
                    </span>
                    <span className="font-mono text-[10.5px] text-teal-700">
                      P50 ${financePreview.mc.npv.p50.toFixed(0)}M
                    </span>
                  </div>
                  <svg viewBox="0 0 300 120" className="mt-2 h-[118px] w-full">
                    <line x1="18" x2="282" y1="104" y2="104" stroke="#cbd5e1" />
                    {financePreview.mc.npv.histogram.map((b, i) => {
                      const bw = 264 / financePreview.mc.npv.histogram.length;
                      const bh = (b.count / histMax) * 82;
                      const midBand =
                        b.mid >= financePreview.mc.npv.p10 &&
                        b.mid <= financePreview.mc.npv.p90;
                      return (
                        <rect
                          key={i}
                          x={18 + i * bw + 0.6}
                          y={104 - bh}
                          width={Math.max(1, bw - 1.2)}
                          height={bh}
                          fill={midBand ? '#0d9488' : '#94a3b8'}
                          fillOpacity={midBand ? 0.85 : 0.4}
                          rx={1}
                        />
                      );
                    })}
                    <text x="18" y="116" className="fill-slate-500 font-mono text-[8.5px]">
                      P10 ${financePreview.mc.npv.p10.toFixed(0)}M
                    </text>
                    <text x="282" y="116" textAnchor="end" className="fill-slate-500 font-mono text-[8.5px]">
                      P90 ${financePreview.mc.npv.p90.toFixed(0)}M
                    </text>
                  </svg>
                  <div className="mt-1 flex items-center gap-4 text-[10.5px] text-slate-600">
                    <span>Teal: P10–P90 band</span>
                    <span aria-hidden="true">·</span>
                    <span>CapEx, resource & tariff ±σ</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Visual 4-Family Catalogue Showcase */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1380px] px-6 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                Complete system library
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Four engineering families, 30 live models.
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
            >
              Browse all 30 systems →
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {families.map((fam) => (
              <button
                key={fam.name}
                type="button"
                onClick={() => onEnterLab(fam.sampleId)}
                className="studio-card studio-card-hover group flex flex-col overflow-hidden rounded-xl text-left hover:border-blue-500 cursor-pointer"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-200">
                  <img
                    src={fam.image}
                    alt={fam.alt}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/55 via-slate-950/15 to-transparent" />
                  <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[10.5px] font-medium text-white/95">
                    {fam.count} live models
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {fam.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {fam.desc}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 group-hover:translate-x-0.5 transition-transform">
                    Open family <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Crisp Dark Slate Closing Action Band */}
      <section className="px-6 py-12 bg-[#f4f6f9]">
        <div
          className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-6 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-8 py-11 text-white studio-bezel"
          style={{
            backgroundImage:
              'radial-gradient(50% 90% at 90% 10%, rgba(29,78,216,0.28), transparent 65%), radial-gradient(40% 80% at 10% 90%, rgba(13,148,136,0.22), transparent 65%)',
          }}
        >
          <div>
            <h2
              className="text-2xl font-bold tracking-tight text-white sm:text-[26px]"
              style={{ textWrap: 'balance' }}
            >
              Ready to explore an energy system from the inside out?
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              All simulations, custom builds, weather profiles, and financial runs stay saved locally in your browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onEnterLab('wind')}
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 cursor-pointer whitespace-nowrap"
            >
              Launch 3D Lab
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenValidation}
              className="rounded-md border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Inspect Validation Proofs
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <UrjaLabLogo size={22} />
            <span aria-hidden="true">·</span>
            <span>Deterministic SI-unit physics & project finance workbench</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onEnterLab('wind')} className="hover:text-slate-900 cursor-pointer">
              3D Lab
            </button>
            <button type="button" onClick={onOpenBuilder} className="hover:text-slate-900 cursor-pointer">
              Builder
            </button>
            <button type="button" onClick={onOpenLibrary} className="hover:text-slate-900 cursor-pointer">
              Library
            </button>
            <button type="button" onClick={onOpenCompare} className="hover:text-slate-900 cursor-pointer">
              Compare
            </button>
            <button type="button" onClick={onOpenValidation} className="hover:text-slate-900 cursor-pointer">
              Validation
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
