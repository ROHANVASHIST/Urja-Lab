import { CheckCircle2, FileSpreadsheet, RotateCcw, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_PPA_PARAMS,
  EconomicAssumptions,
  evaluatePpaSuite,
  NetworkEconomicsResult,
  PpaContractParams,
} from '../physics/technoEconomics';

interface BuilderPpaTabProps {
  economics: NetworkEconomicsResult;
  assumptions: EconomicAssumptions;
  annualCurtailmentMWh?: number;
  onApplyTariff?: (tariffUSDPerMWh: number, escalationPctYr: number) => void;
}

export function BuilderPpaTab({
  economics,
  assumptions,
  annualCurtailmentMWh = 0,
  onApplyTariff,
}: BuilderPpaTabProps) {
  const [ppa, setPpa] = useState<PpaContractParams>(() => ({
    ...DEFAULT_PPA_PARAMS,
    ppaStrikeUSDPerMWh: Math.round(assumptions.electricityTariffUSDPerMWh * 0.72),
    ppaEscalatorPctYr: assumptions.tariffEscalationPctYr,
  }));

  const suite = useMemo(
    () => evaluatePpaSuite(economics, assumptions, ppa, annualCurtailmentMWh),
    [annualCurtailmentMWh, assumptions, economics, ppa],
  );

  // Dual-axis SVG chart: Equity IRR % (left) and Min DSCR (right) vs PPA Strike ($40..$180/MWh)
  const W = 680;
  const H = 220;
  const PL = 48;
  const PR = 48;
  const PT = 18;
  const PB = 30;
  const iW = W - PL - PR;
  const iH = H - PT - PB;

  const minStrike = 40;
  const maxStrike = 180;
  const xOf = (s: number) => PL + ((s - minStrike) / (maxStrike - minStrike)) * iW;

  const validIrrs = suite.strikeSweep
    .map((p) => p.equityIrrPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const irrMin = Math.min(-5, ...(validIrrs.length ? validIrrs : [0]));
  const irrMax = Math.max(20, ppa.targetEquityIrrPct + 4, ...(validIrrs.length ? validIrrs : [20]));
  const yIrr = (v: number) => PT + iH - ((Math.max(irrMin, Math.min(irrMax, v)) - irrMin) / Math.max(1, irrMax - irrMin)) * iH;

  const validDscrs = suite.strikeSweep
    .map((p) => p.minDscr)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const dscrMin = 0;
  const dscrMax = Math.max(2.2, ...(validDscrs.length ? validDscrs.map((v) => Math.min(4, v)) : [2.2]));
  const yDscr = (v: number) => PT + iH - (Math.max(dscrMin, Math.min(dscrMax, v)) / Math.max(0.5, dscrMax)) * iH;

  const irrPoints = suite.strikeSweep.filter((p): p is typeof p & { equityIrrPct: number } => p.equityIrrPct !== null);
  const irrPath = irrPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.strikeUSDPerMWh).toFixed(1)} ${yIrr(p.equityIrrPct).toFixed(1)}`)
    .join(' ');

  const dscrPoints = suite.strikeSweep.filter((p): p is typeof p & { minDscr: number } => p.minDscr !== null);
  const dscrPath = dscrPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.strikeUSDPerMWh).toFixed(1)} ${yDscr(p.minDscr).toFixed(1)}`)
    .join(' ');

  const curX = xOf(Math.max(minStrike, Math.min(maxStrike, ppa.ppaStrikeUSDPerMWh)));
  const minDscr = suite.baseProjection.minDscr;
  const irrPct = suite.baseProjection.equityIrrAnnualPct;
  const isBankable =
    (minDscr === null ? suite.baseProjection.equityNpv20YrMUSD >= 0 : minDscr >= 1.25) &&
    (irrPct !== null && irrPct >= ppa.targetEquityIrrPct);

  const exportCsv = () => {
    const header = 'Strike_USD_per_MWh,Equity_IRR_pct,Equity_NPV_MUSD,Min_DSCR,Avg_DSCR,Covenant_Pass\n';
    const rows = suite.strikeSweep
      .map(
        (p) =>
          `${p.strikeUSDPerMWh},${p.equityIrrPct === null ? '' : p.equityIrrPct.toFixed(2)},${p.equityNpvMUSD.toFixed(2)},${p.minDscr === null ? '' : p.minDscr.toFixed(3)},${p.avgDscr === null ? '' : p.avgDscr.toFixed(3)},${p.covenantPass ? 'PASS' : 'FAIL'}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'urja-lab-ppa-sensitivity.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="space-y-5">
      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10.5px] font-medium text-slate-500">Effective TOU Strike</div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
            ${suite.effectiveBlendedTariffUSDPerMWh.toFixed(1)}
            <span className="ml-1 text-[10.5px] font-normal text-slate-500">/MWh</span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">
            Contract share {suite.contractSharePct}% ({ppa.ppaTenorYr} yr)
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10.5px] font-medium text-slate-500">
            Breakeven PPA ({ppa.targetEquityIrrPct.toFixed(0)}% IRR)
          </div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-blue-700">
            {suite.breakevenPpaForTargetIrr === null
              ? '>$260'
              : `$${suite.breakevenPpaForTargetIrr.toFixed(1)}`}
            <span className="ml-1 text-[10.5px] font-normal text-slate-500">/MWh</span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">
            Current IRR: {irrPct === null ? 'N/A' : `${irrPct.toFixed(1)}%`}
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10.5px] font-medium text-slate-500">Min Bankable PPA (1.25× DSCR)</div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-teal-700">
            {suite.minBankablePpaForDscr125 === null
              ? 'N/A'
              : `$${suite.minBankablePpaForDscr125.toFixed(1)}`}
            <span className="ml-1 text-[10.5px] font-normal text-slate-500">/MWh</span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">
            Current Min DSCR: {minDscr === null ? 'Unlevered' : `${minDscr.toFixed(2)}×`}
          </div>
        </div>

        <div
          className={`rounded-md border p-3 ${
            isBankable ? 'border-teal-200 bg-teal-50/70' : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-700">
            {isBankable ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
            )}
            Contract Bankability
          </div>
          <div
            className={`mt-1 text-lg font-bold ${isBankable ? 'text-teal-800' : 'text-amber-800'}`}
          >
            {isBankable ? 'Bankable' : 'Below Hurdle'}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
            20y NPV: {suite.baseProjection.equityNpv20YrMUSD >= 0 ? '+' : ''}$
            {suite.baseProjection.equityNpv20YrMUSD.toFixed(1)}M
          </div>
        </div>
      </div>

      {/* Controls & Dual Curve Chart */}
      <div className="grid gap-4 lg:grid-cols-[290px_1fr]">
        <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/60 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900">PPA &amp; Tariff Terms</span>
            <button
              type="button"
              onClick={() => setPpa(DEFAULT_PPA_PARAMS)}
              className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>

          {(
            [
              { key: 'ppaStrikeUSDPerMWh', label: 'Fixed PPA Strike', min: 40, max: 180, step: 2, unit: '$/MWh' },
              { key: 'ppaTenorYr', label: 'PPA Tenor', min: 5, max: 20, step: 1, unit: 'yr' },
              { key: 'ppaEscalatorPctYr', label: 'Annual Escalator', min: 0, max: 5, step: 0.25, unit: '%/yr' },
              { key: 'merchantTailPriceUSDPerMWh', label: 'Merchant Tail Price', min: 30, max: 140, step: 2, unit: '$/MWh' },
              { key: 'touPeakMultiplier', label: 'TOU Peak Multiplier', min: 1.0, max: 2.2, step: 0.05, unit: '×' },
              { key: 'touOffPeakMultiplier', label: 'TOU Off-Peak Mult.', min: 0.4, max: 1.2, step: 0.02, unit: '×' },
              { key: 'curtailmentPenaltyUSDPerMWh', label: 'Curtailment Penalty', min: 0, max: 50, step: 2, unit: '$/MWh' },
              { key: 'targetEquityIrrPct', label: 'Target Equity IRR', min: 6, max: 20, step: 0.5, unit: '%' },
            ] as const
          ).map((ctrl) => (
            <label key={ctrl.key} className="block space-y-1">
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="font-medium text-slate-700">{ctrl.label}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {ppa[ctrl.key]} {ctrl.unit}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={ppa[ctrl.key]}
                onChange={(e) => setPpa((prev) => ({ ...prev, [ctrl.key]: Number(e.target.value) }))}
                className="w-full accent-blue-700 cursor-pointer"
              />
            </label>
          ))}

          {onApplyTariff && (
            <button
              type="button"
              onClick={() => onApplyTariff(Number(suite.effectiveBlendedTariffUSDPerMWh.toFixed(1)), ppa.ppaEscalatorPctYr)}
              className="mt-1 w-full rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              Apply Blended Tariff to Project
            </button>
          )}
        </div>

        <div className="space-y-4">
          {/* Chart */}
          <div className="rounded-md border border-slate-200 bg-white p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  PPA Strike Sensitivity: Equity IRR &amp; Min DSCR
                </h3>
                <p className="text-[10.5px] text-slate-500">
                  Horizontal dashed line marks {ppa.targetEquityIrrPct.toFixed(1)}% IRR hurdle &amp; 1.25× lender covenant.
                </p>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" aria-label="PPA strike sensitivity chart">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                const y = PT + iH * r;
                const irrVal = irrMax - (irrMax - irrMin) * r;
                const dVal = dscrMax - dscrMax * r;
                return (
                  <g key={r}>
                    <line x1={PL} x2={W - PR} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                    <text x={PL - 6} y={y + 3} textAnchor="end" className="fill-blue-700 font-mono text-[9px] tabular-nums">
                      {irrVal.toFixed(0)}%
                    </text>
                    <text x={W - PR + 6} y={y + 3} textAnchor="start" className="fill-teal-700 font-mono text-[9px] tabular-nums">
                      {dVal.toFixed(1)}×
                    </text>
                  </g>
                );
              })}

              {/* IRR Target Hurdle */}
              <line
                x1={PL}
                x2={W - PR}
                y1={yIrr(ppa.targetEquityIrrPct)}
                y2={yIrr(ppa.targetEquityIrrPct)}
                stroke="#1d4ed8"
                strokeWidth={1}
                strokeDasharray="4 3"
                strokeOpacity={0.55}
              />

              {/* DSCR 1.25x Covenant */}
              {dscrPoints.length > 0 && (
                <line
                  x1={PL}
                  x2={W - PR}
                  y1={yDscr(1.25)}
                  y2={yDscr(1.25)}
                  stroke="#0f766e"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  strokeOpacity={0.6}
                />
              )}

              {/* Selected Strike Marker */}
              <line x1={curX} x2={curX} y1={PT} y2={PT + iH} stroke="#ea580c" strokeWidth={1.5} strokeDasharray="3 2" />

              {/* Curves */}
              {irrPath && <path d={irrPath} fill="none" stroke="#1d4ed8" strokeWidth={2.2} />}
              {dscrPath && <path d={dscrPath} fill="none" stroke="#0f766e" strokeWidth={2} />}

              {irrPoints.map((p) => (
                <circle key={`irr-${p.strikeUSDPerMWh}`} cx={xOf(p.strikeUSDPerMWh)} cy={yIrr(p.equityIrrPct)} r={2.4} fill="#1d4ed8" />
              ))}
              {dscrPoints.map((p) => (
                <circle key={`dscr-${p.strikeUSDPerMWh}`} cx={xOf(p.strikeUSDPerMWh)} cy={yDscr(p.minDscr)} r={2.2} fill="#0f766e" />
              ))}

              {/* X-axis ticks */}
              {[40, 60, 80, 100, 120, 140, 160, 180].map((s) => (
                <text key={s} x={xOf(s)} y={H - 8} textAnchor="middle" className="fill-slate-500 font-mono text-[9px]">
                  ${s}
                </text>
              ))}
            </svg>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-600">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-0.5 w-3 bg-blue-700" /> Equity IRR (%)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-0.5 w-3 bg-teal-700" /> Min DSCR (×)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-0.5 w-3 bg-orange-600" /> Selected Strike (${ppa.ppaStrikeUSDPerMWh})
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-500">
                Curtailment penalty: ${suite.annualCurtailmentPenaltyMUSD.toFixed(3)}M/yr
              </span>
            </div>
          </div>

          {/* Covenant Table */}
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="border-b border-slate-200 px-3 py-1.5">Strike ($/MWh)</th>
                  <th className="border-b border-slate-200 px-3 py-1.5 text-right">Equity IRR</th>
                  <th className="border-b border-slate-200 px-3 py-1.5 text-right">20y NPV</th>
                  <th className="border-b border-slate-200 px-3 py-1.5 text-right">Min DSCR</th>
                  <th className="border-b border-slate-200 px-3 py-1.5 text-right">Avg DSCR</th>
                  <th className="border-b border-slate-200 px-3 py-1.5 text-right">Covenant</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {suite.strikeSweep.filter((_, idx) => idx % 2 === 0 || suite.strikeSweep[idx].strikeUSDPerMWh === ppa.ppaStrikeUSDPerMWh).map((row) => {
                  const isActive = Math.abs(row.strikeUSDPerMWh - ppa.ppaStrikeUSDPerMWh) < 5;
                  return (
                    <tr
                      key={row.strikeUSDPerMWh}
                      className={isActive ? 'bg-blue-50/70 font-semibold' : 'odd:bg-white even:bg-slate-50/40'}
                    >
                      <td className="border-b border-slate-100 px-3 py-1.5">${row.strikeUSDPerMWh}</td>
                      <td className="border-b border-slate-100 px-3 py-1.5 text-right text-blue-700">
                        {row.equityIrrPct === null ? 'N/A' : `${row.equityIrrPct.toFixed(1)}%`}
                      </td>
                      <td className={`border-b border-slate-100 px-3 py-1.5 text-right ${row.equityNpvMUSD >= 0 ? 'text-teal-700' : 'text-orange-700'}`}>
                        {row.equityNpvMUSD >= 0 ? '+' : ''}${row.equityNpvMUSD.toFixed(1)}M
                      </td>
                      <td className="border-b border-slate-100 px-3 py-1.5 text-right">
                        {row.minDscr === null ? '—' : `${row.minDscr.toFixed(2)}×`}
                      </td>
                      <td className="border-b border-slate-100 px-3 py-1.5 text-right text-slate-600">
                        {row.avgDscr === null ? '—' : `${row.avgDscr.toFixed(2)}×`}
                      </td>
                      <td className={`border-b border-slate-100 px-3 py-1.5 text-right font-sans text-[10.5px] font-semibold ${row.covenantPass ? 'text-teal-700' : 'text-amber-700'}`}>
                        {row.covenantPass ? 'PASS' : 'WATCH'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
