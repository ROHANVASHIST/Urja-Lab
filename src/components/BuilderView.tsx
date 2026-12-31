import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  canConnectPorts,
  defaultParamsForSystem,
  evaluateBuilderNetwork,
  getNodePorts,
  PORT_TYPE_META,
  STARTER_BLUEPRINTS,
} from '../physics/builderEngine';
import { SYSTEM_LIST, SYSTEM_MODULES } from '../physics/catalogue';
import {
  BuilderEdgeRecord,
  BuilderNodeRecord,
  loadSavedTopologies,
  persistSavedTopologies,
  SavedBuilderTopology,
} from '../physics/storage';
import { PortDef, PortType, SystemId } from '../physics/types';

interface BuilderViewProps {
  onOpenSystemInLab: (systemId: SystemId, params?: Record<string, number>) => void;
}

const NODE_WIDTH = 228;
const PORT_ROW_START = 74;
const PORT_ROW_HEIGHT = 24;

function getPortAnchor(node: BuilderNodeRecord, port: PortDef, isLeft: boolean): { x: number; y: number } {
  const all = getNodePorts(node.systemId);
  const idx = Math.max(0, all.findIndex((p) => p.id === port.id));
  return {
    x: node.x + (isLeft ? 0 : NODE_WIDTH),
    y: node.y + PORT_ROW_START + idx * PORT_ROW_HEIGHT + 10,
  };
}

export function BuilderView({ onOpenSystemInLab }: BuilderViewProps) {
  const [topologyName, setTopologyName] = useState(STARTER_BLUEPRINTS[0].name);
  const [nodes, setNodes] = useState<BuilderNodeRecord[]>(() =>
    STARTER_BLUEPRINTS[0].nodes.map((n) => ({ ...n, params: { ...n.params } })),
  );
  const [edges, setEdges] = useState<BuilderEdgeRecord[]>(() =>
    STARTER_BLUEPRINTS[0].edges.map((e) => ({ ...e })),
  );
  const [savedTopologies, setSavedTopologies] = useState<SavedBuilderTopology[]>(() => loadSavedTopologies());

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(STARTER_BLUEPRINTS[0].nodes[0]?.id ?? null);
  const [pendingWire, setPendingWire] = useState<{ nodeId: string; port: PortDef } | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);
  const [search, setSearch] = useState('');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ nodeId: string; dx: number; dy: number } | null>(null);

  const network = useMemo(() => evaluateBuilderNetwork(nodes, edges), [nodes, edges]);
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  const showNotice = (tone: 'info' | 'warn', text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  };

  const handleLoadTopology = (bp: SavedBuilderTopology) => {
    setTopologyName(bp.name);
    setNodes(bp.nodes.map((n) => ({ ...n, params: { ...n.params } })));
    setEdges(bp.edges.map((e) => ({ ...e })));
    setSelectedNodeId(bp.nodes[0]?.id ?? null);
    setPendingWire(null);
    showNotice('info', `Loaded "${bp.name}"`);
  };

  const handleSaveTopology = () => {
    const cleanName = topologyName.trim() || `Custom Build ${savedTopologies.length + 1}`;
    const rec: SavedBuilderTopology = {
      id: `topo-${Date.now()}`,
      name: cleanName,
      description: `${nodes.length} blocks · ${edges.length} typed connections`,
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      nodes: nodes.map((n) => ({ ...n, params: { ...n.params } })),
      edges: edges.map((e) => ({ ...e })),
    };
    const next = [rec, ...savedTopologies.filter((t) => t.name !== cleanName)].slice(0, 25);
    setSavedTopologies(next);
    persistSavedTopologies(next);
    showNotice('info', `Saved "${cleanName}" to browser storage`);
  };

  const handleDeleteSavedTopology = (id: string) => {
    const next = savedTopologies.filter((t) => t.id !== id);
    setSavedTopologies(next);
    persistSavedTopologies(next);
  };

  const handleAddBlock = (systemId: SystemId) => {
    const mod = SYSTEM_MODULES[systemId];
    const offset = (nodes.length % 6) * 28;
    const node: BuilderNodeRecord = {
      id: `n-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      systemId,
      label: mod.shortName,
      x: 160 + offset,
      y: 90 + offset,
      params: defaultParamsForSystem(systemId),
    };
    setNodes((prev) => [...prev, node]);
    setSelectedNodeId(node.id);
    showNotice('info', `Added ${mod.name} block`);
  };

  const handleDeleteNode = (nodeId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    if (pendingWire?.nodeId === nodeId) setPendingWire(null);
  };

  const handleDeleteEdge = (edgeId: string) => {
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
  };

  const handlePortClick = (nodeId: string, port: PortDef) => {
    if (!pendingWire) {
      setPendingWire({ nodeId, port });
      showNotice(
        'info',
        `Select a compatible ${PORT_TYPE_META[port.type].label} port to complete the connection (click canvas to cancel)`,
      );
      return;
    }

    if (pendingWire.nodeId === nodeId && pendingWire.port.id === port.id) {
      setPendingWire(null);
      return;
    }

    // Try forward direction, then reverse if user clicked input before output
    let check = canConnectPorts(pendingWire.nodeId, pendingWire.port, nodeId, port);
    let fromNodeId = pendingWire.nodeId;
    let fromPort = pendingWire.port;
    let toNodeId = nodeId;
    let toPort = port;

    if (!check.ok) {
      const rev = canConnectPorts(nodeId, port, pendingWire.nodeId, pendingWire.port);
      if (rev.ok) {
        check = rev;
        fromNodeId = nodeId;
        fromPort = port;
        toNodeId = pendingWire.nodeId;
        toPort = pendingWire.port;
      }
    }

    if (!check.ok) {
      showNotice('warn', check.reason ?? 'Incompatible port connection');
      setPendingWire(null);
      return;
    }

    const exists = edges.some(
      (e) =>
        e.fromNodeId === fromNodeId &&
        e.fromPortId === fromPort.id &&
        e.toNodeId === toNodeId &&
        e.toPortId === toPort.id,
    );
    if (!exists) {
      setEdges((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          fromNodeId,
          fromPortId: fromPort.id,
          toNodeId,
          toPortId: toPort.id,
          portType: fromPort.type,
        },
      ]);
      showNotice('info', `Connected ${PORT_TYPE_META[fromPort.type].label} link`);
    }
    setPendingWire(null);
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: BuilderNodeRecord) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    setSelectedNodeId(node.id);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      nodeId: node.id,
      dx: e.clientX - rect.left + (canvasRef.current?.scrollLeft ?? 0) - node.x,
      dy: e.clientY - rect.top + (canvasRef.current?.scrollTop ?? 0) - node.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleNodePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.max(16, e.clientX - rect.left + canvasRef.current.scrollLeft - dragRef.current.dx);
    const ny = Math.max(16, e.clientY - rect.top + canvasRef.current.scrollTop - dragRef.current.dy);
    const id = dragRef.current.nodeId;
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, x: nx, y: ny } : n)));
  };

  const handleNodePointerUp = () => {
    dragRef.current = null;
  };

  const filteredSystems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SYSTEM_LIST;
    return SYSTEM_LIST.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.shortName.toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <div className="flex h-full w-full flex-col bg-[#f4f6f9] overflow-hidden">
      {/* Top Builder Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <input
            type="text"
            value={topologyName}
            onChange={(e) => setTopologyName(e.target.value)}
            aria-label="Custom system topology name"
            className="w-56 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveTopology}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <Bookmark className="h-3.5 w-3.5" />
            Save Build
          </button>
          <button
            type="button"
            onClick={() => {
              setNodes([]);
              setEdges([]);
              setSelectedNodeId(null);
              setPendingWire(null);
            }}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Clear Canvas
          </button>
        </div>

        {/* Live Coupled Network Summary */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-slate-500">Blocks </span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">{network.totalBlocks}</span>
          </div>
          <div>
            <span className="text-slate-500">Links </span>
            <span className="font-mono font-semibold tabular-nums text-blue-700">{network.totalEdges}</span>
          </div>
          <div>
            <span className="text-slate-500">Avg η </span>
            <span className="font-mono font-semibold tabular-nums text-teal-700">
              {network.efficiencyPct.toFixed(1)}%
            </span>
          </div>
          <div>
            <span className="text-slate-500">Open Ports </span>
            <span className="font-mono font-semibold tabular-nums text-slate-700">
              {network.unconnectedPorts}
            </span>
          </div>
        </div>
      </div>

      {/* Port Type Legend */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-600">Typed Ports:</span>
          {(Object.keys(PORT_TYPE_META) as PortType[]).map((pt) => (
            <span key={pt} className="inline-flex items-center gap-1.5 text-slate-700">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: PORT_TYPE_META[pt].color }}
              />
              {PORT_TYPE_META[pt].label}
            </span>
          ))}
        </div>
        {notice && (
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              notice.tone === 'warn' ? 'text-amber-800' : 'text-blue-700'
            }`}
          >
            {notice.tone === 'warn' && <AlertTriangle className="h-3 w-3" />}
            {notice.text}
          </span>
        )}
      </div>

      {/* Main 3-Pane Builder Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Palette: Blueprints, Saved Builds & All 30 System Blocks */}
        <aside className="lab-scroll flex w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Starter Blueprints
          </div>
          <div className="mt-2 space-y-1.5">
            {STARTER_BLUEPRINTS.map((bp) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => handleLoadTopology(bp)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-900">{bp.name}</div>
                <div className="mt-0.5 text-[10.5px] leading-snug text-slate-500">{bp.description}</div>
              </button>
            ))}
          </div>

          {savedTopologies.length > 0 && (
            <div className="mt-4 border-t border-slate-200 pt-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <FolderOpen className="h-3.5 w-3.5" />
                Saved Builds ({savedTopologies.length})
              </div>
              <div className="mt-2 space-y-1.5">
                {savedTopologies.map((bp) => (
                  <div
                    key={bp.id}
                    className="flex items-center justify-between gap-1 rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadTopology(bp)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="truncate font-semibold text-slate-800">{bp.name}</div>
                      <div className="text-[9.5px] text-slate-400">{bp.description}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedTopology(bp.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      title="Delete saved build"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 border-t border-slate-200 pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Add System Block (30)
            </div>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search systems..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="mt-2 space-y-1">
              {filteredSystems.map((sys) => (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => handleAddBlock(sys.id)}
                  className="flex w-full items-center justify-between gap-2 rounded border border-slate-100 bg-white px-2.5 py-1.5 text-left text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50 cursor-pointer"
                >
                  <span className="truncate font-medium">{sys.name}</span>
                  <Plus className="h-3 w-3 shrink-0 text-blue-700" />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center Interactive Typed-Port Node Canvas */}
        <div
          ref={canvasRef}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingWire(null);
          }}
          className="lab-scroll relative flex-1 overflow-auto bg-[#eaeff4]"
          style={{
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="relative h-[860px] w-[1240px]">
            {/* Curved Typed Flow Edges */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {edges.map((edge) => {
                const srcNode = nodes.find((n) => n.id === edge.fromNodeId);
                const dstNode = nodes.find((n) => n.id === edge.toNodeId);
                if (!srcNode || !dstNode) return null;
                const srcPort = getNodePorts(srcNode.systemId).find((p) => p.id === edge.fromPortId);
                const dstPort = getNodePorts(dstNode.systemId).find((p) => p.id === edge.toPortId);
                if (!srcPort || !dstPort) return null;

                const a = getPortAnchor(srcNode, srcPort, false);
                const b = getPortAnchor(dstNode, dstPort, true);
                const dx = Math.max(70, Math.abs(b.x - a.x) * 0.5);
                const pathD = `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
                const meta = PORT_TYPE_META[edge.portType];
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                const edgeEval = network.edgeResults[edge.id];

                return (
                  <g key={edge.id}>
                    <path d={pathD} fill="none" stroke={meta.color} strokeWidth={2.5} strokeOpacity={0.85} />
                    <circle cx={b.x} cy={b.y} r={4} fill={meta.color} />
                    <foreignObject x={mx - 48} y={my - 11} width={96} height={24} className="overflow-visible">
                      <div className="pointer-events-auto flex items-center justify-center gap-1 rounded border border-slate-200 bg-white/95 px-1.5 py-0.5 text-[9.5px] font-semibold shadow-xs whitespace-nowrap">
                        <span style={{ color: meta.color }}>{meta.label}</span>
                        {edgeEval && (
                          <span className="font-mono text-slate-600">
                            {edgeEval.transferMagnitude.toFixed(1)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteEdge(edge.id)}
                          className="ml-0.5 text-slate-400 hover:text-red-700 cursor-pointer"
                          title="Disconnect link"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </foreignObject>
                  </g>
                );
              })}
            </svg>

            {/* Draggable System Blocks */}
            {nodes.map((node) => {
              const mod = SYSTEM_MODULES[node.systemId];
              const ports = getNodePorts(node.systemId);
              const nr = network.nodeResults[node.id];
              const selected = selectedNodeId === node.id;

              return (
                <div
                  key={node.id}
                  style={{ left: node.x, top: node.y, width: NODE_WIDTH }}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  onPointerMove={handleNodePointerMove}
                  onPointerUp={handleNodePointerUp}
                  className={`absolute rounded-lg border bg-white shadow-sm select-none cursor-grab active:cursor-grabbing ${
                    selected ? 'border-blue-700 ring-2 ring-blue-600/20' : 'border-slate-300'
                  }`}
                >
                  {/* Node Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">{node.label}</div>
                      <div className="truncate text-[10px] text-slate-500">{mod.shortName} · v{mod.version}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteNode(node.id)}
                      className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      title="Remove block"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Live Primary Metric */}
                  <div className="flex items-baseline justify-between bg-slate-50/80 px-3 py-1.5 text-[10.5px]">
                    <span className="text-slate-500 truncate">{nr?.primaryLabel ?? 'Output'}</span>
                    <span className="font-mono font-semibold tabular-nums text-blue-700 shrink-0 ml-1">
                      {nr?.primaryValue ?? '—'}
                    </span>
                  </div>

                  {/* Typed Port Rows */}
                  <div className="py-1.5">
                    {ports.map((port) => {
                      const meta = PORT_TYPE_META[port.type];
                      const isPending =
                        pendingWire?.nodeId === node.id && pendingWire.port.id === port.id;
                      const compatCheck =
                        pendingWire && !isPending
                          ? canConnectPorts(pendingWire.nodeId, pendingWire.port, node.id, port).ok ||
                            canConnectPorts(node.id, port, pendingWire.nodeId, pendingWire.port).ok
                          : false;
                      const dirTxt =
                        port.direction === 'in' ? 'IN' : port.direction === 'out' ? 'OUT' : 'BI';

                      return (
                        <button
                          key={port.id}
                          type="button"
                          onClick={() => handlePortClick(node.id, port)}
                          className={`flex h-6 w-full items-center justify-between gap-2 px-2.5 text-[10.5px] transition-colors cursor-pointer ${
                            isPending
                              ? 'bg-blue-100 font-semibold'
                              : compatCheck
                                ? 'bg-teal-50 hover:bg-teal-100'
                                : 'hover:bg-slate-50'
                          }`}
                          title={`${port.label} (${meta.label}, ${dirTxt}, ${port.unit})`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white"
                              style={{ backgroundColor: meta.color }}
                            />
                            <span className="truncate text-slate-700">{port.label}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[9.5px] uppercase text-slate-400">
                            {dirTxt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {nodes.length === 0 && (
              <div className="pointer-events-none flex h-full w-full items-center justify-center text-sm text-slate-500">
                Pick a starter blueprint or add system blocks from the left palette to begin wiring.
              </div>
            )}
          </div>
        </div>

        {/* Right Block Inspector */}
        <aside className="lab-scroll flex w-72 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white p-4">
          {selectedNode ? (() => {
            const mod = SYSTEM_MODULES[selectedNode.systemId];
            const nr = network.nodeResults[selectedNode.id];
            return (
              <div className="space-y-4">
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-blue-700">
                    Selected Block
                  </div>
                  <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{mod.name}</h3>
                  <button
                    type="button"
                    onClick={() => onOpenSystemInLab(selectedNode.systemId, selectedNode.params)}
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Open in 3D Lab
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Live Block Headline Metrics */}
                {nr && (
                  <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                    {nr.output.headline.slice(0, 4).map((m) => (
                      <div key={m.id}>
                        <div className="text-[9.5px] text-slate-500 truncate">{m.label}</div>
                        <div className="font-mono font-semibold tabular-nums text-slate-900">
                          {m.value.toFixed(m.precision ?? 1)}{' '}
                          <span className="text-[9.5px] font-normal text-slate-500">
                            {m.unit === '—' ? '' : m.unit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Live Parameter Tuning */}
                <div className="space-y-3 border-t border-slate-200 pt-3">
                  <div className="text-xs font-semibold text-slate-800">Tune Block Parameters</div>
                  {mod.parameters.slice(0, 5).map((p) => {
                    const val = selectedNode.params[p.id] ?? p.defaultValue;
                    return (
                      <div key={p.id} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-slate-700">{p.label}</span>
                          <span className="shrink-0 font-mono tabular-nums text-slate-900">
                            {val} {p.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          value={val}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === selectedNode.id
                                  ? { ...n, params: { ...n.params, [p.id]: nextVal } }
                                  : n,
                              ),
                            );
                          }}
                          className="w-full accent-blue-700 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Network Warnings */}
                {network.warnings.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-200 pt-3">
                    <div className="text-xs font-semibold text-amber-800">Sizing Notices</div>
                    {network.warnings.map((w, i) => (
                      <div
                        key={i}
                        className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10.5px] leading-snug text-amber-900"
                      >
                        {w}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })() : (
            <div className="text-xs text-slate-500">
              Select a block on the canvas to adjust its live parameters, view energy outputs, or open it in the full 3D Lab.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
