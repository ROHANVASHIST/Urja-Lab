import { ArrowLeftRight, CheckCircle2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  compareTopologies,
  getWeatherProfile,
  WEATHER_PROFILES,
  WeatherProfile,
} from '../physics/builderDispatch';
import { SavedBuilderTopology } from '../physics/storage';
import {
  DEFAULT_ECON_ASSUMPTIONS,
  EconomicAssumptions,
  evaluateNetworkEconomics,
} from '../physics/technoEconomics';

interface BuilderCompareModalProps {
  currentTopology: SavedBuilderTopology;
  availableTopologies: SavedBuilderTopology[];
  initialProfileId: string;
  assumptions?: EconomicAssumptions;
  customProfiles?: WeatherProfile[];
  onLoadTopology: (topo: SavedBuilderTopology) => void;
  onClose: () => void;
}

export function BuilderCompareModal({
  currentTopology,
  availableTopologies,
  initialProfileId,
  assumptions = DEFAULT_ECON_ASSUMPTIONS,
  customProfiles = [],
  onLoadTopology,
  onClose,
}: BuilderCompareModalProps) {
  const allOptions = useMemo(
    () => [currentTopology, ...availableTopologies],
    [availableTopologies, currentTopology],
  );
  const allProfiles = useMemo(
    () => [...WEATHER_PROFILES, ...customProfiles],
    [customProfiles],
  );
  const [idA, setIdA] = useState(currentTopology.id);
  const [idB, setIdB] = useState(availableTopologies[0]?.id ?? currentTopology.id);
  const [profileId, setProfileId] = useState<string>(initialProfileId);

  const topoA = allOptions.find((t) => t.id === idA) ?? currentTopology;
  const topoB = allOptions.find((t) => t.id === idB) ?? allOptions[1] ?? currentTopology;
  const activeProfile = useMemo(
    () => getWeatherProfile(profileId, customProfiles),
    [customProfiles, profileId],
  );

  const cmp = useMemo(
    () => compareTopologies(topoA, topoB, activeProfile),
    [activeProfile, topoA, topoB],
  );

  const econA = useMemo(
    () => evaluateNetworkEconomics(topoA.nodes, topoA.edges, cmp.simA, assumptions),
    [assumptions, cmp.simA, topoA.edges, topoA.nodes],
  );
  const econB = useMemo(
    () => evaluateNetworkEconomics(topoB.nodes, topoB.edges, cmp.simB, assumptions),
    [assumptions, cmp.simB, topoB.edges, topoB.nodes],
  );

  // Overlaid 24h net balance / SOC SVG
  const W = 680;
  const H = 190;
  const PL = 42;
  const PR = 18;
  const PT = 16;
  const PB = 26;
  const iW = W - PL - PR;
  const iH = H - PT - PB;

  const allVals = [
    ...cmp.simA.hourly.map((d) => d.netBalanceMW),
    ...cmp.simB.hourly.map((d) => d.netBalanceMW),
    0,
  ];
  const minV = Math.min(-1, ...allVals);
  const maxV = Math.max(1, ...allVals);
  const span = Math.max(1, maxV - minV);

  const xOf = (h: number) => PL + (h / 23) * iW;
  const yOf = (v: number) => PT + iH - ((v - minV) / span) * iH;

  const pathA = cmp.simA.hourly
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d.netBalanceMW).toFixed(1)}`)
    .join(' ');
  const pathB = cmp.simB.hourly
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d.netBalanceMW).toFixed(1)}`)
    .join(' ');

  const rows: {
    label: string;
    a: number;
    b: number;
    unit: string;
    precision?: number;
    higherBetter?: boolean;
  }[] = [
    { label: 'Blocks', a: cmp.netA.totalBlocks, b: cmp.netB.totalBlocks, unit: '', precision: 0 },
    { label: 'Typed Links', a: cmp.netA.totalEdges, b: cmp.netB.totalEdges, unit: '', precision: 0 },
    {
      label: 'Avg Efficiency',
      a: cmp.netA.efficiencyPct,
      b: cmp.netB.efficiencyPct,
      unit: '%',
      precision: 1,
      higherBetter: true,
    },
    {
      label: '24h Generation',
      a: cmp.simA.dailyEnergyMWh,
      b: cmp.simB.dailyEnergyMWh,
      unit: 'MWh',
      precision: 1,
      higherBetter: true,
    },
    {
      label: 'Renewable Share',
      a: cmp.simA.renewableSharePct,
      b: cmp.simB.renewableSharePct,
      unit: '%',
      precision: 1,
      higherBetter: true,
    },
    {
      label: 'Self-Sufficiency',
      a: cmp.simA.selfSufficiencyPct,
      b: cmp.simB.selfSufficiencyPct,
      unit: '%',
      precision: 1,
      higherBetter: true,
    },
    {
      label: 'Reliability (24h)',
      a: cmp.simA.reliabilityPct,
      b: cmp.simB.reliabilityPct,
      unit: '%',
      precision: 0,
      higherBetter: true,
    },
    {
      label: 'Curtailment',
      a: cmp.simA.curtailmentMWh,
      b: cmp.simB.curtailmentMWh,
      unit: 'MWh',
      precision: 1,
      higherBetter: false,
    },
    {
      label: 'Storage Cycles',
      a: cmp.simA.storageCycles,
      b: cmp.simB.storageCycles,
      unit: '/day',
      precision: 2,
    },
    {
      label: 'Avg Carbon Intensity',
      a: cmp.simA.avgCo2GPerKwh,
      b: cmp.simB.avgCo2GPerKwh,
      unit: 'g/kWh',
      precision: 0,
      higherBetter: false,
    },
    {
      label: 'Total CapEx',
      a: econA.totalCapexMUSD,
      b: econB.totalCapexMUSD,
      unit: '$M',
      precision: 1,
      higherBetter: false,
    },
    {
      label: `LCOE (+$${assumptions.carbonPriceUSDPerTon}/tCO₂)`,
      a: econA.lcoeWithCarbonUSDPerMWh,
      b: econB.lcoeWithCarbonUSDPerMWh,
      unit: '$/MWh',
      precision: 0,
      higherBetter: false,
    },
    {
      label: 'Simple Payback',
      a: econA.simplePaybackYr,
      b: econB.simplePaybackYr,
      unit: 'yr',
      precision: 1,
      higherBetter: false,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Compare two saved Builder networks"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Compare Saved Builds</h2>
              <p className="text-[11px] text-slate-500">
                Evaluate two custom networks side by side across the same 24-hour weather & demand profile.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close build comparison"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="lab-scroll flex-1 overflow-y-auto p-5 space-y-5">
          {/* Selectors */}
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-blue-700">Build A (Cobalt)</span>
              <select
                value={idA}
                onChange={(e) => setIdA(e.target.value)}
                className="w-full rounded-md border border-blue-200 bg-blue-50/40 px-2.5 py-1.5 text-xs font-medium text-slate-900"
              >
                {allOptions.map((t, i) => (
                  <option key={`${t.id}-a-${i}`} value={t.id}>
                    {i === 0 ? `${t.name} (Current)` : t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-teal-700">Build B (Teal)</span>
              <select
                value={idB}
                onChange={(e) => setIdB(e.target.value)}
                className="w-full rounded-md border border-teal-200 bg-teal-50/40 px-2.5 py-1.5 text-xs font-medium text-slate-900"
              >
                {allOptions.map((t, i) => (
                  <option key={`${t.id}-b-${i}`} value={t.id}>
                    {i === 0 ? `${t.name} (Current)` : t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Weather & Demand Day</span>
              <select
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900"
              >
                {allProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Overlaid 24-Hour Net Balance Chart */}
          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">24-Hour Net Power Balance (MW)</span>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                  <span className="h-2 w-2 rounded-full bg-blue-700" /> {topoA.name}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                  <span className="h-2 w-2 rounded-full bg-teal-600" /> {topoB.name}
                </span>
              </div>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="h-[180px] w-full">
              <line x1={PL} x2={W - PR} y1={yOf(0)} y2={yOf(0)} stroke="#94a3b8" strokeDasharray="4 3" />
              <line x1={PL} x2={W - PR} y1={PT} y2={PT} stroke="#e2e8f0" />
              <line x1={PL} x2={W - PR} y1={PT + iH} y2={PT + iH} stroke="#e2e8f0" />
              <path d={pathA} fill="none" stroke="#1d4ed8" strokeWidth={2.2} />
              <path d={pathB} fill="none" stroke="#0d9488" strokeWidth={2.2} strokeDasharray="6 3" />
              {[0, 4, 8, 12, 16, 20, 23].map((h) => (
                <text key={h} x={xOf(h)} y={H - 8} textAnchor="middle" className="fill-slate-500 font-mono text-[9.5px]">
                  {String(h).padStart(2, '0')}:00
                </text>
              ))}
              <text x={PL - 6} y={PT + 6} textAnchor="end" className="fill-slate-500 font-mono text-[9px]">
                {maxV.toFixed(0)}
              </text>
              <text x={PL - 6} y={yOf(0) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[9px]">
                0
              </text>
              <text x={PL - 6} y={PT + iH} textAnchor="end" className="fill-slate-500 font-mono text-[9px]">
                {minV.toFixed(0)}
              </text>
            </svg>
          </div>

          {/* Side-by-Side KPI Table */}
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Metric</th>
                  <th className="px-3 py-2 text-right text-blue-700">{topoA.name}</th>
                  <th className="px-3 py-2 text-right text-teal-700">{topoB.name}</th>
                  <th className="px-3 py-2 text-right">Delta (B − A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11.5px] tabular-nums">
                {rows.map((r) => {
                  const p = r.precision ?? 1;
                  const diff = r.b - r.a;
                  const improved =
                    r.higherBetter === undefined || Math.abs(diff) < 0.05
                      ? null
                      : r.higherBetter
                        ? diff > 0
                        : diff < 0;
                  return (
                    <tr key={r.label} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-sans font-medium text-slate-800">{r.label}</td>
                      <td className="px-3 py-2 text-right text-slate-900">
                        {r.a.toFixed(p)} {r.unit}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-900">
                        {r.b.toFixed(p)} {r.unit}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-semibold ${
                          improved === true
                            ? 'text-teal-700'
                            : improved === false
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {diff > 0 ? '+' : ''}
                        {diff.toFixed(p)} {r.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onLoadTopology(topoA);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Load Build A
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadTopology(topoB);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Load Build B
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
