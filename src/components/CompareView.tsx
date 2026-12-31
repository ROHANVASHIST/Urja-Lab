import { ArrowRight, Copy, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SYSTEM_LIST, SYSTEM_MODULES } from '../physics/catalogue';
import { SystemId } from '../physics/types';
import { CharacteristicCurveChart } from './PhysicsCharts';
import { SankeyDiagram } from './SankeyDiagram';

interface CompareViewProps {
  activeSystemId: SystemId;
  liveParams: Record<string, number>;
  onSelectSystemAndParams: (systemId: SystemId, nextParams: Record<string, number>) => void;
}

function defaultParamsFor(id: SystemId): Record<string, number> {
  const mod = SYSTEM_MODULES[id];
  const out: Record<string, number> = {};
  for (const p of mod.parameters) out[p.id] = p.defaultValue;
  return out;
}

export function CompareView({
  activeSystemId,
  liveParams,
  onSelectSystemAndParams,
}: CompareViewProps) {
  const [selectedId, setSelectedId] = useState<SystemId>(activeSystemId);
  const [paramsA, setParamsA] = useState<Record<string, number>>(() => defaultParamsFor(activeSystemId));
  const [paramsB, setParamsB] = useState<Record<string, number>>(() => ({
    ...defaultParamsFor(activeSystemId),
    ...liveParams,
  }));

  // Sync if parent system changed explicitly
  useEffect(() => {
    setSelectedId(activeSystemId);
    setParamsA(defaultParamsFor(activeSystemId));
    setParamsB({ ...defaultParamsFor(activeSystemId), ...liveParams });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSystemId]);

  const module = SYSTEM_MODULES[selectedId];

  const handleSwitchSystem = (nextId: SystemId) => {
    const def = defaultParamsFor(nextId);
    const mod = SYSTEM_MODULES[nextId];
    setSelectedId(nextId);
    setParamsA({ ...def });
    const altPreset = mod.presets[1];
    setParamsB(altPreset ? { ...def, ...altPreset.params } : { ...def });
  };

  const evalVar = (params: Record<string, number>) => {
    const st = module.createInitialState(params);
    return module.step(st, params, 0.05, []).output;
  };

  const outA = useMemo(() => evalVar(paramsA), [module, paramsA]); // eslint-disable-line react-hooks/exhaustive-deps
  const outB = useMemo(() => evalVar(paramsB), [module, paramsB]); // eslint-disable-line react-hooks/exhaustive-deps

  const grouped = useMemo(() => {
    const order = [
      'Renewable generation',
      'Thermal and nuclear',
      'Storage and fuels',
      'Networks, conversion and demand',
    ] as const;
    return order.map((fam) => ({
      fam,
      items: SYSTEM_LIST.filter((s) => s.family === fam),
    }));
  }, []);

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        {/* Header & System Selector */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Side-by-Side Variation Compare
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Choose any of the 30 systems and modify Variation A (Nominal) and Variation B (Modified) side by side to see exact physical differences.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="compare-system-select" className="sr-only">
              System to compare
            </label>
            <select
              id="compare-system-select"
              value={selectedId}
              onChange={(e) => handleSwitchSystem(e.target.value as SystemId)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {grouped.map((g) => (
                <optgroup key={g.fam} label={g.fam}>
                  {g.items.map((sys) => (
                    <option key={sys.id} value={sys.id}>
                      {sys.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onSelectSystemAndParams(selectedId, paramsB)}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              Open B in 3D Lab
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Two Editable Variation Cards Side by Side */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Variation A (Nominal) */}
          <section className="rounded-md border border-slate-300 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Variation A · Nominal Baseline</h2>
                <div className="text-[11px] text-slate-500">{outA.operatingState}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setParamsA(defaultParamsFor(selectedId))}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Nominal
                </button>
                <button
                  type="button"
                  onClick={() => setParamsB({ ...paramsA })}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  Copy A → B
                </button>
              </div>
            </div>

            {module.presets.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1">
                {module.presets.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setParamsA({ ...defaultParamsFor(selectedId), ...pr.params })}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 cursor-pointer"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {module.parameters.map((p) => {
                const v = paramsA[p.id] ?? p.defaultValue;
                return (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <label htmlFor={`varA-${p.id}`} className="font-medium text-slate-700">
                        {p.label} <span className="font-serif italic text-slate-400">({p.symbol})</span>
                      </label>
                      <span className="font-mono text-[11.5px] tabular-nums text-slate-900">
                        {v} {p.unit}
                      </span>
                    </div>
                    <input
                      id={`varA-${p.id}`}
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={v}
                      onChange={(e) => setParamsA((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))}
                      className="w-full accent-slate-700 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Variation B (Modified) */}
          <section className="rounded-md border border-blue-300 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2.5">
              <div>
                <h2 className="text-sm font-semibold text-blue-900">Variation B · Modified Design</h2>
                <div className="text-[11px] text-blue-700/80">{outB.operatingState}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setParamsB(defaultParamsFor(selectedId))}
                  className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Nominal
                </button>
              </div>
            </div>

            {module.presets.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1">
                {module.presets.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setParamsB({ ...defaultParamsFor(selectedId), ...pr.params })}
                    className="rounded border border-blue-200 bg-blue-50/40 px-2 py-0.5 text-[10.5px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {module.parameters.map((p) => {
                const vA = paramsA[p.id] ?? p.defaultValue;
                const vB = paramsB[p.id] ?? p.defaultValue;
                const changed = Math.abs(vB - vA) > 1e-4;
                return (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <label htmlFor={`varB-${p.id}`} className={changed ? 'font-semibold text-blue-900' : 'font-medium text-slate-700'}>
                        {p.label} <span className="font-serif italic text-slate-400">({p.symbol})</span>
                      </label>
                      <span className={`font-mono text-[11.5px] tabular-nums ${changed ? 'font-semibold text-blue-700' : 'text-slate-900'}`}>
                        {vB} {p.unit}
                        {changed && (
                          <span className="ml-1.5 text-[10px] text-slate-500">
                            ({vB - vA >= 0 ? '+' : ''}
                            {(vB - vA).toFixed(p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0)})
                          </span>
                        )}
                      </span>
                    </div>
                    <input
                      id={`varB-${p.id}`}
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={vB}
                      onChange={(e) => setParamsB((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))}
                      className="w-full accent-blue-700 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Delta Headline Comparison Table */}
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full min-w-[580px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-2.5">Headline Output</th>
                <th className="px-4 py-2.5 text-right">Variation A (Nominal)</th>
                <th className="px-4 py-2.5 text-right">Variation B (Modified)</th>
                <th className="px-4 py-2.5 text-right">Delta (B − A)</th>
                <th className="px-4 py-2.5 text-right">% Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {outB.headline.map((metric, idx) => {
                const baseM = outA.headline[idx];
                const a = baseM ? baseM.value : 0;
                const b = metric.value;
                const delta = b - a;
                const pct = Math.abs(a) > 1e-6 ? (delta / Math.abs(a)) * 100 : null;
                const prec = metric.precision ?? 2;
                const unit = metric.unit === '—' ? '' : ` ${metric.unit}`;
                return (
                  <tr key={metric.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{metric.label}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {baseM ? `${a.toFixed(prec)}${unit}` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-blue-700">
                      {b.toFixed(prec)}{unit}
                    </td>
                    <td className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums ${Math.abs(delta) < 1e-4 ? 'text-slate-400' : delta > 0 ? 'text-teal-700' : 'text-amber-700'}`}>
                      {delta >= 0 ? '+' : ''}{delta.toFixed(prec)}{unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {pct === null ? '—' : `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Overlaid Characteristic Curve */}
        <div className="rounded-md border border-slate-200 bg-white p-5">
          <CharacteristicCurveChart
            curve={outB.curve}
            compareCurve={outA.curve}
            compareLabel="Variation A (Nominal)"
          />
        </div>

        {/* Side-by-Side Sankey Energy Flow Diagrams */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-md border border-slate-200 bg-white p-5">
            <SankeyDiagram data={outA.sankey} title="Variation A Energy Flow (Nominal)" />
          </div>
          <div className="rounded-md border border-blue-200 bg-white p-5">
            <SankeyDiagram data={outB.sankey} title="Variation B Energy Flow (Modified)" />
          </div>
        </div>
      </div>
    </div>
  );
}
