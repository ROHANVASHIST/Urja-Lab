import { AlertTriangle, FolderOpen, RotateCcw, Save, Share2, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import {
  ActiveFault,
  SavedRunSnapshot,
  SimulationOutput,
  SystemModule,
  TimeSeriesSample,
} from '../physics/types';
import { ExplainPanel } from './ExplainPanel';
import {
  FaultEventRecord,
  FaultTransientReplay,
  ReplayFrame,
} from './FaultTransientReplay';
import { CharacteristicCurveChart, TimeSeriesChart } from './PhysicsCharts';
import { ProcessFlowPanel } from './ProcessFlowPanel';
import { SankeyDiagram } from './SankeyDiagram';

export type InspectorTab = 'controls' | 'flow' | 'graphs' | 'explain' | 'faults';

interface InspectorPanelProps {
  module: SystemModule;
  tab: InspectorTab;
  onTabChange: (t: InspectorTab) => void;
  params: Record<string, number>;
  onParamChange: (id: string, value: number) => void;
  onPresetSelect: (presetId: string) => void;
  onResetParams: () => void;
  output: SimulationOutput;
  samples: TimeSeriesSample[];
  simTime: number;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  onOpenCutout?: (partId: string) => void;
  activeFaults: ActiveFault[];
  onInjectFault: (faultId: string) => void;
  onClearFaults: () => void;
  baselineSnapshot: SavedRunSnapshot | null;
  onSaveBaseline: () => void;
  onClearBaseline: () => void;
  savedRuns?: SavedRunSnapshot[];
  onSaveRun?: (label: string) => void;
  onLoadRun?: (run: SavedRunSnapshot) => void;
  onPinSavedRun?: (run: SavedRunSnapshot) => void;
  onDeleteSavedRun?: (id: string) => void;
  onShareLink: () => void;
  shareFeedback: string | null;
  solverMode?: 'worker' | 'fallback';
  solverStepMs?: number;
  replayFrames?: ReplayFrame[];
  faultEvents?: FaultEventRecord[];
  replayIdx?: number | null;
  replayPlaying?: boolean;
  onSelectReplayFrame?: (idx: number | null) => void;
  onToggleReplayPlay?: () => void;
  onReturnToLive?: () => void;
  onClearReplayHistory?: () => void;
}

export function InspectorPanel({
  module,
  tab,
  onTabChange,
  params,
  onParamChange,
  onPresetSelect,
  onResetParams,
  output,
  samples,
  simTime,
  selectedPartId,
  onSelectPart,
  onOpenCutout,
  activeFaults,
  onInjectFault,
  onClearFaults,
  baselineSnapshot,
  onSaveBaseline,
  onClearBaseline,
  savedRuns = [],
  onSaveRun,
  onLoadRun,
  onPinSavedRun,
  onDeleteSavedRun,
  onShareLink,
  shareFeedback,
  solverMode,
  solverStepMs,
  replayFrames = [],
  faultEvents = [],
  replayIdx = null,
  replayPlaying = false,
  onSelectReplayFrame,
  onToggleReplayPlay,
  onReturnToLive,
  onClearReplayHistory,
}: InspectorPanelProps) {
  const [runName, setRunName] = useState('');
  // Group parameters cleanly
  const groups = Array.from(new Set(module.parameters.map((p) => p.group)));

  const tabs: { id: InspectorTab; label: string }[] = [
    { id: 'controls', label: 'Controls' },
    { id: 'flow', label: 'Flow' },
    { id: 'graphs', label: 'Graphs' },
    { id: 'explain', label: 'Explain' },
    { id: 'faults', label: 'Faults' },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-[392px] lg:shrink-0">
      {/* Tab switcher */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-3 pt-2" role="tablist" aria-label="Inspector sections">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(t.id)}
              className={`relative px-1.5 pb-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 rounded-t ${
                active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
              {t.id === 'faults' && activeFaults.length > 0 && (
                <span className="ml-1 font-mono text-[10px] text-amber-700">({activeFaults.length})</span>
              )}
              {active && <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-t-full bg-blue-700" />}
            </button>
          );
        })}
      </div>

      {/* Scrollable panel body */}
      <div className="lab-scroll flex-1 overflow-y-auto px-4 py-4">
        {/* Out-of-range / Fault Warning Banner (always visible if triggered) */}
        {output.warnings.length > 0 && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {output.warnings.map((w) => (
              <div key={w.code} className="flex items-start gap-2 py-0.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Headline Metric Strip (2x2 clean inset tiles with tone accent line) */}
        <div className="mb-4 grid grid-cols-2 gap-2.5">
          {output.headline.map((m) => {
            const accent =
              m.tone === 'primary'
                ? '#1d4ed8'
                : m.tone === 'danger'
                  ? '#dc2626'
                  : m.tone === 'warning'
                    ? '#d97706'
                    : m.tone === 'positive'
                      ? '#0d9488'
                      : '#94a3b8';
            return (
              <div
                key={m.id}
                className="overflow-hidden rounded-lg border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/80 shadow-2xs"
              >
                <div className="h-[2px] w-full" style={{ backgroundColor: accent, opacity: 0.78 }} aria-hidden="true" />
                <div className="px-3 py-2.5">
                  <div className="truncate text-[10.5px] font-medium text-slate-500">{m.label}</div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span
                      className={`font-mono text-lg font-bold tabular-nums tracking-tight ${
                        m.tone === 'primary'
                          ? 'text-blue-700'
                          : m.tone === 'danger'
                            ? 'text-red-700'
                            : m.tone === 'warning'
                              ? 'text-amber-700'
                              : m.tone === 'positive'
                                ? 'text-teal-700'
                                : 'text-slate-900'
                      }`}
                    >
                      {m.value.toFixed(m.precision ?? 2)}
                    </span>
                    {m.unit !== '—' && <span className="font-mono text-[10.5px] text-slate-500">{m.unit}</span>}
                  </div>
                  {m.secondary && <div className="truncate text-[10px] text-slate-500 tabular-nums">{m.secondary}</div>}
                </div>
              </div>
            );
          })}
        </div>

        {/* TAB 1: CONTROLS */}
        {tab === 'controls' && (
          <div className="space-y-5">
            {/* Presets */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Benchmarks & Presets</span>
                <button
                  type="button"
                  onClick={onResetParams}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {module.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onPresetSelect(preset.id)}
                    title={preset.description}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped parameter sliders with exact numeric input */}
            {groups.map((grp) => (
              <div key={grp} className="space-y-3 border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold text-slate-800">{grp}</div>
                {module.parameters
                  .filter((p) => p.group === grp)
                  .map((p) => {
                    const val = params[p.id] ?? p.defaultValue;
                    const outOfRange = val < p.validMin || val > p.validMax;
                    const isToggle = p.unit === 'mode' && p.min === 0 && p.max === 1;

                    if (isToggle) {
                      return (
                        <div key={p.id} className="flex items-center justify-between gap-2 py-0.5">
                          <div>
                            <div className="text-xs font-medium text-slate-800">{p.label}</div>
                            <div className="text-[10.5px] text-slate-500">{p.description}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onParamChange(p.id, val >= 0.5 ? 0 : 1)}
                            className={`rounded-md border px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              val >= 0.5
                                ? 'border-blue-700 bg-blue-700 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {val >= 0.5 ? 'Auto' : 'Manual'}
                          </button>
                        </div>
                      );
                    }

                    const hasPinnedBaseline =
                      baselineSnapshot !== null && baselineSnapshot.systemId === module.id;
                    const refVal = hasPinnedBaseline
                      ? (baselineSnapshot.params[p.id] ?? p.defaultValue)
                      : p.defaultValue;
                    const diff = val - refVal;
                    const hasDiff = Math.abs(diff) >= p.step * 0.5;
                    const deltaLabel = (() => {
                      if (!hasDiff) return null;
                      const sign = diff > 0 ? '+' : '';
                      const decimals = p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0;
                      if (Math.abs(refVal) >= 1 && Math.abs(diff / refVal) >= 0.01 && Math.abs(diff / refVal) <= 9.99) {
                        const pct = (diff / refVal) * 100;
                        return `${sign}${pct.toFixed(0)}%`;
                      }
                      return `${sign}${diff.toFixed(decimals)}`;
                    })();

                    return (
                      <div key={p.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor={`param-${p.id}`} className="text-xs font-medium text-slate-800 truncate flex items-center gap-1.5 min-w-0">
                            <span className="truncate">
                              {p.label}{' '}
                              <span className="font-serif italic text-slate-500">({p.symbol})</span>
                            </span>
                            {hasDiff && deltaLabel && (
                              <button
                                type="button"
                                onClick={() => onParamChange(p.id, refVal)}
                                title={`Click to revert to ${hasPinnedBaseline ? 'baseline' : 'default'} (${refVal} ${p.unit})`}
                                className={`shrink-0 rounded px-1 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums cursor-pointer transition-colors ${
                                  diff > 0
                                    ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                              >
                                {deltaLabel}
                              </button>
                            )}
                          </label>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              value={val}
                              min={p.min}
                              max={p.max}
                              step={p.step}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                if (Number.isFinite(parsed)) {
                                  onParamChange(p.id, Math.max(p.min, Math.min(p.max, parsed)));
                                }
                              }}
                              aria-label={`${p.label} numeric value in ${p.unit}`}
                              className={`w-[68px] rounded border px-1.5 py-0.5 text-right font-mono text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/25 ${
                                outOfRange
                                  ? 'border-amber-400 bg-amber-50 text-amber-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-900'
                              }`}
                            />
                            <span className="w-10 font-mono text-[10.5px] text-slate-500">{p.unit}</span>
                          </div>
                        </div>
                        <input
                          id={`param-${p.id}`}
                          type="range"
                          className={`lab-slider ${outOfRange ? 'out-of-range' : ''}`}
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          value={val}
                          onChange={(e) => onParamChange(p.id, parseFloat(e.target.value))}
                        />
                        {outOfRange && (
                          <div className="text-[10.5px] text-amber-700">
                            Outside validated range ({p.validMin}–{p.validMax} {p.unit})
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            ))}

            {/* Quick Share & Snapshot */}
            <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onSaveBaseline}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                {baselineSnapshot ? 'Update Run A' : 'Pin as Run A'}
              </button>
              <button
                type="button"
                onClick={onShareLink}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Share2 className="h-3.5 w-3.5" />
                {shareFeedback ?? 'Copy Link'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: FUEL & PHASE FLOW */}
        {tab === 'flow' && (
          <ProcessFlowPanel
            module={module}
            selectedPartId={selectedPartId}
            onSelectPart={(pid) => onSelectPart(pid)}
            onOpenCutout={onOpenCutout}
          />
        )}

        {/* TAB 3: GRAPHS & SANKEY */}
        {tab === 'graphs' && (
          <div className="space-y-5">
            <SankeyDiagram data={output.sankey} />
            <CharacteristicCurveChart
              curve={output.curve}
              compareCurve={baselineSnapshot?.systemId === module.id ? baselineSnapshot.output.curve : null}
              compareLabel={baselineSnapshot?.label ?? 'Run A'}
            />
            <TimeSeriesChart samples={samples} channels={module.channels} />

            {faultEvents.length > 0 && (
              <button
                type="button"
                onClick={() => onTabChange('faults')}
                className="flex w-full items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50/70 px-3 py-2 text-left text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <span>{faultEvents.length} fault transient event(s) recorded</span>
                <span className="font-mono text-[10.5px] text-amber-800">Open Replay Timeline →</span>
              </button>
            )}

            {/* Secondary Diagnostics Table */}
            <div className="border-t border-slate-200 pt-4">
              <h4 className="mb-2 text-xs font-semibold text-slate-800">Diagnostics & Conservation</h4>
              <dl className="divide-y divide-slate-100 text-xs">
                {output.diagnostics.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-1.5">
                    <dt className="text-slate-600">{d.label}</dt>
                    <dd className="font-mono font-medium tabular-nums text-slate-900">
                      {d.value.toFixed(d.precision ?? 2)}{' '}
                      <span className="text-[11px] font-normal text-slate-500">{d.unit}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}

        {/* TAB 3: EXPLAIN */}
        {tab === 'explain' && (
          <ExplainPanel
            module={module}
            params={params}
            output={output}
            selectedPartId={selectedPartId}
            onSelectPart={onSelectPart}
            onOpenCutout={onOpenCutout}
            solverMode={solverMode}
            solverStepMs={solverStepMs}
          />
        )}

        {/* TAB 4: FAULTS & COMPARE */}
        {tab === 'faults' && (
          <div className="space-y-5">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800">Inject Fault Event</h4>
                {activeFaults.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearFaults}
                    className="text-[11px] font-medium text-red-700 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
              <p className="mb-3 text-[11px] text-slate-500">
                Trigger transient disturbances to observe dynamic recovery and protection response.
              </p>
              <div className="space-y-2">
                {module.faults.map((f) => {
                  const active = activeFaults.find((af) => af.id === f.id);
                  const remaining = active ? Math.max(0, active.endsAt - simTime) : 0;
                  return (
                    <div
                      key={f.id}
                      className={`rounded-md border p-3 transition-colors ${
                        active ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{f.label}</div>
                          <p className="mt-0.5 text-[11px] text-slate-600">{f.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onInjectFault(f.id)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'border-amber-700 bg-amber-700 text-white'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-blue-600 hover:text-blue-700'
                          }`}
                        >
                          <Zap className="h-3 w-3" />
                          {active ? `${remaining.toFixed(0)} s` : 'Inject'}
                        </button>
                      </div>
                      <div className="mt-1.5 text-[10.5px] text-slate-500">Effect: {f.effectSummary}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Interactive Fault Transient Replay Timeline & Metrics */}
            {onSelectReplayFrame && onToggleReplayPlay && onReturnToLive && onClearReplayHistory && (
              <FaultTransientReplay
                frames={replayFrames}
                faultEvents={faultEvents}
                channels={module.channels}
                replayIdx={replayIdx}
                replayPlaying={replayPlaying}
                onSelectFrame={onSelectReplayFrame}
                onToggleReplayPlay={onToggleReplayPlay}
                onReturnToLive={onReturnToLive}
                onClearHistory={onClearReplayHistory}
              />
            )}

            {/* Baseline Compare Snapshot */}
            <div className="border-t border-slate-200 pt-4">
              <h4 className="text-xs font-semibold text-slate-800">Scenario Overlay (Run A)</h4>
              <p className="mt-1 text-[11px] text-slate-500">
                Pin the current configuration to overlay its characteristic curve and compare outputs in the Compare view.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSaveBaseline}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  {baselineSnapshot ? 'Replace Run A' : 'Pin Current as Run A'}
                </button>
                {baselineSnapshot && (
                  <button
                    type="button"
                    onClick={onClearBaseline}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>
              {baselineSnapshot && (
                <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                  <div className="font-semibold text-slate-900">{baselineSnapshot.label}</div>
                  <div className="mt-0.5 text-slate-500">
                    Model v{baselineSnapshot.modelVersion} · Saved {baselineSnapshot.createdAt}
                  </div>
                </div>
              )}
            </div>

            {/* Saved Runs Notebook */}
            {onSaveRun && (
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-800">Saved Runs Notebook</h4>
                  <span className="font-mono text-[10.5px] text-slate-400">{savedRuns.length} saved</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Store multiple parameter experiments locally in your browser to reload or pin as Run A anytime.
                </p>
                <form
                  className="mt-3 flex items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = runName.trim();
                    onSaveRun(trimmed || `${module.shortName} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
                    setRunName('');
                  }}
                >
                  <input
                    type="text"
                    value={runName}
                    onChange={(e) => setRunName(e.target.value)}
                    placeholder={`Run label (e.g. High-wind test)`}
                    className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Run
                  </button>
                </form>

                {savedRuns.length === 0 ? (
                  <div className="mt-3 rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-3 text-center text-[11px] text-slate-500">
                    No saved runs yet. Save the current state to start your lab notebook.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {savedRuns.map((run) => {
                      const headline = run.output?.headline?.[0];
                      return (
                        <div
                          key={run.id}
                          className="rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2 text-[11px]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-slate-900">{run.label}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-500">
                                <span className="font-mono">{run.systemId}</span>
                                <span>·</span>
                                <span>{run.createdAt}</span>
                                {headline && (
                                  <>
                                    <span>·</span>
                                    <span className="font-mono text-slate-700">
                                      {headline.value.toFixed(headline.precision ?? 1)} {headline.unit}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            {onDeleteSavedRun && (
                              <button
                                type="button"
                                onClick={() => onDeleteSavedRun(run.id)}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0"
                                title="Delete saved run"
                                aria-label={`Delete ${run.label}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-2 flex items-center gap-1.5">
                            {onLoadRun && (
                              <button
                                type="button"
                                onClick={() => onLoadRun(run)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-800 hover:border-blue-500 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                              >
                                <FolderOpen className="h-3 w-3" />
                                Load
                              </button>
                            )}
                            {onPinSavedRun && (
                              <button
                                type="button"
                                onClick={() => onPinSavedRun(run)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-800 hover:border-blue-500 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                              >
                                <Save className="h-3 w-3" />
                                Pin A
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
