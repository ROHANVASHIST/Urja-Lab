import { Gauge, RotateCcw, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  applyGlobalScaleFactors,
  computeGlobalOptimizationPlan,
  GlobalScaleFactors,
  OptimizationObjective,
  WEATHER_PROFILES,
  WeatherProfile,
} from '../physics/builderDispatch';
import type { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';

interface BuilderGlobalTabProps {
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  weatherProfile: WeatherProfile;
  customProfiles: WeatherProfile[];
  onSelectProfile: (id: string) => void;
  onApplyNodes: (nextNodes: BuilderNodeRecord[], note: string) => void;
}

const DEFAULT_SCALES: GlobalScaleFactors = {
  solarScale: 1,
  windScale: 1,
  storageScale: 1,
  demandScale: 1,
};

export function BuilderGlobalTab({
  nodes,
  edges,
  weatherProfile,
  customProfiles,
  onSelectProfile,
  onApplyNodes,
}: BuilderGlobalTabProps) {
  const [scales, setScales] = useState<GlobalScaleFactors>(DEFAULT_SCALES);
  const [objective, setObjective] = useState<OptimizationObjective>('zero-deficit');

  const optPlan = useMemo(
    () => computeGlobalOptimizationPlan(nodes, edges, weatherProfile, objective),
    [edges, nodes, objective, weatherProfile],
  );

  const hasScaleChange =
    Math.abs(scales.solarScale - 1) > 0.01 ||
    Math.abs(scales.windScale - 1) > 0.01 ||
    Math.abs(scales.storageScale - 1) > 0.01 ||
    Math.abs(scales.demandScale - 1) > 0.01;

  return (
    <div className="space-y-4">
      {/* Weather Profile Selector */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-800">Active Weather &amp; Load Day</div>
        <div className="grid grid-cols-2 gap-1.5">
          {[...WEATHER_PROFILES, ...customProfiles].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectProfile(p.id)}
              className={`rounded border px-2 py-1.5 text-left text-[10.5px] cursor-pointer ${
                weatherProfile.id === p.id
                  ? 'border-blue-700 bg-blue-50 font-semibold text-blue-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="truncate">{p.shortLabel}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Fleet-Wide Global Scaling Sliders */}
      <div className="border-t border-slate-200 pt-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Gauge className="h-3.5 w-3.5 text-blue-700" />
            Global Fleet Multipliers
          </span>
          <button
            type="button"
            onClick={() => setScales(DEFAULT_SCALES)}
            className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>

        {(
          [
            { key: 'solarScale', label: 'Solar Fleet Scale' },
            { key: 'windScale', label: 'Wind Fleet Scale' },
            { key: 'storageScale', label: 'Storage Capacity Scale' },
            { key: 'demandScale', label: 'Demand Load Scale' },
          ] as const
        ).map((item) => (
          <label key={item.key} className="block space-y-1 text-[11px]">
            <div className="flex items-baseline justify-between">
              <span className="font-medium text-slate-700">{item.label}</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {scales[item.key].toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.2}
              step={0.05}
              value={scales[item.key]}
              onChange={(e) =>
                setScales((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
          </label>
        ))}

        <button
          type="button"
          disabled={!hasScaleChange}
          onClick={() => {
            const next = applyGlobalScaleFactors(nodes, scales);
            onApplyNodes(next, 'Applied global fleet scaling multipliers');
            setScales(DEFAULT_SCALES);
          }}
          className="w-full rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          Apply Fleet Multipliers
        </button>
      </div>

      {/* Multi-Objective Auto-Scaling Solvers */}
      <div className="border-t border-slate-200 pt-3 space-y-2.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <Sparkles className="h-3.5 w-3.5 text-teal-700" />
          Auto-Scaling Solvers
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'zero-deficit', label: 'Zero Deficit' },
              { id: 'min-lcoe', label: 'Min LCOE' },
              { id: 'min-carbon', label: 'Min Carbon' },
              { id: 'balanced', label: 'Balanced' },
            ] as const
          ).map((obj) => (
            <button
              key={obj.id}
              type="button"
              onClick={() => setObjective(obj.id)}
              className={`rounded border px-2 py-1.5 text-[11px] font-semibold cursor-pointer ${
                objective === obj.id
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {obj.label}
            </button>
          ))}
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 space-y-2 text-[10.5px]">
          <p className="leading-snug text-slate-600">{optPlan.summary}</p>
          <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
            <div className="rounded border border-slate-200 bg-white px-2 py-1">
              <div className="font-sans text-[9px] text-slate-500">Unserved</div>
              <div className="font-semibold text-slate-900">
                {optPlan.beforeSim.gridImportMWh.toFixed(1)} →{' '}
                <span className="text-teal-700">{optPlan.afterSim.gridImportMWh.toFixed(1)}</span>
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2 py-1">
              <div className="font-sans text-[9px] text-slate-500">Avg CO₂</div>
              <div className="font-semibold text-slate-900">
                {optPlan.beforeSim.avgCo2GPerKwh} →{' '}
                <span className="text-blue-700">{optPlan.afterSim.avgCo2GPerKwh}</span>
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2 py-1">
              <div className="font-sans text-[9px] text-slate-500">Reliability</div>
              <div className="font-semibold text-slate-900">
                {optPlan.beforeSim.reliabilityPct.toFixed(0)}% →{' '}
                <span className="text-teal-700">{optPlan.afterSim.reliabilityPct.toFixed(0)}%</span>
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2 py-1">
              <div className="font-sans text-[9px] text-slate-500">Curtailment</div>
              <div className="font-semibold text-slate-900">
                {optPlan.beforeSim.curtailmentMWh.toFixed(1)} →{' '}
                <span className="text-amber-700">{optPlan.afterSim.curtailmentMWh.toFixed(1)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={optPlan.adjustments.length === 0}
            onClick={() =>
              onApplyNodes(
                optPlan.sizedNodes.map((n) => ({ ...n, params: { ...n.params } })),
                `Applied ${objective} solver (${optPlan.adjustments.length} param changes)`,
              )
            }
            className="w-full rounded-md bg-teal-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-40 cursor-pointer"
          >
            {optPlan.adjustments.length > 0
              ? `Apply Solver Plan (${optPlan.adjustments.length} edits)`
              : 'Already Optimal'}
          </button>
        </div>
      </div>
    </div>
  );
}
