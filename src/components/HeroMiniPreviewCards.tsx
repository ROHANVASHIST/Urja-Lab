import { ArrowUpRight, Flame, RotateCcw, Sun, Wind, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import imgRenewables from '../assets/images/family_renewables_1798759872443.jpg';
import imgStorage from '../assets/images/family_storage_hydrogen_1798759873995.jpg';
import imgThermal from '../assets/images/family_thermal_nuclear_1798759873007.jpg';
import { SYSTEM_MODULES } from '../physics/catalogue';
import { SystemId } from '../physics/types';

export interface MiniPreviewSelection {
  systemId: SystemId;
  params: Record<string, number>;
}

interface HeroMiniPreviewCardsProps {
  activeHeroSystemId: SystemId;
  onSyncToHero: (sel: MiniPreviewSelection) => void;
  onOpenInLab: (sel: MiniPreviewSelection) => void;
}

interface QuickPreset {
  label: string;
  value: number;
}

interface ShowcaseConfig {
  id: SystemId;
  title: string;
  kicker: string;
  tagline: string;
  primaryParamId: string;
  accentHex: string;
  accentSoftBg: string;
  accentText: string;
  image: string;
  imageAlt: string;
  presets: QuickPreset[];
}

const SHOWCASE_CARDS: ShowcaseConfig[] = [
  {
    id: 'wind',
    title: 'Wind Turbine',
    kicker: 'Aerodynamics · BEM Rotor',
    tagline: 'Watch rotor speed and streamline velocity surge with cubic wind power scaling.',
    primaryParamId: 'windSpeed',
    accentHex: '#1d4ed8',
    accentSoftBg: 'bg-blue-50',
    accentText: 'text-blue-700',
    image: imgRenewables,
    imageAlt: 'Offshore wind turbines overlooking calm coastal water',
    presets: [
      { label: 'Breeze (5 m/s)', value: 5 },
      { label: 'Rated (12 m/s)', value: 12 },
      { label: 'Gale (22 m/s)', value: 22 },
    ],
  },
  {
    id: 'solar-pv',
    title: 'Solar PV Array',
    kicker: 'Photovoltaics · Single-Diode',
    tagline: 'Sweep solar irradiance to see panel photon flux, cell temperature, and output power shift.',
    primaryParamId: 'ghi',
    accentHex: '#d97706',
    accentSoftBg: 'bg-amber-50',
    accentText: 'text-amber-700',
    image: imgRenewables,
    imageAlt: 'Utility-scale solar photovoltaic panels in bright daylight',
    presets: [
      { label: 'Cloudy (220)', value: 220 },
      { label: 'Clear (750)', value: 750 },
      { label: 'Peak (1050)', value: 1050 },
    ],
  },
  {
    id: 'gas-turbine',
    title: 'Gas Turbine CCGT',
    kicker: 'Thermal · Brayton-Rankine',
    tagline: 'Push combustor firing temperature to inspect exhaust recovery and efficiency gain.',
    primaryParamId: 'titC',
    accentHex: '#ea580c',
    accentSoftBg: 'bg-orange-50',
    accentText: 'text-orange-700',
    image: imgThermal,
    imageAlt: 'Cutaway architectural view of a stainless steel steam turbine hall',
    presets: [
      { label: 'Part Load (1125°C)', value: 1125 },
      { label: 'H-Class (1450°C)', value: 1450 },
      { label: 'Max Fire (1625°C)', value: 1625 },
    ],
  },
  {
    id: 'battery',
    title: 'Li-ion Battery Pack',
    kicker: 'Storage · 2-RC ECM Cell',
    tagline: 'Reverse current flow between charging and rapid discharge to observe polarization loss.',
    primaryParamId: 'cRate',
    accentHex: '#0d9488',
    accentSoftBg: 'bg-teal-50',
    accentText: 'text-teal-700',
    image: imgStorage,
    imageAlt: 'Grid-scale lithium-ion battery enclosures and hydrogen stacks',
    presets: [
      { label: 'Fast Charge (−2C)', value: -2 },
      { label: 'Float (0C)', value: 0 },
      { label: 'Peak Draw (+2.5C)', value: 2.5 },
    ],
  },
];

function getDefaults(id: SystemId): Record<string, number> {
  const mod = SYSTEM_MODULES[id];
  const out: Record<string, number> = {};
  for (const p of mod.parameters) out[p.id] = p.defaultValue;
  return out;
}

function evalSystem(id: SystemId, params: Record<string, number>) {
  const mod = SYSTEM_MODULES[id];
  const st = mod.createInitialState(params);
  return mod.step(st, params, 0.05, []).output;
}

/** Live Animated Visual Micro-Stage unique to each energy system */
function AnimatedStage({ id, val, norm }: { id: SystemId; val: number; norm: number }) {
  if (id === 'wind') {
    const spinSec = val < 2.5 ? 0 : Math.max(0.42, 4.2 / Math.max(0.6, val / 3.5));
    const flowSec = Math.max(0.45, 2.4 - norm * 1.75);
    return (
      <svg viewBox="0 0 220 96" className="h-[92px] w-full" aria-hidden="true">
        <defs>
          <linearGradient id="stage-wind-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#eff6ff" />
            <stop offset="100%" stopColor="#dbeafe" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="220" height="96" rx="8" fill="url(#stage-wind-sky)" />
        {/* Animated wind streamlines */}
        {[18, 36, 54, 72].map((y, i) => (
          <line
            key={y}
            x1="8"
            x2="212"
            y1={y}
            y2={y}
            stroke="#2563eb"
            strokeOpacity={0.14 + norm * 0.25}
            strokeWidth={1.3 + (i % 2) * 0.5}
            strokeDasharray="18 28"
            strokeLinecap="round"
          >
            <animate
              attributeName="stroke-dashoffset"
              from="46"
              to="0"
              dur={`${(flowSec + i * 0.14).toFixed(2)}s`}
              repeatCount="indefinite"
            />
          </line>
        ))}
        {/* Tower */}
        <path d="M 105 96 L 108 46 L 112 46 L 115 96 Z" fill="#334155" />
        {/* Spinning 3-blade rotor */}
        <g transform="translate(110 46)">
          <g>
            {spinSec > 0 && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0 0 0"
                to="360 0 0"
                dur={`${spinSec.toFixed(2)}s`}
                repeatCount="indefinite"
              />
            )}
            {[0, 120, 240].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <path d="M 0 0 C -3.5 -10, -2.5 -28, 0 -37 C 2.8 -28, 2.2 -10, 0 0 Z" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.2" />
              </g>
            ))}
          </g>
          <circle cx="0" cy="0" r="4.2" fill="#1d4ed8" stroke="#ffffff" strokeWidth="1.4" />
        </g>
        <text x="12" y="88" className="fill-blue-900 font-mono text-[9.5px] font-semibold">
          {val < 3 ? 'CUT-IN IDLE' : val > 24 ? 'HIGH-WIND BRAKE' : `${(val * 1.15).toFixed(0)} RPM`}
        </text>
      </svg>
    );
  }

  if (id === 'solar-pv') {
    const glow = 0.25 + norm * 0.72;
    const sunX = 32 + norm * 48;
    const sunY = 48 - Math.sin(norm * Math.PI * 0.85) * 28;
    return (
      <svg viewBox="0 0 220 96" className="h-[92px] w-full" aria-hidden="true">
        <defs>
          <linearGradient id="stage-pv-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={norm > 0.5 ? '#fef3c7' : '#e2e8f0'} />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="220" height="96" rx="8" fill="url(#stage-pv-sky)" />
        {/* Sun & halo */}
        <circle cx={sunX} cy={sunY} r={16 + norm * 12} fill="#f59e0b" fillOpacity={0.14 * glow} />
        <circle cx={sunX} cy={sunY} r="10" fill="#f59e0b" fillOpacity={0.4 + norm * 0.6} />
        {/* Irradiance photon rays hitting panel */}
        {[0, 1, 2, 3].map((i) => {
          const tx = 112 + i * 21;
          const ty = 52 + i * 5;
          return (
            <line
              key={i}
              x1={sunX + 8}
              y1={sunY + 6}
              x2={tx}
              y2={ty}
              stroke="#d97706"
              strokeWidth={1.4}
              strokeOpacity={0.22 + norm * 0.45}
              strokeDasharray="6 8"
              strokeLinecap="round"
            >
              <animate
                attributeName="stroke-dashoffset"
                from="14"
                to="0"
                dur={`${Math.max(0.45, 1.5 - norm * 0.95).toFixed(2)}s`}
                repeatCount="indefinite"
              />
            </line>
          );
        })}
        {/* Angled PV Array */}
        <polygon points="98,48 188,60 176,84 86,72" fill="#1e3a8a" stroke="#1d4ed8" strokeWidth="1.4" />
        {/* Cell grid lines */}
        {[1, 2, 3].map((k) => (
          <line key={k} x1={98 + k * 22.5} y1={48 + k * 3} x2={86 + k * 22.5} y2={72 + k * 3} stroke="#93c5fd" strokeOpacity="0.45" strokeWidth="0.9" />
        ))}
        <line x1="92" y1="60" x2="182" y2="72" stroke="#93c5fd" strokeOpacity="0.45" strokeWidth="0.9" />
        {/* Specular shimmer based on GHI */}
        <polygon points="104,50 138,55 126,78 92,73" fill="#ffffff" fillOpacity={0.05 + norm * 0.14} />
        {/* Support leg */}
        <line x1="138" y1="78" x2="138" y2="96" stroke="#475569" strokeWidth="4" />
        <text x="12" y="88" className="fill-amber-900 font-mono text-[9.5px] font-semibold">
          {Math.round(val)} W/m² FLUX
        </text>
      </svg>
    );
  }

  if (id === 'gas-turbine') {
    const heatColor = norm > 0.72 ? '#dc2626' : norm > 0.4 ? '#ea580c' : '#d97706';
    const flamePulse = 1 + norm * 0.35;
    return (
      <svg viewBox="0 0 220 96" className="h-[92px] w-full" aria-hidden="true">
        <defs>
          <linearGradient id="stage-gt-bg" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="48%" stopColor="#fff7ed" />
            <stop offset="100%" stopColor="#fef2f2" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="220" height="96" rx="8" fill="url(#stage-gt-bg)" />
        {/* Axial Compressor shell */}
        <polygon points="16,32 70,38 70,62 16,68" fill="#cbd5e1" stroke="#475569" strokeWidth="1.3" />
        {[26, 38, 50, 62].map((x) => (
          <line key={x} x1={x} x2={x} y1={35} y2={65} stroke="#334155" strokeWidth="1.4" strokeOpacity="0.65" />
        ))}
        {/* Annular Combustor with glowing core */}
        <rect x="70" y="34" width="60" height="32" rx="6" fill="#431407" stroke={heatColor} strokeWidth="1.6" />
        <ellipse cx="100" cy="50" rx={14 * flamePulse} ry={8.5 * Math.min(1.2, flamePulse)} fill={heatColor} fillOpacity="0.88">
          <animate attributeName="rx" values={`${12 * flamePulse};${17 * flamePulse};${12 * flamePulse}`} dur="0.7s" repeatCount="indefinite" />
        </ellipse>
        <ellipse cx="100" cy="50" rx="7" ry="4" fill="#fef08a" fillOpacity={0.5 + norm * 0.48} />
        {/* Turbine expansion & exhaust streamlines */}
        <polygon points="130,38 168,28 168,72 130,62" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
        {[36, 46, 56, 66].map((y, i) => (
          <line
            key={y}
            x1="170"
            x2="214"
            y1={y}
            y2={y - 3 + i * 2}
            stroke={heatColor}
            strokeOpacity={0.35 + norm * 0.5}
            strokeWidth="2"
            strokeDasharray="10 12"
            strokeLinecap="round"
          >
            <animate
              attributeName="stroke-dashoffset"
              from="22"
              to="0"
              dur={`${Math.max(0.32, 1.0 - norm * 0.6).toFixed(2)}s`}
              repeatCount="indefinite"
            />
          </line>
        ))}
        <text x="12" y="88" className="fill-orange-950 font-mono text-[9.5px] font-semibold">
          TIT {Math.round(val)} °C · {norm > 0.7 ? 'HIGH FIRING' : 'NOMINAL BRAYTON'}
        </text>
      </svg>
    );
  }

  // Battery ECM Pack
  const isCharging = val < -0.05;
  const isIdle = Math.abs(val) <= 0.05;
  const mag = Math.min(1, Math.abs(val) / 3);
  const flowColor = isIdle ? '#64748b' : isCharging ? '#1d4ed8' : '#0d9488';
  const cellFill = isIdle ? '#94a3b8' : isCharging ? '#2563eb' : '#0f766e';
  const dur = Math.max(0.35, 1.7 - mag * 1.25);

  return (
    <svg viewBox="0 0 220 96" className="h-[92px] w-full" aria-hidden="true">
      <rect x="0" y="0" width="220" height="96" rx="8" fill={isCharging ? '#eff6ff' : '#f0fdfa'} />
      {/* Energy bus flow line across cells */}
      <line
        x1="12"
        x2="208"
        y1="22"
        y2="22"
        stroke={flowColor}
        strokeWidth="2.4"
        strokeOpacity={isIdle ? 0.25 : 0.7}
        strokeDasharray="12 16"
        strokeLinecap="round"
      >
        {!isIdle && (
          <animate
            attributeName="stroke-dashoffset"
            from={isCharging ? '0' : '28'}
            to={isCharging ? '28' : '0'}
            dur={`${dur.toFixed(2)}s`}
            repeatCount="indefinite"
          />
        )}
      </line>
      {/* 6 Series Battery Cells */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 22 + i * 30;
        const fillH = 26 + Math.sin(i * 0.7 + mag * 2) * 3;
        return (
          <g key={i}>
            <rect x={x + 6} y="32" width="10" height="4" rx="1" fill="#475569" />
            <rect x={x} y="36" width="22" height="36" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
            <rect
              x={x + 3}
              y={69 - fillH}
              width="16"
              height={fillH}
              rx="2"
              fill={cellFill}
              fillOpacity={0.35 + mag * 0.55}
            />
          </g>
        );
      })}
      <text x="12" y="88" className="fill-slate-900 font-mono text-[9.5px] font-semibold">
        {isIdle ? 'FLOAT STANDBY' : isCharging ? `CHARGING ← ${Math.abs(val).toFixed(1)}C` : `DISCHARGING → ${val.toFixed(1)}C`}
      </text>
    </svg>
  );
}

function ShowcaseCard({
  cfg,
  isActiveInHero,
  onSyncToHero,
  onOpenInLab,
}: {
  cfg: ShowcaseConfig;
  isActiveInHero: boolean;
  onSyncToHero: (sel: MiniPreviewSelection) => void;
  onOpenInLab: (sel: MiniPreviewSelection) => void;
}) {
  const mod = SYSTEM_MODULES[cfg.id];
  const paramDef =
    mod.parameters.find((p) => p.id === cfg.primaryParamId) ?? mod.parameters[0];

  const [params, setParams] = useState<Record<string, number>>(() => getDefaults(cfg.id));
  const val = params[paramDef.id] ?? paramDef.defaultValue;
  const isModified = Math.abs(val - paramDef.defaultValue) > 1e-4;
  const norm =
    paramDef.max > paramDef.min
      ? Math.min(1, Math.max(0, (val - paramDef.min) / (paramDef.max - paramDef.min)))
      : 0.5;

  const output = useMemo(() => evalSystem(cfg.id, params), [cfg.id, params]);

  const IconComp =
    cfg.id === 'wind' ? Wind : cfg.id === 'solar-pv' ? Sun : cfg.id === 'gas-turbine' ? Flame : Zap;

  return (
    <article
      className={`studio-card studio-card-hover group flex flex-col overflow-hidden rounded-2xl ${
        isActiveInHero ? 'border-blue-600 ring-2 ring-blue-600/20' : ''
      }`}
    >
      {/* Dramatic Photography Strip with Scrim */}
      <div className="relative h-24 w-full overflow-hidden bg-slate-200">
        <img
          src={cfg.image}
          alt={cfg.imageAlt}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(15,23,42,0.18) 0%, rgba(15,23,42,0.78) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: cfg.accentHex }}
          aria-hidden="true"
        />
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-white/85">
              <IconComp className="h-3 w-3" />
              <span>{cfg.kicker}</span>
            </div>
            <h3 className="text-lg font-bold tracking-tight text-white">{cfg.title}</h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isModified && (
              <button
                type="button"
                onClick={() => setParams(getDefaults(cfg.id))}
                title="Reset to default"
                aria-label={`Reset ${cfg.title}`}
                className="rounded-md border border-white/25 bg-slate-900/50 p-1.5 text-white/90 backdrop-blur-sm transition-colors hover:bg-slate-900/80 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenInLab({ systemId: cfg.id, params })}
              title={`Open ${cfg.title} in full 3D Lab`}
              aria-label={`Open ${cfg.title} in 3D Lab`}
              className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              3D Lab
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Interactive Body: Animated Micro-Stage + Live Controls */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs leading-relaxed text-slate-600">{cfg.tagline}</p>

          <div className="mt-3.5 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-center">
            {/* Live Animated Visual Simulation */}
            <div className="overflow-hidden rounded-lg border border-slate-200/80 sm:col-span-6">
              <AnimatedStage id={cfg.id} val={val} norm={norm} />
            </div>

            {/* Live Big Headline Outputs */}
            <div className="grid grid-cols-2 gap-3 sm:col-span-6 sm:grid-cols-1 sm:gap-2">
              {output.headline.slice(0, 2).map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/75 px-3 py-2"
                >
                  <div className="truncate text-[10px] font-medium text-slate-500">{m.label}</div>
                  <div className="font-mono text-lg font-bold tabular-nums tracking-tight text-slate-900">
                    {m.value.toFixed(m.precision ?? 1)}{' '}
                    <span className="text-[11px] font-normal text-slate-500">
                      {m.unit === '—' ? '' : m.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Slider */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label
                htmlFor={`showcase-slider-${cfg.id}`}
                className="font-semibold text-slate-800"
              >
                {paramDef.label}{' '}
                <span className="font-serif italic font-normal text-slate-400">
                  ({paramDef.symbol})
                </span>
              </label>
              <span className={`font-mono text-xs font-bold tabular-nums ${cfg.accentText}`}>
                {val} <span className="font-normal text-slate-500">{paramDef.unit}</span>
              </span>
            </div>
            <input
              id={`showcase-slider-${cfg.id}`}
              type="range"
              min={paramDef.min}
              max={paramDef.max}
              step={paramDef.step}
              value={val}
              onChange={(e) => {
                const nextVal = Number(e.target.value);
                setParams((prev) => ({ ...prev, [paramDef.id]: nextVal }));
              }}
              className="lab-slider"
            />
          </div>

          {/* One-Click Scenario Presets */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {cfg.presets.map((pr) => {
              const active = Math.abs(val - pr.value) < paramDef.step * 0.6;
              return (
                <button
                  key={pr.label}
                  type="button"
                  onClick={() => setParams((prev) => ({ ...prev, [paramDef.id]: pr.value }))}
                  className={`rounded-md border px-2.5 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900'
                  }`}
                >
                  {pr.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Action Row */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="text-[11px] text-slate-500 truncate">
            {output.operatingState}
          </span>
          <button
            type="button"
            onClick={() => onSyncToHero({ systemId: cfg.id, params })}
            className={`rounded-md border px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isActiveInHero
                ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
                : 'border-slate-300 bg-white text-slate-800 hover:border-blue-500 hover:text-blue-700'
            }`}
          >
            {isActiveInHero ? 'Update Hero 3D' : 'Show in Hero 3D'}
          </button>
        </div>
      </div>
    </article>
  );
}

export function HeroMiniPreviewCards({
  activeHeroSystemId,
  onSyncToHero,
  onOpenInLab,
}: HeroMiniPreviewCardsProps) {
  return (
    <div className="mt-10 border-t border-slate-200/90 pt-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-blue-700">
            Live physics playground
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Four interactive rigs you can drive right now
          </h2>
        </div>
        <p className="max-w-sm text-xs text-slate-600">
          Tap a scenario preset or drag any slider to watch rotor speed, photon flux, combustor flame, or battery charge respond in real time.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {SHOWCASE_CARDS.map((cfg) => (
          <ShowcaseCard
            key={cfg.id}
            cfg={cfg}
            isActiveInHero={activeHeroSystemId === cfg.id}
            onSyncToHero={onSyncToHero}
            onOpenInLab={onOpenInLab}
          />
        ))}
      </div>
    </div>
  );
}
