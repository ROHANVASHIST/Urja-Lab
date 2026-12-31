import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import { useEffect } from 'react';

interface TourStep {
  title: string;
  zone: string;
  description: string;
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    zone: 'Top Left · System Switcher',
    title: 'Jump Across All 30 Energy Systems',
    description:
      'Use the grouped dropdown or arrow buttons to switch between renewable generation, thermal & nuclear, storage & fuels, and grid systems—or open Library to search by physics model.',
    tip: 'Every system runs its own Web Worker ODE solver off the main rendering thread.',
  },
  {
    zone: 'Top Right · 3D Viewport Controls',
    title: 'Cutaway, Thermal Overlay & On-Canvas Gauges',
    description:
      'Slice outer shells with Cutaway (C), inspect animated flow streamlines, tint parts by live load stress using Thermal, and pin live numeric Gauges directly onto the 3D scene.',
    tip: 'Drag to orbit, scroll to zoom, and hover any part for its live name and fluid state.',
  },
  {
    zone: 'Bottom Dock · Fuel & Phase Flow Strip',
    title: 'Trace Every Fuel and Phase Change',
    description:
      'Hover any stage chip along the bottom strip to see exactly what fuel enters, what physical or chemical change happens, and what flows out to the next stage.',
    tip: 'Click All Steps to open the full vertical conversion chain inside the right inspector.',
  },
  {
    zone: 'Double-Click Part · Zoomed Cutout',
    title: 'Explode, Cross-Section Slice & Click Callout Pins',
    description:
      'Double-click any 3D component to open the fullscreen cutaway window with X/Y/Z cross-section slicing, an Exploded Assembly slider, clickable numbered 3D callout pins, and failure modes.',
    tip: 'Press Esc anytime inside a zoomed cutout to return smoothly to the full system.',
  },
  {
    zone: 'Right Panel · Saved Runs Notebook',
    title: 'Save Multiple Experiments & Compare',
    description:
      'Save named snapshots directly to your browser storage under the Faults tab, reload any run in one click, or switch to Compare to adjust Variation A vs Variation B side by side.',
    tip: 'Your saved runs and custom Builder networks persist automatically across refreshes.',
  },
  {
    zone: 'Top Nav · Builder Tab',
    title: 'Connect Systems Through Typed Ports',
    description:
      'Open the Builder tab to wire real Urja Lab systems together through electrical, fuel, heat, fluid, shaft, and control ports with live mismatch checks and starter blueprints.',
    tip: 'Click any block inside Builder and choose Open in 3D Lab to inspect it up close.',
  },
];

interface OnboardingTourProps {
  stepIndex: number;
  onStepChange: (idx: number) => void;
  onFinish: () => void;
}

export function OnboardingTour({ stepIndex, onStepChange, onFinish }: OnboardingTourProps) {
  const step = TOUR_STEPS[Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex))];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinish();
      else if (e.key === 'ArrowRight' && !isLast) onStepChange(stepIndex + 1);
      else if (e.key === 'ArrowLeft' && !isFirst) onStepChange(stepIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFirst, isLast, onFinish, onStepChange, stepIndex]);

  return (
    <div
      className="fixed right-5 bottom-24 z-40 w-[min(92vw,376px)] rounded-lg border border-slate-300 bg-white shadow-2xl"
      role="dialog"
      aria-label="Urja Lab Interactive Tour"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2.5 rounded-t-lg">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700">
          <Compass className="h-3.5 w-3.5" />
          <span>Lab Tour · Step {stepIndex + 1} of {TOUR_STEPS.length}</span>
        </div>
        <button
          type="button"
          onClick={onFinish}
          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          title="Close tour (Esc)"
          aria-label="Close tour"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 py-3.5">
        <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
          {step.zone}
        </div>
        <h3 className="mt-1 text-sm font-semibold text-slate-900">{step.title}</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{step.description}</p>
        <div className="mt-2.5 rounded border border-blue-100 bg-blue-50/60 px-2.5 py-1.5 text-[11px] text-blue-900">
          {step.tip}
        </div>
      </div>

      {/* Progress Dots + Controls */}
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {TOUR_STEPS.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onStepChange(i)}
              aria-label={`Go to step ${i + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i === stepIndex ? 'w-5 bg-blue-700' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {!isFirst && (
            <button
              type="button"
              onClick={() => onStepChange(stepIndex - 1)}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3" />
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isLast) onFinish();
              else onStepChange(stepIndex + 1);
            }}
            className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            {isLast ? 'Finish' : 'Next'}
            {!isLast && <ArrowRight className="h-3 w-3" />}
          </button>
        </div>
      </div>
    </div>
  );
}
