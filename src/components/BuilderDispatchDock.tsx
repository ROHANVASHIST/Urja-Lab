import { ChevronDown, ChevronUp, Pause, Play, SlidersHorizontal, Sun, Wind } from 'lucide-react';
import {
  DispatchSimulationResult,
  WEATHER_PROFILES,
  WeatherProfile,
} from '../physics/builderDispatch';

interface BuilderDispatchDockProps {
  open: boolean;
  onToggleOpen: () => void;
  profileId: string;
  onProfileChange: (id: string) => void;
  customProfiles?: WeatherProfile[];
  onOpenCurveEditor?: () => void;
  simulation: DispatchSimulationResult;
  hour: number;
  onHourChange: (h: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  speed: 1 | 2 | 4;
  onSpeedChange: (s: 1 | 2 | 4) => void;
  onAutoSizeZeroDeficit?: () => void;
}

export function BuilderDispatchDock({
  open,
  onToggleOpen,
  profileId,
  onProfileChange,
  customProfiles = [],
  onOpenCurveEditor,
  simulation,
  hour,
  onHourChange,
  playing,
  onTogglePlay,
  speed,
  onSpeedChange,
  onAutoSizeZeroDeficit,
}: BuilderDispatchDockProps) {
  const curIdx = Math.max(0, Math.min(23, Math.floor(hour)));
  const pt = simulation.hourly[curIdx];

  // SVG chart dimensions
  const W = 540;
  const H = 84;
  const PAD_L = 28;
  const PAD_R = 30;
  const PAD_T = 8;
  const PAD_B = 16;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  const maxMW = Math.max(
    1,
    ...simulation.hourly.map((d) =>
      Math.max(d.totalGenMW + d.storageDischargeMW + d.gridImportMW, d.demandMW + d.storageChargeMW),
    ),
  );

  const xOf = (h: number) => PAD_L + (h / 23) * innerW;
  const yOf = (mw: number) => PAD_T + innerH - (mw / maxMW) * innerH;
  const ySoc = (pct: number) => PAD_T + innerH - (pct / 100) * innerH;

  const linePath = (vals: number[], yFn: (v: number) => number) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yFn(v).toFixed(1)}`).join(' ');

  const areaPath = (vals: number[], yFn: (v: number) => number) => {
    const base = (PAD_T + innerH).toFixed(1);
    return `${linePath(vals, yFn)} L ${xOf(vals.length - 1).toFixed(1)} ${base} L ${xOf(0).toFixed(1)} ${base} Z`;
  };

  const genLine = linePath(
    simulation.hourly.map((d) => d.totalGenMW),
    yOf,
  );
  const genArea = areaPath(
    simulation.hourly.map((d) => d.totalGenMW),
    yOf,
  );
  const demLine = linePath(
    simulation.hourly.map((d) => d.demandMW),
    yOf,
  );
  const socLine = linePath(
    simulation.hourly.map((d) => d.storageSocPct),
    ySoc,
  );

  return (
    <div className="shrink-0 border-t border-slate-200 bg-white">
      {/* Slim Header Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 bg-slate-50/80 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleOpen}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 hover:text-blue-700 cursor-pointer"
          >
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            24-Hour Weather & Dispatch
          </button>

          <div className="flex items-center gap-1 text-[10.5px]">
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {playing ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <div className="flex items-center rounded bg-slate-200/70 p-0.5">
              {([1, 2, 4] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSpeedChange(s)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold cursor-pointer ${
                    speed === s ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
            <span className="ml-1 font-mono text-[11px] font-semibold tabular-nums text-blue-700">
              {pt.label}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2.5 font-mono text-[10.5px] text-slate-600 border-l border-slate-200 pl-2.5">
            <span className="inline-flex items-center gap-1 text-amber-700" title="Solar irradiance factor">
              <Sun className="h-3 w-3" /> {Math.round(pt.solarFactor * 100)}%
            </span>
            <span className="inline-flex items-center gap-1 text-sky-700" title="Wind availability factor">
              <Wind className="h-3 w-3" /> {Math.round(pt.windFactor * 100)}%
            </span>
            <span>Demand {Math.round(pt.demandFactor * 100)}%</span>
          </div>
        </div>

        {/* Profile Selector Pills + Custom Curves Shortcut */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[...WEATHER_PROFILES, ...customProfiles].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onProfileChange(p.id)}
              title={p.description}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                profileId === p.id
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {p.shortLabel}
            </button>
          ))}
          {onOpenCurveEditor && (
            <button
              type="button"
              onClick={onOpenCurveEditor}
              title="Edit or create custom 24-hour solar, wind, and demand curves"
              className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-blue-500 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              Edit Curves
            </button>
          )}
          {onAutoSizeZeroDeficit && simulation.gridImportMWh > 0.01 && (
            <button
              type="button"
              onClick={onAutoSizeZeroDeficit}
              title={`Current 24h unserved load: ${simulation.gridImportMWh.toFixed(1)} MWh (peak ${simulation.peakDeficitMW.toFixed(1)} MW). Click to inspect & size fleet for zero unserved load.`}
              className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              Deficit {simulation.gridImportMWh.toFixed(1)} MWh · Auto-Size
            </button>
          )}
        </div>
      </div>

      {/* Expanded Chart & Live Scrubber */}
      {open && (
        <div className="flex flex-wrap items-center gap-4 px-4 py-2">
          {/* Interactive SVG Dispatch Chart */}
          <div className="min-w-[300px] flex-1">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-[88px] w-full select-none cursor-ew-resize"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = (e.clientX - rect.left) / rect.width;
                const mapped = (relX * W - PAD_L) / innerW;
                onHourChange(Math.max(0, Math.min(23, Math.round(mapped * 23))));
              }}
              aria-label="24-hour generation, demand, and storage state-of-charge chart"
            >
              {/* Grid lines */}
              <line x1={PAD_L} x2={W - PAD_R} y1={PAD_T + innerH} y2={PAD_T + innerH} stroke="#e2e8f0" />
              <line x1={PAD_L} x2={W - PAD_R} y1={PAD_T + innerH / 2} y2={PAD_T + innerH / 2} stroke="#f1f5f9" strokeDasharray="3 3" />

              {/* Generation fill + line */}
              <path d={genArea} fill="#1d4ed8" fillOpacity={0.12} />
              <path d={genLine} fill="none" stroke="#1d4ed8" strokeWidth={2} />

              {/* Demand dashed line */}
              <path d={demLine} fill="none" stroke="#0f172a" strokeWidth={1.6} strokeDasharray="4 3" />

              {/* Storage SOC curve (right axis 0..100%) */}
              {simulation.hasStorage && (
                <path d={socLine} fill="none" stroke="#0d9488" strokeWidth={1.8} />
              )}

              {/* Current hour vertical cursor */}
              <line
                x1={xOf(curIdx)}
                x2={xOf(curIdx)}
                y1={PAD_T}
                y2={PAD_T + innerH}
                stroke="#ea580c"
                strokeWidth={1.5}
              />
              <circle cx={xOf(curIdx)} cy={yOf(pt.totalGenMW)} r={3} fill="#1d4ed8" />
              <circle cx={xOf(curIdx)} cy={yOf(pt.demandMW)} r={2.8} fill="#0f172a" />
              {simulation.hasStorage && (
                <circle cx={xOf(curIdx)} cy={ySoc(pt.storageSocPct)} r={2.8} fill="#0d9488" />
              )}

              {/* Axis labels */}
              {[0, 6, 12, 18, 23].map((h) => (
                <text
                  key={h}
                  x={xOf(h)}
                  y={H - 3}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[8.5px]"
                >
                  {String(h).padStart(2, '0')}h
                </text>
              ))}
              <text x={PAD_L - 4} y={PAD_T + 7} textAnchor="end" className="fill-slate-400 font-mono text-[8px]">
                {maxMW.toFixed(0)}
              </text>
              {simulation.hasStorage && (
                <text x={W - PAD_R + 4} y={PAD_T + 7} textAnchor="start" className="fill-teal-700 font-mono text-[8px]">
                  100%
                </text>
              )}
            </svg>
            <div className="flex items-center gap-3 px-1">
              <input
                type="range"
                min={0}
                max={23}
                step={1}
                value={curIdx}
                onChange={(e) => onHourChange(Number(e.target.value))}
                className="lab-slider flex-1"
                aria-label="Scrub hour of day"
              />
              <div className="flex items-center gap-2.5 text-[9.5px] text-slate-600 shrink-0">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-blue-700" /> Gen
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-0.5 w-3 bg-slate-900" /> Demand
                </span>
                {simulation.hasStorage && (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-teal-600" /> SOC
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Compact Hourly + 24h KPI Summary */}
          <div className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0 border-l border-slate-200 pl-4">
            <div>
              <div className="text-[9.5px] text-slate-500">Hour Gen</div>
              <div className="font-mono font-semibold tabular-nums text-blue-700">
                {pt.totalGenMW.toFixed(1)} MW
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500">Hour Load</div>
              <div className="font-mono font-semibold tabular-nums text-slate-900">
                {pt.demandMW.toFixed(1)} MW
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500">Storage SOC</div>
              <div className="font-mono font-semibold tabular-nums text-teal-700">
                {simulation.hasStorage ? `${pt.storageSocPct.toFixed(0)}%` : 'None'}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500">Self-Suff.</div>
              <div className="font-mono font-semibold tabular-nums text-slate-900">
                {simulation.selfSufficiencyPct.toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500">Curtailment</div>
              <div className="font-mono font-semibold tabular-nums text-amber-700">
                {simulation.curtailmentMWh.toFixed(1)} MWh
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500">24h CO₂</div>
              <div className="font-mono font-semibold tabular-nums text-slate-900">
                {simulation.avgCo2GPerKwh} g/kWh
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
