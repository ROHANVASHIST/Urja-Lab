import { Keyboard, X } from 'lucide-react';
import { useEffect } from 'react';

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'Global',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], label: 'Open Command Palette' },
      { keys: ['?'], label: 'Open Keyboard Shortcuts Cheatsheet' },
      { keys: ['Esc'], label: 'Close active modal or clear selection' },
    ],
  },
  {
    title: '3D Lab Viewport',
    items: [
      { keys: ['Space'], label: 'Play / Pause simulation' },
      { keys: ['C'], label: 'Toggle Cutaway shell' },
      { keys: ['E'], label: 'Toggle Exploded View (0% / 75%)' },
      { keys: ['F'], label: 'Toggle energy flow streamlines' },
      { keys: ['A'], label: 'Toggle 3D directional flow arrows' },
      { keys: ['P'], label: 'Toggle world-space annotation pins' },
      { keys: ['T'], label: 'Toggle Thermal field overlay' },
      { keys: ['S'], label: 'Toggle Mechanical Stress overlay' },
      { keys: ['D'], label: 'Toggle Dual 3D side-by-side compare' },
      { keys: ['1 – 4'], label: 'Camera presets (Iso, Front, Top, Close)' },
      { keys: ['R'], label: 'Reset camera view' },
      { keys: ['H'], label: 'Show / Hide bottom playback dock' },
    ],
  },
  {
    title: 'Network Builder',
    items: [
      { keys: ['Drag canvas'], label: 'Marquee box multi-select blocks' },
      { keys: ['Shift', 'Click'], label: 'Add / remove block from selection' },
      { keys: ['Ctrl / ⌘', 'Z'], label: 'Undo topology change' },
      { keys: ['Ctrl / ⌘', 'Shift', 'Z'], label: 'Redo topology change' },
      { keys: ['Delete'], label: 'Delete selected block(s) or link' },
      { keys: ['Esc'], label: 'Cancel wire or clear multi-selection' },
    ],
  },
];

interface KeyboardShortcutsModalProps {
  onClose: () => void;
}

export function KeyboardShortcutsModal({ onClose }: KeyboardShortcutsModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Keyboard shortcuts cheatsheet"
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">Keyboard Shortcuts</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close keyboard shortcuts"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="lab-scroll grid max-h-[70vh] grid-cols-1 gap-5 overflow-y-auto p-5 sm:grid-cols-2">
          {GROUPS.map((grp) => (
            <section key={grp.title} className={grp.title === '3D Lab Viewport' ? 'sm:row-span-2' : ''}>
              <h3 className="mb-2 border-b border-slate-100 pb-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                {grp.title}
              </h3>
              <ul className="space-y-1.5">
                {grp.items.map((item) => (
                  <li
                    key={`${grp.title}-${item.label}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <span key={k} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-[10px] text-slate-400">+</span>}
                          <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800 shadow-[0_1px_0_rgba(15,23,42,0.08)] whitespace-nowrap">
                            {k}
                          </kbd>
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-2 text-[10.5px] text-slate-500">
          <span>Shortcuts are ignored while typing inside text inputs or selectors.</span>
          <span className="font-mono">Press Esc to close</span>
        </div>
      </div>
    </div>
  );
}
