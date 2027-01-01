import { AlertTriangle, ArrowUpRight, Flame, RotateCcw, Sun, Wind, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import imgRenewables from '../assets/images/family_renewables_1798759872443.jpg';
import imgNetworks from '../assets/images/family_networks_demand_1798759873109.jpg';
import imgStorage from '../assets/images/family_storage_hydrogen_1798759873995.jpg';
import imgThermal from '../assets/images/family_thermal_nuclear_1798759873007.jpg';
import { SYSTEM_MODULES } from '../physics/catalogue';
import { CurveData, SystemId } from '../physics/types';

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
  params: Record<string, number>;
}

interface ShowcaseConfig {
  id: SystemId;
  title: string;
  kicker: string;
  tagline: string;
  lawFormula: string;
  primaryParamId: string;
  secondaryParamId: string;
  accentHex: string;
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
    tagline: 'Cubic wind-power scaling, tip-speed ratio aerodynamics, and pitch regulation above rated wind.',
    lawFormula: 'P = ½ · ρ · πR² · v³ · C_p(λ, β)',
    primaryParamId: 'windSpeed',
    secondaryParamId: 'rotorRadius',
    accentHex: '#1d4ed8',
    accentText: 'text-blue-700',
    image: imgRenewables,
    imageAlt: 'Offshore wind turbines overlooking calm coastal water',
    presets: [
      { label: 'Breeze (5 m/s)', params: { windSpeed: 5, rotorRadius: 63 } },
      { label: 'Rated (12 m/s)', params: { windSpeed: 12, rotorRadius: 63 } },
      { label: 'Gale (22 m/s)', params: { windSpeed: 22, rotorRadius: 75 } },
    ],
  },
  {
    id: 'solar-pv',
    title: 'Solar PV Array',
    kicker: 'Photovoltaics · Single-Diode',
    tagline: 'Photon irradiance sweep with NOCT junction heating and cell-temperature voltage derating.',
    lawFormula: 'I = I_ph − I₀·[exp((V + I·R_s)/nV_t) − 1]',
    primaryParamId: 'ghi',
    secondaryParamId: 'ambientC',
    accentHex: '#d97706',
    accentText: 'text-amber-700',
    image: imgNetworks,
    imageAlt: 'Utility-scale solar photovoltaic panels in bright daylight',
    presets: [
      { label: 'Cloudy (220)', params: { ghi: 220, ambientC: 18 } },
      { label: 'STC Clear (1000)', params: { ghi: 1000, ambientC: 25 } },
      { label: 'Desert Heat (1050 / 44°C)', params: { ghi: 1050, ambientC: 44 } },
    ],
  },
  {
    id: 'gas-turbine',
    title: 'Gas Turbine CCGT',
    kicker: 'Thermal · Brayton-Rankine',
    tagline: 'Combustor firing temperature and pressure ratio driving combined-cycle HRSG recovery.',
    lawFormula: 'η_CCGT = η_Brayton + (1 − η_Brayton)·η_HRSG',
    primaryParamId: 'titC',
    secondaryParamId: 'pressureRatio',
    accentHex: '#ea580c',
    accentText: 'text-orange-700',
    image: imgThermal,
    imageAlt: 'Cutaway architectural view of a stainless steel steam turbine hall',
    presets: [
      { label: 'Part Load (1125°C)', params: { titC: 1125, pressureRatio: 16 } },
      { label: 'H-Class (1450°C)', params: { titC: 1450, pressureRatio: 23 } },
      { label: 'Peak Fire (1625°C)', params: { titC: 1625, pressureRatio: 28 } },
    ],
  },
  {
    id: 'battery',
    title: 'Li-ion Battery Pack',
    kicker: 'Storage · 2-RC ECM Cell',
    tagline: 'Bidirectional charge and peak discharge revealing Arrhenius internal resistance and Joule heat.',
    lawFormula: 'V_t = OCV(SOC) − I·R₀(T) − V_rc1 − V_rc2',
    primaryParamId: 'cRate',
    secondaryParamId: 'ambientC',
    accentHex: '#0d9488',
    accentText: 'text-teal-700',
    image: imgStorage,
    imageAlt: 'Grid-scale lithium-ion battery enclosures and hydrogen stacks',
    presets: [
      { label: 'Fast Charge (−2C)', params: { cRate: -2, ambientC: 25 } },
      { label: 'Cold Draw (+1.5C / 2°C)', params: { cRate: 1.5, ambientC: 2 } },
      { label: 'Peak Surge (+2.5C)', params: { cRate: 2.5, ambientC: 35 } },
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

/** Compact embedded live characteristic curve inside the visual preview canvas */
function EmbeddedMiniCurve({
  curve,
  x,
  y,
  w,
  h,
  stroke,
}: {
  curve: CurveData;
  x: number;
  y: number;
  w: number;
  h: number;
  stroke: string;
}) {
  const pts = curve.points;
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs, minX + 1e-6);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(...ys, minY + 1e-6) * 1.08;

  const px = (vx: number) => x + 6 + ((vx - minX) / (maxX - minX)) * (w - 12);
  const py = (vy: number) => y + h - 14 - ((vy - minY) / (maxY - minY)) * (h - 24);

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${px(pts[pts.length - 1].x).toFixed(1)} ${(y + h - 14).toFixed(1)} L ${px(pts[0].x).toFixed(1)} ${(y + h - 14).toFixed(1)} Z`;

  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="6" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="0.9" />
      <text x={x + 7} y={y + 11} className="fill-slate-600 font-mono text-[8px] font-semibold">
        {curve.yLabel} vs {curve.xLabel}
      </text>
      <path d={areaD} fill={stroke} fillOpacity="0.12" />
      <path d={lineD} fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      {curve.marker && (
        <g>
          <line
            x1={px(curve.marker.x)}
            y1={y + 15}
            x2={px(curve.marker.x)}
            y2={y + h - 14}
            stroke={stroke}
            strokeOpacity="0.4"
            strokeDasharray="2 2"
            strokeWidth="0.9"
          />
          <circle cx={px(curve.marker.x)} cy={py(curve.marker.y)} r="3.2" fill={stroke} stroke="#ffffff" strokeWidth="1.2" />
        </g>
      )}
      <text x={x + 7} y={y + h - 4} className="fill-slate-500 font-mono text-[7.5px]">
        {curve.marker?.label ?? `${curve.xUnit} → ${curve.yUnit}`}
      </text>
    </g>
  );
}

/** Larger, rich multi-layer SVG simulation stage for each top flagship system */
function LargeInteractiveVisual({
  id,
  params,
  norm,
  curve,
  signals,
}: {
  id: SystemId;
  params: Record<string, number>;
  norm: number;
  curve: CurveData;
  signals: Record<string, number>;
}) {
  if (id === 'wind') {
    const val = params.windSpeed ?? 11;
    const radius = params.rotorRadius ?? 63;
    const cpPct = Math.min(59.3, (signals.cp ?? 0.44) * 100);
    const pitchDeg = signals.pitchDeg ?? (val > 12 ? Math.min(24, (val - 12) * 1.9) : 0);
    const spinSec = val < 2.8 ? 0 : Math.max(0.38, 4.4 / Math.max(0.55, val / 3.4));
    const flowSec = Math.max(0.42, 2.2 - norm * 1.65);
    const rScale = 0.8 + ((radius - 30) / 80) * 0.35;

    return (
      <svg viewBox="0 0 380 184" className="h-[184px] w-full" aria-hidden="true">
        <defs>
          <linearGradient id="lg-wind-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#eff6ff" />
            <stop offset="65%" stopColor="#dbeafe" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="380" height="184" rx="8" fill="url(#lg-wind-sky)" />

        {/* Boundary-layer inflow + turbulent wake streamlines */}
        {[24, 44, 64, 84, 104, 124, 144].map((y, i) => {
          const isWake = i >= 1 && i <= 5;
          return (
            <path
              key={y}
              d={
                isWake
                  ? `M 8 ${y} L 96 ${y} C 122 ${y}, 152 ${y + (i - 3) * 4.5}, 218 ${y + (i - 3) * 6}`
                  : `M 8 ${y} L 218 ${y}`
              }
              fill="none"
              stroke={isWake ? '#1d4ed8' : '#3b82f6'}
              strokeOpacity={0.14 + norm * 0.32}
              strokeWidth={isWake ? 1.5 : 1.0}
              strokeDasharray="16 24"
              strokeLinecap="round"
            >
              <animate
                attributeName="stroke-dashoffset"
                from="40"
                to="0"
                dur={`${(flowSec + i * 0.09).toFixed(2)}s`}
                repeatCount="indefinite"
              />
            </path>
          );
        })}

        {/* Offshore monopile & transition piece */}
        <rect x="0" y="164" width="380" height="20" fill="#cbd5e1" fillOpacity="0.6" />
        <path d="M 96 168 L 101 82 L 109 82 L 114 168 Z" fill="#334155" />
        <rect x="97" y="76" width="22" height="9" rx="3" fill="#1e293b" />

        {/* Spinning 3-blade rotor scaled by rotorRadius */}
        <g transform={`translate(105 80) scale(${rScale.toFixed(2)})`}>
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
                <path
                  d="M 0 0 C -4.8 -14, -3.5 -38, 0 -54 C 3.8 -38, 3.0 -14, 0 0 Z"
                  fill="#ffffff"
                  stroke="#1d4ed8"
                  strokeWidth="1.4"
                />
              </g>
            ))}
          </g>
          <circle cx="0" cy="0" r="5.4" fill="#1d4ed8" stroke="#ffffff" strokeWidth="1.6" />
        </g>

        {/* Betz Ceiling Progress Bar */}
        <g transform="translate(14 12)">
          <rect x="0" y="0" width="160" height="26" rx="5" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="0.9" />
          <text x="8" y="11" className="fill-slate-700 font-mono text-[8px] font-semibold">
            C_p {cpPct.toFixed(1)}% · Betz Max 59.3%
          </text>
          <rect x="8" y="15" width="144" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x="8" y="15" width={Math.max(4, (cpPct / 59.3) * 144)} height="5" rx="2.5" fill="#1d4ed8" />
        </g>

        {/* Embedded Live Power Curve */}
        <EmbeddedMiniCurve curve={curve} x={224} y={12} w={144} h={132} stroke="#1d4ed8" />

        <text x="14" y="177" className="fill-blue-950 font-mono text-[9.5px] font-semibold">
          {val < 3 ? 'CUT-IN IDLE' : val > 24 ? 'STORM FEATHERED' : `${(val * 1.15).toFixed(0)} RPM · PITCH ${pitchDeg.toFixed(1)}° · R=${radius}m`}
        </text>
      </svg>
    );
  }

  if (id === 'solar-pv') {
    const ghi = params.ghi ?? 850;
    const amb = params.ambientC ?? 25;
    const cellTemp = signals.cellTempC ?? amb + (ghi / 800) * 24;
    const glow = 0.25 + norm * 0.72;
    const sunX = 36 + norm * 62;
    const sunY = 66 - Math.sin(norm * Math.PI * 0.85) * 38;

    return (
      <svg viewBox="0 0 380 184" className="h-[184px] w-full" aria-hidden="true">
        <defs>
          <linearGradient id="lg-pv-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={norm > 0.45 ? '#fef3c7' : '#e2e8f0'} />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="380" height="184" rx="8" fill="url(#lg-pv-sky)" />

        {/* Solar Halo & Photon Rays */}
        <circle cx={sunX} cy={sunY} r={19 + norm * 16} fill="#f59e0b" fillOpacity={0.16 * glow} />
        <circle cx={sunX} cy={sunY} r="12" fill="#f59e0b" fillOpacity={0.45 + norm * 0.55} />
        {[0, 1, 2, 3, 4].map((i) => {
          const tx = 86 + i * 26;
          const ty = 104 + i * 6;
          return (
            <line
              key={i}
              x1={sunX + 9}
              y1={sunY + 8}
              x2={tx}
              y2={ty}
              stroke="#d97706"
              strokeWidth="1.5"
              strokeOpacity={0.22 + norm * 0.52}
              strokeDasharray="7 9"
              strokeLinecap="round"
            >
              <animate
                attributeName="stroke-dashoffset"
                from="16"
                to="0"
                dur={`${Math.max(0.42, 1.45 - norm * 0.92).toFixed(2)}s`}
                repeatCount="indefinite"
              />
            </line>
          );
        })}

        {/* Ground + Mounting Pedestal */}
        <rect x="0" y="160" width="380" height="24" fill="#e2e8f0" fillOpacity="0.65" />
        <line x1="142" y1="138" x2="142" y2="165" stroke="#475569" strokeWidth="6" />

        {/* High-Detail Silicon PV Module */}
        <polygon points="74,98 206,116 188,154 56,136" fill="#1e3a8a" stroke="#1d4ed8" strokeWidth="1.6" />
        {[1, 2, 3, 4, 5].map((k) => (
          <line
            key={k}
            x1={74 + k * 22}
            y1={98 + k * 3}
            x2={56 + k * 22}
            y2={136 + k * 3}
            stroke="#93c5fd"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
        ))}
        <line x1="65" y1="117" x2="197" y2="135" stroke="#93c5fd" strokeOpacity="0.45" strokeWidth="0.9" />
        <polygon points="82,101 132,108 114,142 64,135" fill="#ffffff" fillOpacity={0.07 + norm * 0.16} />

        {/* Cell Temp / Thermal Derate Indicator */}
        <g transform="translate(14 12)">
          <rect x="0" y="0" width="150" height="26" rx="5" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="0.9" />
          <text x="8" y="11" className="fill-slate-700 font-mono text-[8px] font-semibold">
            T_cell {cellTemp.toFixed(1)}°C (T_amb {amb}°C)
          </text>
          <rect x="8" y="15" width="134" height="5" rx="2.5" fill="#e2e8f0" />
          <rect
            x="8"
            y="15"
            width={Math.min(134, Math.max(8, ((cellTemp - 10) / 70) * 134))}
            height="5"
            rx="2.5"
            fill={cellTemp > 55 ? '#dc2626' : '#d97706'}
          />
        </g>

        <EmbeddedMiniCurve curve={curve} x={224} y={12} w={144} h={132} stroke="#d97706" />

        <text x="14" y="177" className="fill-amber-950 font-mono text-[9.5px] font-semibold">
          GHI {Math.round(ghi)} W/m² · CELL {cellTemp.toFixed(0)}°C · THERMAL DERATE {cellTemp > 45 ? 'ACTIVE' : 'LOW'}
        </text>
      </svg>
    );
  }

  if (id === 'gas-turbine') {
    const tit = params.titC ?? 1450;
    const pr = params.pressureRatio ?? 23;
    const heatColor = norm > 0.72 ? '#dc2626' : norm > 0.4 ? '#ea580c' : '#d97706';
    const flamePulse = 1 + norm * 0.35;

    return (
      <svg viewBox="0 0 380 184" className="h-[184px] w-full" aria-hidden="true">
        <defs>
          <linearGradient id="lg-gt-bg" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="55%" stopColor="#fff7ed" />
            <stop offset="100%" stopColor="#fef2f2" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="380" height="184" rx="8" fill="url(#lg-gt-bg)" />

        {/* Multi-Stage Axial Compressor */}
        <polygon points="16,66 78,76 78,120 16,130" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
        {[26, 36, 46, 56, 66].map((x) => (
          <line key={x} x1={x} x2={x} y1={72} y2={124} stroke="#334155" strokeWidth="1.5" strokeOpacity="0.7" />
        ))}

        {/* Annular Combustor Core */}
        <rect x="78" y="68" width="66" height="60" rx="8" fill="#431407" stroke={heatColor} strokeWidth="1.8" />
        <ellipse cx="111" cy="98" rx={17 * flamePulse} ry={11 * Math.min(1.25, flamePulse)} fill={heatColor} fillOpacity="0.9">
          <animate attributeName="rx" values={`${15 * flamePulse};${21 * flamePulse};${15 * flamePulse}`} dur="0.68s" repeatCount="indefinite" />
        </ellipse>
        <ellipse cx="111" cy="98" rx="9" ry="5" fill="#fef08a" fillOpacity={0.55 + norm * 0.43} />

        {/* Power Turbine + HRSG Steam Recovery Loop */}
        <polygon points="144,76 184,62 184,134 144,120" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
        <rect x="190" y="62" width="22" height="72" rx="4" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
        {[72, 88, 104, 120].map((y, i) => (
          <line
            key={y}
            x1="184"
            x2="216"
            y1={y}
            y2={y - 2 + i}
            stroke={heatColor}
            strokeOpacity={0.45 + norm * 0.45}
            strokeWidth="2.2"
            strokeDasharray="8 10"
            strokeLinecap="round"
          >
            <animate
              attributeName="stroke-dashoffset"
              from="18"
              to="0"
              dur={`${Math.max(0.32, 1.0 - norm * 0.58).toFixed(2)}s`}
              repeatCount="indefinite"
            />
          </line>
        ))}

        {/* Pressure Ratio & Firing Banner */}
        <g transform="translate(14 12)">
          <rect x="0" y="0" width="188" height="26" rx="5" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="0.9" />
          <text x="8" y="11" className="fill-slate-700 font-mono text-[8px] font-semibold">
            TIT {Math.round(tit)}°C · Pressure Ratio {pr}:1
          </text>
          <rect x="8" y="15" width="172" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x="8" y="15" width={Math.max(12, norm * 172)} height="5" rx="2.5" fill={heatColor} />
        </g>

        <EmbeddedMiniCurve curve={curve} x={224} y={12} w={144} h={132} stroke="#ea580c" />

        <text x="14" y="177" className="fill-orange-950 font-mono text-[9.5px] font-semibold">
          BRAYTON → HRSG STEAM BOTTOMING · {norm > 0.7 ? 'H-CLASS PEAK FIRING' : 'COMBINED CYCLE'}
        </text>
      </svg>
    );
  }

  // Li-ion Battery ECM Pack
  const cRate = params.cRate ?? 1.0;
  const amb = params.ambientC ?? 25;
  const isCharging = cRate < -0.05;
  const isIdle = Math.abs(cRate) <= 0.05;
  const mag = Math.min(1, Math.abs(cRate) / 3);
  const flowColor = isIdle ? '#64748b' : isCharging ? '#1d4ed8' : '#0d9488';
  const cellFill = isIdle ? '#94a3b8' : isCharging ? '#2563eb' : '#0f766e';
  const dur = Math.max(0.35, 1.7 - mag * 1.25);
  const cellTemp = signals.cellTempC ?? amb + mag * 14;

  return (
    <svg viewBox="0 0 380 184" className="h-[184px] w-full" aria-hidden="true">
      <rect x="0" y="0" width="380" height="184" rx="8" fill={isCharging ? '#eff6ff' : '#f0fdfa'} />

      {/* Busbar Current Flow */}
      <line
        x1="16"
        x2="212"
        y1="56"
        y2="56"
        stroke={flowColor}
        strokeWidth="2.8"
        strokeOpacity={isIdle ? 0.25 : 0.78}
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

      {/* 6 High-Detail Prismatic Cells */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 18 + i * 32;
        const fillH = 44 + Math.sin(i * 0.7 + mag * 2) * 5;
        return (
          <g key={i}>
            <rect x={x + 7} y="66" width="12" height="5" rx="1.5" fill="#475569" />
            <rect x={x} y="71" width="26" height="68" rx="4.5" fill="#ffffff" stroke="#64748b" strokeWidth="1.3" />
            <rect
              x={x + 3.5}
              y={135 - fillH}
              width="19"
              height={fillH}
              rx="2.5"
              fill={cellFill}
              fillOpacity={0.38 + mag * 0.54}
            />
          </g>
        );
      })}

      {/* Thermal & Arrhenius Resistance Readout */}
      <g transform="translate(14 12)">
        <rect x="0" y="0" width="194" height="26" rx="5" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="0.9" />
        <text x="8" y="11" className="fill-slate-700 font-mono text-[8px] font-semibold">
          Pack {cellTemp.toFixed(1)}°C (Amb {amb}°C) · {isIdle ? 'FLOAT' : `${Math.abs(cRate).toFixed(1)}C`}
        </text>
        <rect x="8" y="15" width="178" height="5" rx="2.5" fill="#e2e8f0" />
        <rect
          x="8"
          y="15"
          width={Math.min(178, Math.max(10, mag * 178))}
          height="5"
          rx="2.5"
          fill={amb < 5 ? '#d97706' : flowColor}
        />
      </g>

      <EmbeddedMiniCurve curve={curve} x={224} y={12} w={144} h={132} stroke={flowColor} />

      <text x="14" y="177" className="fill-slate-900 font-mono text-[9.5px] font-semibold">
        {isIdle ? 'FLOAT STANDBY' : isCharging ? `CHARGING ← ${Math.abs(cRate).toFixed(1)}C` : `DISCHARGING → ${cRate.toFixed(1)}C`} · {amb < 6 ? 'COLD R₀ PENALTY' : '2-RC ECM'}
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
  const secParamDef =
    mod.parameters.find((p) => p.id === cfg.secondaryParamId && p.id !== paramDef.id) ??
    mod.parameters.find((p) => p.id !== paramDef.id) ??
    paramDef;

  const [params, setParams] = useState<Record<string, number>>(() => getDefaults(cfg.id));
  const val = params[paramDef.id] ?? paramDef.defaultValue;
  const secVal = params[secParamDef.id] ?? secParamDef.defaultValue;
  const defaults = useMemo(() => getDefaults(cfg.id), [cfg.id]);
  const isModified =
    Math.abs(val - paramDef.defaultValue) > 1e-4 ||
    Math.abs(secVal - secParamDef.defaultValue) > 1e-4;
  const outOfRange =
    val < paramDef.validMin ||
    val > paramDef.validMax ||
    secVal < secParamDef.validMin ||
    secVal > secParamDef.validMax;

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
              'linear-gradient(180deg, rgba(15,23,42,0.18) 0%, rgba(15,23,42,0.82) 100%)',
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
                onClick={() => setParams(defaults)}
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

      {/* Main Interactive Body: Large Full-Width Visual Stage + Governing Law + Controls */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs leading-relaxed text-slate-600">{cfg.tagline}</p>
            <code className="font-mono text-[10.5px] font-medium text-slate-700 bg-slate-50 border border-slate-200/80 rounded px-2 py-0.5">
              {cfg.lawFormula}
            </code>
          </div>

          {/* Larger Visual Simulation Stage with Embedded Curve */}
          <div className="mt-3.5 overflow-hidden rounded-lg border border-slate-200/90 shadow-2xs">
            <LargeInteractiveVisual
              id={cfg.id}
              params={params}
              norm={norm}
              curve={output.curve}
              signals={output.signals}
            />
          </div>

          {/* Live Headline Metrics Row (3 metrics) */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {output.headline.slice(0, 3).map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-slate-200/80 bg-slate-50/75 px-2.5 py-2"
              >
                <div className="truncate text-[10px] font-medium text-slate-500">{m.label}</div>
                <div className="font-mono text-base font-bold tabular-nums tracking-tight text-slate-900">
                  {m.value.toFixed(m.precision ?? 1)}{' '}
                  <span className="text-[10.5px] font-normal text-slate-500">
                    {m.unit === '—' ? '' : m.unit}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Coupled Dual Sliders */}
          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <label
                  htmlFor={`showcase-slider-${cfg.id}`}
                  className="font-semibold text-slate-800 truncate"
                >
                  {paramDef.label}{' '}
                  <span className="font-serif italic font-normal text-slate-400">
                    ({paramDef.symbol})
                  </span>
                </label>
                <span className={`font-mono text-xs font-bold tabular-nums ${cfg.accentText} shrink-0`}>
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
                className={`lab-slider ${val < paramDef.validMin || val > paramDef.validMax ? 'out-of-range' : ''}`}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <label
                  htmlFor={`showcase-slider2-${cfg.id}`}
                  className="font-semibold text-slate-800 truncate"
                >
                  {secParamDef.label}{' '}
                  <span className="font-serif italic font-normal text-slate-400">
                    ({secParamDef.symbol})
                  </span>
                </label>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 shrink-0">
                  {secVal} <span className="font-normal text-slate-500">{secParamDef.unit}</span>
                </span>
              </div>
              <input
                id={`showcase-slider2-${cfg.id}`}
                type="range"
                min={secParamDef.min}
                max={secParamDef.max}
                step={secParamDef.step}
                value={secVal}
                onChange={(e) => {
                  const nextVal = Number(e.target.value);
                  setParams((prev) => ({ ...prev, [secParamDef.id]: nextVal }));
                }}
                className={`lab-slider ${secVal < secParamDef.validMin || secVal > secParamDef.validMax ? 'out-of-range' : ''}`}
              />
            </div>
          </div>

          {outOfRange && output.warnings[0] && (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[10.5px] text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span className="truncate">{output.warnings[0].message}</span>
            </div>
          )}

          {/* One-Click Scenario Presets */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {cfg.presets.map((pr) => {
              const active = Object.entries(pr.params).every(
                ([k, v]) => Math.abs((params[k] ?? 0) - v) < 1e-2,
              );
              return (
                <button
                  key={pr.label}
                  type="button"
                  onClick={() => setParams((prev) => ({ ...prev, ...pr.params }))}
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
            {output.operatingState} · Residual {output.sankey.balanceResidualPct.toFixed(2)}%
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
            Four flagship rigs with live visual previews
          </h2>
        </div>
        <p className="max-w-sm text-xs text-slate-600">
          Tap a preset or adjust coupled parameters to drive larger animated schematics, characteristic curves, and conservation telemetry in real time.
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
