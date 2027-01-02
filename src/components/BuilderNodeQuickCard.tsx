import { Sliders, X } from 'lucide-react';
import { SYSTEM_MODULES } from '../physics/catalogue';
import type { BuilderNodeRecord } from '../physics/storage';

interface BuilderNodeQuickCardProps {
  node: BuilderNodeRecord;
  primaryValue?: string;
  onUpdateParam: (nodeId: string, paramId: string, val: number) => void;
  onUpdateFault: (nodeId: string, faultMode: 'nominal' | 'derated' | 'tripped') => void;
  onOpenFullInspector: (nodeId: string) => void;
  onClose: () => void;
}

export function BuilderNodeQuickCard({
  node,
  primaryValue,
  onUpdateParam,
  onUpdateFault,
  onOpenFullInspector,
  onClose,
}: BuilderNodeQuickCardProps) {
  const mod = SYSTEM_MODULES[node.systemId];
  const topParams = mod.parameters.slice(0, 3);
  const fault = node.faultMode ?? 'nominal';

  return (
    <div
      style={{
        left: node.x,
        top: Math.max(8, node.y - 168),
        width: 244,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-30 rounded-lg border border-slate-300 bg-white/98 p-2.5 shadow-lg text-[10.5px]"
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
        <div className="min-w-0">
          <div className="truncate font-semibold text-slate-900">{node.label}</div>
          <div className="font-mono text-[9.5px] text-blue-700 tabular-nums">{primaryValue ?? '—'}</div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenFullInspector(node.id)}
            title="Open full block inspector"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <Sliders className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Hide quick card"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Quick fault state switch */}
      <div className="mt-1.5 grid grid-cols-3 gap-1">
        {(
          [
            { id: 'nominal', label: 'Norm' },
            { id: 'derated', label: '50%' },
            { id: 'tripped', label: 'Trip' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onUpdateFault(node.id, opt.id)}
            className={`rounded border py-0.5 font-mono text-[9.5px] font-semibold cursor-pointer ${
              fault === opt.id
                ? opt.id === 'tripped'
                  ? 'border-red-700 bg-red-700 text-white'
                  : opt.id === 'derated'
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Top 3 parameters */}
      <div className="mt-2 space-y-1.5">
        {topParams.map((p) => {
          const val = node.params[p.id] ?? p.defaultValue;
          return (
            <label key={p.id} className="block space-y-0.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="truncate text-[10px] text-slate-600">{p.label}</span>
                <span className="shrink-0 font-mono text-[9.5px] font-semibold tabular-nums text-slate-900">
                  {val} {p.unit}
                </span>
              </div>
              <input
                type="range"
                min={p.min}
                max={p.max}
                step={p.step}
                value={val}
                onChange={(e) => onUpdateParam(node.id, p.id, Number(e.target.value))}
                className="w-full h-1 accent-blue-700 cursor-pointer"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
