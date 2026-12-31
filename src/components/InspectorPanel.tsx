import { AlertTriangle, BookOpen, CheckCircle2, Layers, RotateCcw, Save, Share2, Zap } from 'lucide-react';
import {
  ActiveFault,
  SavedRunSnapshot,
  SimulationOutput,
  SystemModule,
  TimeSeriesSample,
} from '../physics/types';
import { CharacteristicCurveChart, TimeSeriesChart } from './PhysicsCharts';
import { SankeyDiagram } from './SankeyDiagram';

export type InspectorTab = 'controls' | 'graphs' | 'explain' | 'faults';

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
  activeFaults: ActiveFault[];
  onInjectFault: (faultId: string) => void;
  onClearFaults: () => void;
  baselineSnapshot: SavedRunSnapshot | null;
  onSaveBaseline: () => void;
  onClearBaseline: () => void;
  onShareLink: () => void;
  shareFeedback: string | null;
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
  activeFaults,
  onInjectFault,
  onClearFaults,
  baselineSnapshot,
  onSaveBaseline,
  onClearBaseline,
  onShareLink,
  shareFeedback,
}: InspectorPanelProps) {
  const selectedPart = module.parts.find((p) => p.id === selectedPartId) ?? module.parts[0];

  // Group parameters cleanly
  const groups = Array.from(new Set(module.parameters.map((p) => p.group)));

  const tabs: { id: InspectorTab; label: string }[] = [
    { id: 'controls', label: 'Controls' },
    { id: 'graphs', label: 'Graphs' },
    { id: 'explain', label: 'Explain' },
    { id: 'faults', label: 'Faults' },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-[392px] lg:shrink-0">
      {/* Tab switcher */}
      <div className="flex items-center border-b border-slate-200 px-3 pt-2" role="tablist" aria-label="Inspector sections">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(t.id)}
              className={`relative mr-4 pb-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 rounded-t ${
                active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
              {t.id === 'faults' && activeFaults.length > 0 && (
                <span className="ml-1 font-mono text-[10px] text-amber-700">({activeFaults.length})</span>
              )}
              {active && <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-700" />}
            </button>
          );
        })}
      </div>

      {/* Scrollable panel body */}
      <div className="lab-scroll flex-1 overflow-y-auto px-4 py-4">
        {/* Out-of-range / Fault Warning Banner (always visible if triggered) */}
        {output.warnings.length > 0 && (
          <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {output.warnings.map((w) => (
              <div key={w.code} className="flex items-start gap-2 py-0.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Headline Metric Strip (2x2 clean grid) */}
        <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 border-b border-slate-200 pb-4">
          {output.headline.map((m) => (
            <div key={m.id}>
              <div className="text-[11px] font-medium text-slate-500">{m.label}</div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span
                  className={`font-mono text-lg font-semibold tabular-nums tracking-tight ${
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
                {m.unit !== '—' && <span className="font-mono text-[11px] text-slate-500">{m.unit}</span>}
              </div>
              {m.secondary && <div className="text-[10.5px] text-slate-500 tabular-nums">{m.secondary}</div>}
            </div>
          ))}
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

                    return (
                      <div key={p.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor={`param-${p.id}`} className="text-xs font-medium text-slate-800 truncate">
                            {p.label}{' '}
                            <span className="font-serif italic text-slate-500">({p.symbol})</span>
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

        {/* TAB 2: GRAPHS & SANKEY */}
        {tab === 'graphs' && (
          <div className="space-y-5">
            <SankeyDiagram data={output.sankey} />
            <CharacteristicCurveChart
              curve={output.curve}
              compareCurve={baselineSnapshot?.systemId === module.id ? baselineSnapshot.output.curve : null}
              compareLabel={baselineSnapshot?.label ?? 'Run A'}
            />
            <TimeSeriesChart samples={samples} channels={module.channels} />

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
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Layers className="h-3.5 w-3.5 text-slate-500" /> Select Component
              </div>
              <div className="flex flex-wrap gap-1.5">
                {module.parts.map((part) => {
                  const active = selectedPart.id === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onSelectPart(part.id)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {part.name.split(' (')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Part Doc */}
            <div className="border-t border-slate-200 pt-4">
              <div className="text-[11px] font-medium text-blue-700">{selectedPart.role}</div>
              <h3 className="mt-0.5 text-base font-semibold text-slate-900">{selectedPart.name}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{selectedPart.summary}</p>

              {/* Equations */}
              <div className="mt-4 space-y-2">
                <h4 className="text-xs font-semibold text-slate-800">Governing Equations</h4>
                {selectedPart.equations.map((eq, i) => (
                  <div key={i} className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="text-[10.5px] font-medium text-slate-500">{eq.label}</div>
                    <div className="mt-0.5 font-mono text-xs font-medium text-slate-900">{eq.formula}</div>
                    {eq.note && <div className="mt-0.5 text-[10.5px] text-slate-500">{eq.note}</div>}
                  </div>
                ))}
              </div>

              {/* Assumptions */}
              <div className="mt-4">
                <h4 className="text-xs font-semibold text-slate-800">Assumptions</h4>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                  {selectedPart.assumptions.map((a, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-slate-400">·</span>
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Valid range */}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="text-[11px] font-semibold text-slate-700">Valid Range</div>
                <p className="mt-0.5 text-xs text-slate-600">{selectedPart.validRange}</p>
              </div>

              {/* Part references */}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <BookOpen className="h-3 w-3 text-slate-500" /> Component Sources
                </div>
                <ul className="space-y-1 text-[11px] leading-snug text-slate-600">
                  {selectedPart.references.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Validation summary */}
            <div className="border-t border-slate-200 pt-3 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" />
                {module.validation.statusLabel}
                <span className="font-normal text-slate-500">· Max err {module.validation.maxErrorPct}%</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed">{module.validation.conservationNote}</p>
            </div>
          </div>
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
          </div>
        )}
      </div>
    </aside>
  );
}
