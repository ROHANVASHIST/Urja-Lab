import { Download, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CashflowProjection20Yr,
  DEFAULT_ECON_ASSUMPTIONS,
  EconomicAssumptions,
} from '../physics/technoEconomics';

interface BuilderCashflowTabProps {
  projection: CashflowProjection20Yr;
  assumptions: EconomicAssumptions;
  onAssumptionsChange: (next: EconomicAssumptions) => void;
}

type ScheduleGranularity = 'monthly' | 'annual';
type RangeFilter = 'all' | 'y1-5' | 'y6-10' | 'y11-15' | 'y16-20' | number;

function fmtDscr(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (val > 25) return '>25×';
  if (val < -25) return '<-25×';
  return `${val.toFixed(2)}×`;
}

function dscrTone(val: number | null): string {
  if (val === null) return 'text-slate-500';
  if (val >= 1.3) return 'text-teal-700';
  if (val >= 1.0) return 'text-amber-700';
  return 'text-red-700';
}

export function BuilderCashflowTab({
  projection,
  assumptions,
  onAssumptionsChange,
}: BuilderCashflowTabProps) {
  const [granularity, setGranularity] = useState<ScheduleGranularity>('monthly');
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('y1-5');

  const filteredMonths = useMemo(() => {
    if (rangeFilter === 'all') return projection.months;
    if (typeof rangeFilter === 'number') {
      return projection.months.filter((m) => m.year === rangeFilter);
    }
    const [lo, hi] =
      rangeFilter === 'y1-5'
        ? [1, 5]
        : rangeFilter === 'y6-10'
          ? [6, 10]
          : rangeFilter === 'y11-15'
            ? [11, 15]
            : [16, 20];
    return projection.months.filter((m) => m.year >= lo && m.year <= hi);
  }, [projection.months, rangeFilter]);

  const handleExportCsv = () => {
    const header = [
      'Month',
      'Year',
      'Period',
      'Energy_MWh',
      'Revenue_MUSD',
      'OpEx_MUSD',
      'CarbonCost_MUSD',
      'CFADS_MUSD',
      'DebtInterest_MUSD',
      'DebtPrincipal_MUSD',
      'DebtService_MUSD',
      'DSCR',
      'NetEquityCF_MUSD',
      'CumEquityCF_MUSD',
      'CumEquityNPV_MUSD',
      'CumProjectNPV_MUSD',
      'RemainingDebt_MUSD',
    ].join(',');
    const rows = projection.months.map((r) =>
      [
        r.month,
        r.year,
        r.label,
        r.energyMWh.toFixed(2),
        r.revenueMUSD.toFixed(4),
        r.opexMUSD.toFixed(4),
        r.carbonCostMUSD.toFixed(4),
        r.cfadsMUSD.toFixed(4),
        r.debtInterestMUSD.toFixed(4),
        r.debtPrincipalMUSD.toFixed(4),
        r.debtServiceMUSD.toFixed(4),
        r.dscr === null ? '' : r.dscr.toFixed(3),
        r.netEquityCashMUSD.toFixed(4),
        r.cumulativeEquityCashMUSD.toFixed(4),
        r.cumulativeEquityNpvMUSD.toFixed(4),
        r.cumulativeProjectNpvMUSD.toFixed(4),
        r.remainingDebtMUSD.toFixed(4),
      ].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'urja-lab-20yr-monthly-cashflow.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  // --- SVG Chart 1: 240-Month Cumulative NPV (Levered vs Unlevered) ---
  const NW = 520;
  const NH = 165;
  const NPL = 48;
  const NPR = 16;
  const NPT = 14;
  const NPB = 24;
  const niW = NW - NPL - NPR;
  const niH = NH - NPT - NPB;

  const npvVals = [
    0,
    -projection.totalCapexMUSD,
    -projection.equityInvestmentMUSD,
    ...projection.months.map((m) => m.cumulativeEquityNpvMUSD),
    ...projection.months.map((m) => m.cumulativeProjectNpvMUSD),
  ];
  const npvMin = Math.min(-1, ...npvVals);
  const npvMax = Math.max(1, ...npvVals);
  const npvSpan = Math.max(1, npvMax - npvMin);
  const nxOf = (m: number) => NPL + (m / 240) * niW;
  const nyOf = (v: number) => NPT + niH - ((v - npvMin) / npvSpan) * niH;

  const eqNpvPath = [
    `M ${nxOf(0).toFixed(1)} ${nyOf(-projection.equityInvestmentMUSD).toFixed(1)}`,
    ...projection.months.map(
      (m) => `L ${nxOf(m.month).toFixed(1)} ${nyOf(m.cumulativeEquityNpvMUSD).toFixed(1)}`,
    ),
  ].join(' ');
  const projNpvPath = [
    `M ${nxOf(0).toFixed(1)} ${nyOf(-projection.totalCapexMUSD).toFixed(1)}`,
    ...projection.months.map(
      (m) => `L ${nxOf(m.month).toFixed(1)} ${nyOf(m.cumulativeProjectNpvMUSD).toFixed(1)}`,
    ),
  ].join(' ');

  // --- SVG Chart 2: Monthly DSCR Profile (Loan Tenor) ---
  const dscrMonths = projection.months.filter((m) => m.dscr !== null);
  const DW = 520;
  const DH = 165;
  const DPL = 40;
  const DPR = 16;
  const DPT = 14;
  const DPB = 24;
  const diW = DW - DPL - DPR;
  const diH = DH - DPT - DPB;

  const maxTenorM = Math.max(12, projection.loanTenorMonths || 180);
  const clampedDscrVals = dscrMonths.map((m) => Math.max(-0.5, Math.min(4.0, m.dscr ?? 0)));
  const dMin = Math.min(0, ...clampedDscrVals);
  const dMax = Math.max(2.0, ...clampedDscrVals);
  const dSpan = Math.max(0.5, dMax - dMin);
  const dxOf = (m: number) => DPL + (m / maxTenorM) * diW;
  const dyOf = (v: number) => DPT + diH - ((Math.max(dMin, Math.min(dMax, v)) - dMin) / dSpan) * diH;

  const dscrPath = dscrMonths
    .map(
      (m, i) =>
        `${i === 0 ? 'M' : 'L'} ${dxOf(m.month).toFixed(1)} ${dyOf(m.dscr ?? 0).toFixed(1)}`,
    )
    .join(' ');

  // --- SVG Chart 3: Annual CFADS vs Debt Service (Years 1–20) ---
  const BW = 1040;
  const BH = 152;
  const BPL = 46;
  const BPR = 16;
  const BPT = 12;
  const BPB = 22;
  const biW = BW - BPL - BPR;
  const biH = BH - BPT - BPB;

  const barMax = Math.max(
    1,
    ...projection.annual.map((y) => Math.max(Math.abs(y.cfadsMUSD), y.debtServiceMUSD)),
  );
  const barSlot = biW / 20;
  const barW = Math.max(10, barSlot * 0.56);

  const paybackText =
    projection.equityPaybackMonth === null
      ? '>20 yr'
      : `M${projection.equityPaybackMonth} (${(projection.equityPaybackMonth / 12).toFixed(1)}y)`;

  return (
    <div className="space-y-4">
      {/* Debt & Escalation Sliders */}
      <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">
            20-Year Financing, Debt & Escalation Assumptions
            <span className="ml-2 font-mono text-[10.5px] font-normal text-slate-500">
              (Discount {assumptions.discountRatePct.toFixed(1)}% · Carbon $
              {assumptions.carbonPriceUSDPerTon}/tCO₂ · Tariff $
              {assumptions.electricityTariffUSDPerMWh}/MWh)
            </span>
          </span>
          <button
            type="button"
            onClick={() =>
              onAssumptionsChange({
                ...assumptions,
                debtRatioPct: DEFAULT_ECON_ASSUMPTIONS.debtRatioPct,
                interestRatePct: DEFAULT_ECON_ASSUMPTIONS.interestRatePct,
                loanTenorYr: DEFAULT_ECON_ASSUMPTIONS.loanTenorYr,
                degradationPctYr: DEFAULT_ECON_ASSUMPTIONS.degradationPctYr,
                opexEscalationPctYr: DEFAULT_ECON_ASSUMPTIONS.opexEscalationPctYr,
                tariffEscalationPctYr: DEFAULT_ECON_ASSUMPTIONS.tariffEscalationPctYr,
              })
            }
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> Reset Financing
          </button>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
          <label className="space-y-1 text-[10.5px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Debt Leverage</span>
              <span className="font-mono font-semibold text-blue-700">
                {assumptions.debtRatioPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={85}
              step={5}
              value={assumptions.debtRatioPct}
              onChange={(e) =>
                onAssumptionsChange({ ...assumptions, debtRatioPct: Number(e.target.value) })
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[10.5px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Interest Rate</span>
              <span className="font-mono font-semibold text-slate-900">
                {assumptions.interestRatePct.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={12}
              step={0.25}
              value={assumptions.interestRatePct}
              onChange={(e) =>
                onAssumptionsChange({ ...assumptions, interestRatePct: Number(e.target.value) })
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[10.5px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Loan Tenor</span>
              <span className="font-mono font-semibold text-slate-900">
                {assumptions.loanTenorYr} yr
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={20}
              step={1}
              value={assumptions.loanTenorYr}
              onChange={(e) =>
                onAssumptionsChange({ ...assumptions, loanTenorYr: Number(e.target.value) })
              }
              className="w-full accent-blue-700 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[10.5px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Degradation</span>
              <span className="font-mono font-semibold text-orange-700">
                {assumptions.degradationPctYr.toFixed(1)}%/y
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={assumptions.degradationPctYr}
              onChange={(e) =>
                onAssumptionsChange({ ...assumptions, degradationPctYr: Number(e.target.value) })
              }
              className="w-full accent-orange-600 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[10.5px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">O&amp;M Escal.</span>
              <span className="font-mono font-semibold text-slate-900">
                {assumptions.opexEscalationPctYr.toFixed(1)}%/y
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.25}
              value={assumptions.opexEscalationPctYr}
              onChange={(e) =>
                onAssumptionsChange({
                  ...assumptions,
                  opexEscalationPctYr: Number(e.target.value),
                })
              }
              className="w-full accent-orange-600 cursor-pointer"
            />
          </label>
          <label className="space-y-1 text-[10.5px]">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">Tariff Escal.</span>
              <span className="font-mono font-semibold text-teal-700">
                {assumptions.tariffEscalationPctYr.toFixed(1)}%/y
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.25}
              value={assumptions.tariffEscalationPctYr}
              onChange={(e) =>
                onAssumptionsChange({
                  ...assumptions,
                  tariffEscalationPctYr: Number(e.target.value),
                })
              }
              className="w-full accent-teal-700 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* 5 Project Finance KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">Equity / Debt Split</div>
          <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
            ${projection.equityInvestmentMUSD.toFixed(1)}M / $
            {projection.debtPrincipalTotalMUSD.toFixed(1)}M
          </div>
          <div className="font-mono text-[10px] text-slate-500">
            {100 - assumptions.debtRatioPct}% eq · {assumptions.debtRatioPct}% debt
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">Min DSCR (Tenor)</div>
          <div className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${dscrTone(projection.minDscr)}`}>
            {fmtDscr(projection.minDscr)}
          </div>
          <div className="font-mono text-[10px] text-slate-500">
            {projection.loanTenorMonths === 0
              ? 'Unlevered (0% debt)'
              : projection.dscrCovenantBreachMonths > 0
                ? `${projection.dscrCovenantBreachMonths} mo < 1.20×`
                : '0 covenant breaches'}
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">Avg DSCR / PMT</div>
          <div className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${dscrTone(projection.avgDscr)}`}>
            {fmtDscr(projection.avgDscr)}
          </div>
          <div className="font-mono text-[10px] text-slate-500">
            ${projection.monthlyDebtPaymentMUSD.toFixed(2)}M / mo
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">20-Yr Equity NPV</div>
          <div
            className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${
              projection.equityNpv20YrMUSD >= 0 ? 'text-teal-700' : 'text-orange-700'
            }`}
          >
            {projection.equityNpv20YrMUSD >= 0 ? '+' : ''}$
            {projection.equityNpv20YrMUSD.toFixed(1)}M
          </div>
          <div className="font-mono text-[10px] text-slate-500">
            Unlev. {projection.projectNpv20YrMUSD >= 0 ? '+' : ''}$
            {projection.projectNpv20YrMUSD.toFixed(1)}M
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-medium text-slate-500">Equity IRR / Payback</div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-blue-700">
            {projection.equityIrrAnnualPct === null
              ? 'N/A'
              : `${projection.equityIrrAnnualPct.toFixed(1)}%`}
          </div>
          <div className="font-mono text-[10px] text-slate-500">Payback: {paybackText}</div>
        </div>
      </div>

      {/* Charts Row: Cumulative NPV & Monthly DSCR */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className="font-semibold text-slate-800">
              Cumulative NPV (240 Months, $M)
            </span>
            <div className="flex items-center gap-2.5 text-[10px]">
              <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                <span className="h-2 w-2 rounded-full bg-blue-700" /> Equity NPV
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                <span className="h-0.5 w-3 bg-teal-600" /> Unlevered NPV
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${NW} ${NH}`} className="h-[160px] w-full">
            <line
              x1={NPL}
              x2={NW - NPR}
              y1={nyOf(0)}
              y2={nyOf(0)}
              stroke="#64748b"
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            {[0, 0.5, 1].map((f) => {
              const v = npvMin + f * npvSpan;
              return (
                <text
                  key={f}
                  x={NPL - 5}
                  y={nyOf(v) + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[8.5px]"
                >
                  ${v.toFixed(0)}
                </text>
              );
            })}
            <path d={projNpvPath} fill="none" stroke="#0d9488" strokeWidth={1.7} strokeDasharray="4 3" />
            <path d={eqNpvPath} fill="none" stroke="#1d4ed8" strokeWidth={2.1} />
            <circle
              cx={nxOf(240)}
              cy={nyOf(projection.equityNpv20YrMUSD)}
              r={3.2}
              fill="#1d4ed8"
            />
            {[0, 60, 120, 180, 240].map((m) => (
              <text
                key={m}
                x={nxOf(m)}
                y={NH - 6}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[8.5px]"
              >
                Y{Math.round(m / 12)}
              </text>
            ))}
          </svg>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className="font-semibold text-slate-800">
              Monthly DSCR Over Loan Tenor
            </span>
            <div className="flex items-center gap-2.5 text-[10px]">
              <span className="inline-flex items-center gap-1 text-amber-700">
                <span className="h-0.5 w-3 bg-amber-600" /> 1.20× Covenant
              </span>
              <span className="inline-flex items-center gap-1 text-red-700">
                <span className="h-0.5 w-3 bg-red-600" /> 1.00× Floor
              </span>
            </div>
          </div>
          {dscrMonths.length === 0 ? (
            <div className="flex h-[160px] items-center justify-center text-xs text-slate-500">
              Set Debt Leverage above 0% to project monthly DSCR.
            </div>
          ) : (
            <svg viewBox={`0 0 ${DW} ${DH}`} className="h-[160px] w-full">
              {/* 1.20x covenant & 1.00x floor */}
              <line
                x1={DPL}
                x2={DW - DPR}
                y1={dyOf(1.2)}
                y2={dyOf(1.2)}
                stroke="#d97706"
                strokeDasharray="4 3"
                strokeWidth={1.1}
              />
              <line
                x1={DPL}
                x2={DW - DPR}
                y1={dyOf(1.0)}
                y2={dyOf(1.0)}
                stroke="#dc2626"
                strokeWidth={1}
                strokeOpacity={0.7}
              />
              {[dMin, 1.0, 1.2, dMax].map((v, i) => (
                <text
                  key={i}
                  x={DPL - 5}
                  y={dyOf(v) + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[8.5px]"
                >
                  {v.toFixed(1)}×
                </text>
              ))}
              <path d={dscrPath} fill="none" stroke="#0f766e" strokeWidth={1.6} />
              {dscrMonths
                .filter((m) => (m.dscr ?? 0) < 1.2)
                .filter((_, idx, arr) => arr.length <= 60 || idx % Math.ceil(arr.length / 40) === 0)
                .map((m) => (
                  <circle
                    key={m.month}
                    cx={dxOf(m.month)}
                    cy={dyOf(m.dscr ?? 0)}
                    r={2.2}
                    fill={(m.dscr ?? 0) < 1.0 ? '#dc2626' : '#d97706'}
                  />
                ))}
              {[1, Math.round(maxTenorM / 4), Math.round(maxTenorM / 2), Math.round((maxTenorM * 3) / 4), maxTenorM].map(
                (m) => (
                  <text
                    key={m}
                    x={dxOf(m)}
                    y={DH - 6}
                    textAnchor="middle"
                    className="fill-slate-500 font-mono text-[8.5px]"
                  >
                    M{m}
                  </text>
                ),
              )}
            </svg>
          )}
        </div>
      </div>

      {/* Annual CFADS vs Debt Service Bar Chart (Years 1–20) */}
      <div className="rounded-md border border-slate-200 bg-white p-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <span className="font-semibold text-slate-800">
            Annual Cash Flow Available for Debt Service (CFADS) vs Debt Service ($M)
          </span>
          <div className="flex items-center gap-3 text-[10px]">
            <span className="inline-flex items-center gap-1 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-xs bg-orange-600" /> Interest
            </span>
            <span className="inline-flex items-center gap-1 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" /> Principal
            </span>
            <span className="inline-flex items-center gap-1 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-600" /> Equity Cashflow
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${BW} ${BH}`} className="h-[142px] w-full">
          <line x1={BPL} x2={BW - BPR} y1={BPT + biH} y2={BPT + biH} stroke="#cbd5e1" />
          {[0, 0.5, 1].map((f) => {
            const y = BPT + biH * (1 - f);
            return (
              <g key={f}>
                <line x1={BPL} x2={BW - BPR} y1={y} y2={y} stroke="#f1f5f9" />
                <text
                  x={BPL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[9.5px]"
                >
                  ${(barMax * f).toFixed(0)}
                </text>
              </g>
            );
          })}
          {projection.annual.map((row, idx) => {
            const x = BPL + idx * barSlot + (barSlot - barW) / 2;
            const intH = (Math.max(0, row.debtInterestMUSD) / barMax) * biH;
            const prinH = (Math.max(0, row.debtPrincipalMUSD) / barMax) * biH;
            const eqH = (Math.max(0, row.netEquityCashMUSD) / barMax) * biH;
            const base = BPT + biH;
            return (
              <g key={row.year}>
                <title>
                  {`Year ${row.year}: CFADS $${row.cfadsMUSD.toFixed(2)}M | Debt $${row.debtServiceMUSD.toFixed(2)}M | Equity CF $${row.netEquityCashMUSD.toFixed(2)}M`}
                </title>
                <rect x={x} y={base - intH} width={barW} height={intH} fill="#ea580c" rx={1} />
                <rect
                  x={x}
                  y={base - intH - prinH}
                  width={barW}
                  height={prinH}
                  fill="#1d4ed8"
                  rx={1}
                />
                {row.netEquityCashMUSD >= 0 ? (
                  <rect
                    x={x}
                    y={base - intH - prinH - eqH}
                    width={barW}
                    height={eqH}
                    fill="#0d9488"
                    rx={1}
                  />
                ) : (
                  <rect
                    x={x}
                    y={base - Math.min(8, Math.abs(row.netEquityCashMUSD / barMax) * biH)}
                    width={barW}
                    height={Math.min(8, Math.abs(row.netEquityCashMUSD / barMax) * biH)}
                    fill="#dc2626"
                    opacity={0.75}
                  />
                )}
                <text
                  x={x + barW / 2}
                  y={BH - 6}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[9.5px]"
                >
                  Y{row.year}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Cashflow Schedule Table Toolbar + Table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setGranularity('monthly')}
                className={`rounded px-2.5 py-0.5 font-semibold cursor-pointer ${
                  granularity === 'monthly'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                Monthly (240)
              </button>
              <button
                type="button"
                onClick={() => setGranularity('annual')}
                className={`rounded px-2.5 py-0.5 font-semibold cursor-pointer ${
                  granularity === 'annual'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                Annual (20)
              </button>
            </div>

            {granularity === 'monthly' && (
              <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                {(
                  [
                    { id: 'y1-5', label: 'Y1–5' },
                    { id: 'y6-10', label: 'Y6–10' },
                    { id: 'y11-15', label: 'Y11–15' },
                    { id: 'y16-20', label: 'Y16–20' },
                    { id: 'all', label: 'All 240' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRangeFilter(opt.id)}
                    className={`rounded border px-2 py-0.5 font-medium cursor-pointer ${
                      rangeFilter === opt.id
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <select
                  value={typeof rangeFilter === 'number' ? rangeFilter : ''}
                  onChange={(e) => {
                    if (e.target.value) setRangeFilter(Number(e.target.value));
                  }}
                  aria-label="Filter cashflow table to a single year"
                  className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] text-slate-700"
                >
                  <option value="">Year…</option>
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((y) => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3 w-3" /> Export 240-Mo CSV
          </button>
        </div>

        <div className="max-h-64 overflow-auto rounded-md border border-slate-200">
          <table className="w-full text-left text-[11px]">
            <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-semibold text-slate-600 shadow-2xs">
              <tr>
                <th className="px-2.5 py-2">{granularity === 'monthly' ? 'Period' : 'Year'}</th>
                <th className="px-2.5 py-2 text-right">Revenue</th>
                <th className="px-2.5 py-2 text-right">OpEx + CO₂</th>
                <th className="px-2.5 py-2 text-right">CFADS</th>
                <th className="px-2.5 py-2 text-right">Debt Svc</th>
                <th className="px-2.5 py-2 text-right">DSCR</th>
                <th className="px-2.5 py-2 text-right">Equity CF</th>
                <th className="px-2.5 py-2 text-right">Cum. NPV</th>
                <th className="px-2.5 py-2 text-right">Debt Bal.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[10.5px] tabular-nums">
              {granularity === 'monthly'
                ? filteredMonths.map((r) => (
                    <tr
                      key={r.month}
                      className={`hover:bg-slate-50 ${
                        r.dscr !== null && r.dscr < 1.2 ? 'bg-amber-50/45' : ''
                      }`}
                    >
                      <td className="px-2.5 py-1 font-sans font-medium text-slate-800 whitespace-nowrap">
                        <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                          M{String(r.month).padStart(3, '0')}
                        </span>
                        {r.label}
                      </td>
                      <td className="px-2.5 py-1 text-right text-slate-800">
                        ${r.revenueMUSD.toFixed(2)}M
                      </td>
                      <td className="px-2.5 py-1 text-right text-slate-600">
                        ${(r.opexMUSD + r.carbonCostMUSD).toFixed(2)}M
                      </td>
                      <td className="px-2.5 py-1 text-right font-semibold text-slate-900">
                        ${r.cfadsMUSD.toFixed(2)}M
                      </td>
                      <td className="px-2.5 py-1 text-right text-orange-700">
                        ${r.debtServiceMUSD.toFixed(2)}M
                      </td>
                      <td className={`px-2.5 py-1 text-right font-semibold ${dscrTone(r.dscr)}`}>
                        {fmtDscr(r.dscr)}
                      </td>
                      <td
                        className={`px-2.5 py-1 text-right font-semibold ${
                          r.netEquityCashMUSD >= 0 ? 'text-teal-700' : 'text-red-700'
                        }`}
                      >
                        {r.netEquityCashMUSD >= 0 ? '+' : ''}${r.netEquityCashMUSD.toFixed(2)}M
                      </td>
                      <td
                        className={`px-2.5 py-1 text-right ${
                          r.cumulativeEquityNpvMUSD >= 0 ? 'text-blue-700' : 'text-slate-600'
                        }`}
                      >
                        {r.cumulativeEquityNpvMUSD >= 0 ? '+' : ''}$
                        {r.cumulativeEquityNpvMUSD.toFixed(1)}M
                      </td>
                      <td className="px-2.5 py-1 text-right text-slate-500">
                        ${r.remainingDebtMUSD.toFixed(1)}M
                      </td>
                    </tr>
                  ))
                : projection.annual.map((r) => (
                    <tr
                      key={r.year}
                      className={`hover:bg-slate-50 ${
                        r.minDscr !== null && r.minDscr < 1.2 ? 'bg-amber-50/45' : ''
                      }`}
                    >
                      <td className="px-2.5 py-1.5 font-sans font-semibold text-slate-900">
                        Year {r.year}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-slate-800">
                        ${r.revenueMUSD.toFixed(1)}M
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-slate-600">
                        ${(r.opexMUSD + r.carbonCostMUSD).toFixed(1)}M
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-semibold text-slate-900">
                        ${r.cfadsMUSD.toFixed(1)}M
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-orange-700">
                        ${r.debtServiceMUSD.toFixed(1)}M
                      </td>
                      <td className={`px-2.5 py-1.5 text-right font-semibold ${dscrTone(r.avgDscr)}`}>
                        {fmtDscr(r.avgDscr)}
                        {r.minDscr !== null && (
                          <span className="block text-[9px] font-normal text-slate-500">
                            min {fmtDscr(r.minDscr)}
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-2.5 py-1.5 text-right font-semibold ${
                          r.netEquityCashMUSD >= 0 ? 'text-teal-700' : 'text-red-700'
                        }`}
                      >
                        {r.netEquityCashMUSD >= 0 ? '+' : ''}${r.netEquityCashMUSD.toFixed(1)}M
                      </td>
                      <td
                        className={`px-2.5 py-1.5 text-right ${
                          r.cumulativeEquityNpvMUSD >= 0 ? 'text-blue-700' : 'text-slate-600'
                        }`}
                      >
                        {r.cumulativeEquityNpvMUSD >= 0 ? '+' : ''}$
                        {r.cumulativeEquityNpvMUSD.toFixed(1)}M
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-slate-500">
                        ${r.endingDebtMUSD.toFixed(1)}M
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
