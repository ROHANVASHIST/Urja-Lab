import {
  Activity,
  Box,
  Columns2,
  Compass,
  Cpu,
  Layers,
  MapPin,
  Search,
  Scissors,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SYSTEM_LIST } from '../physics/catalogue';
import type { SystemId } from '../physics/types';

export interface CommandPaletteAction {
  id: string;
  label: string;
  group: 'Navigation' | 'Lab Actions' | 'Energy Systems';
  detail?: string;
  keywords?: string;
  onRun: () => void;
}

interface CommandPaletteModalProps {
  onClose: () => void;
  onNavigate: (view: 'landing' | 'library' | 'lab' | 'builder' | 'compare' | 'validation') => void;
  onSelectSystem: (systemId: SystemId) => void;
  onLabAction: (
    action:
      | 'cutaway'
      | 'explode'
      | 'pins'
      | 'arrows'
      | 'dual3d'
      | 'thermal'
      | 'stress'
      | 'preset-iso'
      | 'preset-front'
      | 'preset-top'
      | 'preset-close',
  ) => void;
}

export function CommandPaletteModal({
  onClose,
  onNavigate,
  onSelectSystem,
  onLabAction,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allActions = useMemo<CommandPaletteAction[]>(() => {
    const nav: CommandPaletteAction[] = [
      { id: 'nav-lab', label: 'Open 3D Lab', group: 'Navigation', detail: 'Real-time simulation viewport', onRun: () => onNavigate('lab') },
      { id: 'nav-builder', label: 'Open Network Builder', group: 'Navigation', detail: 'Multi-node wiring & grid studies', onRun: () => onNavigate('builder') },
      { id: 'nav-library', label: 'Browse System Library', group: 'Navigation', detail: 'All 30 energy models', onRun: () => onNavigate('library') },
      { id: 'nav-compare', label: 'Open System Compare', group: 'Navigation', detail: 'Side-by-side physics comparison', onRun: () => onNavigate('compare') },
      { id: 'nav-validation', label: 'Open Validation Suite', group: 'Navigation', detail: 'First-law & benchmark audits', onRun: () => onNavigate('validation') },
      { id: 'nav-landing', label: 'Return to Home', group: 'Navigation', detail: 'Overview & hero previews', onRun: () => onNavigate('landing') },
    ];

    const lab: CommandPaletteAction[] = [
      { id: 'lab-dual', label: 'Toggle Dual 3D Compare', group: 'Lab Actions', detail: 'Side-by-side 3D viewports', keywords: 'split compare', onRun: () => onLabAction('dual3d') },
      { id: 'lab-explode', label: 'Toggle Exploded View', group: 'Lab Actions', detail: 'Expand subsystem assemblies', keywords: 'assembly apart', onRun: () => onLabAction('explode') },
      { id: 'lab-cutaway', label: 'Toggle Cutaway Shell', group: 'Lab Actions', detail: 'Cross-section housing', keywords: 'section inside', onRun: () => onLabAction('cutaway') },
      { id: 'lab-arrows', label: 'Toggle 3D Flow Arrows', group: 'Lab Actions', detail: 'Directional energy chevrons', onRun: () => onLabAction('arrows') },
      { id: 'lab-pins', label: 'Toggle Annotation Pins', group: 'Lab Actions', detail: 'World-space component labels', onRun: () => onLabAction('pins') },
      { id: 'lab-thermal', label: 'Toggle Thermal Field Overlay', group: 'Lab Actions', detail: 'Temperature heatmap', onRun: () => onLabAction('thermal') },
      { id: 'lab-stress', label: 'Toggle Stress Field Overlay', group: 'Lab Actions', detail: 'Mechanical load map', onRun: () => onLabAction('stress') },
      { id: 'cam-iso', label: 'Camera Preset: Isometric', group: 'Lab Actions', keywords: 'view reset', onRun: () => onLabAction('preset-iso') },
      { id: 'cam-front', label: 'Camera Preset: Front Elevation', group: 'Lab Actions', onRun: () => onLabAction('preset-front') },
      { id: 'cam-top', label: 'Camera Preset: Top Plan', group: 'Lab Actions', onRun: () => onLabAction('preset-top') },
      { id: 'cam-close', label: 'Camera Preset: Close-Up', group: 'Lab Actions', onRun: () => onLabAction('preset-close') },
    ];

    const systems: CommandPaletteAction[] = SYSTEM_LIST.map((s) => ({
      id: `sys-${s.id}`,
      label: s.name,
      group: 'Energy Systems',
      detail: s.family,
      keywords: `${s.shortName} ${s.id} ${s.family}`,
      onRun: () => onSelectSystem(s.id),
    }));

    return [...nav, ...lab, ...systems];
  }, [onLabAction, onNavigate, onSelectSystem]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allActions.slice(0, 22);
    return allActions
      .filter((a) => `${a.label} ${a.detail ?? ''} ${a.group} ${a.keywords ?? ''}`.toLowerCase().includes(q))
      .slice(0, 28);
  }, [allActions, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        filtered[activeIdx].onRun();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx, filtered, onClose]);

  const groupIcon = (item: CommandPaletteAction) => {
    if (item.id === 'lab-dual') return <Columns2 className="h-3.5 w-3.5 text-blue-700" />;
    if (item.id === 'lab-explode') return <Layers className="h-3.5 w-3.5 text-blue-700" />;
    if (item.id === 'lab-cutaway') return <Scissors className="h-3.5 w-3.5 text-blue-700" />;
    if (item.id === 'lab-pins') return <MapPin className="h-3.5 w-3.5 text-blue-700" />;
    if (item.id.startsWith('cam-')) return <Compass className="h-3.5 w-3.5 text-teal-700" />;
    if (item.group === 'Lab Actions') return <SlidersHorizontal className="h-3.5 w-3.5 text-slate-600" />;
    if (item.group === 'Navigation') return <Activity className="h-3.5 w-3.5 text-slate-700" />;
    return <Box className="h-3.5 w-3.5 text-slate-500" />;
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-900/40 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Command palette"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any system, Lab view, camera preset, or tool..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="lab-scroll max-h-[56vh] overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-xs text-slate-500">
              <Cpu className="mb-2 h-5 w-5 text-slate-300" />
              No commands match &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIdx;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <div key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      item.onRun();
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      active ? 'bg-blue-50 text-blue-900' : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {groupIcon(item)}
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    {item.detail && (
                      <span className="shrink-0 truncate text-[10.5px] text-slate-400">
                        {item.detail}
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-1.5 text-[10px] text-slate-500">
          <span>Use &uarr;&darr; to navigate &middot; Enter to run &middot; Esc to close</span>
          <span className="font-mono">{filtered.length} shown</span>
        </div>
      </div>
    </div>
  );
}
