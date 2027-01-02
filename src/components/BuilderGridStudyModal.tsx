import {
  Activity,
  BatteryCharging,
  Calendar,
  CheckCircle2,
  Download,
  MapPin,
  ShieldAlert,
  TrendingDown,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { runAcPowerFlowAndContingency } from '../physics/acPowerFlow';
import { simulateAnnual8760 } from '../physics/annualDispatch';
import { CITY_PRESETS, getCityPreset } from '../physics/cityPresets';
import {
  generateSampleHourlyCsv,
  ImportedHourlyProfile,
  parseHourlyProfileCsv,
} from '../physics/csvProfileImport';
import {
  DEFAULT_DEG_TAX_PARAMS,
  DegradationTaxParams,
  evaluateDegradationAndTax,
} from '../physics/degradationAndTax';
import type { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';
import type { EconomicAssumptions, NetworkEconomicsResult } from '../physics/technoEconomics';

export type GridStudyTab = 'annual' | 'powerflow' | 'degradation';

interface BuilderGridStudyModalProps {
  initialTab?: GridStudyTab;
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  economics: NetworkEconomicsResult;
  assumptions: EconomicAssumptions;
  onClose: () => void;
}

export function BuilderGridStudyModal({
  initialTab = 'annual',
  nodes,
  edges,
  economics,
  assumptions,
  onClose,
}: BuilderGridStudyModalProps) {
  const [tab, setTab] = useState<GridStudyTab>(initialTab);
  const [cityId, setCityId] = useState<string>('');
  const [customCsv, setCustomCsv] = useState<ImportedHourlyProfile | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [degParams, setDegParams] = useState<DegradationTaxParams>(DEFAULT_DEG_TAX_PARAMS);

  const selectedCity = useMemo(() => getCityPreset(cityId), [cityId]);

  const annual = useMemo(
    () =>
      tab === 'annual'
        ? simulateAnnual8760(nodes, edges, { city: selectedCity, customCsv })
        : null,
    [customCsv, edges, nodes, selectedCity, tab],
  );
  const pf = useMemo(
    () => (tab === 'powerflow' ? runAcPowerFlowAndContingency(nodes, edges) : null),
    [edges, nodes, tab],
  );
  const deg = useMemo(
    () => evaluateDegradationAndTax(economics, assumptions, degParams),
    [assumptions, degParams, economics],
  );

  const handleCsvUpload = (file: File | undefined) => {
    if (!file) return;
    setCsvError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseHourlyProfileCsv(String(reader.result ?? ''), file.name);
      if (parsed.ok) {
        setCustomCsv(parsed.profile);
      } else {
        setCsvError(parsed.error);
      }
    };
    reader.onerror = () => setCsvError('Failed to read CSV file.');
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = () => {
    const csv = generateSampleHourlyCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'urja-lab-sample-hourly-profile.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const updateDeg = <K extends keyof DegradationTaxParams>(key: K, val: DegradationTaxParams[K]) => {
    setDegParams((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-6 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Grid Study &amp; Lifecycle Analysis</h2>
            <p className="text-[11px] text-slate-500">
              8,760-hour seasonal dispatch, AC power flow with N-1 contingencies, and 20-year degradation &amp; tax credits
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close Grid Study modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Underline Tabs */}
        <div className="flex shrink-0 items-center gap-5 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-5">
          {(
            [
              { id: 'annual', label: '8,760h Annual', icon: Calendar },
              { id: 'powerflow', label: 'AC Power Flow & N-1', icon: Activity },
              { id: 'degradation', label: 'Degradation & Tax Credits', icon: BatteryCharging },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative inline-flex items-center gap-1.5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  active ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
                {active && <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-700" />}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="lab-scroll flex-1 overflow-y-auto p-5">
          {tab === 'annual' && annual && (
            <div className="space-y-5">
              {/* Data Source Toolbar: Real-world City Presets + Custom Hourly CSV Import */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <MapPin className="h-3.5 w-3.5 text-blue-700" />
                  <span className="font-semibold text-slate-700">City Profile:</span>
                  <select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Baseline Temperate</option>
                    {CITY_PRESETS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}, {c.country} — {c.climateTag} ({c.gridCarbonGPerKwh} g/kWh)
                      </option>
                    ))}
                  </select>
                  {selectedCity && (
                    <span className="font-mono text-[10.5px] text-slate-500">
                      {selectedCity.peakIrradianceWm2} W/m² · {selectedCity.meanWindMs} m/s · ${selectedCity.tariffUSDPerMWh}/MWh
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv,.txt"
                    className="hidden"
                    onChange={(e) => {
                      handleCsvUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                    title="Import 24h, 168h, or 8,760h solar/wind/demand CSV"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                    title="Download sample hourly CSV template"
                  >
                    <Download className="h-3 w-3" />
                    Template
                  </button>
                  {customCsv && (
                    <button
                      type="button"
                      onClick={() => setCustomCsv(null)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer whitespace-nowrap"
                    >
                      <X className="h-3 w-3" />
                      Clear CSV
                    </button>
                  )}
                </div>
              </div>

              {csvError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  CSV Import Error: {csvError}
                </div>
              )}

              {customCsv && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-[11px] text-teal-900">
                  <span>
                    Active CSV: <strong>{customCsv.fileName}</strong> · {customCsv.rawRows} rows ({customCsv.rawRows >= 8760 ? 'full year' : 'cyclic repeat to 8,760h'})
                  </span>
                  <span className="font-mono text-[10.5px] text-teal-800">
                    {customCsv.detectedColumns.join(' · ')}
                  </span>
                </div>
              )}

              {/* KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <KpiCard label="Annual Gen" value={`${annual.annualGenGWh.toFixed(1)} GWh`} tone="blue" />
                <KpiCard label="Annual Demand" value={`${annual.annualDemandGWh.toFixed(1)} GWh`} />
                <KpiCard
                  label="Renewable Share"
                  value={`${annual.renewableSharePct.toFixed(1)}%`}
                  tone="teal"
                />
                <KpiCard
                  label="Self-Sufficiency"
                  value={`${annual.selfSufficiencyPct.toFixed(1)}%`}
                  tone={annual.selfSufficiencyPct >= 97 ? 'teal' : 'amber'}
                />
                <KpiCard
                  label="LOLH"
                  value={`${annual.lolhHours} hrs`}
                  sub={`${annual.annualUnservedGWh.toFixed(2)} GWh deficit`}
                  tone={annual.lolhHours === 0 ? 'teal' : 'red'}
                />
                <KpiCard
                  label="Curtailment"
                  value={`${annual.annualCurtailedGWh.toFixed(1)} GWh`}
                  sub={`${annual.shortCyclesYr.toFixed(0)} short cyc/yr`}
                />
              </div>

              {/* Monthly Generation Stack vs Demand SVG */}
              <section className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">Monthly Energy Balance (GWh)</h3>
                    <p className="text-[10.5px] text-slate-500">
                      Source: {annual.sourceLabel} &middot; 8,760h solved in {annual.elapsedMs.toFixed(1)} ms
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[10.5px] text-slate-600">
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-amber-500" /> Solar</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-sky-500" /> Wind</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-slate-600" /> Firm</span>
                    <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3.5 bg-slate-900" /> Demand</span>
                  </div>
                </div>
                <MonthlyBalanceChart monthly={annual.monthly} />
              </section>

              {/* Seasonal Carryover SOC + Load Duration Curve */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900">365-Day Storage Carryover SOC</h3>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      End: {annual.seasonalEndSocPct.toFixed(0)}%
                    </span>
                  </div>
                  <DailySocChart dailySoc={annual.dailySeasonalSoc} />
                  <p className="mt-1.5 text-[10.5px] text-slate-500">
                    Short storage: {annual.shortStorageCapMWh.toFixed(1)} MWh &middot; Seasonal storage:{' '}
                    {annual.seasonalStorageCapMWh.toFixed(0)} MWh
                  </p>
                </section>

                <section className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900">Load Duration Curve (MW)</h3>
                    <div className="flex items-center gap-2.5 text-[10px] text-slate-600">
                      <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-slate-900" /> Demand</span>
                      <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-blue-600" /> Net Load</span>
                    </div>
                  </div>
                  <LoadDurationChart demand={annual.ldcDemandMW} netLoad={annual.ldcNetLoadMW} />
                  <p className="mt-1.5 text-[10.5px] text-slate-500">
                    Sorted hourly demand vs. residual load after solar &amp; wind generation.
                  </p>
                </section>
              </div>
            </div>
          )}

          {tab === 'powerflow' && pf && (
            <div className="space-y-5">
              {/* Summary Row */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <KpiCard
                  label="N-1 Security"
                  value={pf.nMinusOneSecure ? 'SECURE' : 'AT RISK'}
                  tone={pf.nMinusOneSecure ? 'teal' : 'red'}
                />
                <KpiCard
                  label="Bus Voltage Band"
                  value={`${pf.minVoltagePu.toFixed(3)} – ${pf.maxVoltagePu.toFixed(3)} pu`}
                  tone={pf.minVoltagePu < 0.94 || pf.maxVoltagePu > 1.05 ? 'amber' : 'teal'}
                />
                <KpiCard
                  label="Peak Line Loading"
                  value={`${pf.maxLoadingPct.toFixed(1)}%`}
                  tone={pf.maxLoadingPct >= 100 ? 'red' : pf.maxLoadingPct >= 80 ? 'amber' : 'teal'}
                />
                <KpiCard label="Total I²R Losses" value={`${pf.totalLossesMW.toFixed(2)} MW`} />
              </div>

              {/* Bus Voltage Profile SVG */}
              <section className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">AC Bus Voltage Profile (pu)</h3>
                  <span className="text-[10.5px] text-slate-500">Nominal limits: 0.95 – 1.05 pu</span>
                </div>
                <BusVoltageChart buses={pf.buses} />
              </section>

              {/* Bus + Line Tables */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                    Bus Results ({pf.buses.length})
                  </div>
                  <div className="max-h-60 overflow-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="sticky top-0 bg-white text-[10px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-2.5 py-1.5">Bus</th>
                          <th className="px-2 py-1.5">Type</th>
                          <th className="px-2 py-1.5 text-right">V (pu)</th>
                          <th className="px-2 py-1.5 text-right">&theta; (&deg;)</th>
                          <th className="px-2 py-1.5 text-right">P / Q</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pf.buses.map((b) => (
                          <tr key={b.nodeId}>
                            <td className="px-2.5 py-1.5 font-medium text-slate-800 truncate max-w-[130px]">{b.label}</td>
                            <td className="px-2 py-1.5 font-mono uppercase text-[10px] text-slate-500">{b.busType}</td>
                            <td
                              className={`px-2 py-1.5 text-right font-mono tabular-nums font-semibold ${
                                b.status === 'violation'
                                  ? 'text-red-700'
                                  : b.status === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-teal-700'
                              }`}
                            >
                              {b.voltagePu.toFixed(3)}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">
                              {b.angleDeg.toFixed(1)}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700">
                              {b.pNetMW.toFixed(1)} / {b.qNetMVAr.toFixed(1)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-lg border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                    Line Flows &amp; I&sup2;R Losses ({pf.lines.length})
                  </div>
                  <div className="max-h-60 overflow-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="sticky top-0 bg-white text-[10px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-2.5 py-1.5">Corridor</th>
                          <th className="px-2 py-1.5 text-right">MVA</th>
                          <th className="px-2 py-1.5 text-right">Load %</th>
                          <th className="px-2 py-1.5 text-right">Loss MW</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pf.lines.map((l) => (
                          <tr key={l.edgeId}>
                            <td className="px-2.5 py-1.5 text-slate-800 truncate max-w-[160px]">
                              {l.fromLabel} &rarr; {l.toLabel}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700">
                              {l.apparentMVA.toFixed(1)}
                            </td>
                            <td
                              className={`px-2 py-1.5 text-right font-mono tabular-nums font-semibold ${
                                l.status === 'overload'
                                  ? 'text-red-700'
                                  : l.status === 'heavy'
                                    ? 'text-amber-700'
                                    : 'text-teal-700'
                              }`}
                            >
                              {l.loadingPct.toFixed(0)}%
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-500">
                              {l.i2rLossMW.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                        {pf.lines.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                              Connect at least two blocks to compute line power flow.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {/* Ranked N-1 Contingency Sweep */}
              <section className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="text-xs font-semibold text-slate-800">
                    N-1 Single-Line Outage Contingency Sweep ({pf.contingencies.length})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-600">
                    {pf.nMinusOneSecure ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                        No critical single-line outages
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
                        Reinforce flagged corridors for N-1 compliance
                      </>
                    )}
                  </span>
                </div>
                <div className="max-h-56 overflow-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-white text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-1.5">Outaged Line</th>
                        <th className="px-2 py-1.5">Severity</th>
                        <th className="px-2 py-1.5 text-right">Max Load %</th>
                        <th className="px-2 py-1.5 text-right">Min V (pu)</th>
                        <th className="px-3 py-1.5">Engineering Impact</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pf.contingencies.map((c) => (
                        <tr key={c.outageEdgeId}>
                          <td className="px-3 py-1.5 font-medium text-slate-800">{c.outageLabel}</td>
                          <td className="px-2 py-1.5">
                            <span
                              className={`font-mono text-[10px] font-semibold uppercase ${
                                c.severity === 'critical'
                                  ? 'text-red-700'
                                  : c.severity === 'marginal'
                                    ? 'text-amber-700'
                                    : 'text-teal-700'
                              }`}
                            >
                              {c.severity}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700">
                            {c.maxLineLoadingPct.toFixed(0)}%
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700">
                            {c.minVoltagePu.toFixed(3)}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">{c.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === 'degradation' && (
            <div className="space-y-5">
              {/* Tax & LCOE Summary */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <KpiCard
                  label="Base LCOE"
                  value={`$${deg.baseLcoeUSDPerMWh.toFixed(1)}/MWh`}
                />
                <KpiCard
                  label="Incentive-Adj LCOE"
                  value={`$${deg.adjustedLcoeUSDPerMWh.toFixed(1)}/MWh`}
                  tone="teal"
                />
                <KpiCard
                  label="ITC Credit"
                  value={`$${deg.totalItcMUSD.toFixed(2)}M`}
                  sub={`Net CapEx $${deg.effectiveCapexAfterItcMUSD.toFixed(1)}M`}
                  tone="blue"
                />
                <KpiCard
                  label="MACRS Shield"
                  value={`$${deg.totalMacrsShieldMUSD.toFixed(2)}M`}
                />
                <KpiCard
                  label="10yr PTC / 20yr REC"
                  value={`$${(deg.totalPtc10YrMUSD + deg.totalRec20YrMUSD).toFixed(2)}M`}
                />
                <KpiCard
                  label="Battery SOH (Yr 20)"
                  value={`${deg.batteryYear20SohPct.toFixed(1)}%`}
                  sub={
                    deg.recommendedAugmentYear
                      ? `Augment Yr ${deg.recommendedAugmentYear}`
                      : 'No augment needed'
                  }
                  tone={deg.recommendedAugmentYear ? 'amber' : 'teal'}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
                {/* Controls */}
                <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
                  <h3 className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <TrendingDown className="h-3.5 w-3.5 text-blue-700" />
                    Degradation &amp; Incentive Inputs
                  </h3>

                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Battery Chemistry</label>
                    <div className="mt-1 grid grid-cols-2 gap-1 rounded bg-slate-200/70 p-0.5">
                      {(['lfp', 'nmc'] as const).map((chem) => (
                        <button
                          key={chem}
                          type="button"
                          onClick={() => updateDeg('batteryChemistry', chem)}
                          className={`rounded py-1 font-mono text-[11px] font-semibold uppercase cursor-pointer ${
                            degParams.batteryChemistry === chem
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {chem}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderField
                    label="Battery Cycles / day"
                    value={degParams.batteryCyclesPerDay}
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    unit="cyc"
                    onChange={(v) => updateDeg('batteryCyclesPerDay', v)}
                  />
                  <SliderField
                    label="PV Annual Degradation (PID)"
                    value={degParams.pvAnnualDegPct}
                    min={0.25}
                    max={1.5}
                    step={0.05}
                    unit="%"
                    onChange={(v) => updateDeg('pvAnnualDegPct', v)}
                  />
                  <SliderField
                    label="PV Soiling Loss"
                    value={degParams.pvSoilingLossPct}
                    min={0}
                    max={10}
                    step={0.2}
                    unit="%"
                    onChange={(v) => updateDeg('pvSoilingLossPct', v)}
                  />
                  <SliderField
                    label="Wind Wake Loss"
                    value={degParams.windWakeLossPct}
                    min={0}
                    max={18}
                    step={0.5}
                    unit="%"
                    onChange={(v) => updateDeg('windWakeLossPct', v)}
                  />
                  <div className="border-t border-slate-200 pt-2.5 space-y-2.5">
                    <SliderField
                      label="Investment Tax Credit (ITC)"
                      value={degParams.itcPct}
                      min={0}
                      max={50}
                      step={5}
                      unit="%"
                      onChange={(v) => updateDeg('itcPct', v)}
                    />
                    <SliderField
                      label="Production Tax Credit (PTC)"
                      value={degParams.ptcUSDPerMWh}
                      min={0}
                      max={35}
                      step={1}
                      unit="$/MWh"
                      onChange={(v) => updateDeg('ptcUSDPerMWh', v)}
                    />
                    <SliderField
                      label="REC Price"
                      value={degParams.recPriceUSDPerMWh}
                      min={0}
                      max={40}
                      step={1}
                      unit="$/MWh"
                      onChange={(v) => updateDeg('recPriceUSDPerMWh', v)}
                    />
                    <SliderField
                      label="Corporate Tax Rate"
                      value={degParams.corpTaxRatePct}
                      min={0}
                      max={35}
                      step={1}
                      unit="%"
                      onChange={(v) => updateDeg('corpTaxRatePct', v)}
                    />
                    <label className="flex items-center justify-between pt-0.5 cursor-pointer">
                      <span className="text-[11px] font-medium text-slate-700">5-Year MACRS Depreciation</span>
                      <input
                        type="checkbox"
                        checked={degParams.macrsEnabled}
                        onChange={(e) => updateDeg('macrsEnabled', e.target.checked)}
                        className="h-4 w-4 accent-blue-700"
                      />
                    </label>
                  </div>
                </section>

                {/* Retention Curves & Yearly Benefit Chart */}
                <div className="space-y-4">
                  <section className="rounded-lg border border-slate-200 p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-900">20-Year Equipment Retention Curves (%)</h3>
                      <div className="flex items-center gap-3 text-[10px] text-slate-600">
                        <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-amber-500" /> PV</span>
                        <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-blue-600" /> Wind</span>
                        <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-teal-600" /> Battery SOH ({degParams.batteryChemistry.toUpperCase()})</span>
                      </div>
                    </div>
                    <RetentionCurvesChart years={deg.years} />
                    <p className="mt-1.5 text-[10.5px] text-slate-500">
                      Dashed line at 72% SOH marks typical battery augmentation threshold.
                    </p>
                  </section>

                  <section className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                      Key Incentive Cashflow Milestones ($M)
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-white text-[10px] uppercase text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-1.5">Year</th>
                            <th className="px-2 py-1.5 text-right">ITC</th>
                            <th className="px-2 py-1.5 text-right">MACRS</th>
                            <th className="px-2 py-1.5 text-right">PTC</th>
                            <th className="px-2 py-1.5 text-right">REC</th>
                            <th className="px-3 py-1.5 text-right">Total Benefit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {deg.years
                            .filter((r) => [1, 2, 3, 5, 10, 15, 20].includes(r.year))
                            .map((r) => (
                              <tr key={r.year}>
                                <td className="px-3 py-1.5 font-sans font-medium text-slate-800">Year {r.year}</td>
                                <td className="px-2 py-1.5 text-right text-blue-700">${r.itcCreditMUSD.toFixed(2)}</td>
                                <td className="px-2 py-1.5 text-right text-slate-700">${r.macrsShieldMUSD.toFixed(2)}</td>
                                <td className="px-2 py-1.5 text-right text-teal-700">${r.ptcRevenueMUSD.toFixed(2)}</td>
                                <td className="px-2 py-1.5 text-right text-slate-600">${r.recRevenueMUSD.toFixed(2)}</td>
                                <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                                  ${r.netTaxBenefitMUSD.toFixed(2)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  tone = 'slate',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'slate' | 'blue' | 'teal' | 'amber' | 'red';
}) {
  const color =
    tone === 'blue'
      ? 'text-blue-700'
      : tone === 'teal'
        ? 'text-teal-700'
        : tone === 'amber'
          ? 'text-amber-700'
          : tone === 'red'
            ? 'text-red-700'
            : 'text-slate-900';
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
      <div className="text-[10px] font-medium text-slate-500">{label}</div>
      <div className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 truncate text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-mono font-semibold tabular-nums text-slate-900">
          {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1.5 w-full cursor-pointer accent-blue-700"
      />
    </div>
  );
}

function MonthlyBalanceChart({
  monthly,
}: {
  monthly: Array<{ name: string; solarGWh: number; windGWh: number; firmGWh: number; demandGWh: number }>;
}) {
  const W = 760;
  const H = 200;
  const padL = 44;
  const padR = 12;
  const padT = 12;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxY = Math.max(
    1,
    ...monthly.map((m) => Math.max(m.solarGWh + m.windGWh + m.firmGWh, m.demandGWh)),
  ) * 1.12;
  const stepX = plotW / Math.max(1, monthly.length);
  const barW = Math.min(34, stepX * 0.56);

  const demandPts = monthly
    .map((m, i) => {
      const cx = padL + i * stepX + stepX / 2;
      const cy = padT + plotH - (m.demandGWh / maxY) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + plotH * (1 - t);
        return (
          <g key={t}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
            <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={9.5} fill="#64748b" fontFamily="monospace">
              {(maxY * t).toFixed(maxY >= 20 ? 0 : 1)}
            </text>
          </g>
        );
      })}
      {monthly.map((m, i) => {
        const x = padL + i * stepX + (stepX - barW) / 2;
        const hSol = (m.solarGWh / maxY) * plotH;
        const hWnd = (m.windGWh / maxY) * plotH;
        const hFirm = (m.firmGWh / maxY) * plotH;
        const ySol = padT + plotH - hSol;
        const yWnd = ySol - hWnd;
        const yFirm = yWnd - hFirm;
        return (
          <g key={m.name}>
            <rect x={x} y={ySol} width={barW} height={hSol} fill="#f59e0b" />
            <rect x={x} y={yWnd} width={barW} height={hWnd} fill="#0ea5e9" />
            <rect x={x} y={yFirm} width={barW} height={hFirm} fill="#475569" rx={1} />
            <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#475569">
              {m.name}
            </text>
          </g>
        );
      })}
      <polyline points={demandPts} fill="none" stroke="#0f172a" strokeWidth={2} />
      {monthly.map((m, i) => {
        const cx = padL + i * stepX + stepX / 2;
        const cy = padT + plotH - (m.demandGWh / maxY) * plotH;
        return <circle key={`d-${m.name}`} cx={cx} cy={cy} r={2.5} fill="#0f172a" />;
      })}
    </svg>
  );
}

function DailySocChart({ dailySoc }: { dailySoc: number[] }) {
  const W = 420;
  const H = 140;
  const padL = 34;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const pts = dailySoc
    .map((v, i) => {
      const x = padL + (i / Math.max(1, dailySoc.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, Math.min(100, v)) / 100) * plotH;
      return `${x},${y}`;
    })
    .join(' ');
  const area = `${padL},${padT + plotH} ${pts} ${padL + plotW},${padT + plotH}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {[0, 50, 100].map((v) => {
        const y = padT + plotH * (1 - v / 100);
        return (
          <g key={v}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#e2e8f0" />
            <text x={padL - 5} y={y + 3} textAnchor="end" fontSize={9} fill="#64748b" fontFamily="monospace">
              {v}%
            </text>
          </g>
        );
      })}
      <polygon points={area} fill="#0d9488" fillOpacity={0.14} />
      <polyline points={pts} fill="none" stroke="#0f766e" strokeWidth={1.8} />
      <text x={padL} y={H - 5} fontSize={9} fill="#64748b">Jan</text>
      <text x={padL + plotW / 2} y={H - 5} textAnchor="middle" fontSize={9} fill="#64748b">Jul</text>
      <text x={W - padR} y={H - 5} textAnchor="end" fontSize={9} fill="#64748b">Dec</text>
    </svg>
  );
}

function LoadDurationChart({ demand, netLoad }: { demand: number[]; netLoad: number[] }) {
  const W = 420;
  const H = 140;
  const padL = 38;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(1, ...demand, ...netLoad);
  const minVal = Math.min(0, ...netLoad);
  const span = Math.max(1, maxVal - minVal);
  const toY = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;
  const mkPts = (arr: number[]) =>
    arr
      .map((v, i) => `${padL + (i / Math.max(1, arr.length - 1)) * plotW},${toY(v)}`)
      .join(' ');
  const y0 = toY(0);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      <line x1={padL} y1={y0} x2={W - padR} y2={y0} stroke="#cbd5e1" strokeDasharray="3 3" />
      <text x={padL - 5} y={padT + 6} textAnchor="end" fontSize={9} fill="#64748b" fontFamily="monospace">
        {maxVal.toFixed(0)}
      </text>
      <text x={padL - 5} y={y0 + 3} textAnchor="end" fontSize={9} fill="#64748b" fontFamily="monospace">
        0
      </text>
      <polyline points={mkPts(demand)} fill="none" stroke="#0f172a" strokeWidth={1.8} />
      <polyline points={mkPts(netLoad)} fill="none" stroke="#2563eb" strokeWidth={1.8} />
      <text x={padL} y={H - 5} fontSize={9} fill="#64748b">0%</text>
      <text x={padL + plotW / 2} y={H - 5} textAnchor="middle" fontSize={9} fill="#64748b">50% of year</text>
      <text x={W - padR} y={H - 5} textAnchor="end" fontSize={9} fill="#64748b">100%</text>
    </svg>
  );
}

function BusVoltageChart({
  buses,
}: {
  buses: Array<{ nodeId: string; label: string; voltagePu: number; status: string }>;
}) {
  const W = 760;
  const H = 165;
  const padL = 44;
  const padR = 14;
  const padT = 12;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const minV = 0.86;
  const maxV = 1.08;
  const toY = (v: number) => padT + plotH - ((Math.max(minV, Math.min(maxV, v)) - minV) / (maxV - minV)) * plotH;
  const stepX = plotW / Math.max(1, buses.length);
  const barW = Math.min(36, stepX * 0.56);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      <rect
        x={padL}
        y={toY(1.05)}
        width={plotW}
        height={toY(0.95) - toY(1.05)}
        fill="#0d9488"
        fillOpacity={0.07}
      />
      {[0.90, 0.95, 1.0, 1.05].map((v) => (
        <g key={v}>
          <line
            x1={padL}
            y1={toY(v)}
            x2={W - padR}
            y2={toY(v)}
            stroke={v === 0.95 || v === 1.05 ? '#0f766e' : '#e2e8f0'}
            strokeDasharray={v === 0.95 || v === 1.05 ? '4 3' : undefined}
          />
          <text x={padL - 6} y={toY(v) + 3} textAnchor="end" fontSize={9.5} fill="#64748b" fontFamily="monospace">
            {v.toFixed(2)}
          </text>
        </g>
      ))}
      {buses.map((b, i) => {
        const x = padL + i * stepX + (stepX - barW) / 2;
        const y = toY(b.voltagePu);
        const h = Math.max(2, padT + plotH - y);
        const fill = b.status === 'violation' ? '#dc2626' : b.status === 'warning' ? '#d97706' : '#0f766e';
        const shortLbl = b.label.length > 10 ? `${b.label.slice(0, 9)}…` : b.label;
        return (
          <g key={b.nodeId}>
            <rect x={x} y={y} width={barW} height={h} fill={fill} rx={2} />
            <text x={x + barW / 2} y={y - 3} textAnchor="middle" fontSize={9} fill="#334155" fontFamily="monospace">
              {b.voltagePu.toFixed(2)}
            </text>
            <text x={x + barW / 2} y={H - 12} textAnchor="middle" fontSize={9} fill="#475569">
              {shortLbl}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function RetentionCurvesChart({
  years,
}: {
  years: Array<{ year: number; pvRetentionPct: number; batterySohPct: number; windEffectivePct: number }>;
}) {
  const W = 520;
  const H = 185;
  const padL = 36;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const minY = 45;
  const maxY = 102;
  const toY = (v: number) => padT + plotH - ((Math.max(minY, Math.min(maxY, v)) - minY) / (maxY - minY)) * plotH;
  const mk = (fn: (r: (typeof years)[number]) => number) =>
    years.map((r, i) => `${padL + (i / Math.max(1, years.length - 1)) * plotW},${toY(fn(r))}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {[50, 72, 85, 100].map((v) => (
        <g key={v}>
          <line
            x1={padL}
            y1={toY(v)}
            x2={W - padR}
            y2={toY(v)}
            stroke={v === 72 ? '#d97706' : '#e2e8f0'}
            strokeDasharray={v === 72 ? '4 4' : undefined}
          />
          <text x={padL - 6} y={toY(v) + 3} textAnchor="end" fontSize={9.5} fill="#64748b" fontFamily="monospace">
            {v}%
          </text>
        </g>
      ))}
      <polyline points={mk((r) => r.pvRetentionPct)} fill="none" stroke="#f59e0b" strokeWidth={2} />
      <polyline points={mk((r) => r.windEffectivePct)} fill="none" stroke="#2563eb" strokeWidth={2} />
      <polyline points={mk((r) => r.batterySohPct)} fill="none" stroke="#0d9488" strokeWidth={2.2} />
      {[1, 5, 10, 15, 20].map((yr) => {
        const x = padL + ((yr - 1) / 19) * plotW;
        return (
          <text key={yr} x={x} y={H - 6} textAnchor="middle" fontSize={9.5} fill="#64748b" fontFamily="monospace">
            Y{yr}
          </text>
        );
      })}
    </svg>
  );
}
