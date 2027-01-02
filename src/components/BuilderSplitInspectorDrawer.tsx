import { ArrowLeftRight, X } from 'lucide-react';
import { useState } from 'react';
import type { BuilderNetworkResult } from '../physics/builderEngine';
import { SYSTEM_MODULES } from '../physics/catalogue';
import type { BuilderNodeRecord } from '../physics/storage';
import type { NetworkEconomicsResult } from '../physics/technoEconomics';

interface BuilderSplitInspectorDrawerProps {
  nodes: BuilderNodeRecord[];
  network: BuilderNetworkResult;
  economics: NetworkEconomicsResult;
  onUpdateParam: (nodeId: string, paramId: string, val: number) => void;
  onClose: () => void;
}

export function BuilderSplitInspectorDrawer({
  nodes,
  network,
  economics,
  onUpdateParam,
  onClose,
}: BuilderSplitInspectorDrawerProps) {
  const [nodeAId, setNodeAId] = useState<string>(nodes[0]?.id ?? '');
  const [nodeBId, setNodeBId] = useState<string>(nodes[1]?.id ?? nodes[0]?.id ?? '');

  const nodeA = nodes.find((n) => n.id === nodeAId) ?? nodes[0] ?? null;
  const nodeB = nodes.find((n) => n.id === nodeBId) ?? nodes[1] ?? nodes[0] ?? null;

  const renderColumn = (
    node: BuilderNodeRecord | null,
    side: 'A' | 'B',
    selectedId: string,
    onSelect: (id: string) => void,
  ) => {
    const nr = node ? network.nodeResults[node.id] : undefined;
    const econ = node ? economics.perBlock.find((b) => b.nodeId === node.id) : undefined;
    const mod = node ? SYSTEM_MODULES[node.systemId] : null;
    return (
      <div className="flex min-w-0 flex-1 flex-col space-y-3 rounded-md border border-slate-200 bg-slate-50/50 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Slot {side}
          </span>
          <select
            value={selectedId}
            onChange={(e) => onSelect(e.target.value)}
            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label} ({SYSTEM_MODULES[n.systemId].shortName})
              </option>
            ))}
          </select>
        </div>

        {node && mod && (
          <>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px] tabular-nums">
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="font-sans text-[9px] text-slate-500">Output</div>
                <div className="font-semibold text-blue-700 truncate">{nr?.primaryValue ?? '—'}</div>
              </div>
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="font-sans text-[9px] text-slate-500">Losses</div>
                <div className="font-semibold text-amber-700">
                  {(nr?.sankeyLoss ?? 0).toFixed(2)} MW
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="font-sans text-[9px] text-slate-500">LCOE</div>
                <div className="font-semibold text-slate-900">
                  {econ ? `$${econ.lcoeWithCarbonUSDPerMWh.toFixed(0)}` : '—'}
                </div>
              </div>
            </div>

            {econ && (
              <div className="flex items-center justify-between text-[10.5px] text-slate-600 px-0.5 font-mono tabular-nums">
                <span>CapEx ${econ.capexMUSD.toFixed(2)}M</span>
                <span>O&amp;M ${((econ.annualFixedOpexMUSD + econ.annualVarFuelMUSD) * 1000).toFixed(0)}k/yr</span>
                <span>{econ.shareOfCapexPct.toFixed(0)}% share</span>
              </div>
            )}

            <div className="space-y-2 border-t border-slate-200 pt-2">
              <div className="text-[10.5px] font-semibold text-slate-700">
                Live Parameters ({mod.parameters.length})
              </div>
              {mod.parameters.slice(0, 6).map((p) => {
                const val = node.params[p.id] ?? p.defaultValue;
                return (
                  <label key={p.id} className="block space-y-0.5 text-[10.5px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-slate-600">{p.label}</span>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-900">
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
                      className="w-full h-1.5 accent-blue-700 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="shrink-0 border-t border-slate-300 bg-white px-4 py-3 shadow-inner">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <ArrowLeftRight className="h-3.5 w-3.5 text-blue-700" />
          Side-by-Side Split Block Comparison
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[10.5px] text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <X className="h-3 w-3" /> Close
        </button>
      </div>
      {nodes.length < 2 ? (
        <div className="py-4 text-center text-xs text-slate-500">
          Add at least two blocks on the canvas to compare them side by side.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 max-h-64 overflow-y-auto lab-scroll">
          {renderColumn(nodeA, 'A', nodeA?.id ?? '', setNodeAId)}
          {renderColumn(nodeB, 'B', nodeB?.id ?? '', setNodeBId)}
        </div>
      )}
    </div>
  );
}
