import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Leaf,
  Minus,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SYSTEM_LIST, SYSTEM_MODULES } from '../physics/catalogue';
import { capitalRecoveryFactor, SYSTEM_COST_DATA } from '../physics/technoEconomics';
import { SystemId } from '../physics/types';
import { CharacteristicCurveChart } from './PhysicsCharts';
import { SankeyDiagram } from './SankeyDiagram';

interface CompareViewProps {
  activeSystemId: SystemId;
  liveParams: Record<string, number>;
  onSelectSystemAndParams: (systemId: SystemId, nextParams: Record<string, number>) => void;
}

type CompareMode = 'ab-tune' | 'cross-system';

function defaultParamsFor(id: SystemId): Record<string, number> {
  const mod = SYSTEM_MODULES[id];
  const out: Record<string, number> = {};
  for (const p of mod.parameters) out[p.id] = p.defaultValue;
  return out;
}

function estimateBenchmarkLcoe(systemId: SystemId, carbonPricePerTon: number) {
  const c = SYSTEM_COST_DATA[systemId];
  const crf = capitalRecoveryFactor(0.07, c.lifeYr);
  const annualMWhPerMW = Math.max(1, c.defaultCf * 8760);
  const capexTerm = (c.capexMPerMW * 1_000_000 * crf) / annualMWhPerMW;
  const fixedTerm = (c.fixedOpexKPerMWYr * 1000) / annualMWhPerMW;
  const varFuelTerm = c.varOpexPerMWh + c.fuelPerMWh;
  // gCO2/kWh === kgCO2/MWh => divide by 1000 for tCO2/MWh
  const carbonTerm = (c.co2GPerKwh / 1000) * carbonPricePerTon;
  const baseLcoe = capexTerm + fixedTerm + varFuelTerm;
  return {
    baseLcoe,
    carbonTerm,
    totalLcoe: baseLcoe + carbonTerm,
    capexPerKw: c.capexMPerMW * 1000,
    fixedOpexK: c.fixedOpexKPerMWYr,
    varFuel: varFuelTerm,
    co2GPerKwh: c.co2GPerKwh,
    cfPct: c.defaultCf * 100,
    lifeYr: c.lifeYr,
  };
}

export function CompareView({
  activeSystemId,
  liveParams,
  onSelectSystemAndParams,
}: CompareViewProps) {
  const [mode, setMode] = useState<CompareMode>('ab-tune');
  const [selectedIdA, setSelectedIdA] = useState<SystemId>(activeSystemId);
  const [selectedIdB, setSelectedIdB] = useState<SystemId>(
    activeSystemId === 'wind' ? 'solar-pv' : 'wind',
  );
  const [paramsA, setParamsA] = useState<Record<string, number>>(() =>
    defaultParamsFor(activeSystemId),
  );
  const [paramsB, setParamsB] = useState<Record<string, number>>(() => ({
    ...defaultParamsFor(activeSystemId),
    ...liveParams,
  }));
  const [carbonPrice, setCarbonPrice] = useState(50);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIdA(activeSystemId);
    setParamsA(defaultParamsFor(activeSystemId));
    if (mode === 'ab-tune') {
      setParamsB({ ...defaultParamsFor(activeSystemId), ...liveParams });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSystemId]);

  const effectiveIdB: SystemId = mode === 'ab-tune' ? selectedIdA : selectedIdB;
  const moduleA = SYSTEM_MODULES[selectedIdA];
  const moduleB = SYSTEM_MODULES[effectiveIdB];

  const handleModeChange = (nextMode: CompareMode) => {
    setMode(nextMode);
    if (nextMode === 'ab-tune') {
      const def = defaultParamsFor(selectedIdA);
      const altPreset = moduleA.presets[1];
      setParamsB(altPreset ? { ...def, ...altPreset.params } : { ...def });
    } else {
      const other: SystemId = selectedIdB === selectedIdA ? (selectedIdA === 'wind' ? 'solar-pv' : 'wind') : selectedIdB;
      setSelectedIdB(other);
      setParamsB(defaultParamsFor(other));
    }
  };

  const handleSwitchSystemA = (nextId: SystemId) => {
    const def = defaultParamsFor(nextId);
    const mod = SYSTEM_MODULES[nextId];
    setSelectedIdA(nextId);
    setParamsA({ ...def });
    if (mode === 'ab-tune') {
      const altPreset = mod.presets[1];
      setParamsB(altPreset ? { ...def, ...altPreset.params } : { ...def });
    }
  };

  const handleSwitchSystemB = (nextId: SystemId) => {
    setSelectedIdB(nextId);
    setParamsB(defaultParamsFor(nextId));
  };

  const handleSwap = () => {
    if (mode === 'ab-tune') {
      const prevA = { ...paramsA };
      setParamsA({ ...paramsB });
      setParamsB(prevA);
    } else {
      const prevIdA = selectedIdA;
      const prevA = { ...paramsA };
      setSelectedIdA(selectedIdB);
      setSelectedIdB(prevIdA);
      setParamsA({ ...paramsB });
      setParamsB(prevA);
    }
  };

  const evalMod = (mod: typeof moduleA, p: Record<string, number>) => {
    const st = mod.createInitialState(p);
    return mod.step(st, p, 0.05, []).output;
  };

  const outA = useMemo(() => evalMod(moduleA, paramsA), [moduleA, paramsA]);
  const outB = useMemo(() => evalMod(moduleB, paramsB), [moduleB, paramsB]);

  const econA = useMemo(() => estimateBenchmarkLcoe(selectedIdA, carbonPrice), [selectedIdA, carbonPrice]);
  const econB = useMemo(() => estimateBenchmarkLcoe(effectiveIdB, carbonPrice), [effectiveIdB, carbonPrice]);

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

  // Modified parameters diff list (A/B mode)
  const paramDiffs = useMemo(() => {
    if (mode !== 'ab-tune') return [];
    return moduleA.parameters
      .map((p) => {
        const a = paramsA[p.id] ?? p.defaultValue;
        const b = paramsB[p.id] ?? p.defaultValue;
        const delta = b - a;
        const pct = Math.abs(a) > 1e-6 ? (delta / Math.abs(a)) * 100 : null;
        return { param: p, a, b, delta, pct };
      })
      .filter((d) => Math.abs(d.delta) > 1e-4);
  }, [mode, moduleA.parameters, paramsA, paramsB]);

  // Automatic Parameter Impact Tornado Sensitivity (sweeps each parameter +/-20% of its span around B)
  const tornado = useMemo(() => {
    const primaryMetric = outB.headline[0];
    if (!primaryMetric) return { metricLabel: '', unit: '', baseVal: 0, drivers: [] };
    const baseVal = primaryMetric.value;
    const drivers = moduleB.parameters
      .filter((p) => !(p.unit === 'mode' && p.min === 0 && p.max === 1))
      .map((p) => {
        const cur = paramsB[p.id] ?? p.defaultValue;
        const stepSpan = (p.max - p.min) * 0.2;
        const lowP = Math.max(p.min, cur - stepSpan);
        const highP = Math.min(p.max, cur + stepSpan);
        const lowOut = evalMod(moduleB, { ...paramsB, [p.id]: lowP }).headline[0]?.value ?? baseVal;
        const highOut = evalMod(moduleB, { ...paramsB, [p.id]: highP }).headline[0]?.value ?? baseVal;
        const dLow = lowOut - baseVal;
        const dHigh = highOut - baseVal;
        const swing = Math.abs(highOut - lowOut);
        return {
          id: p.id,
          label: p.label,
          symbol: p.symbol,
          dLow,
          dHigh,
          swing,
          lowP,
          highP,
          unit: p.unit,
        };
      })
      .sort((x, y) => y.swing - x.swing)
      .slice(0, 6);
    return {
      metricLabel: primaryMetric.label,
      unit: primaryMetric.unit === '—' ? '' : primaryMetric.unit,
      precision: primaryMetric.precision ?? 2,
      baseVal,
      drivers,
    };
  }, [moduleB, paramsB, outB.headline]);

  const maxAbsTornado = Math.max(
    1e-6,
    ...tornado.drivers.map((d) => Math.max(Math.abs(d.dLow), Math.abs(d.dHigh))),
  );

  const handleExportCsv = () => {
    const lines: string[] = [
      `# Urja Lab Comparison Export (${mode === 'ab-tune' ? 'A/B Tuning' : 'Cross-System'})`,
      `# Carbon Price USD/tCO2: ${carbonPrice}`,
      `# Case A: ${moduleA.name} (v${moduleA.version})`,
      `# Case B: ${moduleB.name} (v${moduleB.version})`,
      'category,metric,case_a,case_b,unit',
    ];
    if (mode === 'ab-tune') {
      for (let i = 0; i < outB.headline.length; i++) {
        const b = outB.headline[i];
        const a = outA.headline[i];
        lines.push(`output,"${b.label}",${a?.value ?? ''},${b.value},"${b.unit}"`);
      }
    } else {
      for (const m of outA.headline) lines.push(`output_a,"${m.label}",${m.value},,"${m.unit}"`);
      for (const m of outB.headline) lines.push(`output_b,"${m.label}",,${m.value},"${m.unit}"`);
    }
    lines.push(`economics,CapEx,${econA.capexPerKw.toFixed(0)},${econB.capexPerKw.toFixed(0)},$/kW`);
    lines.push(`economics,LCOE Base,${econA.baseLcoe.toFixed(2)},${econB.baseLcoe.toFixed(2)},$/MWh`);
    lines.push(`economics,LCOE with Carbon,${econA.totalLcoe.toFixed(2)},${econB.totalLcoe.toFixed(2)},$/MWh`);
    lines.push(`economics,CO2 Intensity,${econA.co2GPerKwh},${econB.co2GPerKwh},gCO2/kWh`);
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `urja-compare-${selectedIdA}-vs-${effectiveIdB}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleCopyMarkdown = async () => {
    const rows = [
      `## Urja Lab Comparison: ${moduleA.name} vs ${moduleB.name}`,
      `- Carbon price: $${carbonPrice}/tCO₂`,
      `- **Economics (Benchmark 7% WACC)**:`,
      `  - CapEx: $${econA.capexPerKw.toFixed(0)}/kW vs $${econB.capexPerKw.toFixed(0)}/kW`,
      `  - LCOE (incl. carbon): $${econA.totalLcoe.toFixed(1)}/MWh vs $${econB.totalLcoe.toFixed(1)}/MWh`,
      `  - CO₂ intensity: ${econA.co2GPerKwh} vs ${econB.co2GPerKwh} gCO₂/kWh`,
    ];
    if (mode === 'ab-tune' && paramDiffs.length > 0) {
      rows.push(`- **Changed Parameters (${paramDiffs.length})**:`);
      for (const d of paramDiffs) {
        rows.push(`  - ${d.param.label}: ${d.a} → ${d.b} ${d.param.unit}`);
      }
    }
    try {
      await navigator.clipboard.writeText(rows.join('\n'));
      setCopiedMsg('Summary copied');
    } catch {
      setCopiedMsg('Ready in view');
    }
    window.setTimeout(() => setCopiedMsg(null), 2200);
  };

  const econRows = [
    {
      label: 'Installed CapEx',
      unit: '$/kW',
      a: econA.capexPerKw,
      b: econB.capexPerKw,
      fmt: (v: number) => `$${v.toFixed(0)}`,
      lowerBetter: true,
    },
    {
      label: 'Fixed O&M',
      unit: '$/kW·yr',
      a: econA.fixedOpexK,
      b: econB.fixedOpexK,
      fmt: (v: number) => `$${v.toFixed(0)}`,
      lowerBetter: true,
    },
    {
      label: 'Var O&M + Fuel',
      unit: '$/MWh',
      a: econA.varFuel,
      b: econB.varFuel,
      fmt: (v: number) => `$${v.toFixed(1)}`,
      lowerBetter: true,
    },
    {
      label: 'Lifecycle CO₂',
      unit: 'g/kWh',
      a: econA.co2GPerKwh,
      b: econB.co2GPerKwh,
      fmt: (v: number) => `${v.toFixed(0)}`,
      lowerBetter: true,
    },
    {
      label: 'Benchmark LCOE',
      unit: '$/MWh',
      a: econA.totalLcoe,
      b: econB.totalLcoe,
      fmt: (v: number) => `$${v.toFixed(1)}`,
      lowerBetter: true,
    },
    {
      label: 'Capacity Factor',
      unit: '%',
      a: econA.cfPct,
      b: econB.cfPct,
      fmt: (v: number) => `${v.toFixed(0)}%`,
      lowerBetter: false,
    },
  ];

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#f4f6f9]">
      {/* Architectural CAD Header Band */}
      <div className="cad-grid-bg border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                Engineering trade-off workbench
              </p>
              <h1
                className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                Detailed System Comparison
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
                Compare design parameter variations side by side or run a head-to-head benchmark across any two of the 30 technologies—complete with sensitivity drivers, carbon-adjusted economics, and dual Sankey energy balances.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Mode Switcher */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-white p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => handleModeChange('ab-tune')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'ab-tune' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  A/B Tuning
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('cross-system')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'cross-system' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  System vs System
                </button>
              </div>

              <button
                type="button"
                onClick={handleSwap}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                title="Swap A and B"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Swap
              </button>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {copiedMsg ? <Check className="h-3.5 w-3.5 text-teal-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedMsg ?? 'Copy MD'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          </div>

          {/* System Picker Row */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                {mode === 'ab-tune' ? 'System:' : 'System A:'}
              </span>
              <select
                aria-label="System A selector"
                value={selectedIdA}
                onChange={(e) => handleSwitchSystemA(e.target.value as SystemId)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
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
            </div>

            {mode === 'cross-system' && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-blue-700">vs System B:</span>
                <select
                  aria-label="System B selector"
                  value={selectedIdB}
                  onChange={(e) => handleSwitchSystemB(e.target.value as SystemId)}
                  className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900 shadow-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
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
              </div>
            )}

            <button
              type="button"
              onClick={() => onSelectSystemAndParams(effectiveIdB, paramsB)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              Open B in 3D Lab
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Headline Delta Summary Strip (A/B mode) OR Side-by-Side Tech Overview (Cross-system) */}
          {mode === 'ab-tune' ? (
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
                const maxAbs = Math.max(1e-6, Math.abs(a), Math.abs(b));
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
                    <div className="mt-2 space-y-1" aria-hidden="true">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-slate-400 transition-all duration-200" style={{ width: `${Math.max(4, (Math.abs(a) / maxAbs) * 100)}%` }} />
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-blue-50">
                        <div className="h-full rounded-full bg-blue-700 transition-all duration-200" style={{ width: `${Math.max(4, (Math.abs(b) / maxAbs) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="mt-1.5 font-mono text-[10.5px] tabular-nums text-slate-400">
                      Baseline A: {a.toFixed(prec)}{unit}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
              {[
                { label: 'System A', mod: moduleA, out: outA, econ: econA, accent: 'border-slate-300', badge: 'text-slate-600' },
                { label: 'System B', mod: moduleB, out: outB, econ: econB, accent: 'border-blue-300', badge: 'text-blue-700' },
              ].map((item) => (
                <div key={item.label} className={`studio-card rounded-xl px-4 py-3.5 ${item.accent}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-[11px] font-semibold ${item.badge}`}>
                      {item.label} · {item.mod.family}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      {item.mod.parts.length} parts · {item.mod.parameters.length} params
                    </span>
                  </div>
                  <div className="mt-0.5 text-base font-bold text-slate-900">{item.mod.name}</div>
                  <div className="mt-2.5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-2.5 font-mono tabular-nums">
                    <div>
                      <div className="font-sans text-[10px] text-slate-500">LCOE w/ carbon</div>
                      <div className="text-sm font-bold text-slate-900">${item.econ.totalLcoe.toFixed(1)}/MWh</div>
                    </div>
                    <div>
                      <div className="font-sans text-[10px] text-slate-500">Lifecycle CO₂</div>
                      <div className="text-sm font-bold text-teal-700">{item.econ.co2GPerKwh} g/kWh</div>
                    </div>
                    <div>
                      <div className="font-sans text-[10px] text-slate-500">Design Life</div>
                      <div className="text-sm font-bold text-slate-800">{item.econ.lifeYr} yr</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6 pb-14">
        {/* Editable Case A and Case B Parameter Cards */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Case A */}
          <section className="studio-card overflow-hidden rounded-xl">
            <div className="h-[3px] w-full bg-gradient-to-r from-slate-500 to-slate-700" aria-hidden="true" />
            <div className="bg-gradient-to-b from-slate-50/70 via-white to-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {mode === 'ab-tune' ? 'Variation A · Baseline' : `System A · ${moduleA.name}`}
                  </h2>
                  <div className="text-[11px] text-slate-500">{outA.operatingState}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setParamsA(defaultParamsFor(selectedIdA))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                  {mode === 'ab-tune' && (
                    <button
                      type="button"
                      onClick={() => setParamsB({ ...paramsA })}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      Copy A → B
                    </button>
                  )}
                </div>
              </div>

              {moduleA.presets.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {moduleA.presets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setParamsA({ ...defaultParamsFor(selectedIdA), ...pr.params })}
                      className="rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-[10.5px] font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-white cursor-pointer"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3.5">
                {moduleA.parameters.map((p) => {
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

          {/* Case B */}
          <section className="studio-card overflow-hidden rounded-xl border-blue-200/90">
            <div className="h-[3px] w-full bg-gradient-to-r from-blue-700 to-teal-600" aria-hidden="true" />
            <div className="bg-gradient-to-b from-blue-50/50 via-white to-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-blue-900">
                      {mode === 'ab-tune' ? 'Variation B · Modified' : `System B · ${moduleB.name}`}
                    </h2>
                    {mode === 'ab-tune' && paramDiffs.length > 0 && (
                      <span className="font-mono text-[10.5px] text-blue-700">
                        · {paramDiffs.length} changed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-blue-700/80">{outB.operatingState}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setParamsB(defaultParamsFor(effectiveIdB))}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>

              {moduleB.presets.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {moduleB.presets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setParamsB({ ...defaultParamsFor(effectiveIdB), ...pr.params })}
                      className="rounded-md border border-blue-200 bg-blue-50/50 px-2.5 py-1 text-[10.5px] font-medium text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 cursor-pointer"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3.5">
                {moduleB.parameters.map((p) => {
                  const vA = mode === 'ab-tune' ? (paramsA[p.id] ?? p.defaultValue) : p.defaultValue;
                  const vB = paramsB[p.id] ?? p.defaultValue;
                  const changed = mode === 'ab-tune' && Math.abs(vB - vA) > 1e-4;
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

        {/* Economics & Carbon Benchmark Panel (works in BOTH modes) */}
        <section className="studio-card rounded-xl p-5">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 md:flex-row md:items-center">
            <div className="flex items-start gap-2.5">
              <Leaf className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Benchmark Economics & Carbon Exposure
                </h2>
                <p className="text-xs text-slate-500">
                  Standardized per-kW / per-MWh reference costs (7% discount rate, typical capacity factor) with live carbon price.
                </p>
              </div>
            </div>
            <div className="w-full md:w-72">
              <div className="flex items-baseline justify-between text-[11px]">
                <label htmlFor="compare-carbon-slider" className="font-semibold text-slate-700">
                  Carbon Price
                </label>
                <span className="font-mono font-bold tabular-nums text-teal-700">
                  ${carbonPrice} / tCO₂
                </span>
              </div>
              <input
                id="compare-carbon-slider"
                type="range"
                min={0}
                max={250}
                step={5}
                value={carbonPrice}
                onChange={(e) => setCarbonPrice(Number(e.target.value))}
                className="lab-slider mt-1"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 pr-4">Metric</th>
                  <th className="py-2 px-3 text-right">{moduleA.shortName} (A)</th>
                  <th className="py-2 px-3 text-right">{moduleB.shortName} (B)</th>
                  <th className="py-2 pl-3 text-right">Comparison</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {econRows.map((row) => {
                  const maxVal = Math.max(1e-6, row.a, row.b);
                  const diff = row.b - row.a;
                  const same = Math.abs(diff) < 1e-3;
                  const bBetter = row.lowerBetter ? diff < 0 : diff > 0;
                  return (
                    <tr key={row.label}>
                      <td className="py-2.5 pr-4 font-medium text-slate-800">
                        {row.label} <span className="font-mono text-[10px] text-slate-400">({row.unit})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {row.fmt(row.a)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                        {row.fmt(row.b)}
                      </td>
                      <td className="py-2.5 pl-3">
                        <div className="flex items-center justify-end gap-2.5">
                          <div className="hidden w-24 space-y-1 sm:block" aria-hidden="true">
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full rounded-full bg-slate-400" style={{ width: `${(row.a / maxVal) * 100}%` }} />
                            </div>
                            <div className="h-1.5 rounded-full bg-blue-50 overflow-hidden">
                              <div className="h-full rounded-full bg-blue-700" style={{ width: `${(row.b / maxVal) * 100}%` }} />
                            </div>
                          </div>
                          <span
                            className={`w-24 text-right font-mono text-[11px] font-semibold tabular-nums ${
                              same ? 'text-slate-400' : bBetter ? 'text-teal-700' : 'text-amber-700'
                            }`}
                          >
                            {same ? 'Equal' : bBetter ? 'B better' : 'A better'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Active Parameter Diff Table (A/B Mode) + Sensitivity Tornado Driver Chart */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sensitivity Tornado Chart */}
          <section className="studio-card rounded-xl p-5 lg:col-span-7">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Parameter Sensitivity Drivers ({moduleB.shortName})
              </h2>
              <p className="text-xs text-slate-500">
                Impact on <strong>{tornado.metricLabel}</strong> (currently{' '}
                <span className="font-mono tabular-nums">{tornado.baseVal.toFixed(tornado.precision)} {tornado.unit}</span>) when each parameter swings ±20% of its range.
              </p>
            </div>
            <div className="mt-4 space-y-3">
              {tornado.drivers.map((d) => {
                const negPct = Math.max(0, Math.max(-d.dLow, -d.dHigh) / maxAbsTornado) * 50;
                const posPct = Math.max(0, Math.max(d.dLow, d.dHigh) / maxAbsTornado) * 50;
                return (
                  <div key={d.id} className="grid grid-cols-[140px_1fr_76px] items-center gap-3 text-xs">
                    <div className="truncate font-medium text-slate-700" title={d.label}>
                      {d.label} <span className="font-serif italic text-slate-400">({d.symbol})</span>
                    </div>
                    <div className="relative h-5 rounded bg-slate-50 border border-slate-100">
                      <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" aria-hidden="true" />
                      {negPct > 0.2 && (
                        <div
                          className="absolute inset-y-1 rounded-l bg-amber-500/85"
                          style={{ right: '50%', width: `${negPct}%` }}
                          title={`Low swing: ${d.dLow.toFixed(tornado.precision)} ${tornado.unit}`}
                        />
                      )}
                      {posPct > 0.2 && (
                        <div
                          className="absolute inset-y-1 rounded-r bg-teal-600/85"
                          style={{ left: '50%', width: `${posPct}%` }}
                          title={`High swing: +${d.dHigh.toFixed(tornado.precision)} ${tornado.unit}`}
                        />
                      )}
                    </div>
                    <div className="text-right font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                      ±{(d.swing / 2).toFixed(tornado.precision)} {tornado.unit}
                    </div>
                  </div>
                );
              })}
              {tornado.drivers.length === 0 && (
                <p className="text-xs text-slate-500">No continuous parameters available to sweep.</p>
              )}
            </div>
            <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-[10.5px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-amber-500" aria-hidden="true" />
                Downside delta
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-teal-600" aria-hidden="true" />
                Upside delta
              </span>
            </div>
          </section>

          {/* Modified Parameter Diff / Operating Health & Validation Card */}
          <section className="studio-card rounded-xl p-5 lg:col-span-5">
            {mode === 'ab-tune' ? (
              <>
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Active Parameter Diff ({paramDiffs.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Every parameter separating Variation B from Baseline A.
                  </p>
                </div>
                {paramDiffs.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500">
                    Variation A and B are currently identical. Move any slider above or click a preset.
                  </div>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {paramDiffs.map((d) => (
                      <div key={d.param.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900">{d.param.label}</div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-500">
                            {d.a} → <strong className="text-blue-700">{d.b}</strong> {d.param.unit}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setParamsB((prev) => ({ ...prev, [d.param.id]: d.a }))}
                          className="shrink-0 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 cursor-pointer"
                        >
                          Revert
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Model Complexity & Verification
                  </h2>
                  <p className="text-xs text-slate-500">
                    Side-by-side structural and numerical validation summary.
                  </p>
                </div>
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {[
                    { k: 'Validation status', a: moduleA.validation.statusLabel, b: moduleB.validation.statusLabel },
                    { k: 'Max residual error', a: `${moduleA.validation.maxErrorPct}%`, b: `${moduleB.validation.maxErrorPct}%` },
                    { k: '3D inspectable parts', a: String(moduleA.parts.length), b: String(moduleB.parts.length) },
                    { k: 'Tunable parameters', a: String(moduleA.parameters.length), b: String(moduleB.parameters.length) },
                    { k: 'Model version', a: `v${moduleA.version}`, b: `v${moduleB.version}` },
                  ].map((r) => (
                    <div key={r.k} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 py-2.5">
                      <span className="text-slate-600">{r.k}</span>
                      <span className="font-mono tabular-nums text-slate-700">{r.a}</span>
                      <span className="font-mono font-semibold tabular-nums text-blue-700">{r.b}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Operating Warnings Diff */}
            <div className="mt-4 border-t border-slate-100 pt-3.5">
              <div className="text-[11px] font-semibold text-slate-700">Active Operating Alerts</div>
              <div className="mt-2 space-y-1.5 text-[11px]">
                {outA.warnings.length === 0 && outB.warnings.length === 0 ? (
                  <div className="flex items-center gap-1.5 text-teal-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Both configurations operating within validated bounds.
                  </div>
                ) : (
                  <>
                    {outA.warnings.map((w) => (
                      <div key={`a-${w.code}`} className="flex items-start gap-1.5 rounded bg-amber-50 px-2.5 py-1.5 text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-700" />
                        <span><strong>A:</strong> {w.message}</span>
                      </div>
                    ))}
                    {outB.warnings.map((w) => (
                      <div key={`b-${w.code}`} className="flex items-start gap-1.5 rounded bg-amber-50 px-2.5 py-1.5 text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-700" />
                        <span><strong>B:</strong> {w.message}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Delta Headline Comparison Table (A/B Mode) */}
        {mode === 'ab-tune' && (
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
        )}

        {/* Characteristic Curve(s) */}
        {mode === 'ab-tune' ? (
          <div className="studio-card rounded-xl p-5">
            <CharacteristicCurveChart
              curve={outB.curve}
              compareCurve={outA.curve}
              compareLabel="Variation A (Baseline)"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="studio-card rounded-xl p-5">
              <CharacteristicCurveChart curve={outA.curve} />
            </div>
            <div className="studio-card rounded-xl border-blue-200/80 p-5">
              <CharacteristicCurveChart curve={outB.curve} />
            </div>
          </div>
        )}

        {/* Side-by-Side Sankey Energy Flow Diagrams */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="studio-card rounded-xl p-5">
            <SankeyDiagram data={outA.sankey} title={`${moduleA.name} Energy Flow (A)`} />
          </div>
          <div className="studio-card rounded-xl border-blue-200/80 p-5">
            <SankeyDiagram data={outB.sankey} title={`${moduleB.name} Energy Flow (B)`} />
          </div>
        </div>
      </div>
    </div>
  );
}
