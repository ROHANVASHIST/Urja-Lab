import { Bookmark, Check, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';

export interface ScenarioBookmark {
  id: string;
  label: string;
  createdAt: string;
  profileId: string;
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  lcoe: number;
  carbonGPerKwh: number;
  efficiencyPct: number;
  selfSuffPct: number;
  capexMUSD: number;
}

const STORAGE_KEY = 'urja_lab_builder_bookmarks_v1';

function loadBookmarks(): ScenarioBookmark[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookmarks(list: ScenarioBookmark[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // ignore quota errors
  }
}

interface BuilderBookmarksPopoverProps {
  current: {
    profileId: string;
    nodes: BuilderNodeRecord[];
    edges: BuilderEdgeRecord[];
    lcoe: number;
    carbonGPerKwh: number;
    efficiencyPct: number;
    selfSuffPct: number;
    capexMUSD: number;
  };
  onRestore: (bm: ScenarioBookmark) => void;
}

export function BuilderBookmarksPopover({ current, onRestore }: BuilderBookmarksPopoverProps) {
  const [open, setOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<ScenarioBookmark[]>(() => loadBookmarks());
  const [draftName, setDraftName] = useState('');
  const [slotAId, setSlotAId] = useState<string>('');
  const [slotBId, setSlotBId] = useState<string>('__current__');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDoc);
    return () => window.removeEventListener('mousedown', onDoc);
  }, [open]);

  const handlePin = () => {
    const clean = draftName.trim() || `Scenario ${bookmarks.length + 1}`;
    const entry: ScenarioBookmark = {
      id: `bm-${Date.now()}`,
      label: clean,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      profileId: current.profileId,
      nodes: current.nodes.map((n) => ({ ...n, params: { ...n.params } })),
      edges: current.edges.map((e) => ({ ...e })),
      lcoe: current.lcoe,
      carbonGPerKwh: current.carbonGPerKwh,
      efficiencyPct: current.efficiencyPct,
      selfSuffPct: current.selfSuffPct,
      capexMUSD: current.capexMUSD,
    };
    const next = [entry, ...bookmarks].slice(0, 20);
    setBookmarks(next);
    saveBookmarks(next);
    setDraftName('');
    setSlotAId(entry.id);
    setSlotBId('__current__');
  };

  const handleDelete = (id: string) => {
    const next = bookmarks.filter((b) => b.id !== id);
    setBookmarks(next);
    saveBookmarks(next);
    if (slotAId === id) setSlotAId(next[0]?.id ?? '');
    if (slotBId === id) setSlotBId('__current__');
  };

  const resolveSlot = (id: string) => {
    if (id === '__current__') {
      return {
        label: 'Current Canvas',
        lcoe: current.lcoe,
        carbonGPerKwh: current.carbonGPerKwh,
        efficiencyPct: current.efficiencyPct,
        selfSuffPct: current.selfSuffPct,
        capexMUSD: current.capexMUSD,
        blocks: current.nodes.length,
        links: current.edges.length,
      };
    }
    const found = bookmarks.find((b) => b.id === id);
    if (!found) return null;
    return {
      label: found.label,
      lcoe: found.lcoe,
      carbonGPerKwh: found.carbonGPerKwh,
      efficiencyPct: found.efficiencyPct,
      selfSuffPct: found.selfSuffPct,
      capexMUSD: found.capexMUSD,
      blocks: found.nodes.length,
      links: found.edges.length,
    };
  };

  const itemA = resolveSlot(slotAId || bookmarks[0]?.id || '');
  const itemB = resolveSlot(slotBId);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
          open
            ? 'border-blue-600 bg-blue-50 text-blue-800'
            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
        }`}
        title="Pin named scenario bookmarks and compare A/B deltas"
      >
        <Bookmark className="h-3 w-3" />
        Snapshots{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
      </button>

      {open && (
        <div className="absolute top-full right-0 z-50 mt-1.5 w-[356px] max-w-[92vw] rounded-xl border border-slate-300 bg-white p-3.5 shadow-2xl text-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900">Scenario Bookmarks &amp; A/B Diff</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePin();
              }}
              placeholder="e.g. Base Case, Extra BESS..."
              className="flex-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handlePin}
              className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Check className="h-3 w-3" />
              Pin
            </button>
          </div>

          {bookmarks.length === 0 ? (
            <p className="rounded border border-dashed border-slate-200 py-4 text-center text-[11px] text-slate-400">
              Pin your current build to track A/B deltas as you iterate.
            </p>
          ) : (
            <>
              <div className="max-h-36 space-y-1 overflow-y-auto lab-scroll pr-0.5">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50/60 px-2 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800">{bm.label}</div>
                      <div className="font-mono text-[9.5px] text-slate-500">
                        ${bm.lcoe.toFixed(0)}/MWh · {bm.carbonGPerKwh} g/kWh · {bm.createdAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onRestore(bm);
                          setOpen(false);
                        }}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:border-blue-400 hover:text-blue-700 cursor-pointer"
                        title="Restore this snapshot"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(bm.id)}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        title="Delete snapshot"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* A/B Diff Table */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={slotAId || bookmarks[0]?.id || ''}
                    onChange={(e) => setSlotAId(e.target.value)}
                    className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[10.5px] font-medium text-slate-800"
                  >
                    {bookmarks.map((b) => (
                      <option key={b.id} value={b.id}>
                        A: {b.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={slotBId}
                    onChange={(e) => setSlotBId(e.target.value)}
                    className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[10.5px] font-medium text-slate-800"
                  >
                    <option value="__current__">B: Current Canvas</option>
                    {bookmarks.map((b) => (
                      <option key={b.id} value={b.id}>
                        B: {b.label}
                      </option>
                    ))}
                  </select>
                </div>

                {itemA && itemB && (
                  <table className="w-full text-[10.5px]">
                    <tbody className="divide-y divide-slate-200/70 font-mono tabular-nums">
                      <DiffRow label="LCOE ($/MWh)" a={itemA.lcoe} b={itemB.lcoe} lowerBetter />
                      <DiffRow label="CO₂ (g/kWh)" a={itemA.carbonGPerKwh} b={itemB.carbonGPerKwh} lowerBetter />
                      <DiffRow label="Avg η (%)" a={itemA.efficiencyPct} b={itemB.efficiencyPct} />
                      <DiffRow label="Self-Suff (%)" a={itemA.selfSuffPct} b={itemB.selfSuffPct} />
                      <DiffRow label="CapEx ($M)" a={itemA.capexMUSD} b={itemB.capexMUSD} lowerBetter />
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DiffRow({
  label,
  a,
  b,
  lowerBetter = false,
}: {
  label: string;
  a: number;
  b: number;
  lowerBetter?: boolean;
}) {
  const delta = b - a;
  const good = lowerBetter ? delta < -0.05 : delta > 0.05;
  const bad = lowerBetter ? delta > 0.05 : delta < -0.05;
  return (
    <tr>
      <td className="py-1 font-sans text-slate-600">{label}</td>
      <td className="py-1 text-right text-slate-500">{a.toFixed(1)}</td>
      <td className="py-1 text-right font-semibold text-slate-800">{b.toFixed(1)}</td>
      <td
        className={`py-1 text-right font-semibold ${
          good ? 'text-teal-700' : bad ? 'text-red-700' : 'text-slate-400'
        }`}
      >
        {delta > 0 ? '+' : ''}
        {delta.toFixed(1)}
      </td>
    </tr>
  );
}
