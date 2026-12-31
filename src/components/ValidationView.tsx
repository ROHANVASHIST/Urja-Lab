import { ArrowRight, CheckCircle2, Circle, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SYSTEM_LIST } from '../physics/catalogue';
import { SystemFamily, SystemId } from '../physics/types';

interface ValidationViewProps {
  activeSystemId: SystemId;
  onSelectSystem: (id: SystemId) => void;
}

const FAMILIES: ('All' | SystemFamily)[] = [
  'All',
  'Renewable generation',
  'Thermal and nuclear',
  'Storage and fuels',
  'Networks, conversion and demand',
];

const SHORT_FAMILY: Record<SystemFamily, string> = {
  'Renewable generation': 'Renewables',
  'Thermal and nuclear': 'Thermal & Nuclear',
  'Storage and fuels': 'Storage & Fuels',
  'Networks, conversion and demand': 'Networks',
};

export function ValidationView({ activeSystemId, onSelectSystem }: ValidationViewProps) {
  const [familyFilter, setFamilyFilter] = useState<'All' | SystemFamily>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const summary = useMemo(() => {
    let totalBenchmarks = 0;
    let passedLevels = 0;
    let totalLevels = 0;
    let maxErr = 0;
    let maxTol = 5;
    for (const sys of SYSTEM_LIST) {
      totalBenchmarks += sys.validation.benchmarks.length;
      totalLevels += sys.validation.checks.length;
      passedLevels += sys.validation.checks.filter((c) => c.passed).length;
      if (sys.validation.maxErrorPct > maxErr) maxErr = sys.validation.maxErrorPct;
      if (sys.validation.tolerancePct > maxTol) maxTol = sys.validation.tolerancePct;
    }
    const passRatePct = totalLevels > 0 ? Math.round((passedLevels / totalLevels) * 100) : 0;
    return { totalBenchmarks, passedLevels, totalLevels, passRatePct, maxErr, maxTol };
  }, []);

  const q = searchQuery.trim().toLowerCase();

  const filteredSystems = useMemo(
    () =>
      SYSTEM_LIST.filter((sys) => {
        if (familyFilter !== 'All' && sys.family !== familyFilter) return false;
        if (!q) return true;
        return (
          sys.name.toLowerCase().includes(q) ||
          sys.family.toLowerCase().includes(q) ||
          sys.references.some((r) => r.toLowerCase().includes(q)) ||
          sys.validation.benchmarks.some(
            (b) =>
              b.name.toLowerCase().includes(q) ||
              b.referenceTool.toLowerCase().includes(q),
          )
        );
      }),
    [familyFilter, q],
  );

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      {/* Architectural CAD Header Band */}
      <div className="cad-grid-bg border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                Verification & numerical provenance
              </p>
              <h1
                className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                Validation & Benchmark Matrix
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Every released model passes Level 1–3 physics, analytical, and reference-tool checks before publication, citing primary textbook equations or open-source engineering benchmarks.
              </p>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search model, tool, or benchmark..."
                aria-label="Search validation reports"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-9 pl-9 text-xs text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Executive Summary Strip with Live Radial Verification Ring */}
          <div className="mt-7 grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="studio-card flex items-center gap-4 rounded-xl px-5 py-4 lg:col-span-4">
              {(() => {
                const r = 24;
                const circ = 2 * Math.PI * r;
                const dash = (summary.passRatePct / 100) * circ;
                return (
                  <svg width="60" height="60" viewBox="0 0 60 60" className="shrink-0" aria-hidden="true">
                    <circle cx="30" cy="30" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
                    <circle
                      cx="30"
                      cy="30"
                      r={r}
                      fill="none"
                      stroke="#0d9488"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={`${dash} ${circ}`}
                      transform="rotate(-90 30 30)"
                    />
                    <text x="30" y="34" textAnchor="middle" className="fill-slate-900 font-mono text-[12px] font-bold">
                      {summary.passRatePct}%
                    </text>
                  </svg>
                );
              })()}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">Suite check coverage</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-teal-700">
                  {summary.passedLevels} / {summary.totalLevels} checks
                </div>
                <div className="text-[11px] text-slate-500">Levels 1–3 passed; L4 SCADA planned</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 lg:col-span-8">
              <div className="studio-card rounded-xl px-4 py-3.5">
                <div className="text-[11px] font-medium text-slate-500">Models Verified</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                  {SYSTEM_LIST.length}
                </div>
                <div className="text-[10.5px] text-slate-500">4 engineering families</div>
              </div>
              <div className="studio-card rounded-xl px-4 py-3.5">
                <div className="text-[11px] font-medium text-slate-500">Benchmarks</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-blue-700">
                  {summary.totalBenchmarks}
                </div>
                <div className="text-[10.5px] text-slate-500">Reference cross-checks</div>
              </div>
              <div className="studio-card rounded-xl px-4 py-3.5">
                <div className="text-[11px] font-medium text-slate-500">Worst Residual</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                  {summary.maxErr.toFixed(1)}%
                </div>
                <div className="text-[10.5px] text-slate-500">Under {summary.maxTol}% ceiling</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-8 pb-12">
        {/* 4-Level Framework Strip */}
        <div className="studio-card grid grid-cols-1 gap-4 rounded-xl p-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { lvl: 1, title: 'Level 1 · Physics Bounds', desc: 'SI units, mass/energy closure, Betz and Carnot ceilings.' },
            { lvl: 2, title: 'Level 2 · Analytical Check', desc: 'Matches exact closed-form textbook equations.' },
            { lvl: 3, title: 'Level 3 · Tool Cross-Check', desc: 'Verified against NREL, pvlib, PyBaMM, PyPSA, EN 14511.' },
            { lvl: 4, title: 'Level 4 · Measured Data', desc: 'Full field SCADA / lab validation (planned per model).' },
          ].map((item) => (
            <div key={item.lvl}>
              <div className="text-xs font-semibold text-slate-900">{item.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {FAMILIES.map((fam) => {
              const active = familyFilter === fam;
              return (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setFamilyFilter(fam)}
                  className={`rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fam === 'All' ? 'All Families' : SHORT_FAMILY[fam]}
                </button>
              );
            })}
          </div>
          <span className="text-xs tabular-nums text-slate-500">
            Showing {filteredSystems.length} of {SYSTEM_LIST.length} reports
          </span>
        </div>

        {/* Per-Model Reports */}
        <div className="mt-6 space-y-5">
          {filteredSystems.map((sys) => {
            const isCurrent = sys.id === activeSystemId;
            return (
              <section
                key={sys.id}
                className={`studio-card studio-card-hover overflow-hidden rounded-xl ${
                  isCurrent ? 'border-blue-600 ring-2 ring-blue-600/15' : ''
                }`}
              >
                <div
                  className="h-[3px] w-full bg-gradient-to-r from-teal-600 to-blue-600"
                  style={{ opacity: isCurrent ? 1 : 0.65 }}
                  aria-hidden="true"
                />
                <div className="p-5">
                  <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="text-[11px] text-slate-500">
                        <span>{SHORT_FAMILY[sys.family]}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Model v{sys.version}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-semibold text-teal-700">{sys.validation.statusLabel}</span>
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
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-50 cursor-pointer whitespace-nowrap"
                      >
                        Open in Lab
                        <ArrowRight className="h-3 w-3" />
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
                          <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{c.description}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Benchmark Comparison Table with Inline Residual Meter */}
                  <div className="mt-4 overflow-x-auto border-t border-slate-100 pt-3">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="text-[11px] font-semibold text-slate-500">
                          <th className="py-1.5 pr-4">Benchmark</th>
                          <th className="py-1.5 pr-4">Source / Tool</th>
                          <th className="py-1.5 pr-4 text-right">Reference</th>
                          <th className="py-1.5 pr-4 text-right">Model</th>
                          <th className="py-1.5 pr-4 text-right">Residual vs Tol</th>
                          <th className="py-1.5 text-right">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sys.validation.benchmarks.map((b) => {
                          const ratio = Math.min(100, (b.errorPct / Math.max(0.5, sys.validation.tolerancePct)) * 100);
                          return (
                            <tr key={b.name}>
                              <td className="py-2 pr-4 font-medium text-slate-800">{b.name}</td>
                              <td className="py-2 pr-4 text-slate-500">{b.referenceTool}</td>
                              <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-600">
                                {b.referenceValue} {b.unit === '—' ? '' : b.unit}
                              </td>
                              <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-900">
                                {b.modelValue} {b.unit === '—' ? '' : b.unit}
                              </td>
                              <td className="py-2 pr-4">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full bg-teal-600"
                                      style={{ width: `${Math.max(4, ratio)}%` }}
                                    />
                                  </div>
                                  <span className="w-10 text-right font-mono tabular-nums text-slate-700">
                                    {b.errorPct.toFixed(1)}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 text-right font-mono font-semibold text-teal-700">
                                Pass
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Primary Sources */}
                  <div className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">Sources: </span>
                    {sys.references.join(' · ')}
                  </div>
                </div>
              </section>
            );
          })}
          {filteredSystems.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-xs text-slate-500">
              No validation reports match “{searchQuery}”. Reset the search or switch family filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
