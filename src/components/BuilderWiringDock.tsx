import { GripVertical } from 'lucide-react';
import { useState } from 'react';
import type { WeatherProfile } from '../physics/builderDispatch';
import { PORT_TYPE_META } from '../physics/builderEngine';
import { SYSTEM_MODULES } from '../physics/catalogue';
import type { SystemId } from '../physics/types';

interface BuilderWiringDockProps {
  weatherProfile: WeatherProfile;
  onAddSystem: (systemId: SystemId) => void;
}

const DOCK_SYSTEMS: SystemId[] = [
  'solar-pv',
  'wind-farm',
  'battery',
  'pumped-hydro',
  'gas-turbine',
  'nuclear',
  'electrolyser',
  'fuel-cell',
  'microgrid',
  'transmission-grid',
];

function previewSeriesForSystem(sysId: SystemId, profile: WeatherProfile): {
  values: number[];
  color: string;
  label: string;
} {
  if (sysId === 'solar-pv' || sysId === 'csp') {
    return { values: profile.solar, color: '#d97706', label: '24h Solar Output' };
  }
  if (sysId === 'wind' || sysId === 'wind-farm') {
    return { values: profile.wind, color: '#0284c7', label: '24h Wind Output' };
  }
  if (sysId === 'battery' || sysId === 'pumped-hydro' || sysId === 'flow-battery') {
    // Approximate arbitrage charge/discharge trajectory
    const vals = profile.solar.map((s, h) =>
      Math.max(0.15, Math.min(0.95, 0.45 + s * 0.45 - Math.max(0, profile.demand[h] - 0.95) * 0.8)),
    );
    return { values: vals, color: '#0f766e', label: 'Est. SOC Envelope' };
  }
  if (sysId === 'microgrid' || sysId === 'transmission-grid' || sysId === 'electrolyser') {
    return { values: profile.demand, color: '#1e293b', label: '24h Demand Shape' };
  }
  // Firm dispatchable curve
  const vals = profile.demand.map((d, h) => Math.max(0.35, Math.min(1, d * 0.85 - profile.solar[h] * 0.25)));
  return { values: vals, color: '#1d4ed8', label: 'Dispatch Profile' };
}

export function BuilderWiringDock({ weatherProfile, onAddSystem }: BuilderWiringDockProps) {
  const [hovered, setHovered] = useState<SystemId>('solar-pv');
  const preview = previewSeriesForSystem(hovered, weatherProfile);
  const mod = SYSTEM_MODULES[hovered];

  const maxV = Math.max(0.1, ...preview.values);
  const W = 132;
  const H = 26;
  const sparkPath = preview.values
    .map((v, i) => {
      const x = (i / 23) * W;
      const y = H - 3 - (v / maxV) * (H - 6);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex shrink-0 items-center gap-3 border-t border-slate-200 bg-slate-50/90 px-4 py-1.5 overflow-x-auto">
      <div className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
        Quick Dock
      </div>

      <div className="flex items-center gap-1.5">
        {DOCK_SYSTEMS.map((sysId) => {
          const m = SYSTEM_MODULES[sysId];
          const primaryPort = (m.ports ?? [])[0];
          const dotColor = primaryPort ? PORT_TYPE_META[primaryPort.type].color : '#64748b';
          const active = hovered === sysId;
          return (
            <button
              key={sysId}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/urja-system', sysId);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onMouseEnter={() => setHovered(sysId)}
              onFocus={() => setHovered(sysId)}
              onClick={() => onAddSystem(sysId)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10.5px] font-medium whitespace-nowrap cursor-grab active:cursor-grabbing ${
                active
                  ? 'border-blue-600 bg-white text-slate-900 shadow-2xs'
                  : 'border-slate-200 bg-white/80 text-slate-700 hover:border-blue-300'
              }`}
              title={`Drag onto canvas or click to add ${m.name}`}
            >
              <GripVertical className="h-2.5 w-2.5 text-slate-400" />
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: dotColor }} />
              {m.shortName}
            </button>
          );
        })}
      </div>

      {/* Instant 24h Sparkline Preview */}
      <div className="ml-auto hidden lg:flex items-center gap-2.5 rounded border border-slate-200 bg-white px-2.5 py-1 shrink-0">
        <div className="text-[9.5px] leading-tight">
          <div className="font-semibold text-slate-800">{mod.shortName}</div>
          <div className="text-slate-400">{preview.label}</div>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[26px] w-[132px]" aria-label={`${mod.shortName} 24-hour preview`}>
          <line x1={0} x2={W} y1={H - 2} y2={H - 2} stroke="#e2e8f0" strokeWidth={1} />
          <path d={sparkPath} fill="none" stroke={preview.color} strokeWidth={1.8} strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
