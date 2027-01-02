import { ArrowRight, CheckCircle2, Sparkles, TrendingDown, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { WeatherProfile } from '../physics/builderDispatch';
import {
  optimizeBuilderMix,
  OptimizerObjective,
} from '../physics/mixOptimizer';
import type { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';
import type { EconomicAssumptions } from '../physics/technoEconomics';

interface BuilderOptimizerModalProps {
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  profile: WeatherProfile;
  assumptions: EconomicAssumptions;
  onApply: (optimizedNodes: BuilderNodeRecord[], summary: string) => void;
  onClose: () => void;
}

export function BuilderOptimizerModal({
  nodes,
  edges,
  profile,
  assumptions,
  onApply,
  onClose,
}: BuilderOptimizerModalProps) {
  const [objective, setObjective] = useState<OptimizerObjective>('lowest-lcoe');
  const [minRel, setMinRel] = useState<number>(95);
  const [maxCarbon, setMaxCarbon] = useState<number | null>(null);

  const result = useMemo(
    () =>
      optimizeBuilderMix(nodes, edges, profile, assumptions, {
        objective,
        minReliabilityPct: minRel,
        maxCarbonGPerKwh: maxCarbon,
      }),
    [assumptions, edges, maxCarbon, minRel, nodes, objective, profile],
  );

  // Convergence curve SVG coords
  const chartPath = useMemo(() => {
    const pts = result.convergence;
    if (pts.length <= 1) return '';
    const w = 360;
    const h = 76;
    const pad = 10;
    const vals = pts.map((p) => p.lcoe);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals, minV + 1);
    return pts
      .map((p, idx) => {
        const x = pad + (idx / Math.max(1, pts.length - 1)) * (w - pad * 2);
        const y = pad + (1 - (p.lcoe - minV) / (maxV - minV)) * (h - pad * 2);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [result.convergence]);

  const lcoeDiff = result.optimal.lcoeUSDPerMWh - result.baseline.lcoeUSDPerMWh;
  const capexDiff = result.optimal.capexMUSD - result.baseline.capexMUSD;
  const co2Diff = result.optimal.carbonGPerKwh - result.baseline.carbonGPerKwh;
  const relDiff = result.optimal.reliabilityPct - result.baseline.reliabilityPct;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <TrendingDown className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Automated Mix Optimizer</h2>
              <p className="text-[11px] text-slate-500">
                Scales generator &amp; storage blocks to minimize cost under reliability and carbon targets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
            aria-label="Close optimizer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="lab-scroll flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                Objective
              </label>
              <select
                value={objective}
                onChange={(e) => setObjective(e.target.value as OptimizerObjective)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="lowest-lcoe">Lowest LCOE ($/MWh)</option>
                <option value="net-zero">Balanced Net-Zero</option>
                <option value="max-reliability">Max Reliability</option>
              </select>
            </div>

            <div>
              <label className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                Min Reliability
              </label>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {[90, 95, 99].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMinRel(val)}
                    className={`rounded-md border py-1.5 font-mono text-[11px] font-semibold cursor-pointer ${
                      minRel === val
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                Carbon Cap (g/kWh)
              </label>
              <select
                value={maxCarbon === null ? 'none' : String(maxCarbon)}
                onChange={(e) =>
                  setMaxCarbon(e.target.value === 'none' ? null : Number(e.target.value))
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="none">No Cap</option>
                <option value="250">&le; 250 g/kWh</option>
                <option value="100">&le; 100 g/kWh</option>
                <option value="25">&le; 25 g/kWh (Deep Clean)</option>
              </select>
            </div>
          </div>

          {/* KPI Comparison Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              {
                label: 'LCOE',
                before: `$${result.baseline.lcoeUSDPerMWh.toFixed(1)}`,
                after: `$${result.optimal.lcoeUSDPerMWh.toFixed(1)}`,
                delta: `${lcoeDiff >= 0 ? '+' : ''}$${lcoeDiff.toFixed(1)}`,
                good: lcoeDiff <= 0.1,
                unit: '/MWh',
              },
              {
                label: 'CapEx',
                before: `$${result.baseline.capexMUSD.toFixed(1)}M`,
                after: `$${result.optimal.capexMUSD.toFixed(1)}M`,
                delta: `${capexDiff >= 0 ? '+' : ''}$${capexDiff.toFixed(1)}M`,
                good: capexDiff <= 0.1,
                unit: '',
              },
              {
                label: 'CO₂ Intensity',
                before: `${result.baseline.carbonGPerKwh.toFixed(0)}`,
                after: `${result.optimal.carbonGPerKwh.toFixed(0)}`,
                delta: `${co2Diff >= 0 ? '+' : ''}${co2Diff.toFixed(0)} g`,
                good: co2Diff <= 0,
                unit: ' g/kWh',
              },
              {
                label: 'Reliability',
                before: `${result.baseline.reliabilityPct.toFixed(1)}%`,
                after: `${result.optimal.reliabilityPct.toFixed(1)}%`,
                delta: `${relDiff >= 0 ? '+' : ''}${relDiff.toFixed(1)}%`,
                good: relDiff >= -0.05,
                unit: '',
              },
            ].map((k) => (
              <div key={k.label} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {k.label}
                </div>
                <div className="mt-1 flex items-baseline gap-1 font-mono">
                  <span className="text-sm font-bold text-slate-900">{k.after}</span>
                  <span className="text-[9.5px] text-slate-400">{k.unit}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate-400 line-through">{k.before}</span>
                  <span className={k.good ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                    {k.delta}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Summary & Convergence */}
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    result.feasible ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                />
                <span>{result.summary}</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-500">
                {result.feasible ? 'FEASIBLE' : 'BEST-EFFORT'}
              </span>
            </div>
            {chartPath && (
              <div className="mt-2.5 rounded border border-slate-100 bg-slate-50/80 p-2">
                <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
                  <span>LCOE Convergence Trajectory</span>
                  <span className="font-mono">{result.convergence.length} improvements</span>
                </div>
                <svg viewBox="0 0 360 76" className="h-[68px] w-full">
                  <path
                    d={chartPath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}
          </div>

          {/* Recommended Parameter Adjustments */}
          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
              Recommended Block Sizing ({result.adjustments.length})
            </div>
            {result.adjustments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-slate-500">
                No sizing tweaks needed — your current network already meets the best trade-off found.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Block</th>
                      <th className="px-3 py-2">Parameter</th>
                      <th className="px-3 py-2 text-right">Before</th>
                      <th className="px-3 py-2 text-center" />
                      <th className="px-3 py-2 text-right">Optimal</th>
                      <th className="px-3 py-2 text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.adjustments.map((adj) => (
                      <tr key={`${adj.nodeId}-${adj.paramId}`} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {adj.nodeLabel}
                          <div className="text-[10px] font-normal text-slate-500">{adj.systemName}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{adj.paramLabel}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-500">
                          {adj.beforeVal.toLocaleString()} {adj.unit}
                        </td>
                        <td className="px-1 py-2 text-center text-slate-400">
                          <ArrowRight className="mx-auto h-3 w-3" />
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-800">
                          {adj.afterVal.toLocaleString()} {adj.unit}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold ${
                            adj.pctChange >= 0 ? 'text-blue-700' : 'text-emerald-700'
                          }`}
                        >
                          {adj.pctChange >= 0 ? '+' : ''}
                          {adj.pctChange.toFixed(0)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-[11px] text-slate-500">
            Weather profile: <span className="font-semibold text-slate-700">{profile.label}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={result.adjustments.length === 0}
              onClick={() => {
                onApply(result.optimizedNodes, result.summary);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Apply Optimal Mix
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
