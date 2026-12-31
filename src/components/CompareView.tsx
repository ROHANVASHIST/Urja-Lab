import { ArrowLeftRight, ArrowRight, ArrowDown, ArrowUp, Copy, Minus, RotateCcw } from 'lucide-react';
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

  const handleSwap = () => {
    setParamsA({ ...paramsB });
    setParamsB({ ...paramsA });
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

  const changedCount = useMemo(
    () =>
      module.parameters.filter(
        (p) => Math.abs((paramsB[p.id] ?? p.defaultValue) - (paramsA[p.id] ?? p.defaultValue)) > 1e-4,
      ).length,
    [module.parameters, paramsA, paramsB],
  );

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      {/* Architectural CAD Header Band */}
      <div className="cad-grid-bg border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-6 py-7">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                A/B design trade-off analysis
              </p>
              <h1
                className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                Side-by-Side Variation Compare
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
                Adjust Variation A (Baseline) and Variation B (Modified) in parallel to inspect exact delta outputs, overlaid characteristic curves, and dual Sankey flows.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label htmlFor="compare-system-select" className="sr-only">
                System to compare
              </label>
              <select
                id="compare-system-select"
                value={selectedId}
                onChange={(e) => handleSwitchSystem(e.target.value as SystemId)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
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
                onClick={handleSwap}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                title="Swap Variation A and Variation B parameters"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Swap
              </button>
              <button
                type="button"
                onClick={() => onSelectSystemAndParams(selectedId, paramsB)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap"
              >
                Open B in 3D Lab
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Headline Delta Summary Strip */}
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {outB.headline.slice(0, 4).map((metric, idx) => {
              const baseM = outA.headline[idx];
              const a = baseM ? baseM.value : 0;
              const b = metric.value;
              const delta = b - a;
              const pct = Math.abs(a) > 1e-6 ? (delta / Math.abs(a)) * 100 : null;
              const prec = metric.precision ?? 2;
              const unit = metric.unit === '—' ? '' : ` ${metric.unit}`;
              const flat = Math.abs(delta) < 1e-4;
              const up = delta > 0;
              return (
                <div key={metric.id} className="studio-card rounded-xl px-4 py-3.5">
                  <div className="text-[11px] font-medium text-slate-500">{metric.label}</div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {b.toFixed(prec)}
                      <span className="text-[11px] font-normal text-slate-500">{unit}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        flat ? 'text-slate-400' : up ? 'text-teal-700' : 'text-amber-700'
                      }`}
                    >
                      {flat ? (
                        <Minus className="h-3 w-3" />
                      ) : up ? (
                        <ArrowUp className="h-3 w-3" />
                      ) : (
                        <ArrowDown className="h-3 w-3" />
                      )}
                      {pct === null ? `${delta >= 0 ? '+' : ''}${delta.toFixed(prec)}` : `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`}
                    </span>
                  </div>
                  {/* Relative A vs B mini comparison bar */}
                  {(() => {
                    const maxAbs = Math.max(1e-6, Math.abs(a), Math.abs(b));
                    const wA = Math.max(4, (Math.abs(a) / maxAbs) * 100);
                    const wB = Math.max(4, (Math.abs(b) / maxAbs) * 100);
                    return (
                      <div className="mt-2 space-y-1" aria-hidden="true">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-slate-400 transition-all duration-200" style={{ width: `${wA}%` }} />
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-blue-50">
                          <div className="h-full rounded-full bg-blue-700 transition-all duration-200" style={{ width: `${wB}%` }} />
                        </div>
                      </div>
                    );
                  })()}
                  <div className="mt-1.5 font-mono text-[10.5px] tabular-nums text-slate-400">
                    Baseline A: {a.toFixed(prec)}{unit}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6 pb-12">
        {/* Two Editable Variation Cards Side by Side */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Variation A (Nominal) */}
          <section className="studio-card overflow-hidden rounded-xl">
            <div className="h-[3px] w-full bg-gradient-to-r from-slate-500 to-slate-700" aria-hidden="true" />
            <div className="bg-gradient-to-b from-slate-50/70 via-white to-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Variation A · Baseline</h2>
                  <div className="text-[11px] text-slate-500">{outA.operatingState}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setParamsA(defaultParamsFor(selectedId))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setParamsB({ ...paramsA })}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Copy A → B
                  </button>
                </div>
              </div>

              {module.presets.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {module.presets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setParamsA({ ...defaultParamsFor(selectedId), ...pr.params })}
                      className="rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-[10.5px] font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-white cursor-pointer"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3.5">
                {module.parameters.map((p) => {
                  const v = paramsA[p.id] ?? p.defaultValue;
                  return (
                    <div key={p.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <label htmlFor={`varA-${p.id}`} className="font-medium text-slate-700">
                          {p.label} <span className="font-serif italic text-slate-400">({p.symbol})</span>
                        </label>
                        <span className="font-mono text-[11.5px] font-semibold tabular-nums text-slate-900">
                          {v} <span className="font-normal text-slate-500">{p.unit}</span>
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
                        className="lab-slider slider-slate"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Variation B (Modified) */}
          <section className="studio-card overflow-hidden rounded-xl border-blue-200/90">
            <div className="h-[3px] w-full bg-gradient-to-r from-blue-700 to-teal-600" aria-hidden="true" />
            <div className="bg-gradient-to-b from-blue-50/50 via-white to-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-blue-900">Variation B · Modified</h2>
                    {changedCount > 0 && (
                      <span className="font-mono text-[10.5px] text-blue-700">
                        · {changedCount} changed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-blue-700/80">{outB.operatingState}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setParamsB(defaultParamsFor(selectedId))}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>
              </div>

              {module.presets.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {module.presets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setParamsB({ ...defaultParamsFor(selectedId), ...pr.params })}
                      className="rounded-md border border-blue-200 bg-blue-50/50 px-2.5 py-1 text-[10.5px] font-medium text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 cursor-pointer"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3.5">
                {module.parameters.map((p) => {
                  const vA = paramsA[p.id] ?? p.defaultValue;
                  const vB = paramsB[p.id] ?? p.defaultValue;
                  const changed = Math.abs(vB - vA) > 1e-4;
                  return (
                    <div key={p.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <label
                          htmlFor={`varB-${p.id}`}
                          className={changed ? 'font-semibold text-blue-900' : 'font-medium text-slate-700'}
                        >
                          {p.label} <span className="font-serif italic text-slate-400">({p.symbol})</span>
                        </label>
                        <span
                          className={`font-mono text-[11.5px] tabular-nums ${
                            changed ? 'font-semibold text-blue-700' : 'font-semibold text-slate-900'
                          }`}
                        >
                          {vB} <span className="font-normal text-slate-500">{p.unit}</span>
                          {changed && (
                            <span className="ml-1.5 text-[10px] font-medium text-teal-700">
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
                        className="lab-slider"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Delta Headline Comparison Table */}
        <div className="studio-card overflow-x-auto rounded-xl">
          <table className="w-full min-w-[580px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-3">Headline Output</th>
                <th className="px-4 py-3 text-right">Variation A (Baseline)</th>
                <th className="px-4 py-3 text-right">Variation B (Modified)</th>
                <th className="px-4 py-3 text-right">Delta (B − A)</th>
                <th className="px-4 py-3 text-right">% Change</th>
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
                  <tr key={metric.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">{metric.label}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {baseM ? `${a.toFixed(prec)}${unit}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                      {b.toFixed(prec)}{unit}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-medium tabular-nums ${
                        Math.abs(delta) < 1e-4 ? 'text-slate-400' : delta > 0 ? 'text-teal-700' : 'text-amber-700'
                      }`}
                    >
                      {delta >= 0 ? '+' : ''}{delta.toFixed(prec)}{unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {pct === null ? '—' : `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Overlaid Characteristic Curve */}
        <div className="studio-card rounded-xl p-5">
          <CharacteristicCurveChart
            curve={outB.curve}
            compareCurve={outA.curve}
            compareLabel="Variation A (Baseline)"
          />
        </div>

        {/* Side-by-Side Sankey Energy Flow Diagrams */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="studio-card rounded-xl p-5">
            <SankeyDiagram data={outA.sankey} title="Variation A Energy Flow (Baseline)" />
          </div>
          <div className="studio-card rounded-xl border-blue-200/80 p-5">
            <SankeyDiagram data={outB.sankey} title="Variation B Energy Flow (Modified)" />
          </div>
        </div>
      </div>
    </div>
  );
}
