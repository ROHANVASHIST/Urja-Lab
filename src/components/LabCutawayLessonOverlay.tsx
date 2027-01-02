import { BookOpen, ChevronLeft, ChevronRight, Layers, X } from 'lucide-react';
import { useEffect } from 'react';
import type { SimulationOutput, SystemModule } from '../physics/types';

interface LabCutawayLessonOverlayProps {
  module: SystemModule;
  output: SimulationOutput;
  stepIndex: number;
  onStepChange: (nextIdx: number) => void;
  onClose: () => void;
}

export function LabCutawayLessonOverlay({
  module,
  output,
  stepIndex,
  onStepChange,
  onClose,
}: LabCutawayLessonOverlayProps) {
  const parts = module.parts;
  const total = parts.length;
  const safeIdx = Math.max(0, Math.min(Math.max(0, total - 1), stepIndex));
  const part = parts[safeIdx];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (safeIdx < total - 1) onStepChange(safeIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (safeIdx > 0) onStepChange(safeIdx - 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onStepChange, safeIdx, total]);

  if (!part) return null;

  const progressPct = total > 0 ? ((safeIdx + 1) / total) * 100 : 100;
  const topEq = part.equations[0];
  const liveMetric = output.headline[safeIdx % Math.max(1, output.headline.length)];

  return (
    <div className="pointer-events-auto absolute bottom-20 left-4 z-20 w-[348px] max-w-[calc(100%-2rem)] overflow-hidden rounded-xl border border-slate-300 bg-white/97 shadow-2xl backdrop-blur-sm">
      {/* Progress bar */}
      <div className="h-1 w-full bg-slate-100">
        <div
          className="h-full bg-indigo-600 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
            <BookOpen className="h-3 w-3" />
            <span>Cutaway Lesson · Step {safeIdx + 1} of {total}</span>
          </div>
          <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900">{part.name}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          aria-label="Close cutaway lesson"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-3.5 space-y-2.5 text-xs">
        <div className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-800">
          <Layers className="h-3 w-3" />
          {part.role}
        </div>

        <p className="leading-relaxed text-slate-700">{part.summary}</p>

        {topEq && (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              {topEq.label}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-900">{topEq.formula}</div>
          </div>
        )}

        {liveMetric && (
          <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-2.5 py-1.5">
            <span className="text-[10.5px] text-slate-500">Live reading ({liveMetric.label})</span>
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
              {liveMetric.value.toFixed(liveMetric.precision ?? 1)} {liveMetric.unit}
            </span>
          </div>
        )}
      </div>

      {/* Footer Nav */}
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
        <button
          type="button"
          disabled={safeIdx === 0}
          onClick={() => onStepChange(safeIdx - 1)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>

        <div className="flex items-center gap-1">
          {parts.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onStepChange(i)}
              aria-label={`Go to lesson step ${i + 1}: ${p.name}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i === safeIdx ? 'w-4 bg-indigo-600' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>

        {safeIdx < total - 1 ? (
          <button
            type="button"
            onClick={() => onStepChange(safeIdx + 1)}
            className="inline-flex items-center gap-1 rounded-md bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Finish
          </button>
        )}
      </div>
    </div>
  );
}
