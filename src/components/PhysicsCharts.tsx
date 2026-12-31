import { ChannelDef, CurveData, TimeSeriesSample } from '../physics/types';

interface CharacteristicCurveChartProps {
  curve: CurveData;
  compareCurve?: CurveData | null;
  compareLabel?: string;
}

export function CharacteristicCurveChart({
  curve,
  compareCurve,
  compareLabel = 'Baseline A',
}: CharacteristicCurveChartProps) {
  const width = 340;
  const height = 188;
  const padL = 40;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allPts = [...curve.points, ...(compareCurve?.points ?? [])];
  if (allPts.length < 2) return null;

  const xMin = Math.min(...allPts.map((p) => p.x));
  const xMax = Math.max(...allPts.map((p) => p.x), xMin + 1e-3);
  const yMaxRaw = Math.max(
    ...allPts.map((p) => p.y),
    curve.referenceLine?.axis === 'y' ? curve.referenceLine.value : 0,
    1e-3,
  );
  const yMin = Math.min(0, ...allPts.map((p) => p.y));
  const yMax = yMaxRaw * 1.12;

  const sx = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * innerW;
  const sy = (y: number) => padT + innerH - ((y - yMin) / Math.max(1e-3, yMax - yMin)) * innerH;

  const linePath = curve.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
    .join(' ');

  const comparePath = compareCurve
    ? compareCurve.points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
        .join(' ')
    : null;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + (yMax - yMin) * t);
  const xTicks = [0, 0.5, 1].map((t) => xMin + (xMax - xMin) * t);

  const areaPath = `${linePath} L ${sx(curve.points[curve.points.length - 1].x).toFixed(1)} ${sy(yMin).toFixed(1)} L ${sx(curve.points[0].x).toFixed(1)} ${sy(yMin).toFixed(1)} Z`;

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-800">{curve.title}</h4>
        {compareCurve && (
          <span className="text-[10.5px] text-slate-500">Dashed: {compareLabel}</span>
        )}
      </div>
      <div className="rounded-md border border-slate-200 bg-white p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={curve.altText}>
          {/* Grid lines */}
          {yTicks.map((val, i) => (
            <g key={i}>
              <line
                x1={padL}
                y1={sy(val)}
                x2={width - padR}
                y2={sy(val)}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padL - 5}
                y={sy(val) + 3}
                textAnchor="end"
                className="fill-slate-500 font-mono text-[8.5px] tabular-nums"
              >
                {val >= 100 ? val.toFixed(0) : val.toFixed(1)}
              </text>
            </g>
          ))}

          {/* X Axis ticks */}
          {xTicks.map((val, i) => (
            <text
              key={i}
              x={sx(val)}
              y={height - 14}
              textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
              className="fill-slate-500 font-mono text-[8.5px] tabular-nums"
            >
              {val >= 100 ? val.toFixed(0) : val.toFixed(val % 1 === 0 ? 0 : 1)}
            </text>
          ))}

          <text
            x={padL + innerW / 2}
            y={height - 3}
            textAnchor="middle"
            className="fill-slate-600 text-[9px]"
          >
            {curve.xLabel} ({curve.xUnit})
          </text>

          {/* Optional Reference Line */}
          {curve.referenceLine?.axis === 'y' && (
            <g>
              <line
                x1={padL}
                y1={sy(curve.referenceLine.value)}
                x2={width - padR}
                y2={sy(curve.referenceLine.value)}
                stroke="#d97706"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
              <text
                x={width - padR - 2}
                y={sy(curve.referenceLine.value) - 3}
                textAnchor="end"
                className="fill-amber-700 text-[8.5px] font-medium"
              >
                {curve.referenceLine.label}
              </text>
            </g>
          )}

          {/* Area + Primary Line */}
          <path d={areaPath} fill="#1d4ed8" fillOpacity={0.07} />
          {comparePath && (
            <path d={comparePath} fill="none" stroke="#64748b" strokeWidth="1.6" strokeDasharray="4 3" />
          )}
          <path d={linePath} fill="none" stroke="#1d4ed8" strokeWidth="2" />

          {/* Current Operating Marker */}
          {curve.marker && (
            <g>
              <line
                x1={sx(curve.marker.x)}
                y1={padT}
                x2={sx(curve.marker.x)}
                y2={padT + innerH}
                stroke="#1d4ed8"
                strokeWidth="1"
                strokeDasharray="2 2"
                strokeOpacity={0.45}
              />
              <circle
                cx={sx(curve.marker.x)}
                cy={sy(curve.marker.y)}
                r={4.2}
                fill="#1d4ed8"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
              <text
                x={Math.min(width - padR - 4, Math.max(padL + 4, sx(curve.marker.x)))}
                y={Math.max(11, sy(curve.marker.y) - 8)}
                textAnchor={sx(curve.marker.x) > width * 0.65 ? 'end' : sx(curve.marker.x) < width * 0.35 ? 'start' : 'middle'}
                className="fill-slate-900 font-mono text-[8.5px] font-semibold tabular-nums"
              >
                {curve.marker.label}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

interface TimeSeriesChartProps {
  samples: TimeSeriesSample[];
  channels: ChannelDef[];
}

export function TimeSeriesChart({ samples, channels }: TimeSeriesChartProps) {
  const width = 340;
  const height = 136;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  if (samples.length < 2) {
    return (
      <div className="rounded-md border border-slate-200 bg-white px-3 py-6 text-center text-xs text-slate-500">
        Collecting live simulation samples…
      </div>
    );
  }

  const tMin = samples[0].t;
  const tMax = Math.max(tMin + 1, samples[samples.length - 1].t);
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const s of samples) {
    for (const ch of channels) {
      const v = s.values[ch.key];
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
    const pad = (yMax - yMin) * 0.12;
    yMin = Math.max(0, yMin - pad);
    yMax = yMax + pad;
  }

  const sx = (t: number) => padL + ((t - tMin) / (tMax - tMin)) * innerW;
  const sy = (v: number) => padT + innerH - ((v - yMin) / Math.max(1e-3, yMax - yMin)) * innerH;

  return (
    <div className="w-full">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-800">Live Time Series</h4>
        <div className="flex flex-wrap items-center gap-2.5 text-[10.5px] text-slate-600">
          {channels.map((ch) => (
            <span key={ch.key} className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="inline-block h-1.5 w-3 rounded-[1px]" style={{ backgroundColor: ch.color }} />
              {ch.label}
            </span>
          ))}
        </div>
      </div>
      <div className="rounded-md border border-slate-200 bg-white p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Live simulation multi-channel time series">
          {[0, 0.5, 1].map((t) => {
            const v = yMin + (yMax - yMin) * t;
            return (
              <g key={t}>
                <line x1={padL} y1={sy(v)} x2={width - padR} y2={sy(v)} stroke="#e2e8f0" strokeWidth="1" />
                <text x={padL - 4} y={sy(v) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[8px] tabular-nums">
                  {v >= 100 ? v.toFixed(0) : v.toFixed(1)}
                </text>
              </g>
            );
          })}
          {channels.map((ch) => {
            const d = samples
              .map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.t).toFixed(1)} ${sy(s.values[ch.key] ?? 0).toFixed(1)}`)
              .join(' ');
            return <path key={ch.key} d={d} fill="none" stroke={ch.color} strokeWidth="1.6" />;
          })}
          <text x={padL} y={height - 5} className="fill-slate-500 font-mono text-[8px] tabular-nums">
            t = {tMin.toFixed(0)} s
          </text>
          <text x={width - padR} y={height - 5} textAnchor="end" className="fill-slate-500 font-mono text-[8px] tabular-nums">
            t = {tMax.toFixed(0)} s
          </text>
        </svg>
      </div>
    </div>
  );
}
