import { ArrowRight, Layers, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import imgNetworks from '../assets/images/family_networks_demand_1798759873109.jpg';
import imgRenewables from '../assets/images/family_renewables_1798759872443.jpg';
import imgStorage from '../assets/images/family_storage_hydrogen_1798759873995.jpg';
import imgThermal from '../assets/images/family_thermal_nuclear_1798759873007.jpg';
import { FULL_CATALOGUE, SYSTEM_LIST } from '../physics/catalogue';
import { SystemFamily, SystemId } from '../physics/types';

interface LibraryViewProps {
  activeSystemId: SystemId;
  onOpenSystem: (id: SystemId, presetId?: string) => void;
}

const FAMILIES: ('All' | SystemFamily)[] = [
  'All',
  'Renewable generation',
  'Thermal and nuclear',
  'Storage and fuels',
  'Networks, conversion and demand',
];

const FAMILY_META: Record<
  SystemFamily,
  {
    short: string;
    stripe: string;
    text: string;
    image: string;
    alt: string;
  }
> = {
  'Renewable generation': {
    short: 'Renewables',
    stripe: '#1d4ed8',
    text: 'text-blue-700',
    image: imgRenewables,
    alt: 'Offshore wind turbines and utility solar PV array',
  },
  'Thermal and nuclear': {
    short: 'Thermal & Nuclear',
    stripe: '#ea580c',
    text: 'text-orange-700',
    image: imgThermal,
    alt: 'Modern stainless steel steam turbine hall cutaway',
  },
  'Storage and fuels': {
    short: 'Storage & Fuels',
    stripe: '#0d9488',
    text: 'text-teal-700',
    image: imgStorage,
    alt: 'Battery enclosures and PEM hydrogen electrolyser stacks',
  },
  'Networks, conversion and demand': {
    short: 'Networks',
    stripe: '#334155',
    text: 'text-slate-700',
    image: imgNetworks,
    alt: '230 kV electrical substation and campus microgrid',
  },
};

export function LibraryView({ activeSystemId, onOpenSystem }: LibraryViewProps) {
  const [familyFilter, setFamilyFilter] = useState<'All' | SystemFamily>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const q = searchQuery.trim().toLowerCase();

  const familyCounts = useMemo(() => {
    const counts: Record<string, number> = { All: SYSTEM_LIST.length };
    for (const fam of FAMILIES) {
      if (fam !== 'All') {
        counts[fam] = SYSTEM_LIST.filter((s) => s.family === fam).length;
      }
    }
    return counts;
  }, []);

  const totalParts = useMemo(
    () => SYSTEM_LIST.reduce((acc, s) => acc + s.parts.length, 0),
    [],
  );

  const filteredSystems = useMemo(
    () =>
      SYSTEM_LIST.filter((sys) => {
        if (familyFilter !== 'All' && sys.family !== familyFilter) return false;
        if (!q) return true;
        return (
          sys.name.toLowerCase().includes(q) ||
          sys.shortName.toLowerCase().includes(q) ||
          sys.family.toLowerCase().includes(q) ||
          sys.tagline.toLowerCase().includes(q) ||
          sys.referenceTools.toLowerCase().includes(q)
        );
      }),
    [familyFilter, q],
  );

  const filteredCatalogue = useMemo(
    () =>
      FULL_CATALOGUE.filter((entry) => {
        if (familyFilter !== 'All' && entry.family !== familyFilter) return false;
        if (!q) return true;
        return (
          entry.name.toLowerCase().includes(q) ||
          entry.family.toLowerCase().includes(q) ||
          entry.coreModel.toLowerCase().includes(q) ||
          entry.referenceTools.toLowerCase().includes(q)
        );
      }),
    [familyFilter, q],
  );

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      {/* Architectural CAD Header Band */}
      <div className="cad-grid-bg border-b border-slate-200/90">
        <div className="mx-auto max-w-6xl px-6 py-9">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                Complete engineering catalogue
              </p>
              <h1
                className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 sm:text-[34px]"
                style={{ textWrap: 'balance' }}
              >
                Energy Systems Library
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {SYSTEM_LIST.length} interactive 3D systems and {totalParts} inspectable sub-parts running deterministic SI-unit solvers with verified benchmarks.
              </p>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search systems, models, or tools..."
                aria-label="Search energy systems"
                className="studio-card w-full rounded-xl py-2.5 pr-9 pl-9.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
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

          {/* Clickable Family Summary Tiles */}
          <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-5">
            {FAMILIES.map((fam) => {
              const active = familyFilter === fam;
              const isAll = fam === 'All';
              const meta = isAll ? null : FAMILY_META[fam];
              return (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setFamilyFilter(fam)}
                  className={`flex flex-col items-start rounded-xl border px-4 py-3 text-left transition-all duration-200 cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-slate-950 text-white shadow-md'
                      : 'studio-card studio-card-hover text-slate-900'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-medium truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {isAll ? 'All Systems' : meta!.short}
                    </span>
                    {!isAll && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: active ? '#ffffff' : meta!.stripe }}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {familyCounts[fam]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-8">
        {/* Results meta line */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Showing <strong className="font-semibold text-slate-900 tabular-nums">{filteredSystems.length}</strong> of{' '}
            <span className="tabular-nums">{SYSTEM_LIST.length}</span> live 3D systems
            {familyFilter !== 'All' && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{familyFilter}</span>
              </>
            )}
          </span>
          {(familyFilter !== 'All' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setFamilyFilter('All');
                setSearchQuery('');
              }}
              className="font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Visual Interactive 3D Systems Grid */}
        <section>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredSystems.map((sys) => {
              const isCurrent = sys.id === activeSystemId;
              const fMeta = FAMILY_META[sys.family];
              return (
                <article
                  key={sys.id}
                  className={`studio-card studio-card-hover group flex flex-col overflow-hidden rounded-xl ${
                    isCurrent ? 'border-blue-600 ring-2 ring-blue-600/15' : ''
                  }`}
                >
                  {/* Slim architectural family banner image with crisp gradient scrim */}
                  <div className="relative aspect-[21/7] w-full overflow-hidden bg-slate-200">
                    <img
                      src={fMeta.image}
                      alt={fMeta.alt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(15,23,42,0.12) 0%, rgba(15,23,42,0.68) 100%)',
                      }}
                    />
                    <div
                      className="absolute inset-x-0 top-0 h-[3px]"
                      style={{ backgroundColor: isCurrent ? '#2563eb' : fMeta.stripe }}
                      aria-hidden="true"
                    />
                    <div className="pointer-events-none absolute inset-x-3 bottom-2 flex items-center justify-between gap-2 text-[10.5px] font-medium text-white/95">
                      <span>{fMeta.short}</span>
                      <span className="font-mono text-[10px] text-white/90">
                        {isCurrent ? 'Active in Lab' : sys.validation.statusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="text-[17px] font-semibold tracking-tight text-slate-900">
                        {sys.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{sys.tagline}</p>

                      {/* Technical compact metadata line */}
                      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Layers className="h-3 w-3 text-slate-400" />
                          {sys.parts.length} parts
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <SlidersHorizontal className="h-3 w-3 text-slate-400" />
                          {sys.parameters.length} params
                        </span>
                        <span className="truncate font-mono text-[10.5px] text-slate-400">
                          {sys.fidelity.join('/')}
                        </span>
                      </div>

                      <div className="mt-2 truncate text-[11px] text-slate-500" title={sys.referenceTools}>
                        <span className="font-medium text-slate-700">Ref:</span> {sys.referenceTools}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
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
                        className="truncate text-xs font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline cursor-pointer"
                      >
                        {sys.presets[1]?.label ?? 'Load Preset'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {filteredSystems.length === 0 && (
            <div className="studio-card rounded-xl border-dashed px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">No systems match “{searchQuery}”</p>
              <p className="mt-1 text-xs text-slate-500">
                Try another keyword or reset the family filter above.
              </p>
            </div>
          )}
        </section>

        {/* Full Catalogue Table */}
        <section className="mt-14 pb-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Complete System Catalogue
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {FULL_CATALOGUE.length} of {FULL_CATALOGUE.length} live modular models spanning renewables, thermal/nuclear, storage, fuels, and energy networks.
              </p>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {filteredCatalogue.length} rows
            </span>
          </div>

          <div className="studio-card overflow-x-auto rounded-xl">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-3">System</th>
                  <th className="px-4 py-3">Family</th>
                  <th className="px-4 py-3">Core Model</th>
                  <th className="px-4 py-3">Reference Tools</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalogue.map((entry) => (
                  <tr key={entry.name} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">{entry.name}</td>
                    <td className="px-4 py-3 text-slate-600">{FAMILY_META[entry.family]?.short ?? entry.family}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.coreModel}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{entry.referenceTools}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {entry.systemId ? (
                        <button
                          type="button"
                          onClick={() => onOpenSystem(entry.systemId!)}
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Launch 3D
                          <ArrowRight className="h-3 w-3" />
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
