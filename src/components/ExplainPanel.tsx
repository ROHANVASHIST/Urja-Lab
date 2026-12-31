import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Circle,
  FlaskConical,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getComponentAnatomy } from '../physics/componentAnatomy';
import { getPartFlowStages } from '../physics/flowStages';
import { PREDICTION_CHALLENGES } from '../physics/predictions';
import { SimulationOutput, SystemModule } from '../physics/types';

export interface ExplainPanelProps {
  module: SystemModule;
  params: Record<string, number>;
  output: SimulationOutput;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  onOpenCutout?: (partId: string) => void;
  solverMode?: 'worker' | 'fallback';
  solverStepMs?: number;
}

/**
 * Dedicated 'Explain' panel React component.
 * Displays active governing equations, live parameter limits,
 * validation status & benchmark accuracy, assumptions, research references,
 * and an interactive "Predict, then run" learning challenge.
 */
export function ExplainPanel({
  module,
  params,
  output,
  selectedPartId,
  onSelectPart,
  onOpenCutout,
  solverMode = 'worker',
  solverStepMs = 0,
}: ExplainPanelProps) {
  const selectedPart =
    module.parts.find((p) => p.id === selectedPartId) ?? module.parts[0];
  const partFlowStages = getPartFlowStages(module.id, selectedPart.id);
  const partAnatomy = getComponentAnatomy(module.id, selectedPart.id);

  // Predict-then-run local state (resets cleanly per system)
  const challenge = PREDICTION_CHALLENGES[module.id];
  const [selectedGuess, setSelectedGuess] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setSelectedGuess(null);
    setRevealed(false);
  }, [module.id]);

  // Filter parameters linked to the selected 3D component (fallback to all parameters)
  const relevantParams = selectedPart.relatedParamIds?.length
    ? module.parameters.filter((p) => selectedPart.relatedParamIds!.includes(p.id))
    : module.parameters;

  const outOfRangeCount = relevantParams.filter((p) => {
    const v = params[p.id] ?? p.defaultValue;
    return v < p.validMin || v > p.validMax;
  }).length;

  const primaryBenchmark = module.validation.benchmarks[0];

  return (
    <div className="space-y-5" aria-label={`Explain panel for ${selectedPart.name}`}>
      {/* 1. 3D Component Selector */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            Selected 3D Component
          </div>
          <span className="text-[10.5px] text-slate-500">
            Hover part in 3D or choose below
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Component selector">
          {module.parts.map((part) => {
            const active = selectedPart.id === part.id;
            return (
              <button
                key={part.id}
                type="button"
                onClick={() => onSelectPart(part.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {part.name.split(' (')[0]}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Component Summary & Active Governing Equations */}
      <section className="border-t border-slate-200 pt-4">
        <div className="text-[11px] text-slate-500">
          <span className="font-medium text-blue-700">{selectedPart.role}</span>
          <span aria-hidden="true"> · </span>
          <span>Model v{module.version}</span>
          <span aria-hidden="true"> · </span>
          <span>{solverMode === 'worker' ? 'Web Worker' : 'Local Solver'}</span>
          {solverStepMs > 0 && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{solverStepMs.toFixed(2)} ms</span>
            </>
          )}
        </div>
        <div className="mt-1 flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900">{selectedPart.name}</h3>
          {onOpenCutout && (
            <button
              type="button"
              onClick={() => onOpenCutout(selectedPart.id)}
              className="shrink-0 rounded-md bg-slate-900 px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Zoomed Cutout
            </button>
          )}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{selectedPart.summary}</p>

        {partAnatomy && (
          <div className="mt-3.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
              {partAnatomy.specs.map((sp) => (
                <div key={sp.label}>
                  <div className="text-[10px] font-medium text-slate-500">{sp.label}</div>
                  <div className="font-mono text-[10.5px] font-semibold text-slate-900 tabular-nums">
                    {sp.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-md border border-slate-200 bg-white p-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-800">
                  Cutaway Sub-Parts ({partAnatomy.subAssemblies.length})
                </h4>
                <span className="text-[10px] text-slate-500">{partAnatomy.category}</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {partAnatomy.subAssemblies.map((sa, idx) => (
                  <div key={sa.name} className="border-t border-slate-100 pt-1.5 first:border-t-0 first:pt-0 text-[10.5px] leading-snug">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        {idx + 1}. {sa.name}
                      </span>
                      <span className="shrink-0 font-mono text-[9.5px] text-blue-700">
                        {sa.material}
                      </span>
                    </div>
                    <div className="text-slate-600">{sa.function}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {partFlowStages.length > 0 && (
          <div className="mt-3.5 space-y-2">
            <h4 className="text-xs font-semibold text-slate-800">Fuel & Phase Transformation Here</h4>
            {partFlowStages.map((fs, idx) => (
              <div key={`${fs.stage}-${idx}`} className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] leading-snug">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: fs.color }} />
                    {fs.stage}: {fs.medium}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{fs.state}</span>
                </div>
                <div className="mt-1.5 space-y-1 text-slate-700">
                  <div>
                    <span className="font-semibold text-slate-500">In: </span>
                    {fs.fuelIn}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Out: </span>
                    <span className="text-slate-900">{fs.fuelOut}</span>
                  </div>
                  <div className="rounded border border-teal-200/80 bg-teal-50/80 px-2 py-1 text-teal-950">
                    <span className="font-semibold text-teal-800">Changed: </span>
                    {fs.whatChanged}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 space-y-2">
          <h4 className="text-xs font-semibold text-slate-800">Active Governing Equations</h4>
          {selectedPart.equations.map((eq, i) => (
            <div key={i} className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="text-[10.5px] font-medium text-slate-500">{eq.label}</div>
              <div className="mt-0.5 font-mono text-xs font-medium text-slate-900">{eq.formula}</div>
              {eq.note && <div className="mt-0.5 text-[10.5px] text-slate-500">{eq.note}</div>}
            </div>
          ))}
        </div>

        {module.ports && module.ports.length > 0 && (
          <div className="mt-4">
            <h4 className="mb-1.5 text-xs font-semibold text-slate-800">Typed System Ports</h4>
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
              {module.ports.map((port) => {
                const dirSymbol = port.direction === 'in' ? '→ IN' : port.direction === 'out' ? 'OUT →' : '↔ BI';
                return (
                  <div key={port.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800">{port.label}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="capitalize text-slate-500">{port.type}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-slate-600">
                      {dirSymbol} ({port.unit})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. Live Parameter Limits Table */}
      <section className="border-t border-slate-200 pt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            Parameter Limits
          </h4>
          {outOfRangeCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-800">
              <AlertTriangle className="h-3 w-3" />
              {outOfRangeCount} outside range
            </span>
          ) : (
            <span className="text-[10.5px] font-medium text-teal-700">All within range</span>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-semibold text-slate-600">
                <th className="px-2.5 py-1.5">Parameter</th>
                <th className="px-2.5 py-1.5 text-right">Current</th>
                <th className="px-2.5 py-1.5 text-right">Valid Range</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {relevantParams.map((p) => {
                const v = params[p.id] ?? p.defaultValue;
                const ok = v >= p.validMin && v <= p.validMax;
                const isMode = p.unit === 'mode';
                return (
                  <tr key={p.id} className={ok ? '' : 'bg-amber-50/70'}>
                    <td className="px-2.5 py-1.5 font-medium text-slate-800">
                      {p.label}{' '}
                      <span className="font-serif italic font-normal text-slate-500">({p.symbol})</span>
                    </td>
                    <td
                      className={`px-2.5 py-1.5 text-right font-mono tabular-nums ${
                        ok ? 'text-slate-900' : 'font-semibold text-amber-800'
                      }`}
                    >
                      {isMode ? (v >= 0.5 ? 'Auto' : 'Manual') : `${v} ${p.unit}`}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-500">
                      {isMode ? 'Auto / Manual' : `${p.validMin}–${p.validMax} ${p.unit}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          Envelope: <span className="text-slate-700">{selectedPart.validRange}</span>
        </p>
      </section>

      {/* 4. Validation Status & Conservation Closure */}
      <section className="border-t border-slate-200 pt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
            Validation Status
          </h4>
          <span className="font-mono text-[10.5px] font-medium tabular-nums text-teal-700">
            {module.validation.statusLabel}
          </span>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-medium text-slate-800">
              Max Benchmark Error: <span className="font-mono tabular-nums">{module.validation.maxErrorPct}%</span>
            </span>
            <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
              Tol ≤ {module.validation.tolerancePct}%
            </span>
          </div>
          {primaryBenchmark && (
            <div className="mt-1 text-[11px] text-slate-600">
              {primaryBenchmark.name}: <span className="font-mono tabular-nums">{primaryBenchmark.modelValue}</span> vs{' '}
              <span className="font-mono tabular-nums">{primaryBenchmark.referenceValue} {primaryBenchmark.unit === '—' ? '' : primaryBenchmark.unit}</span>{' '}
              ({primaryBenchmark.referenceTool})
            </div>
          )}
          <div className="mt-2 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
            Energy balance residual:{' '}
            <span className="font-mono font-medium tabular-nums text-slate-900">
              {output.sankey.balanceResidualPct.toFixed(4)}%
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {module.validation.checks.map((chk) => (
              <div key={chk.level} className="flex items-center gap-1.5 text-[10.5px]">
                {chk.passed ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-teal-700" />
                ) : (
                  <Circle className="h-3 w-3 shrink-0 text-slate-300" />
                )}
                <span className={chk.passed ? 'text-slate-800' : 'text-slate-500'}>
                  L{chk.level} {chk.passed ? 'Pass' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Assumptions */}
      <section className="border-t border-slate-200 pt-4">
        <h4 className="text-xs font-semibold text-slate-800">Modelling Assumptions</h4>
        <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
          {selectedPart.assumptions.map((a, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-slate-400">·</span>
              <span>{a}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 6. Predict, Then Run Challenge */}
      {challenge && (
        <section className="rounded-md border border-blue-200 bg-blue-50/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
            <FlaskConical className="h-3.5 w-3.5 text-blue-700" />
            Predict, then run
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-800">{challenge.prompt}</p>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {challenge.options.map((opt) => {
              const isPicked = selectedGuess === opt.id;
              const isCorrect = opt.id === challenge.correctOptionId;
              let style = 'border-slate-200 bg-white text-slate-700 hover:border-blue-400';
              if (revealed) {
                if (isCorrect) style = 'border-teal-600 bg-teal-50 text-teal-900 font-semibold';
                else if (isPicked && !isCorrect) style = 'border-red-400 bg-red-50 text-red-900';
              } else if (isPicked) {
                style = 'border-blue-700 bg-blue-700 text-white font-semibold';
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelectedGuess(opt.id);
                    setRevealed(true);
                  }}
                  className={`rounded border px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${style}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {revealed && (
            <div className="mt-2.5 border-t border-blue-200/80 pt-2 text-[11px] leading-relaxed text-slate-700">
              <strong className={selectedGuess === challenge.correctOptionId ? 'text-teal-800' : 'text-amber-900'}>
                {selectedGuess === challenge.correctOptionId ? 'Spot on. ' : 'Not quite. '}
              </strong>
              {challenge.explanation}
              {challenge.suggestedParamChange && (
                <div className="mt-1 text-slate-500">{challenge.suggestedParamChange}</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 7. Research References */}
      <section className="border-t border-slate-200 pt-4">
        <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <BookOpen className="h-3.5 w-3.5 text-slate-500" />
          Research References
        </h4>
        <div className="space-y-2 text-[11px] leading-snug text-slate-600">
          <div>
            <div className="font-semibold text-slate-700">Component Sources</div>
            <ul className="mt-1 space-y-1">
              {selectedPart.references.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-slate-100 pt-2">
            <div className="font-semibold text-slate-700">System Literature</div>
            <ul className="mt-1 space-y-1">
              {module.references.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
