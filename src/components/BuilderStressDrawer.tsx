import { AlertTriangle, CheckCircle2, RotateCcw, ShieldAlert, Wrench, X, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  computeStressMitigations,
  evaluateStressCascade,
  STRESS_SCENARIOS,
  StressCascadeResult,
  StressMitigation,
  StressScenarioId,
} from '../physics/stressScenarios';
import type { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';

interface BuilderStressDrawerProps {
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  hasActiveStress: boolean;
  onHighlightCascade: (result: StressCascadeResult | null) => void;
  onApplyScenario: (result: StressCascadeResult) => void;
  onApplyFix: (fix: StressMitigation) => void;
  onRestoreBaseline: () => void;
  onClose: () => void;
}

export function BuilderStressDrawer({
  nodes,
  edges,
  hasActiveStress,
  onHighlightCascade,
  onApplyScenario,
  onApplyFix,
  onRestoreBaseline,
  onClose,
}: BuilderStressDrawerProps) {
  const [selectedId, setSelectedId] = useState<StressScenarioId>('dunkelflaute');

  const result = useMemo(
    () => evaluateStressCascade(nodes, edges, selectedId),
    [edges, nodes, selectedId],
  );
  const mitigations = useMemo(
    () => computeStressMitigations(nodes, edges, result),
    [edges, nodes, result],
  );

  const selectScenario = (id: StressScenarioId) => {
    setSelectedId(id);
    onHighlightCascade(evaluateStressCascade(nodes, edges, id));
  };

  return (
    <div className="fixed right-4 bottom-20 z-40 w-[348px] max-w-[92vw] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <ShieldAlert className="h-4 w-4 text-red-600" />
          <span className="text-xs font-semibold text-slate-900">Stress-Test &amp; Fault Cascade</span>
        </div>
        <button
          type="button"
          onClick={() => {
            onHighlightCascade(null);
            onClose();
          }}
          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          aria-label="Close stress test drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="lab-scroll max-h-[60vh] overflow-y-auto p-3 space-y-3 text-xs">
        <div className="grid grid-cols-1 gap-1.5">
          {STRESS_SCENARIOS.map((sc) => {
            const active = sc.id === selectedId;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => selectScenario(sc.id)}
                className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-red-500 bg-red-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{sc.label}</div>
                  <div className="mt-0.5 text-[10.5px] leading-snug text-slate-500">{sc.summary}</div>
                </div>
                <span
                  className="shrink-0 font-mono text-[9px] font-semibold uppercase"
                  style={{ color: sc.accent }}
                >
                  {sc.shortTag}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Cascade Impact Summary */}
        <div
          className={`rounded-lg border p-3 space-y-2 ${
            result.status === 'critical'
              ? 'border-red-200 bg-red-50/60'
              : result.status === 'degraded'
                ? 'border-amber-200 bg-amber-50/60'
                : 'border-teal-200 bg-teal-50/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              {result.status === 'resilient' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" />
              ) : (
                <AlertTriangle
                  className={`h-3.5 w-3.5 ${
                    result.status === 'critical' ? 'text-red-700' : 'text-amber-700'
                  }`}
                />
              )}
              Cascade Result
            </span>
            <span
              className={`font-mono text-[10px] font-bold uppercase ${
                result.status === 'critical'
                  ? 'text-red-700'
                  : result.status === 'degraded'
                    ? 'text-amber-700'
                    : 'text-teal-700'
              }`}
            >
              {result.status}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
            <div className="rounded bg-white/90 px-1.5 py-1.5 border border-slate-200/70">
              <div className="font-sans text-[9.5px] text-slate-500">Unserved</div>
              <div className="text-xs font-semibold text-slate-900">
                {result.unservedMW.toFixed(1)} MW
              </div>
            </div>
            <div className="rounded bg-white/90 px-1.5 py-1.5 border border-slate-200/70">
              <div className="font-sans text-[9.5px] text-slate-500">Reserve</div>
              <div
                className={`text-xs font-semibold ${
                  result.reserveMarginPct < 0 ? 'text-red-700' : 'text-teal-700'
                }`}
              >
                {result.reserveMarginPct >= 0 ? '+' : ''}
                {result.reserveMarginPct.toFixed(0)}%
              </div>
            </div>
            <div className="rounded bg-white/90 px-1.5 py-1.5 border border-slate-200/70">
              <div className="font-sans text-[9.5px] text-slate-500">Cost Hit</div>
              <div className="text-xs font-semibold text-amber-800">
                +{result.costImpactPct.toFixed(0)}%
              </div>
            </div>
          </div>

          <ul className="space-y-1 text-[10.5px] text-slate-700 list-disc pl-4">
            {result.findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>

        {/* One-Click Auto-Fix Suggestions */}
        {mitigations.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-emerald-800">
              <Wrench className="h-3 w-3" />
              One-Click Auto-Fix Suggestions
            </div>
            {mitigations.map((fix) => (
              <div
                key={fix.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/55 p-2.5"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{fix.title}</div>
                  <div className="mt-0.5 text-[10px] leading-snug text-slate-600">{fix.description}</div>
                  <span className="mt-1 inline-block font-mono text-[9.5px] font-semibold text-emerald-700">
                    {fix.impactLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onApplyFix(fix)}
                  className="shrink-0 rounded-md bg-emerald-700 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                >
                  Apply Fix
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onApplyScenario(result)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            Apply to Canvas
          </button>
          {hasActiveStress && (
            <button
              type="button"
              onClick={onRestoreBaseline}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="Restore pre-stress network"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
