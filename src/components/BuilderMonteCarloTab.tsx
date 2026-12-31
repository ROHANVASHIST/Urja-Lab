import { RefreshCw, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_MONTE_CARLO_CONFIG,
  EconomicAssumptions,
  MetricPercentiles,
  MonteCarloConfig,
  NetworkEconomicsResult,
  runMonteCarloSimulation,
} from '../physics/technoEconomics';

interface BuilderMonteCarloTabProps {
  economics: NetworkEconomicsResult;
  assumptions: EconomicAssumptions;
}

type DistMetric = 'npv' | 'lcoe' | 'dscr';

function fmtMetric(metric: DistMetric, v: number): string {
  if (metric === 'npv') return `${v >= 0 ? '+' : ''}$${v.toFixed(1)}M`;
  if (metric === 'lcoe') return `$${v.toFixed(0)}`;
  return `${v.toFixed(2)}×`;
}

export function BuilderMonteCarloTab({ economics, assumptions }: BuilderMonteCarloTabProps) {
  const [config, setConfig] = useState<MonteCarloConfig>({ ...DEFAULT_MONTE_CARLO_CONFIG });
  const [activeMetric, setActiveMetric] = useState<DistMetric>('npv');

  const result = useMemo(
    () => runMonteCarloSimulation(economics, assumptions, config),
    [assumptions, config, economics],
  );

  const selectedDist: MetricPercentiles =
    activeMetric === 'lcoe'
      ? result.lcoe
      : activeMetric === 'dscr' && result.minDscr
        ? result.minDscr
        : result.npv;

  const metricTitle =
    activeMetric === 'npv'
      ? '20-Yr Equity NPV ($M)'
      : activeMetric === 'lcoe'
        ? 'LCOE + Carbon ($/MWh)'
        : 'Minimum DSCR (×)';

  const refThreshold =
    activeMetric === 'npv'
      ? { val: 0, label: '$0 Breakeven', color: '#dc2626' }
      : activeMetric === 'lcoe'
        ? {
            val: economics.fossilBaselineLcoeUSDPerMWh,
            label: `Grid $${economics.fossilBaselineLcoeUSDPerMWh.toFixed(0)}`,
            color: '#ea580c',
          }
        : { val: 1.2, label: '1.20× Covenant', color: '#d97706' };

  // --- Histogram SVG ---
  const HW = 520;
  const HH = 185;
  const HPL = 40;
  const HPR = 18;
  const HPT = 22;
  const HPB = 26;
  const hiW = HW - HPL - HPR;
  const hiH = HH - HPT - HPB;

  const maxCount = Math.max(1, ...selectedDist.histogram.map((b) => b.count));
  const xSpan = Math.max(1e-6, selectedDist.max - selectedDist.min);
  const hxOf = (v: number) => HPL + ((v - selectedDist.min) / xSpan) * hiW;
  const barWidth = hiW / selectedDist.histogram.length;

  // --- CDF S-Curve SVG ---
  const CW = 520;
  const CH = 185;
  const CPL = 40;
  const CPR = 18;
  const CPT = 22;
  const CPB = 26;
  const ciW = CW - CPL - CPR;
  const ciH = CH - CPT - CPB;

  const cxOf = (v: number) => CPL + ((v - selectedDist.min) / xSpan) * ciW;
  const cyOf = (p: number) => CPT + ciH - (p / 100) * ciH;

  const cdfPath = selectedDist.cdf
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${cxOf(pt.x).toFixed(1)} ${cyOf(pt.p).toFixed(1)}`)
    .join(' ');

  // --- Tornado Sensitivity Chart ---
  const baseNpv = economics.cashflow20Yr.equityNpv20YrMUSD;
  const tornadoVals = [
    baseNpv,
    ...result.drivers.flatMap((d) => [d.lowNpvMUSD, d.highNpvMUSD]),
  ];
  const tMin = Math.min(...tornadoVals);
  const tMax = Math.max(...tornadoVals);
  const tSpan = Math.max(1, tMax - tMin);
  const TW = 680;
  const TPAD_L = 195;
  const TPAD_R = 24;
  const tiW = TW - TPAD_L - TPAD_R;
  const txOf = (v: number) => TPAD_L + ((v - tMin) / tSpan) * tiW;

  const probTone = (pct: number) =>
    pct >= 70 ? 'text-teal-700' : pct >= 40 ? 'text-amber-700' : 'text-red-700';

  return (
    <div className="space-y-4">
      {/* Uncertainty Controls Bar */}
      <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-800">
              Monte Carlo Input Uncertainty (±1σ Normal Distributions)
            </span>
            <span className="ml-2 font-mono text-[10px] text-slate-500">
              {result.trials} trials · {result.elapsedMs.toFixed(0)} ms
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-[10.5px] font-mono">
              {([250, 500, 1000, 2000] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, trials: t }))}
                  className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                    config.trials === t ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, seed: prev.seed + 1 }))}
              className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> Re-run
            </button>
            <button
              type="button"
              onClick={() => setConfig({ ...DEFAULT_MONTE_CARLO_CONFIG })}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Capital Cost (CapEx ±σ)</span>
              <span className="font-mono font-semibold text-orange-700">
                ±{config.capexStdPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={35}
              step={1}
              value={config.capexStdPct}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, capexStdPct: Number(e.target.value) }))
              }
              className="w-full accent-orange-600 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Solar/Wind Resource (±σ)</span>
              <span className="font-mono font-semibold text-sky-700">
                ±{config.resourceStdPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              step={1}
              value={config.resourceStdPct}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, resourceStdPct: Number(e.target.value) }))
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Electricity Tariff (±σ)</span>
              <span className="font-mono font-semibold text-teal-700">
                ±{config.tariffStdPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={config.tariffStdPct}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, tariffStdPct: Number(e.target.value) }))
              }
              className="w-full accent-teal-700 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* 5 Risk Percentile KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">P50 Equity NPV</div>
          <div
            className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
              result.npv.p50 >= 0 ? 'text-teal-700' : 'text-orange-700'
            }`}
          >
            {fmtMetric('npv', result.npv.p50)}
          </div>
          <div className="font-mono text-[9.5px] text-slate-500">
            P10 {result.npv.p10.toFixed(0)} · P90 {result.npv.p90.toFixed(0)}
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">Prob. NPV ≥ $0</div>
          <div className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${probTone(result.probPositiveNpvPct)}`}>
            {result.probPositiveNpvPct.toFixed(1)}%
          </div>
          <div className="font-mono text-[9.5px] text-slate-500">of {result.trials} scenarios</div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">P10 Downside DSCR</div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900">
            {result.minDscr ? `${result.minDscr.p10.toFixed(2)}×` : '—'}
          </div>
          <div className="font-mono text-[9.5px] text-slate-500">
            {result.probDscrAbove120Pct === null
              ? 'Unlevered (0% debt)'
              : `${result.probDscrAbove120Pct.toFixed(0)}% ≥ 1.20× cov.`}
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">P50 / P90 LCOE</div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-blue-700">
            ${result.lcoe.p50.toFixed(0)}
            <span className="ml-1 text-xs font-medium text-slate-500">
              / ${result.lcoe.p90.toFixed(0)}
            </span>
          </div>
          <div className="font-mono text-[9.5px] text-slate-500">$/MWh incl. carbon</div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">95% Downside VaR</div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-orange-700">
            ${result.var95DownsideMUSD.toFixed(1)}M
          </div>
          <div className="font-mono text-[9.5px] text-slate-500">P50 − P5 shortfall</div>
        </div>
      </div>

      {/* Distribution Metric Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'npv', label: 'Equity NPV ($M)' },
              { id: 'lcoe', label: 'LCOE ($/MWh)' },
              { id: 'dscr', label: 'Min DSCR (×)', disabled: !result.minDscr },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={'disabled' in opt && opt.disabled}
              onClick={() => setActiveMetric(opt.id)}
              className={`rounded border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 ${
                activeMetric === opt.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[10.5px] font-mono">
          <span className="text-orange-700">P10: {fmtMetric(activeMetric, selectedDist.p10)}</span>
          <span className="font-semibold text-blue-700">
            P50: {fmtMetric(activeMetric, selectedDist.p50)}
          </span>
          <span className="text-teal-700">P90: {fmtMetric(activeMetric, selectedDist.p90)}</span>
        </div>
      </div>

      {/* Histogram + CDF Row */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <div className="mb-1 flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-slate-800">Probability Histogram — {metricTitle}</span>
            <span className="font-mono text-[10px] text-slate-500">σ = {selectedDist.std.toFixed(activeMetric === 'dscr' ? 2 : 1)}</span>
          </div>
          <svg viewBox={`0 0 ${HW} ${HH}`} className="h-[180px] w-full">
            <line x1={HPL} x2={HW - HPR} y1={HPT + hiH} y2={HPT + hiH} stroke="#cbd5e1" />
            {selectedDist.histogram.map((bin, i) => {
              const bh = (bin.count / maxCount) * hiH;
              const inMidBand = bin.mid >= selectedDist.p10 && bin.mid <= selectedDist.p90;
              return (
                <rect
                  key={i}
                  x={HPL + i * barWidth + 0.8}
                  y={HPT + hiH - bh}
                  width={Math.max(1, barWidth - 1.6)}
                  height={bh}
                  fill={inMidBand ? '#1d4ed8' : '#94a3b8'}
                  fillOpacity={inMidBand ? 0.78 : 0.45}
                  rx={1}
                >
                  <title>
                    {`${fmtMetric(activeMetric, bin.from)} to ${fmtMetric(activeMetric, bin.to)}: ${bin.count} trials (${((bin.count / result.trials) * 100).toFixed(1)}%)`}
                  </title>
                </rect>
              );
            })}
            {/* P10 / P50 / P90 markers */}
            {(
              [
                { v: selectedDist.p10, label: 'P10', color: '#ea580c' },
                { v: selectedDist.p50, label: 'P50', color: '#0f172a' },
                { v: selectedDist.p90, label: 'P90', color: '#0d9488' },
              ] as const
            ).map((mk) => (
              <g key={mk.label}>
                <line
                  x1={hxOf(mk.v)}
                  x2={hxOf(mk.v)}
                  y1={HPT}
                  y2={HPT + hiH}
                  stroke={mk.color}
                  strokeWidth={mk.label === 'P50' ? 1.8 : 1.3}
                  strokeDasharray={mk.label === 'P50' ? undefined : '3 2'}
                />
                <text
                  x={hxOf(mk.v)}
                  y={HPT - 5}
                  textAnchor="middle"
                  fill={mk.color}
                  className="font-mono text-[8.5px] font-bold"
                >
                  {mk.label}
                </text>
              </g>
            ))}
            {/* Reference threshold if inside range */}
            {refThreshold.val >= selectedDist.min && refThreshold.val <= selectedDist.max && (
              <line
                x1={hxOf(refThreshold.val)}
                x2={hxOf(refThreshold.val)}
                y1={HPT}
                y2={HPT + hiH}
                stroke={refThreshold.color}
                strokeWidth={1.5}
              />
            )}
            <text x={HPL} y={HH - 8} textAnchor="start" className="fill-slate-500 font-mono text-[8.5px]">
              {fmtMetric(activeMetric, selectedDist.min)}
            </text>
            <text x={HPL + hiW / 2} y={HH - 8} textAnchor="middle" className="fill-slate-600 font-mono text-[8.5px]">
              {fmtMetric(activeMetric, selectedDist.mean)} avg
            </text>
            <text x={HW - HPR} y={HH - 8} textAnchor="end" className="fill-slate-500 font-mono text-[8.5px]">
              {fmtMetric(activeMetric, selectedDist.max)}
            </text>
          </svg>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <div className="mb-1 flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-slate-800">Cumulative Distribution (CDF)</span>
            <span className="font-mono text-[10px] text-slate-500">0–100% percentile</span>
          </div>
          <svg viewBox={`0 0 ${CW} ${CH}`} className="h-[180px] w-full">
            {[10, 50, 90].map((pct) => (
              <g key={pct}>
                <line
                  x1={CPL}
                  x2={CW - CPR}
                  y1={cyOf(pct)}
                  y2={cyOf(pct)}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={CPL - 6}
                  y={cyOf(pct) + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[8.5px]"
                >
                  P{pct}
                </text>
              </g>
            ))}
            <path d={cdfPath} fill="none" stroke="#1d4ed8" strokeWidth={2.1} />
            {(
              [
                { p: 10, v: selectedDist.p10, color: '#ea580c' },
                { p: 50, v: selectedDist.p50, color: '#0f172a' },
                { p: 90, v: selectedDist.p90, color: '#0d9488' },
              ] as const
            ).map((pt) => (
              <circle
                key={pt.p}
                cx={cxOf(pt.v)}
                cy={cyOf(pt.p)}
                r={3.5}
                fill={pt.color}
                stroke="#ffffff"
                strokeWidth={1.2}
              />
            ))}
            <text x={CPL} y={CH - 8} textAnchor="start" className="fill-slate-500 font-mono text-[8.5px]">
              {fmtMetric(activeMetric, selectedDist.min)}
            </text>
            <text x={CW - CPR} y={CH - 8} textAnchor="end" className="fill-slate-500 font-mono text-[8.5px]">
              {fmtMetric(activeMetric, selectedDist.max)}
            </text>
          </svg>
        </div>
      </div>

      {/* Tornado Sensitivity Drivers + Percentile Table */}
      <div className="grid gap-3 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-md border border-slate-200 bg-white p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Risk Driver Tornado (±1σ Swing on 20-Yr Equity NPV)
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              Base: {fmtMetric('npv', baseNpv)}
            </span>
          </div>
          <svg viewBox={`0 0 ${TW} 118`} className="h-[118px] w-full">
            <line x1={txOf(baseNpv)} x2={txOf(baseNpv)} y1={10} y2={98} stroke="#0f172a" strokeWidth={1.3} />
            {result.drivers.map((d, i) => {
              const y = 18 + i * 28;
              const lo = Math.min(d.lowNpvMUSD, baseNpv);
              const hi = Math.max(d.highNpvMUSD, baseNpv);
              const xLo = txOf(Math.min(lo, d.highNpvMUSD));
              const xBase = txOf(baseNpv);
              const xHi = txOf(Math.max(hi, d.lowNpvMUSD));
              return (
                <g key={d.key}>
                  <text
                    x={TPAD_L - 10}
                    y={y + 11}
                    textAnchor="end"
                    className="fill-slate-800 font-sans text-[11px] font-medium"
                  >
                    {d.label}
                  </text>
                  <rect
                    x={xLo}
                    y={y}
                    width={Math.max(2, xBase - xLo)}
                    height={15}
                    fill="#ea580c"
                    rx={2}
                  />
                  <rect
                    x={xBase}
                    y={y}
                    width={Math.max(2, xHi - xBase)}
                    height={15}
                    fill="#0d9488"
                    rx={2}
                  />
                  <text
                    x={xHi + 5}
                    y={y + 11}
                    textAnchor="start"
                    className="fill-slate-500 font-mono text-[9.5px]"
                  >
                    r={d.correlation >= 0 ? '+' : ''}
                    {d.correlation.toFixed(2)}
                  </text>
                </g>
              );
            })}
            <text x={TPAD_L} y={113} textAnchor="start" className="fill-slate-500 font-mono text-[9px]">
              ${tMin.toFixed(0)}M
            </text>
            <text x={txOf(baseNpv)} y={113} textAnchor="middle" className="fill-slate-700 font-mono text-[9px] font-semibold">
              Base ${baseNpv.toFixed(0)}M
            </text>
            <text x={TW - TPAD_R} y={113} textAnchor="end" className="fill-slate-500 font-mono text-[9px]">
              ${tMax.toFixed(0)}M
            </text>
          </svg>
        </div>

        <div className="lg:col-span-2 overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 text-[10px] font-semibold text-slate-600">
              <tr>
                <th className="px-2.5 py-2">Outcome Metric</th>
                <th className="px-2 py-2 text-right">P10</th>
                <th className="px-2 py-2 text-right">P50</th>
                <th className="px-2 py-2 text-right">P90</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[10.5px] tabular-nums">
              <tr>
                <td className="px-2.5 py-2 font-sans font-medium text-slate-800">Equity NPV</td>
                <td className="px-2 py-2 text-right text-orange-700">{fmtMetric('npv', result.npv.p10)}</td>
                <td className="px-2 py-2 text-right font-semibold text-slate-900">{fmtMetric('npv', result.npv.p50)}</td>
                <td className="px-2 py-2 text-right text-teal-700">{fmtMetric('npv', result.npv.p90)}</td>
              </tr>
              <tr>
                <td className="px-2.5 py-2 font-sans font-medium text-slate-800">LCOE (+CO₂)</td>
                <td className="px-2 py-2 text-right text-teal-700">{fmtMetric('lcoe', result.lcoe.p10)}</td>
                <td className="px-2 py-2 text-right font-semibold text-slate-900">{fmtMetric('lcoe', result.lcoe.p50)}</td>
                <td className="px-2 py-2 text-right text-orange-700">{fmtMetric('lcoe', result.lcoe.p90)}</td>
              </tr>
              <tr>
                <td className="px-2.5 py-2 font-sans font-medium text-slate-800">Min DSCR</td>
                <td className="px-2 py-2 text-right text-orange-700">
                  {result.minDscr ? fmtMetric('dscr', result.minDscr.p10) : '—'}
                </td>
                <td className="px-2 py-2 text-right font-semibold text-slate-900">
                  {result.minDscr ? fmtMetric('dscr', result.minDscr.p50) : '—'}
                </td>
                <td className="px-2 py-2 text-right text-teal-700">
                  {result.minDscr ? fmtMetric('dscr', result.minDscr.p90) : '—'}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="border-t border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-[10px] text-slate-600">
            {result.probDscrAbove100Pct !== null
              ? `DSCR ≥ 1.00× in ${result.probDscrAbove100Pct.toFixed(1)}% of trials (≥ 1.20× in ${result.probDscrAbove120Pct?.toFixed(1)}%).`
              : 'Increase Debt Leverage > 0% to measure DSCR risk percentiles.'}
          </div>
        </div>
      </div>
    </div>
  );
}
