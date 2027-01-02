import {
  Activity,
  CheckCircle2,
  DollarSign,
  Grid3x3,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  TrendingUp,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { WEATHER_PROFILES, WeatherProfile } from '../physics/builderDispatch';
import { SYSTEM_MODULES } from '../physics/catalogue';
import { BuilderEdgeRecord, BuilderNodeRecord, StoredCustomProfile } from '../physics/storage';
import {
  computeSensitivityGrid,
  DEFAULT_ECON_ASSUMPTIONS,
  EconomicAssumptions,
  NetworkEconomicsResult,
  SweepMetric,
} from '../physics/technoEconomics';
import { BuilderCashflowTab } from './BuilderCashflowTab';
import { BuilderMonteCarloTab } from './BuilderMonteCarloTab';
import { BuilderPpaTab } from './BuilderPpaTab';

export type EconomicsModalTab = 'economics' | 'cashflow' | 'ppa' | 'montecarlo' | 'sensitivity' | 'weather';

interface BuilderEconomicsModalProps {
  initialTab: EconomicsModalTab;
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  economics: NetworkEconomicsResult;
  assumptions: EconomicAssumptions;
  onAssumptionsChange: (next: EconomicAssumptions) => void;
  activeProfile: WeatherProfile;
  customProfiles: StoredCustomProfile[];
  onSaveCustomProfile: (profile: StoredCustomProfile, activate: boolean) => void;
  onDeleteCustomProfile: (id: string) => void;
  onSelectProfile: (id: string) => void;
  onApplyParams: (
    xNodeId: string,
    xParamId: string,
    xVal: number,
    yNodeId: string,
    yParamId: string,
    yVal: number,
  ) => void;
  onClose: () => void;
}

const METRIC_LABELS: Record<SweepMetric, string> = {
  lcoe: 'LCOE + Carbon ($/MWh)',
  carbon: 'Avg Carbon (g/kWh)',
  selfSuff: 'Self-Sufficiency (%)',
  efficiency: 'Avg Efficiency (%)',
  payback: 'Simple Payback (yr)',
};

function heatColor(ratio: number, higherIsBetter: boolean): { bg: string; text: string } {
  // score 1 = best (teal/cobalt), score 0 = worst (amber/coral)
  const clamped = Math.max(0, Math.min(1, ratio));
  const score = higherIsBetter ? clamped : 1 - clamped;
  if (score >= 0.8) return { bg: '#0f766e', text: '#ffffff' };
  if (score >= 0.6) return { bg: '#14b8a6', text: '#ffffff' };
  if (score >= 0.42) return { bg: '#e2e8f0', text: '#0f172a' };
  if (score >= 0.22) return { bg: '#fed7aa', text: '#7c2d12' };
  return { bg: '#ea580c', text: '#ffffff' };
}

export function BuilderEconomicsModal({
  initialTab,
  nodes,
  edges,
  economics,
  assumptions,
  onAssumptionsChange,
  activeProfile,
  customProfiles,
  onSaveCustomProfile,
  onDeleteCustomProfile,
  onSelectProfile,
  onApplyParams,
  onClose,
}: BuilderEconomicsModalProps) {
  const [tab, setTab] = useState<EconomicsModalTab>(initialTab);

  // --- Sensitivity Heatmap state ---
  const nodesWithParams = useMemo(
    () => nodes.filter((n) => SYSTEM_MODULES[n.systemId].parameters.length > 0),
    [nodes],
  );
  const [xNodeId, setXNodeId] = useState<string>(nodesWithParams[0]?.id ?? '');
  const [yNodeId, setYNodeId] = useState<string>(
    nodesWithParams[1]?.id ?? nodesWithParams[0]?.id ?? '',
  );
  const xNode = nodesWithParams.find((n) => n.id === xNodeId) ?? nodesWithParams[0];
  const yNode = nodesWithParams.find((n) => n.id === yNodeId) ?? nodesWithParams[0];
  const xParams = xNode ? SYSTEM_MODULES[xNode.systemId].parameters : [];
  const yParams = yNode ? SYSTEM_MODULES[yNode.systemId].parameters : [];

  const [xParamId, setXParamId] = useState<string>(xParams[0]?.id ?? '');
  const [yParamId, setYParamId] = useState<string>(
    (yNode?.id === xNode?.id ? yParams[1]?.id : yParams[0]?.id) ?? yParams[0]?.id ?? '',
  );
  const [sweepMetric, setSweepMetric] = useState<SweepMetric>('lcoe');
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number } | null>(null);

  useEffect(() => {
    if (xNode && !xParams.some((p) => p.id === xParamId)) {
      setXParamId(xParams[0]?.id ?? '');
    }
  }, [xNode, xParamId, xParams]);

  useEffect(() => {
    if (yNode && !yParams.some((p) => p.id === yParamId)) {
      const fallback = (yNode.id === xNode?.id ? yParams[1]?.id : yParams[0]?.id) ?? yParams[0]?.id ?? '';
      setYParamId(fallback);
    }
  }, [xNode?.id, yNode, yParamId, yParams]);

  const grid = useMemo(() => {
    if (tab !== 'sensitivity' || !xNode || !yNode || !xParamId || !yParamId) return null;
    return computeSensitivityGrid(
      nodes,
      edges,
      activeProfile,
      assumptions,
      xNode.id,
      xParamId,
      yNode.id,
      yParamId,
      sweepMetric,
      6,
    );
  }, [activeProfile, assumptions, edges, nodes, sweepMetric, tab, xNode, xParamId, yNode, yParamId]);

  const xParamDef = xParams.find((p) => p.id === xParamId);
  const yParamDef = yParams.find((p) => p.id === yParamId);

  // --- Custom 24h Weather Editor state ---
  const [draftName, setDraftName] = useState('Custom Site Day');
  const [draftSolar, setDraftSolar] = useState<number[]>(() => [...activeProfile.solar]);
  const [draftWind, setDraftWind] = useState<number[]>(() => [...activeProfile.wind]);
  const [draftDemand, setDraftDemand] = useState<number[]>(() => [...activeProfile.demand]);
  const [curveKey, setCurveKey] = useState<'solar' | 'wind' | 'demand'>('solar');
  const [editingId, setEditingId] = useState<string | null>(
    customProfiles.some((p) => p.id === activeProfile.id) ? activeProfile.id : null,
  );
  const [baseSourceId, setBaseSourceId] = useState<string>(activeProfile.id);
  const draggingBarRef = useRef(false);

  const curveMax = curveKey === 'solar' ? 1.0 : curveKey === 'wind' ? 1.25 : 1.35;
  const curveMin = curveKey === 'demand' ? 0.45 : 0;
  const curveColor =
    curveKey === 'solar' ? '#d97706' : curveKey === 'wind' ? '#0284c7' : '#0f172a';
  const activeArray =
    curveKey === 'solar' ? draftSolar : curveKey === 'wind' ? draftWind : draftDemand;

  const setHourValue = (hour: number, rawRatio: number) => {
    const val = Math.max(curveMin, Math.min(curveMax, curveMin + rawRatio * (curveMax - curveMin)));
    const rounded = Number(val.toFixed(2));
    if (curveKey === 'solar') {
      setDraftSolar((prev) => prev.map((v, i) => (i === hour ? rounded : v)));
    } else if (curveKey === 'wind') {
      setDraftWind((prev) => prev.map((v, i) => (i === hour ? rounded : v)));
    } else {
      setDraftDemand((prev) => prev.map((v, i) => (i === hour ? rounded : v)));
    }
  };

  const loadBaseIntoDraft = (prof: WeatherProfile, isCustom: boolean) => {
    setBaseSourceId(prof.id);
    setDraftSolar([...prof.solar]);
    setDraftWind([...prof.wind]);
    setDraftDemand([...prof.demand]);
    if (isCustom) {
      setEditingId(prof.id);
      setDraftName(prof.label);
    } else {
      setEditingId(null);
      setDraftName(`${prof.shortLabel} Custom`);
    }
  };

  const applyCurvePreset = (kind: 'flat' | 'cloud-dip' | 'evening-peak') => {
    if (kind === 'flat') {
      const val = curveKey === 'solar' ? 0.65 : curveKey === 'wind' ? 0.85 : 1.0;
      const arr = Array.from({ length: 24 }, () => val);
      if (curveKey === 'solar') setDraftSolar(arr);
      else if (curveKey === 'wind') setDraftWind(arr);
      else setDraftDemand(arr);
    } else if (kind === 'cloud-dip') {
      setDraftSolar([
        0, 0, 0, 0, 0, 0.08, 0.25, 0.5, 0.78, 0.92, 0.96, 0.35,
        0.28, 0.42, 0.86, 0.68, 0.42, 0.18, 0.04, 0, 0, 0, 0, 0,
      ]);
      setCurveKey('solar');
    } else {
      setDraftDemand([
        0.58, 0.54, 0.52, 0.52, 0.55, 0.62, 0.74, 0.84, 0.88, 0.9, 0.92, 0.94,
        0.96, 1.0, 1.06, 1.18, 1.28, 1.35, 1.32, 1.2, 1.04, 0.88, 0.74, 0.64,
      ]);
      setCurveKey('demand');
    }
  };

  const handleSaveDraft = () => {
    const clean = draftName.trim() || `Custom Day ${customProfiles.length + 1}`;
    const shortLabel = clean.length > 14 ? `${clean.slice(0, 13)}…` : clean;
    const id = editingId ?? `custom-${Date.now()}`;
    onSaveCustomProfile(
      {
        id,
        label: clean,
        shortLabel,
        description: 'User-edited 24-hour solar, wind, and demand curve (saved locally).',
        solar: draftSolar,
        wind: draftWind,
        demand: draftDemand,
      },
      true,
    );
    setEditingId(id);
  };

  // --- Annual Cost Stack calculations ---
  const costSegments = [
    { label: 'CapEx (ann.)', val: economics.annualCapexEqMUSD, color: '#1d4ed8' },
    { label: 'Fixed O&M', val: economics.annualFixedOpexMUSD, color: '#0d9488' },
    {
      label: 'Var & Fuel',
      val: economics.annualVarOpexMUSD + economics.annualFuelMUSD,
      color: '#64748b',
    },
    { label: 'Grid Import', val: economics.annualGridImportCostMUSD, color: '#d97706' },
    { label: 'Carbon Cost', val: economics.annualCarbonCostMUSD, color: '#ea580c' },
  ];
  const stackTotal = Math.max(
    0.001,
    costSegments.reduce((s, c) => s + Math.max(0, c.val), 0),
  );

  // --- Carbon Price vs LCOE SVG chart ---
  const CW = 640;
  const CH = 190;
  const CPL = 48;
  const CPR = 20;
  const CPT = 16;
  const CPB = 28;
  const ciW = CW - CPL - CPR;
  const ciH = CH - CPT - CPB;

  const maxLcoe = Math.max(
    120,
    ...economics.carbonSweep.map((p) => Math.max(p.buildLcoe, p.fossilLcoe)),
  );
  const cxOf = (price: number) => CPL + (price / 250) * ciW;
  const cyOf = (lcoe: number) => CPT + ciH - (Math.min(maxLcoe, Math.max(0, lcoe)) / maxLcoe) * ciH;

  const buildCurve = economics.carbonSweep
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${cxOf(p.price).toFixed(1)} ${cyOf(p.buildLcoe).toFixed(1)}`)
    .join(' ');
  const fossilCurve = economics.carbonSweep
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${cxOf(p.price).toFixed(1)} ${cyOf(p.fossilLcoe).toFixed(1)}`)
    .join(' ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Techno-Economics, Sensitivity Heatmap, and Custom Weather Editor"
      onPointerUp={() => {
        draggingBarRef.current = false;
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        {/* Header & Tabs */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Techno-Economics & Parameter Analysis
              </h2>
              <p className="text-[11px] text-slate-500">
                Assumptions and custom 24-hour curves save automatically to browser localStorage.
              </p>
            </div>
            <div className="flex items-center gap-1" role="tablist">
              {(
                [
                  { id: 'economics', label: 'Economics & Carbon', icon: DollarSign },
                  { id: 'cashflow', label: '20-Yr Cashflow & DSCR', icon: TrendingUp },
                  { id: 'ppa', label: 'PPA & Tariffs', icon: Zap },
                  { id: 'montecarlo', label: 'Monte Carlo Risk', icon: Activity },
                  { id: 'sensitivity', label: '2D Sensitivity', icon: Grid3x3 },
                  { id: 'weather', label: 'Custom 24h Day', icon: Sun },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(id)}
                    className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                    {active && (
                      <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-700" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mb-2 rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close techno-economics modal"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="lab-scroll flex-1 overflow-y-auto p-5 space-y-5">
          {/* TAB 1: ECONOMICS & CARBON PRICE */}
          {tab === 'economics' && (
            <>
              {/* Financial Assumptions Sliders */}
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Financial & Carbon Assumptions
                  </span>
                  <button
                    type="button"
                    onClick={() => onAssumptionsChange({ ...DEFAULT_ECON_ASSUMPTIONS })}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset Defaults
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700">Carbon Price</span>
                      <span className="font-mono font-semibold text-orange-700">
                        ${assumptions.carbonPriceUSDPerTon}/tCO₂
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={250}
                      step={5}
                      value={assumptions.carbonPriceUSDPerTon}
                      onChange={(e) =>
                        onAssumptionsChange({
                          ...assumptions,
                          carbonPriceUSDPerTon: Number(e.target.value),
                        })
                      }
                      className="w-full accent-orange-600 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700">Discount Rate</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {assumptions.discountRatePct.toFixed(1)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={0.5}
                      value={assumptions.discountRatePct}
                      onChange={(e) =>
                        onAssumptionsChange({
                          ...assumptions,
                          discountRatePct: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-700 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700">Electricity Tariff</span>
                      <span className="font-mono font-semibold text-slate-900">
                        ${assumptions.electricityTariffUSDPerMWh}/MWh
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={350}
                      step={5}
                      value={assumptions.electricityTariffUSDPerMWh}
                      onChange={(e) =>
                        onAssumptionsChange({
                          ...assumptions,
                          electricityTariffUSDPerMWh: Number(e.target.value),
                        })
                      }
                      className="w-full accent-teal-700 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700">Project Life</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {assumptions.projectLifeYr} yr
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={35}
                      step={1}
                      value={assumptions.projectLifeYr}
                      onChange={(e) =>
                        onAssumptionsChange({
                          ...assumptions,
                          projectLifeYr: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-700 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[10.5px] font-medium text-slate-500">Total CapEx</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900">
                    ${economics.totalCapexMUSD.toFixed(1)}M
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    ${economics.annualCapexEqMUSD.toFixed(2)}M/yr annualized
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[10.5px] font-medium text-slate-500">LCOE (Base / +Carbon)</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-blue-700">
                    ${economics.lcoeWithCarbonUSDPerMWh.toFixed(0)}
                    <span className="ml-1 text-xs font-medium text-slate-500">/MWh</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Base ${economics.lcoeBaseUSDPerMWh.toFixed(0)} · Grid ${economics.fossilBaselineLcoeUSDPerMWh.toFixed(0)}
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[10.5px] font-medium text-slate-500">Simple Payback</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-teal-700">
                    {economics.simplePaybackYr >= 50
                      ? '50+ yr'
                      : `${economics.simplePaybackYr.toFixed(1)} yr`}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Net cash ${economics.annualNetCashMUSD.toFixed(2)}M/yr
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[10.5px] font-medium text-slate-500">Project NPV</div>
                  <div
                    className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${
                      economics.npvMUSD >= 0 ? 'text-teal-700' : 'text-orange-700'
                    }`}
                  >
                    {economics.npvMUSD >= 0 ? '+' : ''}${economics.npvMUSD.toFixed(1)}M
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Abates {(economics.abatedCo2TonsYr / 1000).toFixed(1)} ktCO₂/yr
                  </div>
                </div>
              </div>

              {/* Stacked Annual Cost Breakdown Bar */}
              <div className="rounded-md border border-slate-200 bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Annualized Cost Breakdown</span>
                  <span className="font-mono font-semibold text-slate-900">
                    ${economics.annualTotalCostMUSD.toFixed(2)}M / yr
                  </span>
                </div>
                <div className="flex h-5 w-full overflow-hidden rounded border border-slate-200 bg-slate-100">
                  {costSegments.map((seg) => {
                    const pct = (Math.max(0, seg.val) / stackTotal) * 100;
                    if (pct < 0.5) return null;
                    return (
                      <div
                        key={seg.label}
                        title={`${seg.label}: $${seg.val.toFixed(2)}M/yr (${pct.toFixed(1)}%)`}
                        style={{ width: `${pct}%`, backgroundColor: seg.color }}
                      />
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px]">
                  {costSegments.map((seg) => (
                    <span key={seg.label} className="inline-flex items-center gap-1.5 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: seg.color }} />
                      {seg.label}:{' '}
                      <strong className="font-mono text-slate-900">${seg.val.toFixed(2)}M</strong>
                    </span>
                  ))}
                </div>
              </div>

              {/* Carbon Price vs LCOE Trade-Off Chart */}
              <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">
                    Carbon Price vs LCOE Trade-Off ($0–$250/tCO₂)
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                      <span className="h-2 w-2 rounded-full bg-blue-700" /> This Build
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-orange-700">
                      <span className="h-0.5 w-3 bg-orange-600" /> Fossil Grid Baseline
                    </span>
                  </div>
                </div>
                <svg viewBox={`0 0 ${CW} ${CH}`} className="h-[184px] w-full">
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = CPT + ciH * (1 - frac);
                    return (
                      <g key={frac}>
                        <line x1={CPL} x2={CW - CPR} y1={y} y2={y} stroke="#e2e8f0" />
                        <text
                          x={CPL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-500 font-mono text-[9px]"
                        >
                          ${Math.round(maxLcoe * frac)}
                        </text>
                      </g>
                    );
                  })}
                  <path d={fossilCurve} fill="none" stroke="#ea580c" strokeWidth={2} strokeDasharray="5 3" />
                  <path d={buildCurve} fill="none" stroke="#1d4ed8" strokeWidth={2.4} />
                  {/* Current Carbon Price vertical line */}
                  <line
                    x1={cxOf(assumptions.carbonPriceUSDPerTon)}
                    x2={cxOf(assumptions.carbonPriceUSDPerTon)}
                    y1={CPT}
                    y2={CPT + ciH}
                    stroke="#0d9488"
                    strokeWidth={1.6}
                  />
                  <circle
                    cx={cxOf(assumptions.carbonPriceUSDPerTon)}
                    cy={cyOf(economics.lcoeWithCarbonUSDPerMWh)}
                    r={4}
                    fill="#1d4ed8"
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={cxOf(assumptions.carbonPriceUSDPerTon)}
                    cy={cyOf(economics.fossilBaselineLcoeUSDPerMWh)}
                    r={3.5}
                    fill="#ea580c"
                    stroke="#ffffff"
                    strokeWidth={1.2}
                  />
                  {[0, 50, 100, 150, 200, 250].map((p) => (
                    <text
                      key={p}
                      x={cxOf(p)}
                      y={CH - 8}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[9px]"
                    >
                      ${p}
                    </text>
                  ))}
                </svg>
              </div>

              {/* Per-Block Economics Breakdown Table */}
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10.5px] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Block</th>
                      <th className="px-3 py-2 text-right">Rated MW</th>
                      <th className="px-3 py-2 text-right">CapEx ($M)</th>
                      <th className="px-3 py-2 text-right">Share</th>
                      <th className="px-3 py-2 text-right">O&M + Fuel ($k/yr)</th>
                      <th className="px-3 py-2 text-right">LCOE Base</th>
                      <th className="px-3 py-2 text-right">LCOE +CO₂</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px] tabular-nums">
                    {economics.perBlock.map((b) => (
                      <tr key={b.nodeId} className="hover:bg-slate-50/70">
                        <td className="px-3 py-1.5 font-sans font-medium text-slate-900">
                          {b.label}
                          <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                            {b.systemId}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-700">
                          {b.ratedMW.toFixed(2)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                          ${b.capexMUSD.toFixed(2)}M
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-600">
                          {b.shareOfCapexPct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-700">
                          ${((b.annualFixedOpexMUSD + b.annualVarFuelMUSD) * 1000).toFixed(0)}k
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-700">
                          ${b.lcoeBaseUSDPerMWh.toFixed(0)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-blue-700">
                          ${b.lcoeWithCarbonUSDPerMWh.toFixed(0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* TAB 1B: 20-YEAR MONTHLY CASHFLOW, DSCR & NPV */}
          {tab === 'cashflow' && (
            <BuilderCashflowTab
              projection={economics.cashflow20Yr}
              assumptions={assumptions}
              onAssumptionsChange={onAssumptionsChange}
            />
          )}

          {/* TAB 1C: MONTE CARLO RISK PERCENTILES */}
          {tab === 'montecarlo' && (
            <BuilderMonteCarloTab economics={economics} assumptions={assumptions} />
          )}

          {/* TAB 2: 2D SENSITIVITY HEATMAP */}
          {tab === 'sensitivity' && (
            <div className="space-y-4">
              {nodesWithParams.length === 0 ? (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                  Add at least one system block to sweep parameters in 2D.
                </div>
              ) : (
                <>
                  <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3.5 md:grid-cols-5">
                    <label className="space-y-1 text-[11px]">
                      <span className="font-semibold text-slate-700">X Block</span>
                      <select
                        value={xNode?.id ?? ''}
                        onChange={(e) => setXNodeId(e.target.value)}
                        className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        {nodesWithParams.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[11px]">
                      <span className="font-semibold text-slate-700">X Parameter</span>
                      <select
                        value={xParamId}
                        onChange={(e) => setXParamId(e.target.value)}
                        className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        {xParams.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[11px]">
                      <span className="font-semibold text-slate-700">Y Block</span>
                      <select
                        value={yNode?.id ?? ''}
                        onChange={(e) => setYNodeId(e.target.value)}
                        className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        {nodesWithParams.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[11px]">
                      <span className="font-semibold text-slate-700">Y Parameter</span>
                      <select
                        value={yParamId}
                        onChange={(e) => setYParamId(e.target.value)}
                        className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        {yParams.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[11px]">
                      <span className="font-semibold text-blue-700">Metric</span>
                      <select
                        value={sweepMetric}
                        onChange={(e) => setSweepMetric(e.target.value as SweepMetric)}
                        className="w-full rounded border border-blue-200 bg-blue-50/40 px-2 py-1 text-xs font-medium text-slate-900"
                      >
                        {(Object.keys(METRIC_LABELS) as SweepMetric[]).map((m) => (
                          <option key={m} value={m}>
                            {METRIC_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {grid && xNode && yNode && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs">
                        <div>
                          <span className="font-semibold text-teal-900">Optimal Cell: </span>
                          <span className="font-mono font-bold text-teal-950">
                            {grid.bestCell.metricVal.toFixed(sweepMetric === 'carbon' ? 0 : 1)}{' '}
                            {grid.unit}
                          </span>
                          <span className="ml-2 text-teal-800">
                            ({xParamDef?.label}: <strong className="font-mono">{grid.bestCell.xVal}</strong>,{' '}
                            {yParamDef?.label}: <strong className="font-mono">{grid.bestCell.yVal}</strong>)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onApplyParams(
                              xNode.id,
                              xParamId,
                              grid.bestCell.xVal,
                              yNode.id,
                              yParamId,
                              grid.bestCell.yVal,
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded bg-teal-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Apply Optimal Point
                        </button>
                      </div>

                      <div className="overflow-x-auto rounded-md border border-slate-200 p-3 bg-white">
                        <div className="mb-2 flex items-center justify-between text-[11px] text-slate-600">
                          <span>
                            Rows: <strong className="text-slate-900">{yNode.label} · {yParamDef?.label}</strong> ({yParamDef?.unit})
                            {' '}vs Cols:{' '}
                            <strong className="text-slate-900">{xNode.label} · {xParamDef?.label}</strong> ({xParamDef?.unit})
                          </span>
                          <span className="font-mono text-[10px]">
                            Click any cell to apply parameters
                          </span>
                        </div>
                        <table className="w-full border-separate border-spacing-1 text-center font-mono text-[11px] tabular-nums">
                          <thead>
                            <tr>
                              <th className="w-20 text-[10px] text-slate-400">Y \ X</th>
                              {grid.xValues.map((xv, c) => (
                                <th key={c} className="py-1 text-[10.5px] font-semibold text-slate-700">
                                  {xv}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {grid.matrix.map((row, r) => {
                              const span = Math.max(0.001, grid.maxVal - grid.minVal);
                              return (
                                <tr key={r}>
                                  <td className="pr-2 text-right text-[10.5px] font-semibold text-slate-700">
                                    {grid.yValues[r]}
                                  </td>
                                  {row.map((val, c) => {
                                    const colors = heatColor(
                                      (val - grid.minVal) / span,
                                      grid.higherIsBetter,
                                    );
                                    const isBest =
                                      grid.bestCell.row === r && grid.bestCell.col === c;
                                    const isHover = hoveredCell?.r === r && hoveredCell?.c === c;
                                    return (
                                      <td key={c}>
                                        <button
                                          type="button"
                                          onMouseEnter={() => setHoveredCell({ r, c })}
                                          onMouseLeave={() => setHoveredCell(null)}
                                          onClick={() =>
                                            onApplyParams(
                                              xNode.id,
                                              xParamId,
                                              grid.xValues[c],
                                              yNode.id,
                                              yParamId,
                                              grid.yValues[r],
                                            )
                                          }
                                          style={{
                                            backgroundColor: colors.bg,
                                            color: colors.text,
                                          }}
                                          className={`w-full rounded py-2.5 font-semibold transition-transform cursor-pointer ${
                                            isBest
                                              ? 'ring-2 ring-slate-900 ring-offset-1'
                                              : isHover
                                                ? 'ring-1 ring-blue-700'
                                                : ''
                                          }`}
                                          title={`Set ${xParamDef?.label}=${grid.xValues[c]}, ${yParamDef?.label}=${grid.yValues[r]} → ${val.toFixed(1)} ${grid.unit}`}
                                        >
                                          {val.toFixed(sweepMetric === 'carbon' ? 0 : 1)}
                                          {isBest ? ' ★' : ''}
                                        </button>
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-slate-500">
                          <span>
                            Range:{' '}
                            <strong className="font-mono text-slate-800">
                              {grid.minVal.toFixed(1)} – {grid.maxVal.toFixed(1)} {grid.unit}
                            </strong>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span>Worse</span>
                            {['#ea580c', '#fed7aa', '#e2e8f0', '#14b8a6', '#0f766e'].map((col) => (
                              <span
                                key={col}
                                className="h-3 w-5 rounded-xs border border-slate-300"
                                style={{ backgroundColor: col }}
                              />
                            ))}
                            <span>Better</span>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 3: CUSTOM 24-HOUR WEATHER & DEMAND CURVE EDITOR */}
          {tab === 'weather' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="min-w-[200px] flex-1 space-y-1 text-[11px]">
                  <span className="font-semibold text-slate-700">Profile Name</span>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="e.g. Desert Microgrid"
                    className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-slate-700">Load Base Template</span>
                  <select
                    value={baseSourceId}
                    onChange={(e) => {
                      const bi = WEATHER_PROFILES.find((p) => p.id === e.target.value);
                      if (bi) loadBaseIntoDraft(bi, false);
                      else {
                        const cu = customProfiles.find((p) => p.id === e.target.value);
                        if (cu) loadBaseIntoDraft(cu, true);
                      }
                    }}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <optgroup label="Built-in Profiles">
                      {WEATHER_PROFILES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </optgroup>
                    {customProfiles.length > 0 && (
                      <optgroup label="Saved Custom">
                        {customProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" /> Save & Apply
                </button>
              </div>

              {/* Active Curve Selector + Quick Presets */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'solar', label: 'Solar (0–100%)', icon: Sun },
                      { id: 'wind', label: 'Wind (0–125%)', icon: Wind },
                      { id: 'demand', label: 'Demand (45–135%)', icon: Zap },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCurveKey(id)}
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        curveKey === id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500">Quick shape:</span>
                  <button
                    type="button"
                    onClick={() => applyCurvePreset('flat')}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Flat 24/7
                  </button>
                  <button
                    type="button"
                    onClick={() => applyCurvePreset('cloud-dip')}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Midday Cloud Dip
                  </button>
                  <button
                    type="button"
                    onClick={() => applyCurvePreset('evening-peak')}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Evening Peak
                  </button>
                </div>
              </div>

              {/* Interactive 24-Hour Bar Editor */}
              <div className="rounded-md border border-slate-200 bg-white p-4">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Click or drag across bars to sculpt hourly {curveKey} factor (00:00–23:00).</span>
                  <span className="font-mono text-slate-700">
                    Range: {Math.round(curveMin * 100)}% – {Math.round(curveMax * 100)}%
                  </span>
                </div>
                <div className="grid h-52 grid-cols-24 gap-1 select-none items-end pt-4">
                  {activeArray.map((val, h) => {
                    const pct = ((val - curveMin) / (curveMax - curveMin)) * 100;
                    const handlePos = (e: React.PointerEvent<HTMLDivElement>) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relY = 1 - (e.clientY - rect.top) / rect.height;
                      setHourValue(h, Math.max(0, Math.min(1, relY)));
                    };
                    return (
                      <div
                        key={h}
                        onPointerDown={(e) => {
                          draggingBarRef.current = true;
                          handlePos(e);
                        }}
                        onPointerEnter={(e) => {
                          if (draggingBarRef.current) handlePos(e);
                        }}
                        className="group flex h-full flex-col items-center justify-end cursor-ns-resize"
                        title={`${String(h).padStart(2, '0')}:00 — ${Math.round(val * 100)}%`}
                      >
                        <div className="relative flex h-full w-full items-end rounded-t bg-slate-100 group-hover:bg-slate-200/70">
                          <div
                            className="w-full rounded-t transition-all duration-75"
                            style={{
                              height: `${Math.max(4, pct)}%`,
                              backgroundColor: curveColor,
                            }}
                          />
                        </div>
                        <span className="mt-1 font-mono text-[8.5px] text-slate-500">
                          {String(h).padStart(2, '0')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Saved Custom Profiles List */}
              <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="mb-2 text-xs font-semibold text-slate-800">
                  Saved Custom Profiles ({customProfiles.length})
                </div>
                {customProfiles.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No custom 24-hour profiles saved yet. Shape a curve above and click Save & Apply.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {customProfiles.map((cp) => {
                      const isActive = activeProfile.id === cp.id;
                      return (
                        <div
                          key={cp.id}
                          className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 text-xs ${
                            isActive
                              ? 'border-blue-600 bg-blue-50/60'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              loadBaseIntoDraft(cp, true);
                              onSelectProfile(cp.id);
                            }}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="truncate font-semibold text-slate-900">{cp.label}</div>
                            <div className="font-mono text-[10px] text-slate-500">
                              Peak S:{Math.round(Math.max(...cp.solar) * 100)}% W:
                              {Math.round(Math.max(...cp.wind) * 100)}% D:
                              {Math.round(Math.max(...cp.demand) * 100)}%
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomProfile(cp.id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            title="Delete custom profile"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PPA & TARIFF CONTRACT SENSITIVITY SUITE */}
          {tab === 'ppa' && (
            <BuilderPpaTab
              economics={economics}
              assumptions={assumptions}
              onApplyTariff={(tariffUSDPerMWh, escalationPctYr) =>
                onAssumptionsChange({
                  ...assumptions,
                  electricityTariffUSDPerMWh: tariffUSDPerMWh,
                  tariffEscalationPctYr: escalationPctYr,
                })
              }
            />
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-500">
          <span>
            Active profile: <strong className="text-slate-800">{activeProfile.label}</strong> ·{' '}
            Benchmarks: NREL ATB / Lazard / IEA order-of-magnitude ranges.
          </span>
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
