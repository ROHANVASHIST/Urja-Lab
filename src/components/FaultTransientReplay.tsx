import { ChevronLeft, ChevronRight, Download, FastForward, Pause, Play, Radio, RotateCcw } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ActiveFault, ChannelDef, SimulationOutput } from '../physics/types';

export interface ReplayFrame {
  t: number;
  output: SimulationOutput;
  activeFaults: ActiveFault[];
}

export interface FaultEventRecord {
  uid: string;
  faultId: string;
  label: string;
  startedAt: number;
  endsAt: number;
}

interface FaultTransientReplayProps {
  frames: ReplayFrame[];
  faultEvents: FaultEventRecord[];
  channels: ChannelDef[];
  replayIdx: number | null;
  replayPlaying: boolean;
  onSelectFrame: (idx: number | null) => void;
  onToggleReplayPlay: () => void;
  onReturnToLive: () => void;
  onClearHistory: () => void;
}

export function FaultTransientReplay({
  frames,
  faultEvents,
  channels,
  replayIdx,
  replayPlaying,
  onSelectFrame,
  onToggleReplayPlay,
  onReturnToLive,
  onClearHistory,
}: FaultTransientReplayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const [hiddenChannels, setHiddenChannels] = useState<Record<string, boolean>>({});
  const [showEnvelope, setShowEnvelope] = useState(true);

  const visibleChannels = useMemo(
    () => channels.filter((c) => !hiddenChannels[c.key]),
    [channels, hiddenChannels],
  );
  const activeChannels = visibleChannels.length > 0 ? visibleChannels : channels.slice(0, 1);

  const isReplaying = replayIdx !== null && frames.length > 0;
  const cursorIdx = isReplaying
    ? Math.max(0, Math.min(frames.length - 1, replayIdx))
    : Math.max(0, frames.length - 1);
  const activeFrame = frames[cursorIdx];

  // Compute transient response + stability metrics for the primary channel around the latest fault event
  const transientMetrics = useMemo(() => {
    if (frames.length < 3 || activeChannels.length === 0) return null;
    const ch = activeChannels[0];
    const latestFault = faultEvents[faultEvents.length - 1];

    const preFrames = latestFault
      ? frames.filter((f) => f.t < latestFault.startedAt && f.t >= latestFault.startedAt - 2.5)
      : frames.slice(0, Math.min(5, frames.length));
    const baseSource = preFrames.length > 0 ? preFrames : frames.slice(0, Math.min(5, frames.length));
    const baseline =
      baseSource.reduce((acc, f) => acc + (f.output.channels[ch.key] ?? 0), 0) /
      Math.max(1, baseSource.length);

    const windowFrames = latestFault
      ? frames.filter((f) => f.t >= latestFault.startedAt)
      : frames;
    const scopeFrames = windowFrames.length > 0 ? windowFrames : frames;

    let maxAbsDelta = 0;
    let peakSignedDelta = 0;
    let peakAtT = scopeFrames[0].t;
    let maxSlew = 0;
    let postOppDelta = 0;

    for (let i = 0; i < scopeFrames.length; i++) {
      const f = scopeFrames[i];
      const v = f.output.channels[ch.key] ?? 0;
      const d = v - baseline;
      if (Math.abs(d) > maxAbsDelta) {
        maxAbsDelta = Math.abs(d);
        peakSignedDelta = d;
        peakAtT = f.t;
      }
      if (i > 0) {
        const dt = Math.max(0.02, f.t - scopeFrames[i - 1].t);
        const dv = Math.abs(v - (scopeFrames[i - 1].output.channels[ch.key] ?? 0));
        maxSlew = Math.max(maxSlew, dv / dt);
      }
    }

    // Track opposite-sign rebound after peak to estimate overshoot & damping ratio ζ
    for (const f of scopeFrames) {
      if (f.t <= peakAtT) continue;
      const d = (f.output.channels[ch.key] ?? 0) - baseline;
      if (peakSignedDelta !== 0 && Math.sign(d) === -Math.sign(peakSignedDelta)) {
        postOppDelta = Math.max(postOppDelta, Math.abs(d));
      }
    }

    const overshootPct =
      Math.abs(baseline) > 1e-3 ? (maxAbsDelta / Math.abs(baseline)) * 100 : 0;

    let dampingRatio: number | null = null;
    if (maxAbsDelta > 1e-3 && postOppDelta > 1e-4) {
      const ratio = Math.min(0.95, Math.max(0.01, postOppDelta / maxAbsDelta));
      const lnR = Math.log(ratio);
      dampingRatio = Math.max(0.05, Math.min(1.0, -lnR / Math.sqrt(Math.PI * Math.PI + lnR * lnR)));
    } else if (latestFault && maxAbsDelta > 1e-3) {
      dampingRatio = 1.0; // overdamped / critically damped recovery
    }

    let settleTimeSec: number | null = null;
    let settledAtT: number | null = null;
    if (latestFault) {
      const tol = Math.max(Math.abs(baseline) * 0.03, 0.05);
      const afterEnd = frames.filter((f) => f.t >= latestFault.endsAt);
      if (afterEnd.length >= 3) {
        const lastIdxOutside = (() => {
          for (let i = afterEnd.length - 1; i >= 0; i--) {
            const v = afterEnd[i].output.channels[ch.key] ?? 0;
            if (Math.abs(v - baseline) > tol) return i;
          }
          return -1;
        })();
        if (lastIdxOutside === -1) {
          settledAtT = afterEnd[0].t;
          settleTimeSec = Math.max(0, settledAtT - latestFault.startedAt);
        } else if (lastIdxOutside < afterEnd.length - 2) {
          settledAtT = afterEnd[lastIdxOutside + 1].t;
          settleTimeSec = Math.max(0, settledAtT - latestFault.startedAt);
        }
      }
    }

    const stabilityGrade =
      overshootPct > 35 || (dampingRatio !== null && dampingRatio < 0.25)
        ? 'Marginal'
        : overshootPct > 15 || (dampingRatio !== null && dampingRatio < 0.5)
          ? 'Watch'
          : 'Stable';

    return {
      channel: ch,
      baseline,
      peakSignedDelta,
      peakAtT,
      maxSlew,
      overshootPct,
      dampingRatio,
      settleTimeSec,
      settledAtT,
      stabilityGrade,
      hasFaultRef: Boolean(latestFault),
    };
  }, [activeChannels, faultEvents, frames]);

  const handleExportCsv = () => {
    if (frames.length === 0) return;
    const cols = ['time_s', ...channels.map((c) => `${c.key}_${c.unit}`), 'active_faults'];
    const lines = [cols.join(',')];
    for (const f of frames) {
      const row = [
        f.t.toFixed(3),
        ...channels.map((c) => (f.output.channels[c.key] ?? 0).toFixed(4)),
        `"${f.activeFaults.map((af) => af.id).join(';')}"`,
      ];
      lines.push(row.join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'urja-lab-transient-trace.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const W = 340;
  const H = 152;
  const padL = 34;
  const padR = 10;
  const padT = 18;
  const padB = 22;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const tMin = frames.length > 0 ? frames[0].t : 0;
  const tMax = frames.length > 1 ? Math.max(tMin + 0.5, frames[frames.length - 1].t) : tMin + 1;

  let yMin = Infinity;
  let yMax = -Infinity;
  for (const f of frames) {
    for (const ch of activeChannels) {
      const v = f.output.channels[ch.key];
      if (Number.isFinite(v)) {
        if (v < yMin) yMin = v;
        if (v > yMax) yMax = v;
      }
    }
  }
  if (!Number.isFinite(yMin) || yMin === yMax) {
    yMin = 0;
    yMax = 10;
  } else {
    const pad = (yMax - yMin) * 0.14;
    yMin = Math.min(0, yMin - pad * 0.25);
    yMax = yMax + pad;
  }

  const sx = (t: number) => padL + ((t - tMin) / Math.max(1e-4, tMax - tMin)) * innerW;
  const sy = (v: number) => padT + innerH - ((v - yMin) / Math.max(1e-4, yMax - yMin)) * innerH;

  const scrubToClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || frames.length < 2) return;
    const rect = svg.getBoundingClientRect();
    const rel = ((clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (rel - padL) / innerW));
    const targetT = tMin + norm * (tMax - tMin);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < frames.length; i++) {
      const d = Math.abs(frames[i].t - targetT);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    onSelectFrame(bestIdx);
  };

  const jumpToFault = (ev: FaultEventRecord) => {
    if (frames.length === 0) return;
    const leadT = Math.max(tMin, ev.startedAt - 0.5);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < frames.length; i++) {
      const d = Math.abs(frames[i].t - leadT);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    onSelectFrame(bestIdx);
  };

  const visibleFaults = faultEvents.filter((ev) => ev.endsAt >= tMin && ev.startedAt <= tMax);

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-900">Fault Transient Stability Replay</h4>
          <p className="text-[10.5px] text-slate-500">
            Scrub frame-by-frame with ±3% stability envelope, damping ζ, and CSV export.
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={frames.length < 2}
            title="Export transient waveform trace as CSV"
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            CSV
          </button>
          {isReplaying ? (
            <button
              type="button"
              onClick={onReturnToLive}
              className="inline-flex items-center gap-1 rounded bg-blue-700 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Radio className="h-3 w-3" />
              Live
            </button>
          ) : (
            <button
              type="button"
              onClick={onClearHistory}
              title="Clear recorded replay buffer"
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Interactive Scrubbing Oscilloscope SVG with Stability Envelope & Channel Toggles */}
      <div className="rounded-lg border border-slate-200 bg-white p-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 px-1 text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {channels.map((ch) => {
              const hidden = Boolean(hiddenChannels[ch.key]);
              const val = activeFrame?.output.channels[ch.key];
              return (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() =>
                    setHiddenChannels((prev) => ({ ...prev, [ch.key]: !prev[ch.key] }))
                  }
                  className={`inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono tabular-nums cursor-pointer transition-opacity ${
                    hidden ? 'opacity-35 line-through' : 'hover:bg-slate-100'
                  }`}
                  title={hidden ? `Show ${ch.label}` : `Hide ${ch.label}`}
                >
                  <span className="h-1.5 w-2.5 rounded-[1px]" style={{ backgroundColor: ch.color }} />
                  <span className="font-sans text-slate-500">{ch.label}</span>
                  {val !== undefined && (
                    <strong className="text-slate-900">
                      {Math.abs(val) >= 100 ? val.toFixed(0) : val.toFixed(2)}
                    </strong>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEnvelope((s) => !s)}
              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-medium cursor-pointer ${
                showEnvelope ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Toggle ±3% stability settling band"
            >
              ±3% Band
            </button>
            <span className="font-mono text-[10px] font-semibold tabular-nums text-blue-700">
              {activeFrame ? `t=${activeFrame.t.toFixed(1)}s` : '—'}
            </span>
          </div>
        </div>

        {frames.length < 2 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Collecting dynamic frames… Hit Play or inject a fault event.
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full select-none cursor-ew-resize"
            onPointerDown={(e) => {
              draggingRef.current = true;
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
              scrubToClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              scrubToClientX(e.clientX);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            aria-label="Fault transient multi-channel timeline scrubber"
          >
            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((r) => {
              const val = yMin + (yMax - yMin) * r;
              return (
                <g key={r}>
                  <line x1={padL} y1={sy(val)} x2={W - padR} y2={sy(val)} stroke="#e2e8f0" strokeWidth="1" />
                  <text x={padL - 4} y={sy(val) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[8px] tabular-nums">
                    {Math.abs(val) >= 100 ? val.toFixed(0) : val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {/* ±3% Stability Envelope Band */}
            {showEnvelope && transientMetrics && (() => {
              const tol = Math.max(Math.abs(transientMetrics.baseline) * 0.03, 0.05);
              const yTop = Math.max(padT, sy(transientMetrics.baseline + tol));
              const yBot = Math.min(padT + innerH, sy(transientMetrics.baseline - tol));
              return (
                <rect
                  x={padL}
                  y={yTop}
                  width={innerW}
                  height={Math.max(2, yBot - yTop)}
                  fill="#0d9488"
                  fillOpacity="0.11"
                />
              );
            })()}

            {/* Shaded Fault Event Bands */}
            {visibleFaults.map((ev) => {
              const x1 = Math.max(padL, sx(Math.max(tMin, ev.startedAt)));
              const x2 = Math.min(W - padR, sx(Math.min(tMax, ev.endsAt)));
              const bandW = Math.max(3, x2 - x1);
              return (
                <g key={ev.uid}>
                  <rect x={x1} y={padT} width={bandW} height={innerH} fill="#f59e0b" fillOpacity="0.16" />
                  <line x1={x1} y1={padT} x2={x1} y2={padT + innerH} stroke="#d97706" strokeWidth="1.2" strokeDasharray="3 2" />
                  <text x={Math.min(W - padR - 4, x1 + 3)} y={padT - 5} className="fill-amber-800 font-mono text-[7.5px] font-semibold">
                    {ev.label}
                  </text>
                </g>
              );
            })}

            {/* Recovery Settled Marker */}
            {transientMetrics?.settledAtT !== null &&
              transientMetrics?.settledAtT !== undefined &&
              transientMetrics.settledAtT >= tMin &&
              transientMetrics.settledAtT <= tMax && (
                <g>
                  <line
                    x1={sx(transientMetrics.settledAtT)}
                    x2={sx(transientMetrics.settledAtT)}
                    y1={padT}
                    y2={padT + innerH}
                    stroke="#0d9488"
                    strokeWidth="1.1"
                    strokeDasharray="2 2"
                  />
                  <text
                    x={Math.min(W - padR - 2, sx(transientMetrics.settledAtT) + 2)}
                    y={padT + innerH - 3}
                    className="fill-teal-800 font-mono text-[7px] font-semibold"
                  >
                    Settled
                  </text>
                </g>
              )}

            {/* Channel curves */}
            {activeChannels.map((ch) => {
              const d = frames
                .map((f, i) => `${i === 0 ? 'M' : 'L'} ${sx(f.t).toFixed(1)} ${sy(f.output.channels[ch.key] ?? 0).toFixed(1)}`)
                .join(' ');
              return <path key={ch.key} d={d} fill="none" stroke={ch.color} strokeWidth="1.65" strokeLinecap="round" />;
            })}

            {/* Scrub Cursor + Channel Dots */}
            {activeFrame && (
              <g>
                <line
                  x1={sx(activeFrame.t)}
                  y1={padT}
                  x2={sx(activeFrame.t)}
                  y2={padT + innerH}
                  stroke={isReplaying ? '#0f172a' : '#1d4ed8'}
                  strokeWidth="1.4"
                />
                {activeChannels.map((ch) => (
                  <circle
                    key={ch.key}
                    cx={sx(activeFrame.t)}
                    cy={sy(activeFrame.output.channels[ch.key] ?? 0)}
                    r="3.2"
                    fill={ch.color}
                    stroke="#ffffff"
                    strokeWidth="1.2"
                  />
                ))}
              </g>
            )}

            {/* Time axis */}
            <text x={padL} y={H - 5} className="fill-slate-400 font-mono text-[8px] tabular-nums">
              {tMin.toFixed(1)}s
            </text>
            <text x={padL + innerW / 2} y={H - 5} textAnchor="middle" className="fill-slate-400 font-mono text-[8px]">
              {frames.length} frames
            </text>
            <text x={W - padR} y={H - 5} textAnchor="end" className="fill-slate-400 font-mono text-[8px] tabular-nums">
              {tMax.toFixed(1)}s
            </text>
          </svg>
        )}

        {/* Playback & Frame Scrub Strip */}
        {frames.length >= 2 && (
          <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
            <input
              type="range"
              min={0}
              max={frames.length - 1}
              step={1}
              value={cursorIdx}
              onChange={(e) => onSelectFrame(Number(e.target.value))}
              className="lab-slider"
              aria-label="Scrub recorded simulation timeline"
            />
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectFrame(Math.max(0, cursorIdx - 1))}
                  disabled={cursorIdx <= 0}
                  title="Step 1 frame back"
                  className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleReplayPlay}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-900 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  {replayPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {replayPlaying ? 'Pause Replay' : 'Replay Trace'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectFrame(Math.min(frames.length - 1, cursorIdx + 1))}
                  disabled={cursorIdx >= frames.length - 1}
                  title="Step 1 frame forward"
                  className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {visibleFaults.length > 0 && (
                <button
                  type="button"
                  onClick={() => jumpToFault(visibleFaults[visibleFaults.length - 1])}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10.5px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="h-3 w-3" />
                  Jump to Fault
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quantitative Transient Stability Metrics */}
      {transientMetrics && (
        <div className="grid grid-cols-2 gap-2 text-[10.5px]">
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[9.5px] text-slate-500">
              {transientMetrics.hasFaultRef ? 'Pre-Fault Baseline' : 'Window Baseline'}
            </div>
            <div className="font-mono font-semibold tabular-nums text-slate-900">
              {transientMetrics.baseline.toFixed(2)} {transientMetrics.channel.unit}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[9.5px] text-slate-500">Peak Excursion ({transientMetrics.overshootPct.toFixed(1)}%)</div>
            <div className="font-mono font-semibold tabular-nums text-amber-800">
              {transientMetrics.peakSignedDelta >= 0 ? '+' : ''}
              {transientMetrics.peakSignedDelta.toFixed(2)} {transientMetrics.channel.unit}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[9.5px] text-slate-500">Damping ζ / Envelope</div>
            <div
              className={`font-mono font-semibold tabular-nums ${
                transientMetrics.stabilityGrade === 'Stable'
                  ? 'text-teal-700'
                  : transientMetrics.stabilityGrade === 'Watch'
                    ? 'text-amber-700'
                    : 'text-red-700'
              }`}
            >
              {transientMetrics.dampingRatio !== null ? transientMetrics.dampingRatio.toFixed(2) : '—'} ·{' '}
              {transientMetrics.stabilityGrade}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[9.5px] text-slate-500">Settling Time (±3%)</div>
            <div className="font-mono font-semibold tabular-nums text-teal-700">
              {transientMetrics.settleTimeSec !== null
                ? `${transientMetrics.settleTimeSec.toFixed(1)} s`
                : transientMetrics.hasFaultRef
                  ? 'Settling…'
                  : 'No Fault Yet'}
            </div>
          </div>
          <div className="col-span-2 flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-[9.5px] text-slate-500">Max Slew Rate |d/dt| (@ {transientMetrics.peakAtT.toFixed(1)}s peak)</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {transientMetrics.maxSlew.toFixed(2)} {transientMetrics.channel.unit}/s
            </span>
          </div>
        </div>
      )}

      {/* Recorded Fault Event History Log */}
      {faultEvents.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10.5px] font-semibold text-slate-700">
            Recorded Fault Events ({faultEvents.length})
          </div>
          <div className="max-h-28 space-y-1 overflow-y-auto lab-scroll">
            {[...faultEvents].reverse().map((ev) => (
              <button
                key={ev.uid}
                type="button"
                onClick={() => jumpToFault(ev)}
                className="flex w-full items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-left text-[10.5px] hover:border-amber-400 hover:bg-amber-50/40 cursor-pointer"
              >
                <span className="font-medium text-slate-800 truncate">{ev.label}</span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                  {ev.startedAt.toFixed(1)}s → {ev.endsAt.toFixed(1)}s
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

