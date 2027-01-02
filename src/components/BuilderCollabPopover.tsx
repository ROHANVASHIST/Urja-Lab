import { Check, Copy, LogOut, Users } from 'lucide-react';
import { useState } from 'react';
import type { CollabPeer, CollabStatus } from '../physics/collabClient';

interface BuilderCollabPopoverProps {
  status: CollabStatus;
  detail?: string;
  roomId: string;
  peers: CollabPeer[];
  onJoin: (roomId: string, displayName: string) => void;
  onLeave: () => void;
}

function makeRoomCode() {
  return `GRD-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function BuilderCollabPopover({
  status,
  detail,
  roomId,
  peers,
  onJoin,
  onLeave,
}: BuilderCollabPopoverProps) {
  const [open, setOpen] = useState(false);
  const [draftRoom, setDraftRoom] = useState(roomId || makeRoomCode());
  const [draftName, setDraftName] = useState('Operator');
  const [copied, setCopied] = useState(false);

  const isLive = status === 'connected';

  const copyInvite = async () => {
    const code = isLive ? roomId : draftRoom;
    const url = `${window.location.origin}${window.location.pathname}#room=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes.
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
          isLive
            ? 'border-teal-600 bg-teal-50 text-teal-800'
            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
        }`}
        title="Opt-in real-time multi-user grid dispatch room"
      >
        <Users className="h-3 w-3" />
        {isLive ? `Live (${peers.length})` : 'Collab'}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-72 rounded-lg border border-slate-300 bg-white p-3.5 shadow-xl text-xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <div className="font-semibold text-slate-900">Grid Dispatch Room</div>
              <div className="text-[10.5px] text-slate-500">
                {isLive
                  ? `Connected to ${roomId}`
                  : status === 'connecting'
                    ? detail ?? 'Connecting…'
                    : status === 'error'
                      ? detail ?? 'Offline'
                      : 'Opt-in live topology sync'}
              </div>
            </div>
            <span
              className={`font-mono text-[9.5px] font-semibold uppercase ${
                isLive ? 'text-teal-700' : status === 'error' ? 'text-red-700' : 'text-slate-500'
              }`}
            >
              {isLive ? '● Live' : status === 'connecting' ? '…' : 'Idle'}
            </span>
          </div>

          {!isLive ? (
            <div className="mt-2.5 space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-medium text-slate-600">Room Code</span>
                <input
                  type="text"
                  value={draftRoom}
                  onChange={(e) => setDraftRoom(e.target.value.toUpperCase())}
                  placeholder="GRD-XXXX"
                  className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-medium text-slate-600">Your Label</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Operator"
                  className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => onJoin(draftRoom || makeRoomCode(), draftName || 'Operator')}
                className="w-full rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                Join / Host Live Room
              </button>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2.5">
              <div className="space-y-1">
                <div className="text-[10.5px] font-medium text-slate-500">
                  Participants ({peers.length})
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto">
                  {peers.map((p) => (
                    <div
                      key={p.peerId}
                      className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-2 py-1 text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 font-medium text-slate-800">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        {p.name}
                      </span>
                      <span className="font-mono text-[9.5px] text-slate-400">
                        {p.selectedNodeId ? 'Editing' : 'Viewing'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={copyInvite}
                  className="inline-flex items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3 text-teal-700" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Invite URL'}
                </button>
                <button
                  type="button"
                  onClick={onLeave}
                  className="inline-flex items-center justify-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  Leave
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
