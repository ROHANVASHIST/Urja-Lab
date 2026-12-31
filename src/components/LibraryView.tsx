import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { FULL_CATALOGUE, SYSTEM_LIST } from '../physics/catalogue';
import { SystemFamily, SystemId } from '../physics/types';

interface LibraryViewProps {
  activeSystemId: SystemId;
  onOpenSystem: (id: SystemId, presetId?: string) => void;
}

const FAMILIES: ('All' | SystemFamily)[] = [
  'All',
  'Renewable generation',
  'Storage and fuels',
  'Networks, conversion and demand',
  'Thermal and nuclear',
];

export function LibraryView({ activeSystemId, onOpenSystem }: LibraryViewProps) {
  const [familyFilter, setFamilyFilter] = useState<'All' | SystemFamily>('All');
  const [onlyLive, setOnlyLive] = useState(false);

  const filteredCatalogue = FULL_CATALOGUE.filter((entry) => {
    if (familyFilter !== 'All' && entry.family !== familyFilter) return false;
    if (onlyLive && !entry.systemId) return false;
    return true;
  });

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      <div className="mx-auto max-w-6xl px-6 py-8">
        {/* Intro */}
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900" style={{ textWrap: 'balance' }}>
            Energy Systems Library
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            See it, change it, understand why, and check the source. Launch any interactive 3D model below, or browse the complete Phase 1–5 roadmap catalogue.
          </p>
        </div>

        {/* Interactive 3D Systems Grid */}
        <section className="mt-8">
          <div className="mb-4 flex items-baseline justify-between border-b border-slate-200 pb-2">
            <h2 className="text-sm font-semibold text-slate-900">Interactive 3D Models</h2>
            <span className="text-xs text-slate-500">{SYSTEM_LIST.length} live systems · Phases 1–3</span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {SYSTEM_LIST.map((sys) => {
              const isCurrent = sys.id === activeSystemId;
              return (
                <article
                  key={sys.id}
                  className={`flex flex-col justify-between rounded-md border bg-white p-5 transition-colors ${
                    isCurrent ? 'border-blue-600' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="text-[11px] text-slate-500">
                      <span>{sys.family}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{sys.fidelity.join('/')}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="text-teal-700 font-medium">{sys.validation.statusLabel}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-slate-900">{sys.name}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{sys.tagline}</p>

                    <div className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">Reference:</span> {sys.referenceTools}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenSystem(sys.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                    >
                      Open in Lab <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSystem(sys.id, sys.presets[1]?.id ?? sys.presets[0]?.id)}
                      className="text-xs font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {sys.presets[1]?.label ?? 'Load Preset'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Full Catalogue Table */}
        <section className="mt-12 pb-10">
          <div className="mb-4 flex flex-col justify-between gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Full System Catalogue (Phases 1–5)</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Modular plug-in architecture covering renewables, thermal/nuclear, storage, and networks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white p-1">
                {FAMILIES.map((fam) => {
                  const active = familyFilter === fam;
                  return (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => setFamilyFilter(fam)}
                      className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {fam === 'Networks, conversion and demand' ? 'Networks' : fam === 'Renewable generation' ? 'Renewables' : fam === 'Storage and fuels' ? 'Storage' : fam === 'Thermal and nuclear' ? 'Thermal' : 'All'}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setOnlyLive((v) => !v)}
                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                  onlyLive
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Only
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-2.5">System</th>
                  <th className="px-4 py-2.5">Family</th>
                  <th className="px-4 py-2.5">Core Model</th>
                  <th className="px-4 py-2.5">Reference Tools</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalogue.map((entry) => (
                  <tr key={entry.name} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{entry.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{entry.family}</td>
                    <td className="px-4 py-2.5 text-slate-600">{entry.coreModel}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{entry.referenceTools}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {entry.systemId ? (
                        <button
                          type="button"
                          onClick={() => onOpenSystem(entry.systemId!)}
                          className="font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Launch 3D
                        </button>
                      ) : (
                        <span className="text-slate-400">Phase {entry.phase}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
