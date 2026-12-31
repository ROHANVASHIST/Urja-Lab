import { ArrowDown, ArrowRight, Flame, Layers, Maximize2, Sparkles } from 'lucide-react';
import { SYSTEM_FLOW_STAGES, SYSTEM_FLOW_SUMMARIES } from '../physics/flowStages';
import { SystemModule } from '../physics/types';

export interface ProcessFlowPanelProps {
  module: SystemModule;
  selectedPartId: string | null;
  onSelectPart: (partId: string) => void;
  onOpenCutout?: (partId: string) => void;
}

/**
 * Full stage-by-stage fuel, flow transition, and phase-change inspector.
 * Explicitly details what fuel/medium enters each step, what flows into the next,
 * and exactly what changed after each phase.
 */
export function ProcessFlowPanel({
  module,
  selectedPartId,
  onSelectPart,
  onOpenCutout,
}: ProcessFlowPanelProps) {
  const summary = SYSTEM_FLOW_SUMMARIES[module.id];
  const stages = SYSTEM_FLOW_STAGES[module.id] ?? [];

  return (
    <div className="space-y-4" aria-label={`Fuel and phase flow breakdown for ${module.name}`}>
      {/* System-Level Fuel & Conversion Summary */}
      {summary && (
        <section className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            <Flame className="h-3.5 w-3.5 text-blue-700" />
            System Fuel & Conversion Overview
          </div>

          <dl className="mt-2.5 space-y-2">
            <div>
              <dt className="text-[10.5px] font-medium text-slate-500">Primary Fuel / Input</dt>
              <dd className="font-medium text-slate-900">{summary.primaryFuel}</dd>
            </div>
            <div>
              <dt className="text-[10.5px] font-medium text-slate-500">Energy Chain</dt>
              <dd className="text-[11px] leading-snug text-slate-800">{summary.energyChain}</dd>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-2">
              <div>
                <dt className="text-[10.5px] font-medium text-slate-500">Useful Output</dt>
                <dd className="text-[11px] font-semibold text-teal-800">{summary.usefulOutput}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-medium text-slate-500">Byproducts / Losses</dt>
                <dd className="text-[11px] text-slate-700">{summary.byproducts}</dd>
              </div>
            </div>
            {summary.keyReaction && (
              <div className="border-t border-slate-200 pt-2">
                <dt className="text-[10.5px] font-medium text-slate-500">Overall Reaction / Law</dt>
                <dd className="mt-0.5 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-900">
                  {summary.keyReaction}
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {/* Stage-by-Stage Fuel & Phase-Change Chain */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            Step-by-Step Fuel & Phase Flow ({stages.length} Phases)
          </h4>
          <span className="text-[10.5px] text-slate-500">Click step for cutout</span>
        </div>

        <div className="flex flex-col">
          {stages.map((st, idx) => {
            const isActive = selectedPartId === st.partId;
            const kindLabel =
              st.kind === 'in' ? 'Inlet' : st.kind === 'out' ? 'Outlet' : 'Process';
            const partObj = module.parts.find((p) => p.id === st.partId);

            return (
              <div key={`${st.stage}-${idx}`} className="flex flex-col">
                <div
                  className={`rounded-md border p-3 transition-colors ${
                    isActive
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  {/* Step Header */}
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPart(st.partId)}
                      className="flex min-w-0 items-start gap-2 text-left cursor-pointer"
                    >
                      <span
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold text-white"
                        style={{ backgroundColor: st.color }}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">{st.stage}</span>
                          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                            {kindLabel}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {partObj ? partObj.name : st.partId} ·{' '}
                          <span className="font-mono text-slate-600">{st.state}</span>
                        </div>
                      </div>
                    </button>

                    {onOpenCutout && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectPart(st.partId);
                          onOpenCutout(st.partId);
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                        title={`Open zoomed cutaway for ${st.stage}`}
                      >
                        <Maximize2 className="h-2.5 w-2.5" />
                        Cutout
                      </button>
                    )}
                  </div>

                  {/* Entering -> Process -> Leaving */}
                  <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 text-[11px] leading-snug">
                    <div className="grid grid-cols-[72px_1fr] gap-2">
                      <span className="font-semibold text-slate-500">Fuel / In:</span>
                      <span className="text-slate-800">{st.fuelIn}</span>
                    </div>
                    <div className="grid grid-cols-[72px_1fr] gap-2">
                      <span className="font-semibold text-slate-500">Process:</span>
                      <span className="text-slate-700">{st.process}</span>
                    </div>
                    <div className="grid grid-cols-[72px_1fr] gap-2">
                      <span className="font-semibold text-slate-500">Fuel / Out:</span>
                      <span className="font-medium text-slate-900">{st.fuelOut}</span>
                    </div>
                  </div>

                  {/* What Changed After This Phase */}
                  <div className="mt-2.5 rounded border border-teal-200/80 bg-teal-50/70 px-2.5 py-2 text-[11px] leading-snug text-teal-950">
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-teal-800">
                      <Sparkles className="h-3 w-3 shrink-0 text-teal-700" />
                      What Changed After This Phase
                    </div>
                    <p className="mt-0.5 text-slate-800">{st.whatChanged}</p>
                  </div>
                </div>

                {/* Directional Flow Connector Naming What Flows to Next Phase */}
                {idx < stages.length - 1 && (
                  <div className="flex items-center gap-2 py-1.5 pl-2.5 text-[10.5px] text-slate-600">
                    <ArrowDown className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span className="inline-flex flex-wrap items-center gap-1 rounded border border-dashed border-slate-300 bg-slate-50 px-2 py-0.5">
                      <span className="font-medium text-slate-500">Flowing next:</span>
                      <span className="font-semibold text-slate-800">
                        {st.transitionToNext ?? st.medium}
                      </span>
                      <ArrowRight className="h-2.5 w-2.5 text-slate-400" />
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
