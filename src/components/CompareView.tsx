import { SavedRunSnapshot, SimulationOutput, SystemModule } from '../physics/types';
import { CharacteristicCurveChart } from './PhysicsCharts';
import { SankeyDiagram } from './SankeyDiagram';

interface CompareViewProps {
  module: SystemModule;
  currentParams: Record<string, number>;
  currentOutput: SimulationOutput;
  baseline: SavedRunSnapshot | null;
  onPinCurrent: () => void;
  onClearBaseline: () => void;
  onApplyPresetAsBaseline: (presetId: string) => void;
}

export function CompareView({
  module,
  currentParams,
  currentOutput,
  baseline,
  onPinCurrent,
  onClearBaseline,
  onApplyPresetAsBaseline,
}: CompareViewProps) {
  const sameSystem = baseline && baseline.systemId === module.id;

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Scenario Comparison
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {module.name} · Overlay Baseline Run A against your live Lab configuration (Run B).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPinCurrent}
              className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              Pin Live as Run A
            </button>
            {baseline && (
              <button
                type="button"
                onClick={onClearBaseline}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Clear Run A
              </button>
            )}
          </div>
        </div>

        {/* If no baseline for current system, let user immediately load a reference preset as Run A */}
        {!sameSystem ? (
          <div className="mt-8 rounded-md border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">Select a Baseline (Run A) to Compare</h2>
            <p className="mt-1 text-xs text-slate-600">
              Pin your current live parameters or choose one of the built-in {module.name} reference presets below.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {module.presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPresetAsBaseline(p.id)}
                  className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                >
                  Use “{p.label}” as Run A
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Delta Headline Table */}
            <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="px-4 py-2.5">Headline Output</th>
                    <th className="px-4 py-2.5 text-right">Run A ({baseline.label})</th>
                    <th className="px-4 py-2.5 text-right">Run B (Live Lab)</th>
                    <th className="px-4 py-2.5 text-right">Delta (B − A)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentOutput.headline.map((metric, idx) => {
                    const baseM = baseline.output.headline[idx];
                    const delta = baseM ? metric.value - baseM.value : 0;
                    const p = metric.precision ?? 2;
                    return (
                      <tr key={metric.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{metric.label}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                          {baseM ? `${baseM.value.toFixed(p)} ${baseM.unit === '—' ? '' : baseM.unit}` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-blue-700">
                          {metric.value.toFixed(p)} {metric.unit === '—' ? '' : metric.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {delta >= 0 ? '+' : ''}
                          {delta.toFixed(p)} {metric.unit === '—' ? '' : metric.unit}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Overlaid Curve + Side-by-Side Sankey */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-white p-5">
                <CharacteristicCurveChart
                  curve={currentOutput.curve}
                  compareCurve={baseline.output.curve}
                  compareLabel={baseline.label}
                />
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-5">
                <h3 className="mb-3 text-xs font-semibold text-slate-800">Parameter Differences</h3>
                <dl className="divide-y divide-slate-100 text-xs">
                  {module.parameters.map((param) => {
                    const a = baseline.params[param.id] ?? param.defaultValue;
                    const b = currentParams[param.id] ?? param.defaultValue;
                    const diff = Math.abs(b - a) > 1e-4;
                    return (
                      <div key={param.id} className="flex items-center justify-between py-1.5">
                        <dt className={diff ? 'font-semibold text-slate-900' : 'text-slate-500'}>
                          {param.label}
                        </dt>
                        <dd className="font-mono tabular-nums text-slate-700">
                          <span className="text-slate-400">{a}</span>
                          <span className="mx-2 text-slate-300">→</span>
                          <span className={diff ? 'font-semibold text-blue-700' : 'text-slate-600'}>
                            {b} {param.unit}
                          </span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-white p-5">
                <SankeyDiagram data={baseline.output.sankey} title={`Run A Flow (${baseline.label})`} />
              </div>
              <div className="rounded-md border border-slate-200 bg-white p-5">
                <SankeyDiagram data={currentOutput.sankey} title="Run B Flow (Live Lab)" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
