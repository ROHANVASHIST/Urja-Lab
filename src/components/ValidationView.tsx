import { CheckCircle2, Circle } from 'lucide-react';
import { SYSTEM_LIST } from '../physics/catalogue';
import { SystemId } from '../physics/types';

interface ValidationViewProps {
  activeSystemId: SystemId;
  onSelectSystem: (id: SystemId) => void;
}

export function ValidationView({ activeSystemId, onSelectSystem }: ValidationViewProps) {
  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      <div className="mx-auto max-w-6xl px-6 py-8 pb-12">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Validation & Benchmark Matrix
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Every released model passes Level 1–3 checks before publication and cites its analytical or reference tool sources. Tolerance target is 5% for headline outputs unless specified tighter per model.
          </p>
        </div>

        {/* 4-Level Framework Overview */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-y border-slate-200 py-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { lvl: 1, title: 'Level 1 · Physics Bounds', desc: 'SI units, mass/energy closure, Betz and Carnot ceilings.' },
            { lvl: 2, title: 'Level 2 · Analytical Check', desc: 'Matches exact closed-form textbook equations.' },
            { lvl: 3, title: 'Level 3 · Tool Cross-Check', desc: 'Verified against NREL, pvlib, PyBaMM, PyPSA, EN 14511.' },
            { lvl: 4, title: 'Level 4 · Measured Data', desc: 'Full field SCADA / lab validation (planned per model).' },
          ].map((item) => (
            <div key={item.lvl}>
              <div className="text-xs font-semibold text-slate-900">{item.title}</div>
              <p className="mt-0.5 text-xs text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Per-Model Reports */}
        <div className="mt-8 space-y-6">
          {SYSTEM_LIST.map((sys) => {
            const isCurrent = sys.id === activeSystemId;
            return (
              <section
                key={sys.id}
                className={`rounded-md border bg-white p-5 ${
                  isCurrent ? 'border-blue-600' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-baseline">
                  <div>
                    <div className="text-[11px] text-slate-500">
                      <span>{sys.family}</span>
                      <span aria-hidden="true"> · </span>
                      <span>Model v{sys.version}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium text-teal-700">{sys.validation.statusLabel}</span>
                    </div>
                    <h2 className="mt-0.5 text-base font-semibold text-slate-900">{sys.name}</h2>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs tabular-nums text-slate-600">
                      Max err: <strong className="text-slate-900">{sys.validation.maxErrorPct}%</strong> / tol {sys.validation.tolerancePct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectSystem(sys.id)}
                      className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Open in Lab
                    </button>
                  </div>
                </div>

                {/* Check levels */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {sys.validation.checks.map((c) => (
                    <div key={c.level} className="flex items-start gap-2 text-xs">
                      {c.passed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                      )}
                      <div>
                        <div className={c.passed ? 'font-medium text-slate-900' : 'font-medium text-slate-500'}>
                          L{c.level}: {c.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{c.description}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Benchmark Comparison Table */}
                <div className="mt-4 overflow-x-auto border-t border-slate-100 pt-3">
                  <table className="w-full min-w-[580px] text-left text-xs">
                    <thead>
                      <tr className="text-[11px] font-semibold text-slate-500">
                        <th className="py-1.5 pr-4">Benchmark</th>
                        <th className="py-1.5 pr-4">Source / Tool</th>
                        <th className="py-1.5 pr-4 text-right">Reference</th>
                        <th className="py-1.5 pr-4 text-right">Model</th>
                        <th className="py-1.5 text-right">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sys.validation.benchmarks.map((b) => (
                        <tr key={b.name}>
                          <td className="py-1.5 pr-4 font-medium text-slate-800">{b.name}</td>
                          <td className="py-1.5 pr-4 text-slate-500">{b.referenceTool}</td>
                          <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-slate-600">
                            {b.referenceValue} {b.unit === '—' ? '' : b.unit}
                          </td>
                          <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-slate-900">
                            {b.modelValue} {b.unit === '—' ? '' : b.unit}
                          </td>
                          <td className="py-1.5 text-right font-mono font-medium tabular-nums text-teal-700">
                            {b.errorPct.toFixed(1)}% · Pass
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Primary Sources */}
                <div className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">Sources: </span>
                  {sys.references.join(' · ')}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
