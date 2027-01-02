import {
  Activity,
  AlignLeft,
  AlignStartHorizontal,
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Bookmark,
  Columns2,
  Copy,
  DollarSign,
  Download,
  FileText,
  FolderOpen,
  Grid,
  Grid3x3,
  LayoutGrid,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  Undo2,
  Upload,
  X,
  ZapOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyAutoSizingSuggestions,
  computeAutoSizingSuggestions,
  computeZeroDeficitSizingPlan,
  encodeTopologyHash,
  getProfiledNodeParams,
  getWeatherProfile,
  simulateBuilder24h,
} from '../physics/builderDispatch';
import {
  autoLayoutTopology,
  canConnectPorts,
  defaultParamsForSystem,
  evaluateBuilderNetwork,
  generateNetworkCsv,
  getNodePorts,
  PORT_TYPE_META,
  STARTER_BLUEPRINTS,
} from '../physics/builderEngine';
import { SYSTEM_LIST, SYSTEM_MODULES } from '../physics/catalogue';
import {
  BuilderEdgeRecord,
  BuilderNodeRecord,
  loadCustomWeatherProfiles,
  loadSavedTopologies,
  loadStoredEconAssumptions,
  persistCustomWeatherProfiles,
  persistEconAssumptions,
  persistSavedTopologies,
  SavedBuilderTopology,
  StoredCustomProfile,
} from '../physics/storage';
import {
  DEFAULT_ECON_ASSUMPTIONS,
  EconomicAssumptions,
  evaluateNetworkEconomics,
} from '../physics/technoEconomics';
import { PortDef, PortType, SystemId } from '../physics/types';
import { Suspense } from 'react';
import { lazyRetry } from '../utils/lazyRetry';
import { DispatchWorkerPool } from '../physics/dispatchClient';
import { BuilderCollabClient, CollabPeer, CollabStatus } from '../physics/collabClient';
import { BuilderCollabPopover } from './BuilderCollabPopover';
import { BuilderCompareModal } from './BuilderCompareModal';
import { BuilderDispatchDock } from './BuilderDispatchDock';
import { BuilderEconomicsModal, EconomicsModalTab } from './BuilderEconomicsModal';
import { BuilderFlowCanvas, FlowParticleEdge } from './BuilderFlowCanvas';
import { BuilderGlobalTab } from './BuilderGlobalTab';
import { BuilderNodeQuickCard } from './BuilderNodeQuickCard';
import { BuilderReportModal } from './BuilderReportModal';
import { BuilderSplitInspectorDrawer } from './BuilderSplitInspectorDrawer';
import { BuilderWiringDock } from './BuilderWiringDock';

import { BuilderBookmarksPopover, ScenarioBookmark } from './BuilderBookmarksPopover';
import { BuilderOptimizerModal } from './BuilderOptimizerModal';
import { BuilderStressDrawer } from './BuilderStressDrawer';
import { generateBuilderSchematicSvg } from '../physics/exportSchematicSvg';
import type { StressCascadeResult } from '../physics/stressScenarios';

const BuilderGridStudyModal = lazyRetry(() =>
  import('./BuilderGridStudyModal').then((m) => ({ default: m.BuilderGridStudyModal })),
);

interface BuilderViewProps {
  onOpenSystemInLab: (systemId: SystemId, params?: Record<string, number>) => void;
  initialTopology?: SavedBuilderTopology | null;
}

interface SnapshotState {
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
}

const NODE_WIDTH = 232;
const PORT_ROW_START = 84;
const PORT_ROW_HEIGHT = 24;
const GRID_STEP = 20;

function snap(val: number, enabled: boolean): number {
  return enabled ? Math.round(val / GRID_STEP) * GRID_STEP : Math.round(val);
}

function getPortAnchor(node: BuilderNodeRecord, port: PortDef, isLeft: boolean): { x: number; y: number } {
  const all = getNodePorts(node.systemId);
  const idx = Math.max(0, all.findIndex((p) => p.id === port.id));
  return {
    x: node.x + (isLeft ? 0 : NODE_WIDTH),
    y: node.y + PORT_ROW_START + idx * PORT_ROW_HEIGHT + 12,
  };
}

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function BuilderView({ onOpenSystemInLab, initialTopology }: BuilderViewProps) {
  const seedTopo = initialTopology ?? STARTER_BLUEPRINTS[0];
  const [topologyName, setTopologyName] = useState(seedTopo.name);
  const [nodes, setNodes] = useState<BuilderNodeRecord[]>(() =>
    seedTopo.nodes.map((n) => ({ ...n, params: { ...n.params } })),
  );
  const [edges, setEdges] = useState<BuilderEdgeRecord[]>(() =>
    seedTopo.edges.map((e) => ({ ...e })),
  );
  const [savedTopologies, setSavedTopologies] = useState<SavedBuilderTopology[]>(() => loadSavedTopologies());

  // Undo / redo history stacks
  const [undoStack, setUndoStack] = useState<SnapshotState[]>([]);
  const [redoStack, setRedoStack] = useState<SnapshotState[]>([]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(seedTopo.nodes[0]?.id ?? null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(() =>
    seedTopo.nodes[0]?.id ? [seedTopo.nodes[0].id] : [],
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'selection' | 'network' | 'global'>('selection');
  const [quickCardNodeId, setQuickCardNodeId] = useState<string | null>(null);
  const [splitDrawerOpen, setSplitDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
  );
  const [inspectorPanelOpen, setInspectorPanelOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
  );
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const [pendingWire, setPendingWire] = useState<{ nodeId: string; port: PortDef } | null>(null);
  const [mouseWorld, setMouseWorld] = useState<{ x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [portFilter, setPortFilter] = useState<PortType | 'all'>('all');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [animateFlows, setAnimateFlows] = useState(true);
  const [zoom, setZoom] = useState(1);

  // 24-hour weather & demand dispatch state
  const [profileId, setProfileId] = useState<string>('summer-peak');
  const [customProfiles, setCustomProfiles] = useState<StoredCustomProfile[]>(() =>
    loadCustomWeatherProfiles(),
  );
  const [dispatchHour, setDispatchHour] = useState(12);
  const [dispatchPlaying, setDispatchPlaying] = useState(false);
  const [dispatchSpeed, setDispatchSpeed] = useState<1 | 2 | 4>(1);
  const [dispatchDockOpen, setDispatchDockOpen] = useState(true);

  // Techno-economics assumptions & modal state
  const [econAssumptions, setEconAssumptions] = useState<EconomicAssumptions>(() =>
    loadStoredEconAssumptions(DEFAULT_ECON_ASSUMPTIONS),
  );
  const [econModalOpen, setEconModalOpen] = useState(false);
  const [econModalTab, setEconModalTab] = useState<EconomicsModalTab>('economics');
  const [gridStudyOpen, setGridStudyOpen] = useState(false);

  // Compare, Report & Stress Test drawer
  const [compareOpen, setCompareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [optimizerOpen, setOptimizerOpen] = useState(false);
  const [stressOpen, setStressOpen] = useState(false);
  const [stressHighlight, setStressHighlight] = useState<StressCascadeResult | null>(null);
  const [stressBaseline, setStressBaseline] = useState<{
    nodes: BuilderNodeRecord[];
    edges: BuilderEdgeRecord[];
  } | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const zeroDeficitPanelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    offsets: Array<{ id: string; x: number; y: number }>;
    pushedHistory: boolean;
  } | null>(null);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Viewport rect for LOD & particle culling
  const [viewportRect, setViewportRect] = useState({ minX: 0, minY: 0, maxX: 1600, maxY: 1000 });

  // Opt-in real-time collaboration state
  const [collabStatus, setCollabStatus] = useState<CollabStatus>('disconnected');
  const [collabDetail, setCollabDetail] = useState<string | undefined>(undefined);
  const [collabRoomId, setCollabRoomId] = useState('');
  const [collabPeers, setCollabPeers] = useState<CollabPeer[]>([]);
  const collabRef = useRef<BuilderCollabClient | null>(null);
  const applyingRemoteRef = useRef(false);

  // Worker pool (lazily spawned ONLY while mounted in Builder)
  const workerPoolRef = useRef<DispatchWorkerPool | null>(null);
  useEffect(() => {
    const pool = new DispatchWorkerPool();
    workerPoolRef.current = pool;
    return () => {
      pool.dispose();
      workerPoolRef.current = null;
      collabRef.current?.disconnect();
      collabRef.current = null;
    };
  }, []);

  const weatherProfile = useMemo(
    () => getWeatherProfile(profileId, customProfiles),
    [customProfiles, profileId],
  );
  const syncDispatchSim = useMemo(
    () => simulateBuilder24h(nodes, edges, weatherProfile),
    [edges, nodes, weatherProfile],
  );
  const [workerDispatchSim, setWorkerDispatchSim] = useState<ReturnType<typeof simulateBuilder24h> | null>(null);
  useEffect(() => {
    let cancelled = false;
    const pool = workerPoolRef.current;
    if (!pool) return;
    // Use IndexedDB cache + Worker pool for heavy multi-node networks (≥ 6 nodes)
    if (nodes.length >= 6) {
      void pool.simulate24hCached(nodes, edges, weatherProfile).then(({ sim }) => {
        if (!cancelled) setWorkerDispatchSim(sim);
      });
    } else {
      setWorkerDispatchSim(null);
    }
    return () => {
      cancelled = true;
    };
  }, [edges, nodes, weatherProfile]);
  const dispatchSim = nodes.length >= 6 && workerDispatchSim ? workerDispatchSim : syncDispatchSim;
  const currentHourPoint = dispatchSim.hourly[Math.max(0, Math.min(23, Math.floor(dispatchHour)))];

  const effectiveNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        params: getProfiledNodeParams(n, weatherProfile, dispatchHour, currentHourPoint),
      })),
    [currentHourPoint, dispatchHour, nodes, weatherProfile],
  );

  const network = useMemo(
    () => evaluateBuilderNetwork(effectiveNodes, edges),
    [edges, effectiveNodes],
  );
  const networkEcon = useMemo(
    () => evaluateNetworkEconomics(nodes, edges, dispatchSim, econAssumptions),
    [dispatchSim, econAssumptions, edges, nodes],
  );
  const autoSizeSuggestions = useMemo(
    () => computeAutoSizingSuggestions(nodes, edges, evaluateBuilderNetwork(nodes, edges)),
    [edges, nodes],
  );
  const zeroDeficitPlan = useMemo(
    () => computeZeroDeficitSizingPlan(nodes, edges, weatherProfile),
    [edges, nodes, weatherProfile],
  );
  const zeroDeficitAfterEcon = useMemo(
    () =>
      zeroDeficitPlan.adjustments.length > 0
        ? evaluateNetworkEconomics(
            zeroDeficitPlan.sizedNodes,
            edges,
            zeroDeficitPlan.afterSim,
            econAssumptions,
          )
        : networkEcon,
    [econAssumptions, edges, networkEcon, zeroDeficitPlan],
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;

  // Live 24-hour playback timer
  useEffect(() => {
    if (!dispatchPlaying) return;
    const ms = dispatchSpeed === 4 ? 380 : dispatchSpeed === 2 ? 750 : 1400;
    const id = window.setInterval(() => {
      setDispatchHour((h) => (h + 1) % 24);
    }, ms);
    return () => window.clearInterval(id);
  }, [dispatchPlaying, dispatchSpeed]);

  const pushHistory = useCallback((curNodes: BuilderNodeRecord[], curEdges: BuilderEdgeRecord[]) => {
    setUndoStack((prev) => [
      ...prev.slice(-24),
      {
        nodes: curNodes.map((n) => ({ ...n, params: { ...n.params } })),
        edges: curEdges.map((e) => ({ ...e })),
      },
    ]);
    setRedoStack([]);
  }, []);

  const showNotice = useCallback((tone: 'info' | 'warn', text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const handleJoinCollabRoom = useCallback(
    (roomId: string, displayName: string) => {
      if (!collabRef.current) {
        collabRef.current = new BuilderCollabClient(
          (ev) => {
            if (ev.type === 'room:state') {
              setCollabRoomId(ev.roomId);
              setCollabPeers(ev.peers);
              if (ev.nodes.length > 0) {
                applyingRemoteRef.current = true;
                setTopologyName(ev.topologyName);
                setNodes(ev.nodes);
                setEdges(ev.edges);
              }
            } else if (ev.type === 'presence:update') {
              setCollabPeers(ev.peers);
            } else if (ev.type === 'topology:replace') {
              applyingRemoteRef.current = true;
              setTopologyName(ev.topologyName);
              setNodes(ev.nodes);
              setEdges(ev.edges);
            }
          },
          (st, detail) => {
            setCollabStatus(st);
            setCollabDetail(detail);
          },
        );
      }
      setCollabRoomId(roomId);
      collabRef.current.connect(roomId, displayName, { topologyName, nodes, edges });
    },
    [edges, nodes, topologyName],
  );

  const handleLeaveCollabRoom = useCallback(() => {
    collabRef.current?.disconnect();
    setCollabPeers([]);
    setCollabStatus('disconnected');
  }, []);

  // Broadcast topology edits when inside an active opt-in room (debounced to stay gentle on WS)
  useEffect(() => {
    if (collabStatus !== 'connected' || !collabRef.current) return;
    if (applyingRemoteRef.current) {
      applyingRemoteRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      collabRef.current?.sendTopologyReplace(topologyName, nodes, edges);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [collabStatus, edges, nodes, topologyName]);

  useEffect(() => {
    if (collabStatus !== 'connected' || !collabRef.current) return;
    collabRef.current.sendSelection(selectedNodeId);
  }, [collabStatus, selectedNodeId]);

  const handleUpdateEconAssumptions = useCallback((next: EconomicAssumptions) => {
    setEconAssumptions(next);
    persistEconAssumptions(next);
  }, []);

  const handleSaveCustomProfile = useCallback(
    (profile: StoredCustomProfile, activate: boolean) => {
      setCustomProfiles((prev) => {
        const next = [profile, ...prev.filter((p) => p.id !== profile.id)].slice(0, 15);
        persistCustomWeatherProfiles(next);
        return next;
      });
      if (activate) setProfileId(profile.id);
      showNotice('info', `Saved custom curve "${profile.label}" locally`);
    },
    [showNotice],
  );

  const handleDeleteCustomProfile = useCallback(
    (id: string) => {
      setCustomProfiles((prev) => {
        const next = prev.filter((p) => p.id !== id);
        persistCustomWeatherProfiles(next);
        return next;
      });
      if (profileId === id) setProfileId('summer-peak');
      showNotice('info', 'Removed custom weather profile');
    },
    [profileId, showNotice],
  );

  const openEconModal = useCallback((t: EconomicsModalTab) => {
    setEconModalTab(t);
    setEconModalOpen(true);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r.slice(-24),
        {
          nodes: nodes.map((n) => ({ ...n, params: { ...n.params } })),
          edges: edges.map((e) => ({ ...e })),
        },
      ]);
      setNodes(last.nodes);
      setEdges(last.edges);
      return prev.slice(0, -1);
    });
  }, [edges, nodes]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const nxt = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u.slice(-24),
        {
          nodes: nodes.map((n) => ({ ...n, params: { ...n.params } })),
          edges: edges.map((e) => ({ ...e })),
        },
      ]);
      setNodes(nxt.nodes);
      setEdges(nxt.edges);
      return prev.slice(0, -1);
    });
  }, [edges, nodes]);

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      pushHistory(nodes, edges);
      setNodes((prev) => prev.filter((n) => n.id !== nodeId));
      setEdges((prev) => prev.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId));
      if (selectedNodeId === nodeId) setSelectedNodeId(null);
      setSelectedNodeIds((prev) => prev.filter((id) => id !== nodeId));
      if (pendingWire?.nodeId === nodeId) setPendingWire(null);
    },
    [edges, nodes, pendingWire?.nodeId, pushHistory, selectedNodeId],
  );

  const handleDeleteSelectedGroup = useCallback(() => {
    if (selectedNodeIds.length === 0) return;
    const dropSet = new Set(selectedNodeIds);
    pushHistory(nodes, edges);
    setNodes((prev) => prev.filter((n) => !dropSet.has(n.id)));
    setEdges((prev) => prev.filter((e) => !dropSet.has(e.fromNodeId) && !dropSet.has(e.toNodeId)));
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    if (pendingWire && dropSet.has(pendingWire.nodeId)) setPendingWire(null);
    showNotice('info', `Removed ${dropSet.size} selected block(s)`);
  }, [edges, nodes, pendingWire, pushHistory, selectedNodeIds, showNotice]);

  const handleDuplicateSelectedGroup = useCallback(() => {
    if (selectedNodeIds.length === 0) return;
    const selSet = new Set(selectedNodeIds);
    const sources = nodes.filter((n) => selSet.has(n.id));
    if (sources.length === 0) return;
    pushHistory(nodes, edges);
    const now = Date.now();
    const clones = sources.map((src, i) => ({
      ...src,
      id: `n-${now}-${i}-${Math.floor(Math.random() * 999)}`,
      label: `${src.label} Copy`,
      x: snap(src.x + 40, snapEnabled),
      y: snap(src.y + 40, snapEnabled),
      params: { ...src.params },
    }));
    setNodes((prev) => [...prev, ...clones]);
    setSelectedNodeIds(clones.map((c) => c.id));
    setSelectedNodeId(clones[0]?.id ?? null);
    showNotice('info', `Duplicated ${clones.length} block(s)`);
  }, [edges, nodes, pushHistory, selectedNodeIds, showNotice, snapEnabled]);

  const handleAlignSelectedGroup = useCallback(
    (axis: 'top' | 'left') => {
      if (selectedNodeIds.length < 2) return;
      const selSet = new Set(selectedNodeIds);
      const group = nodes.filter((n) => selSet.has(n.id));
      if (group.length < 2) return;
      pushHistory(nodes, edges);
      const target =
        axis === 'top' ? Math.min(...group.map((n) => n.y)) : Math.min(...group.map((n) => n.x));
      setNodes((prev) =>
        prev.map((n) => {
          if (!selSet.has(n.id)) return n;
          return axis === 'top' ? { ...n, y: snap(target, snapEnabled) } : { ...n, x: snap(target, snapEnabled) };
        }),
      );
      showNotice('info', `Aligned ${group.length} blocks to ${axis} edge`);
    },
    [edges, nodes, pushHistory, selectedNodeIds, showNotice, snapEnabled],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      pushHistory(nodes, edges);
      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
      if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
    },
    [edges, nodes, pushHistory, selectedEdgeId],
  );

  // Keyboard shortcuts inside Builder: Esc, Delete/Backspace, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setPendingWire(null);
        setMouseWorld(null);
        setSelectedNodeIds([]);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          e.preventDefault();
          handleDeleteEdge(selectedEdgeId);
        } else if (selectedNodeIds.length > 1) {
          e.preventDefault();
          handleDeleteSelectedGroup();
        } else if (selectedNodeId) {
          e.preventDefault();
          handleDeleteNode(selectedNodeId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleDeleteEdge,
    handleDeleteNode,
    handleDeleteSelectedGroup,
    handleRedo,
    handleUndo,
    selectedEdgeId,
    selectedNodeId,
    selectedNodeIds.length,
  ]);

  const handleLoadTopology = (bp: SavedBuilderTopology) => {
    pushHistory(nodes, edges);
    setTopologyName(bp.name);
    setNodes(bp.nodes.map((n) => ({ ...n, params: { ...n.params } })));
    setEdges(bp.edges.map((e) => ({ ...e })));
    setSelectedNodeId(bp.nodes[0]?.id ?? null);
    setSelectedEdgeId(null);
    setInspectorTab('selection');
    setPendingWire(null);
    showNotice('info', `Loaded "${bp.name}"`);
  };

  const handleSaveTopology = () => {
    const cleanName = topologyName.trim() || `Custom Build ${savedTopologies.length + 1}`;
    const rec: SavedBuilderTopology = {
      id: `topo-${Date.now()}`,
      name: cleanName,
      description: `${nodes.length} blocks · ${edges.length} links`,
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      nodes: nodes.map((n) => ({ ...n, params: { ...n.params } })),
      edges: edges.map((e) => ({ ...e })),
    };
    const next = [rec, ...savedTopologies.filter((t) => t.name !== cleanName)].slice(0, 25);
    setSavedTopologies(next);
    persistSavedTopologies(next);
    showNotice('info', `Saved "${cleanName}" locally`);
  };

  const handleDeleteSavedTopology = (id: string) => {
    const next = savedTopologies.filter((t) => t.id !== id);
    setSavedTopologies(next);
    persistSavedTopologies(next);
  };

  const handleAutoLayout = () => {
    if (nodes.length === 0) return;
    pushHistory(nodes, edges);
    setNodes(autoLayoutTopology(nodes, edges));
    showNotice('info', 'Auto-arranged blocks into upstream → downstream stages');
  };

  const handleAddBlock = (systemId: SystemId) => {
    pushHistory(nodes, edges);
    const mod = SYSTEM_MODULES[systemId];
    const offset = (nodes.length % 6) * 32;
    const node: BuilderNodeRecord = {
      id: `n-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      systemId,
      label: mod.shortName,
      x: snap(140 + offset, snapEnabled),
      y: snap(80 + offset, snapEnabled),
      params: defaultParamsForSystem(systemId),
      faultMode: 'nominal',
    };
    setNodes((prev) => [...prev, node]);
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setInspectorTab('selection');
    showNotice('info', `Added ${mod.name}`);
  };

  const handleDuplicateNode = (src: BuilderNodeRecord) => {
    pushHistory(nodes, edges);
    const clone: BuilderNodeRecord = {
      ...src,
      id: `n-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      label: `${src.label} Copy`,
      x: snap(src.x + 40, snapEnabled),
      y: snap(src.y + 40, snapEnabled),
      params: { ...src.params },
    };
    setNodes((prev) => [...prev, clone]);
    setSelectedNodeId(clone.id);
    setSelectedEdgeId(null);
    showNotice('info', `Duplicated "${src.label}"`);
  };

  const handlePortClick = (nodeId: string, port: PortDef) => {
    if (!pendingWire) {
      setPendingWire({ nodeId, port });
      showNotice('info', `Click a compatible ${PORT_TYPE_META[port.type].label} port to connect (Esc cancels)`);
      return;
    }

    if (pendingWire.nodeId === nodeId && pendingWire.port.id === port.id) {
      setPendingWire(null);
      setMouseWorld(null);
      return;
    }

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
      setMouseWorld(null);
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
      pushHistory(nodes, edges);
      const newEdge: BuilderEdgeRecord = {
        id: `e-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        fromNodeId,
        fromPortId: fromPort.id,
        toNodeId,
        toPortId: toPort.id,
        portType: fromPort.type,
      };
      setEdges((prev) => [...prev, newEdge]);
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);
      setInspectorTab('selection');
      showNotice('info', `Connected ${PORT_TYPE_META[fromPort.type].label} link`);
    }
    setPendingWire(null);
    setMouseWorld(null);
  };

  const toWorldCoords = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: (clientX - rect.left + el.scrollLeft) / zoom,
      y: (clientY - rect.top + el.scrollTop) / zoom,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (pendingWire) {
      setMouseWorld(toWorldCoords(e.clientX, e.clientY));
    }
    if (marqueeRef.current) {
      const pt = toWorldCoords(e.clientX, e.clientY);
      const next = { ...marqueeRef.current, x2: pt.x, y2: pt.y };
      marqueeRef.current = next;
      setMarquee(next);
      return;
    }
    if (!dragRef.current) return;
    const pt = toWorldCoords(e.clientX, e.clientY);
    const dx = pt.x - dragRef.current.startX;
    const dy = pt.y - dragRef.current.startY;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    if (!dragRef.current.pushedHistory) {
      pushHistory(nodes, edges);
      dragRef.current.pushedHistory = true;
    }
    const offsetMap = new Map(dragRef.current.offsets.map((o) => [o.id, o]));
    setNodes((prev) =>
      prev.map((n) => {
        const orig = offsetMap.get(n.id);
        if (!orig) return n;
        return {
          ...n,
          x: Math.max(16, snap(orig.x + dx, snapEnabled)),
          y: Math.max(16, snap(orig.y + dy, snapEnabled)),
        };
      }),
    );
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-builder-node="true"]') || target.closest('button')) return;
    if (pendingWire) return;
    const pt = toWorldCoords(e.clientX, e.clientY);
    const box = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
    marqueeRef.current = box;
    setMarquee(box);
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
    if (marqueeRef.current) {
      const b = marqueeRef.current;
      marqueeRef.current = null;
      setMarquee(null);
      const minX = Math.min(b.x1, b.x2);
      const maxX = Math.max(b.x1, b.x2);
      const minY = Math.min(b.y1, b.y2);
      const maxY = Math.max(b.y1, b.y2);
      if (maxX - minX > 8 || maxY - minY > 8) {
        const hits = nodes
          .filter((n) => {
            const portCount = getNodePorts(n.systemId).length;
            const nh = PORT_ROW_START + portCount * PORT_ROW_HEIGHT + 18;
            return n.x < maxX && n.x + NODE_WIDTH > minX && n.y < maxY && n.y + nh > minY;
          })
          .map((n) => n.id);
        setSelectedNodeIds(hits);
        setSelectedNodeId(hits[0] ?? null);
        if (hits.length > 0) {
          setSelectedEdgeId(null);
          showNotice('info', `Selected ${hits.length} block(s) — drag any to move together`);
        }
      }
    }
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: BuilderNodeRecord) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    e.stopPropagation();

    let nextSel: string[];
    if (e.shiftKey) {
      nextSel = selectedNodeIds.includes(node.id)
        ? selectedNodeIds.filter((id) => id !== node.id)
        : [...selectedNodeIds, node.id];
      setSelectedNodeIds(nextSel);
      setSelectedNodeId(nextSel[nextSel.length - 1] ?? null);
    } else if (selectedNodeIds.includes(node.id)) {
      nextSel = selectedNodeIds;
      setSelectedNodeId(node.id);
    } else {
      nextSel = [node.id];
      setSelectedNodeIds(nextSel);
      setSelectedNodeId(node.id);
    }
    setSelectedEdgeId(null);
    setInspectorTab('selection');

    const pt = toWorldCoords(e.clientX, e.clientY);
    const selSet = new Set(nextSel);
    const offsets = nodes
      .filter((n) => selSet.has(n.id))
      .map((n) => ({ id: n.id, x: n.x, y: n.y }));

    dragRef.current = {
      startX: pt.x,
      startY: pt.y,
      offsets,
      pushedHistory: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleShareBuild = async () => {
    const topo: SavedBuilderTopology = {
      id: `shared-${Date.now()}`,
      name: topologyName,
      description: `${nodes.length} blocks · ${edges.length} links`,
      updatedAt: 'Shared',
      nodes,
      edges,
    };
    const hash = encodeTopologyHash(topo);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    try {
      await navigator.clipboard.writeText(url);
      setShareFeedback('Copied!');
      showNotice('info', 'Copied shareable Builder URL to clipboard');
    } catch {
      setShareFeedback('URL Ready');
      showNotice('info', 'Updated browser URL with shareable build link');
    }
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  const handleApplyAutoSizing = (singleId?: string) => {
    const target = singleId
      ? autoSizeSuggestions.filter((s) => s.id === singleId)
      : autoSizeSuggestions;
    if (target.length === 0) return;
    pushHistory(nodes, edges);
    setNodes((prev) => applyAutoSizingSuggestions(prev, target));
    showNotice('info', `Applied ${target.length} auto-sizing adjustment${target.length > 1 ? 's' : ''}`);
  };

  const handleApplyZeroDeficitSizing = () => {
    if (zeroDeficitPlan.alreadyZeroDeficit || zeroDeficitPlan.adjustments.length === 0) return;
    pushHistory(nodes, edges);
    setNodes(zeroDeficitPlan.sizedNodes.map((n) => ({ ...n, params: { ...n.params } })));
    showNotice(
      zeroDeficitPlan.achievable ? 'info' : 'warn',
      zeroDeficitPlan.achievable
        ? `Sized ${zeroDeficitPlan.adjustments.length} equipment parameter(s) — 24h unserved load is now 0.0 MWh`
        : `Scaled within unit limits (remaining deficit: ${zeroDeficitPlan.afterSim.gridImportMWh.toFixed(1)} MWh)`,
    );
  };

  const handleExportCsv = () => {
    const csv = generateNetworkCsv(topologyName, nodes, edges, network);
    const slug = topologyName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'build';
    downloadFile(csv, `urja-lab-builder-${slug}.csv`, 'text/csv;charset=utf-8;');
    showNotice('info', 'Exported network CSV');
  };

  const handleExportJson = () => {
    const payload: SavedBuilderTopology = {
      id: `export-${Date.now()}`,
      name: topologyName,
      description: `${nodes.length} blocks · ${edges.length} links`,
      updatedAt: new Date().toISOString(),
      nodes,
      edges,
    };
    const slug = topologyName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'build';
    downloadFile(JSON.stringify(payload, null, 2), `urja-lab-builder-${slug}.json`, 'application/json');
    showNotice('info', 'Exported topology JSON');
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SavedBuilderTopology;
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          showNotice('warn', 'Invalid builder JSON file');
          return;
        }
        handleLoadTopology(parsed);
      } catch {
        showNotice('warn', 'Could not parse JSON file');
      }
    };
    reader.readAsText(file);
  };

  const filteredSystems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SYSTEM_LIST.filter((s) => {
      if (portFilter !== 'all') {
        const hasPort = (SYSTEM_MODULES[s.id].ports ?? []).some((p) => p.type === portFilter);
        if (!hasPort) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.shortName.toLowerCase().includes(q) ||
        s.family.toLowerCase().includes(q)
      );
    });
  }, [portFilter, search]);

  const canvasBounds = useMemo(() => {
    let maxX = 1320;
    let maxY = 820;
    for (const n of nodes) {
      maxX = Math.max(maxX, n.x + NODE_WIDTH + 180);
      maxY = Math.max(maxY, n.y + 320);
    }
    return { width: maxX, height: maxY };
  }, [nodes]);

  const connectedPortSet = useMemo(() => {
    const set = new Set<string>();
    for (const e of edges) {
      set.add(`${e.fromNodeId}:${e.fromPortId}`);
      set.add(`${e.toNodeId}:${e.toPortId}`);
    }
    return set;
  }, [edges]);

  const ghostEdge = useMemo(() => {
    if (!pendingWire || !mouseWorld) return null;
    const srcNode = nodes.find((n) => n.id === pendingWire.nodeId);
    if (!srcNode) return null;
    const a = getPortAnchor(srcNode, pendingWire.port, pendingWire.port.direction === 'in');
    const b = mouseWorld;
    const dx = Math.max(60, Math.abs(b.x - a.x) * 0.45);
    const dir = pendingWire.port.direction === 'in' ? -1 : 1;
    return {
      pathD: `M ${a.x} ${a.y} C ${a.x + dx * dir} ${a.y}, ${b.x - dx * dir} ${b.y}, ${b.x} ${b.y}`,
      color: PORT_TYPE_META[pendingWire.port.type].color,
    };
  }, [mouseWorld, nodes, pendingWire]);

  const flowParticleEdges = useMemo<FlowParticleEdge[]>(() => {
    const out: FlowParticleEdge[] = [];
    for (const edge of edges) {
      const edgeEval = network.edgeResults[edge.id];
      if (!edgeEval || edgeEval.health === 'idle') continue;
      const srcNode = nodes.find((n) => n.id === edge.fromNodeId);
      const dstNode = nodes.find((n) => n.id === edge.toNodeId);
      if (!srcNode || !dstNode) continue;
      const srcPort = getNodePorts(srcNode.systemId).find((p) => p.id === edge.fromPortId);
      const dstPort = getNodePorts(dstNode.systemId).find((p) => p.id === edge.toPortId);
      if (!srcPort || !dstPort) continue;
      const a = getPortAnchor(srcNode, srcPort, false);
      const b = getPortAnchor(dstNode, dstPort, true);
      const dx = Math.max(70, Math.abs(b.x - a.x) * 0.5);
      const isOverload = edgeEval.health === 'overload';
      const animDur = Math.max(1.2, Math.min(4.2, 3.6 - (edgeEval.utilizationPct / 100) * 1.4));
      out.push({
        id: edge.id,
        ax: a.x,
        ay: a.y,
        c1x: a.x + dx,
        c1y: a.y,
        c2x: b.x - dx,
        c2y: b.y,
        bx: b.x,
        by: b.y,
        color: isOverload ? '#dc2626' : PORT_TYPE_META[edge.portType].color,
        speed: 1 / animDur,
        radius: isOverload ? 4.2 : 3.4,
        overload: isOverload,
      });
    }
    return out;
  }, [edges, network.edgeResults, nodes]);

  const lodCompact = zoom < 0.78;

  const maxCarrierVal = Math.max(
    0.01,
    ...(Object.values(network.carrierTotals) as number[]),
  );

  return (
    <div className="flex h-full w-full flex-col bg-[#f4f6f9] overflow-hidden">
      {/* Top Builder CAD Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <input
            type="text"
            value={topologyName}
            onChange={(e) => setTopologyName(e.target.value)}
            aria-label="Custom system topology name"
            className="w-48 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
          <button
            type="button"
            onClick={handleSaveTopology}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <Bookmark className="h-3.5 w-3.5" />
            Save
          </button>

          <div className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="rounded border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="rounded border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleAutoLayout}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            title="Auto-arrange blocks upstream to downstream"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Auto-Layout
          </button>
          <button
            type="button"
            onClick={() => setSnapEnabled((s) => !s)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
              snapEnabled
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
            title="Snap blocks to 20px grid"
          >
            <Grid className="h-3 w-3" />
            Snap
          </button>
          <button
            type="button"
            onClick={() => setAnimateFlows((f) => !f)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
              animateFlows
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
            title="Toggle animated flow particles along wires"
          >
            {animateFlows ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            Flow
          </button>

          <div className="flex items-center rounded border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
              className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-1.5 font-mono text-[10.5px] font-medium text-slate-700 cursor-pointer"
              title="Reset zoom to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen((o) => !o)}
            className={`inline-flex lg:hidden items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
              paletteOpen
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
            title="Toggle left block palette"
          >
            <PanelLeft className="h-3 w-3" />
            Blocks
          </button>
          <button
            type="button"
            onClick={() => setInspectorPanelOpen((o) => !o)}
            className={`inline-flex lg:hidden items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
              inspectorPanelOpen
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
            title="Toggle right inspector panel"
          >
            <PanelRight className="h-3 w-3" />
            Inspector
          </button>
          <button
            type="button"
            onClick={() => setGridStudyOpen(true)}
            className="inline-flex items-center gap-1 rounded border border-teal-300 bg-teal-50/80 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
            title="Open 8,760h annual dispatch, AC power flow with N-1, and degradation & tax credits"
          >
            <Activity className="h-3 w-3" />
            Grid Study
          </button>
          <button
            type="button"
            onClick={() => setOptimizerOpen(true)}
            className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50/85 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            title="Automatically scale blocks to minimize LCOE under reliability & carbon targets"
          >
            <TrendingDown className="h-3 w-3" />
            Optimize
          </button>
          <button
            type="button"
            onClick={() => {
              setStressOpen((o) => {
                if (o) setStressHighlight(null);
                return !o;
              });
            }}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              stressOpen || stressBaseline
                ? 'border-red-500 bg-red-50 text-red-800 hover:bg-red-100'
                : 'border-amber-300 bg-amber-50/80 text-amber-800 hover:bg-amber-100'
            }`}
            title="Stress-test this network with fault cascades and extreme grid events"
          >
            <ShieldAlert className="h-3 w-3" />
            {stressBaseline ? 'Stress (Active)' : 'Stress Test'}
          </button>
          <BuilderBookmarksPopover
            current={{
              profileId,
              nodes,
              edges,
              lcoe: networkEcon.lcoeWithCarbonUSDPerMWh,
              carbonGPerKwh: dispatchSim.avgCo2GPerKwh,
              efficiencyPct: network.efficiencyPct,
              selfSuffPct: dispatchSim.selfSufficiencyPct,
              capexMUSD: networkEcon.totalCapexMUSD,
            }}
            onRestore={(bm: ScenarioBookmark) => {
              pushHistory(nodes, edges);
              setNodes(bm.nodes.map((n) => ({ ...n, params: { ...n.params } })));
              setEdges(bm.edges.map((e) => ({ ...e })));
              setProfileId(bm.profileId);
              setStressBaseline(null);
              setStressHighlight(null);
              showNotice('info', `Restored bookmark "${bm.label}"`);
            }}
          />
          <button
            type="button"
            onClick={() => openEconModal('economics')}
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
            title="Open CapEx, OpEx, LCOE, and carbon price analysis"
          >
            <DollarSign className="h-3 w-3" />
            Economics
          </button>
          <button
            type="button"
            onClick={() => openEconModal('sensitivity')}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-teal-500 hover:text-teal-700 cursor-pointer whitespace-nowrap"
            title="Run 2D parameter sensitivity heatmap"
          >
            <Grid3x3 className="h-3 w-3" />
            Heatmap
          </button>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            title="Compare two saved builds side by side"
          >
            <ArrowLeftRight className="h-3 w-3" />
            Compare
          </button>
          <button
            type="button"
            onClick={() => setSplitDrawerOpen((s) => !s)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
              splitDrawerOpen
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
            }`}
            title="Toggle side-by-side split block comparison inspector"
          >
            <Columns2 className="h-3 w-3" />
            Split Inspect
          </button>
          <BuilderCollabPopover
            status={collabStatus}
            detail={collabDetail}
            roomId={collabRoomId}
            peers={collabPeers}
            onJoin={handleJoinCollabRoom}
            onLeave={handleLeaveCollabRoom}
          />
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            title="Open printable summary report"
          >
            <FileText className="h-3 w-3" />
            Report
          </button>
          <button
            type="button"
            onClick={handleShareBuild}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            title="Copy shareable URL link for this custom build"
          >
            <Share2 className="h-3 w-3" />
            {shareFeedback ?? 'Share'}
          </button>
          <button
            type="button"
            onClick={() => {
              const svg = generateBuilderSchematicSvg(
                topologyName || 'Urja Lab Network',
                nodes,
                edges,
                network,
                networkEcon,
              );
              const slug = (topologyName || 'network').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
              downloadFile(svg, `urja-lab-schematic-${slug}.svg`, 'image/svg+xml;charset=utf-8;');
              showNotice('info', 'Exported standalone vector SVG schematic');
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            title="Export publication-ready vector SVG schematic"
          >
            <Download className="h-3 w-3" />
            SVG
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            title="Export network table as CSV"
          >
            <Download className="h-3 w-3" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              if (nodes.length === 0) return;
              pushHistory(nodes, edges);
              setNodes([]);
              setEdges([]);
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
              setPendingWire(null);
            }}
            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer whitespace-nowrap"
          >
            Clear
          </button>
        </div>

        {/* Live Coupled Network Summary Strip */}
        <div className="flex flex-wrap items-center gap-3.5 text-[11px]">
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
            <span className="text-slate-500">Est. CO₂ </span>
            <span className="font-mono font-semibold tabular-nums text-slate-800">
              {network.carbonIntensityGPerKwh} g/kWh
            </span>
          </div>
          <div>
            <span className="text-slate-500">LCOE </span>
            <button
              type="button"
              onClick={() => openEconModal('economics')}
              className="font-mono font-semibold tabular-nums text-blue-700 hover:underline cursor-pointer"
              title="Click to inspect full CapEx, OpEx, LCOE, and Carbon Price trade-off"
            >
              ${networkEcon.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh
            </button>
          </div>
          {network.trippedBlocks > 0 && (
            <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-800">
              {network.trippedBlocks} Tripped
            </span>
          )}
        </div>
      </div>

      {/* Port Filter & Status Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-semibold text-slate-600">Ports:</span>
          <button
            type="button"
            onClick={() => setPortFilter('all')}
            className={`rounded px-2 py-0.5 text-[10.5px] font-medium cursor-pointer ${
              portFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            All (30)
          </button>
          {(Object.keys(PORT_TYPE_META) as PortType[]).map((pt) => {
            const active = portFilter === pt;
            const meta = PORT_TYPE_META[pt];
            return (
              <button
                key={pt}
                type="button"
                onClick={() => setPortFilter(active ? 'all' : pt)}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
                title={`Filter block palette to systems with ${meta.label} ports`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
                {meta.label}
              </button>
            );
          })}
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
        {/* Left Palette: Blueprints, Saved Builds & Filterable 30-System Blocks */}
        <aside
          className={`lab-scroll w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white p-3 ${
            paletteOpen ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
            Starter Blueprints ({STARTER_BLUEPRINTS.length})
          </div>
          <div className="mt-1.5 space-y-1.5">
            {STARTER_BLUEPRINTS.map((bp) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => handleLoadTopology(bp)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-900">{bp.name}</div>
                <div className="mt-0.5 text-[10px] leading-snug text-slate-500">{bp.description}</div>
              </button>
            ))}
          </div>

          {savedTopologies.length > 0 && (
            <div className="mt-3.5 border-t border-slate-200 pt-3">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                <FolderOpen className="h-3.5 w-3.5" />
                Saved Builds ({savedTopologies.length})
              </div>
              <div className="mt-1.5 space-y-1.5">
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

          <div className="mt-3.5 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
              <span>Add Block</span>
              <span className="font-mono text-[10px] text-slate-400">{filteredSystems.length}/30</span>
            </div>
            <div className="relative mt-1.5">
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
              {filteredSystems.map((sys) => {
                const sysPorts = Array.from(new Set((SYSTEM_MODULES[sys.id].ports ?? []).map((p) => p.type)));
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => handleAddBlock(sys.id)}
                    className="flex w-full items-center justify-between gap-2 rounded border border-slate-100 bg-white px-2 py-1.5 text-left text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{sys.name}</div>
                      <div className="mt-0.5 flex items-center gap-1">
                        {sysPorts.map((pt) => (
                          <span
                            key={pt}
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: PORT_TYPE_META[pt].color }}
                            title={PORT_TYPE_META[pt].label}
                          />
                        ))}
                      </div>
                    </div>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center Interactive Typed-Port Node Canvas */}
        <div
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onScroll={(e) => {
            const el = e.currentTarget;
            setViewportRect({
              minX: el.scrollLeft / zoom - 120,
              minY: el.scrollTop / zoom - 120,
              maxX: (el.scrollLeft + el.clientWidth) / zoom + 120,
              maxY: (el.scrollTop + el.clientHeight) / zoom + 120,
            });
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/urja-system')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(e) => {
            const sysId = e.dataTransfer.getData('application/urja-system') as SystemId;
            if (!sysId || !(sysId in SYSTEM_MODULES)) return;
            e.preventDefault();
            const pt = toWorldCoords(e.clientX, e.clientY);
            pushHistory(nodes, edges);
            const mod = SYSTEM_MODULES[sysId];
            const count = nodes.filter((n) => n.systemId === sysId).length + 1;
            const newNode: BuilderNodeRecord = {
              id: `n-${Date.now()}-${Math.floor(Math.random() * 999)}`,
              systemId: sysId,
              label: count > 1 ? `${mod.shortName} ${count}` : mod.shortName,
              x: Math.max(20, snap(pt.x - NODE_WIDTH / 2, snapEnabled)),
              y: Math.max(20, snap(pt.y - 40, snapEnabled)),
              params: defaultParamsForSystem(sysId),
              faultMode: 'nominal',
            };
            setNodes((prev) => [...prev, newNode]);
            setSelectedNodeId(newNode.id);
            setSelectedEdgeId(null);
            setInspectorTab('selection');
            showNotice('info', `Dropped ${mod.shortName} onto canvas`);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPendingWire(null);
              setMouseWorld(null);
              setQuickCardNodeId(null);
            }
          }}
          className="lab-scroll relative flex-1 overflow-auto bg-[#eaeff4]"
          style={{
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: `${GRID_STEP * zoom}px ${GRID_STEP * zoom}px`,
          }}
        >
          <div
            className="relative origin-top-left"
            style={{
              width: canvasBounds.width,
              height: canvasBounds.height,
              transform: `scale(${zoom})`,
            }}
          >
            {/* Curved Typed Flow Edges + Ghost Wire + Animated Particles */}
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
                const isSelected = selectedEdgeId === edge.id;
                const isIdle = edgeEval?.health === 'idle';
                const isOverload =
                  edgeEval?.health === 'overload' ||
                  Boolean(stressHighlight?.overloadedEdgeIds.includes(edge.id));
                const isDropped = stressHighlight?.droppedEdgeId === edge.id;
                const strokeColor = isDropped
                  ? '#dc2626'
                  : isIdle
                    ? '#94a3b8'
                    : isOverload
                      ? '#dc2626'
                      : meta.color;
                const animDur = edgeEval
                  ? Math.max(1.2, Math.min(4.2, 3.6 - (edgeEval.utilizationPct / 100) * 1.4))
                  : 2.6;

                return (
                  <g key={edge.id}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 4 : isDropped || isOverload ? 3.5 : 2.5}
                      strokeDasharray={isDropped ? '5 4' : isIdle ? '6 6' : undefined}
                      strokeOpacity={isSelected ? 1 : isDropped ? 0.95 : 0.85}
                    />
                    <circle cx={a.x} cy={a.y} r={3.5} fill={strokeColor} />
                    <circle cx={b.x} cy={b.y} r={4.2} fill={strokeColor} />

                    <foreignObject x={mx - 58} y={my - 12} width={116} height={26} className="overflow-visible">
                      <div
                        className={`pointer-events-auto flex items-center justify-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] font-semibold shadow-xs whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'border-blue-700 bg-blue-50 ring-2 ring-blue-600/20'
                            : isOverload
                              ? 'border-red-400 bg-red-50'
                              : isIdle
                                ? 'border-slate-300 bg-slate-100'
                                : 'border-slate-200 bg-white/95 hover:border-blue-400'
                        }`}
                        onClick={() => {
                          setSelectedEdgeId(edge.id);
                          setSelectedNodeId(null);
                          setInspectorTab('selection');
                        }}
                      >
                        <span style={{ color: strokeColor }}>{meta.label}</span>
                        {edgeEval && (
                          <span className="font-mono text-slate-700">
                            {isIdle ? '0.0' : edgeEval.transferMagnitude.toFixed(1)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleDeleteEdge(edge.id);
                          }}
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

              {/* Live Ghost Wire Preview */}
              {ghostEdge && (
                <path
                  d={ghostEdge.pathD}
                  fill="none"
                  stroke={ghostEdge.color}
                  strokeWidth={2.5}
                  strokeDasharray="6 5"
                  strokeOpacity={0.85}
                />
              )}
            </svg>

            {/* GPU-accelerated Canvas particle flow layer with viewport culling */}
            <BuilderFlowCanvas
              width={canvasBounds.width}
              height={canvasBounds.height}
              edges={flowParticleEdges}
              active={animateFlows}
              viewport={viewportRect}
            />

            {/* Floating Quick Inspector Card above active node */}
            {quickCardNodeId && (() => {
              const qNode = nodes.find((n) => n.id === quickCardNodeId);
              if (!qNode) return null;
              return (
                <BuilderNodeQuickCard
                  node={qNode}
                  primaryValue={network.nodeResults[qNode.id]?.primaryValue}
                  onUpdateParam={(nodeId, paramId, val) => {
                    setNodes((prev) =>
                      prev.map((n) =>
                        n.id === nodeId ? { ...n, params: { ...n.params, [paramId]: val } } : n,
                      ),
                    );
                  }}
                  onUpdateFault={(nodeId, faultMode) => {
                    pushHistory(nodes, edges);
                    setNodes((prev) =>
                      prev.map((n) => (n.id === nodeId ? { ...n, faultMode } : n)),
                    );
                  }}
                  onOpenFullInspector={(nodeId) => {
                    setSelectedNodeId(nodeId);
                    setSelectedEdgeId(null);
                    setInspectorTab('selection');
                    setQuickCardNodeId(null);
                  }}
                  onClose={() => setQuickCardNodeId(null)}
                />
              );
            })()}

            {/* Marquee Multi-Select Box */}
            {marquee && (
              <div
                className="pointer-events-none absolute z-30 rounded-sm border border-blue-600 bg-blue-500/12"
                style={{
                  left: Math.min(marquee.x1, marquee.x2),
                  top: Math.min(marquee.y1, marquee.y2),
                  width: Math.abs(marquee.x2 - marquee.x1),
                  height: Math.abs(marquee.y2 - marquee.y1),
                }}
              />
            )}

            {/* Draggable System Blocks (LOD compact mode when zoomed out) */}
            {nodes.map((node) => {
              const mod = SYSTEM_MODULES[node.systemId];
              const ports = getNodePorts(node.systemId);
              const nr = network.nodeResults[node.id];
              const selected = selectedNodeId === node.id || selectedNodeIds.includes(node.id);
              const isTripped = nr?.faultMode === 'tripped';
              const isDerated = nr?.faultMode === 'derated';
              const isIslandedPreview = Boolean(stressHighlight?.islandedNodeIds.includes(node.id));
              const isTrippedPreview = Boolean(stressHighlight?.trippedNodeIds.includes(node.id));

              return (
                <div
                  key={node.id}
                  data-builder-node="true"
                  style={{ left: node.x, top: node.y, width: NODE_WIDTH }}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  className={`absolute rounded-lg border bg-white shadow-sm select-none cursor-grab active:cursor-grabbing overflow-hidden ${
                    isIslandedPreview
                      ? 'border-red-600 ring-2 ring-red-500/40 animate-pulse'
                      : isTrippedPreview
                        ? 'border-amber-500 ring-2 ring-amber-500/35'
                        : isTripped
                          ? 'border-red-500 ring-2 ring-red-500/20'
                          : selected
                            ? 'border-blue-700 ring-2 ring-blue-600/20'
                            : 'border-slate-300'
                  }`}
                >
                  {/* Node Header */}
                  <div
                    className={`flex items-start justify-between gap-2 border-b px-3 py-2 ${
                      isTripped || isIslandedPreview
                        ? 'border-red-200 bg-red-50'
                        : isDerated || isTrippedPreview
                          ? 'border-amber-200 bg-amber-50'
                          : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-900">{node.label}</span>
                        {isIslandedPreview && (
                          <span className="rounded bg-red-700 px-1 py-0.5 font-mono text-[8px] font-bold text-white uppercase">
                            Islanded
                          </span>
                        )}
                        {!isIslandedPreview && isTrippedPreview && (
                          <span className="rounded bg-amber-600 px-1 py-0.5 font-mono text-[8px] font-bold text-white uppercase">
                            Stress
                          </span>
                        )}
                        {isTripped && (
                          <span className="rounded bg-red-700 px-1 py-0.5 font-mono text-[8px] font-bold text-white uppercase">
                            Trip
                          </span>
                        )}
                        {isDerated && (
                          <span className="rounded bg-amber-600 px-1 py-0.5 font-mono text-[8px] font-bold text-white uppercase">
                            50%
                          </span>
                        )}
                        {nr?.isolated && !isTripped && !isIslandedPreview && (
                          <span className="rounded bg-slate-200 px-1 py-0.5 font-mono text-[8px] font-semibold text-slate-600 uppercase">
                            Open
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-slate-500">
                        {mod.shortName} · Stage {(nr?.topoDepth ?? 0) + 1}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setQuickCardNodeId((cur) => (cur === node.id ? null : node.id));
                        }}
                        className={`rounded p-0.5 cursor-pointer ${
                          quickCardNodeId === node.id
                            ? 'bg-blue-100 text-blue-700'
                            : 'text-slate-400 hover:bg-blue-50 hover:text-blue-700'
                        }`}
                        title="Toggle floating parameter card"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNode(node.id)}
                        className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        title="Remove block"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Live Primary Metric + Relative Load Bar */}
                  <div className="bg-slate-50/80 px-3 pt-1.5 pb-1 text-[10.5px]">
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-slate-500 truncate">{nr?.primaryLabel ?? 'Output'}</span>
                      <span
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          isTripped ? 'text-red-700' : isDerated ? 'text-amber-700' : 'text-blue-700'
                        }`}
                      >
                        {nr?.primaryValue ?? '—'}
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          isTripped ? 'bg-red-500' : isDerated ? 'bg-amber-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.round((nr?.loadRatio ?? 0) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Typed Port Rows (collapsed label detail in LOD zoom-out mode) */}
                  {!lodCompact && (
                  <div className="py-1">
                    {ports.map((port) => {
                      const meta = PORT_TYPE_META[port.type];
                      const isConnected = connectedPortSet.has(`${node.id}:${port.id}`);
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
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                isConnected ? 'ring-2 ring-white' : 'border-2 bg-white'
                              }`}
                              style={{
                                backgroundColor: isConnected || isPending ? meta.color : '#ffffff',
                                borderColor: meta.color,
                              }}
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
                  )}
                </div>
              );
            })}

            {nodes.length === 0 && (
              <div className="pointer-events-none flex h-full w-full items-center justify-center text-sm text-slate-500">
                Choose a starter blueprint or add blocks from the left palette to begin wiring.
              </div>
            )}
          </div>
        </div>

        {/* Floating Multi-Select Group Action Bar */}
        {selectedNodeIds.length > 1 && (
          <div className="absolute top-28 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-blue-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-sm">
            <span className="font-mono font-semibold text-blue-800 pr-1 whitespace-nowrap">
              {selectedNodeIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => handleAlignSelectedGroup('top')}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              title="Align selected blocks to top edge"
            >
              <AlignStartHorizontal className="h-3 w-3" />
              Align Top
            </button>
            <button
              type="button"
              onClick={() => handleAlignSelectedGroup('left')}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              title="Align selected blocks to left edge"
            >
              <AlignLeft className="h-3 w-3" />
              Align Left
            </button>
            <button
              type="button"
              onClick={handleDuplicateSelectedGroup}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Copy className="h-3 w-3" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={handleDeleteSelectedGroup}
              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-700 hover:bg-red-100 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3 w-3" />
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedNodeIds([])}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              title="Clear multi-selection"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Right Tabbed Inspector: Selected Block / Edge vs Network Balance */}
        <aside
          className={`w-[308px] shrink-0 flex-col border-l border-slate-200 bg-white overflow-hidden ${
            inspectorPanelOpen ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex border-b border-slate-200 px-3 pt-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'selection'}
              onClick={() => setInspectorTab('selection')}
              className={`relative mr-4 pb-2 text-xs font-semibold cursor-pointer ${
                inspectorTab === 'selection' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {selectedEdge ? 'Link' : 'Block'}
              {inspectorTab === 'selection' && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-700" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'network'}
              onClick={() => setInspectorTab('network')}
              className={`relative mr-4 pb-2 text-xs font-semibold cursor-pointer ${
                inspectorTab === 'network' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Network
              {network.warnings.length > 0 && (
                <span className="ml-1 font-mono text-[10px] text-amber-700">
                  ({network.warnings.length})
                </span>
              )}
              {inspectorTab === 'network' && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-700" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'global'}
              onClick={() => setInspectorTab('global')}
              className={`relative pb-2 text-xs font-semibold cursor-pointer ${
                inspectorTab === 'global' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Global
              {inspectorTab === 'global' && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-700" />
              )}
            </button>
          </div>

          <div className="lab-scroll flex-1 overflow-y-auto p-4">
            {inspectorTab === 'selection' && selectedEdge && (() => {
              const er = network.edgeResults[selectedEdge.id];
              const srcNode = nodes.find((n) => n.id === selectedEdge.fromNodeId);
              const dstNode = nodes.find((n) => n.id === selectedEdge.toNodeId);
              const meta = PORT_TYPE_META[selectedEdge.portType];
              return (
                <div className="space-y-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: meta.color }}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                      {meta.label} Connection
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">
                      {srcNode?.label ?? selectedEdge.fromNodeId} → {dstNode?.label ?? selectedEdge.toNodeId}
                    </h3>
                    <div className="mt-0.5 text-[11px] text-slate-500">{meta.carrier}</div>
                  </div>

                  {er && (
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Transfer Flow</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {er.transferMagnitude.toFixed(2)} {er.unitLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Sink Utilization</span>
                        <span
                          className={`font-mono font-semibold ${
                            er.health === 'overload'
                              ? 'text-red-700'
                              : er.health === 'heavy'
                                ? 'text-amber-700'
                                : er.health === 'idle'
                                  ? 'text-slate-400'
                                  : 'text-teal-700'
                          }`}
                        >
                          {er.utilizationPct}% ({er.health})
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full ${
                            er.health === 'overload'
                              ? 'bg-red-600'
                              : er.health === 'heavy'
                                ? 'bg-amber-500'
                                : er.health === 'idle'
                                  ? 'bg-slate-400'
                                  : 'bg-teal-600'
                          }`}
                          style={{ width: `${Math.min(100, er.utilizationPct)}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[10.5px] text-slate-600">
                        <div>
                          <div className="text-slate-400">From Port</div>
                          <div className="font-mono font-medium text-slate-800">{selectedEdge.fromPortId}</div>
                        </div>
                        <div>
                          <div className="text-slate-400">To Port</div>
                          <div className="font-mono font-medium text-slate-800">{selectedEdge.toPortId}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteEdge(selectedEdge.id)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Disconnect Link
                  </button>
                </div>
              );
            })()}

            {inspectorTab === 'selection' && !selectedEdge && selectedNode && (() => {
              const mod = SYSTEM_MODULES[selectedNode.systemId];
              const nr = network.nodeResults[selectedNode.id];
              const faultMode = selectedNode.faultMode ?? 'nominal';

              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-blue-700">
                        {mod.family}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateNode(selectedNode)}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="Duplicate block"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNode(selectedNode.id)}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          title="Delete block"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={selectedNode.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, label: val } : n)),
                        );
                      }}
                      aria-label="Block display label"
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => onOpenSystemInLab(selectedNode.systemId, selectedNode.params)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Open in 3D Lab
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Live Block Availability / Outage Test */}
                  <div className="border-t border-slate-200 pt-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                      <ZapOff className="h-3.5 w-3.5 text-slate-500" />
                      Block Operating State
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'nominal', label: 'Nominal' },
                          { id: 'derated', label: '50% Derate' },
                          { id: 'tripped', label: 'Trip (0%)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            pushHistory(nodes, edges);
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === selectedNode.id ? { ...n, faultMode: opt.id } : n,
                              ),
                            );
                          }}
                          className={`rounded border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer ${
                            faultMode === opt.id
                              ? opt.id === 'tripped'
                                ? 'border-red-700 bg-red-700 text-white'
                                : opt.id === 'derated'
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-teal-700 bg-teal-700 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Presets */}
                  {mod.presets.length > 0 && (
                    <div className="border-t border-slate-200 pt-3">
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-800">Presets</div>
                      <div className="flex flex-wrap gap-1">
                        {mod.presets.map((pr) => (
                          <button
                            key={pr.id}
                            type="button"
                            onClick={() => {
                              pushHistory(nodes, edges);
                              setNodes((prev) =>
                                prev.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, params: { ...n.params, ...pr.params } }
                                    : n,
                                ),
                              );
                            }}
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50 cursor-pointer"
                          >
                            {pr.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Live Headline Metrics */}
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

                  {/* Per-Block Economics Card */}
                  {(() => {
                    const be = networkEcon.perBlock.find((b) => b.nodeId === selectedNode.id);
                    if (!be) return null;
                    return (
                      <div className="rounded-md border border-blue-200 bg-blue-50/40 p-2.5 text-[10.5px] space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-blue-900">Block Economics</span>
                          <button
                            type="button"
                            onClick={() => openEconModal('economics')}
                            className="text-[10px] font-medium text-blue-700 hover:underline cursor-pointer"
                          >
                            Breakdown
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums">
                          <div>
                            <div className="font-sans text-[9px] text-slate-500">CapEx</div>
                            <div className="font-semibold text-slate-900">${be.capexMUSD.toFixed(2)}M</div>
                          </div>
                          <div>
                            <div className="font-sans text-[9px] text-slate-500">O&amp;M/yr</div>
                            <div className="font-semibold text-slate-900">
                              ${((be.annualFixedOpexMUSD + be.annualVarFuelMUSD) * 1000).toFixed(0)}k
                            </div>
                          </div>
                          <div>
                            <div className="font-sans text-[9px] text-slate-500">LCOE</div>
                            <div className="font-semibold text-blue-700">
                              ${be.lcoeWithCarbonUSDPerMWh.toFixed(0)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* All Block Parameters */}
                  <div className="space-y-3 border-t border-slate-200 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        Parameters ({mod.parameters.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          pushHistory(nodes, edges);
                          setNodes((prev) =>
                            prev.map((n) =>
                              n.id === selectedNode.id
                                ? { ...n, params: defaultParamsForSystem(selectedNode.systemId) }
                                : n,
                            ),
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset
                      </button>
                    </div>
                    {mod.parameters.map((p) => {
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
                </div>
              );
            })()}

            {inspectorTab === 'selection' && !selectedNode && !selectedEdge && (
              <div className="text-xs text-slate-500">
                Select a block or wire link on the canvas to tune parameters, simulate faults, inspect transfers, or open it in the full 3D Lab.
              </div>
            )}

            {/* NETWORK BALANCE & DIAGNOSTICS TAB */}
            {inspectorTab === 'network' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-[9.5px] text-slate-500">Useful Out</div>
                    <div className="font-mono text-sm font-semibold text-blue-700">
                      {network.totalUsefulOutMW.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-[9.5px] text-slate-500">Total Loss</div>
                    <div className="font-mono text-sm font-semibold text-amber-700">
                      {network.totalLossMW.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-[9.5px] text-slate-500">Avg Efficiency</div>
                    <div className="font-mono text-sm font-semibold text-teal-700">
                      {network.efficiencyPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-[9.5px] text-slate-500">Est. Carbon</div>
                    <div className="font-mono text-sm font-semibold text-slate-900">
                      {network.carbonIntensityGPerKwh} g/kWh
                    </div>
                  </div>
                </div>

                {/* Live Techno-Economics & Carbon Price Slider */}
                <div className="rounded-md border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Techno-Economics</span>
                    <button
                      type="button"
                      onClick={() => openEconModal('economics')}
                      className="text-[10.5px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Full Analysis
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
                    <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                      <div className="font-sans text-[9px] text-slate-500">CapEx</div>
                      <div className="font-semibold text-slate-900">
                        ${networkEcon.totalCapexMUSD.toFixed(1)}M
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                      <div className="font-sans text-[9px] text-slate-500">LCOE</div>
                      <div className="font-semibold text-blue-700">
                        ${networkEcon.lcoeWithCarbonUSDPerMWh.toFixed(0)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                      <div className="font-sans text-[9px] text-slate-500">Payback</div>
                      <div className="font-semibold text-teal-700">
                        {networkEcon.simplePaybackYr >= 50
                          ? '50+'
                          : `${networkEcon.simplePaybackYr.toFixed(1)}y`}
                      </div>
                    </div>
                  </div>
                  <label className="block space-y-1 text-[10.5px]">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700">Carbon Price</span>
                      <span className="font-mono font-semibold text-orange-700">
                        ${econAssumptions.carbonPriceUSDPerTon}/tCO₂
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={250}
                      step={5}
                      value={econAssumptions.carbonPriceUSDPerTon}
                      onChange={(e) =>
                        handleUpdateEconAssumptions({
                          ...econAssumptions,
                          carbonPriceUSDPerTon: Number(e.target.value),
                        })
                      }
                      className="w-full accent-orange-600 cursor-pointer"
                    />
                    <div className="flex justify-between font-mono text-[9.5px] text-slate-500">
                      <span>Base ${networkEcon.lcoeBaseUSDPerMWh.toFixed(0)}</span>
                      <span>Grid ${networkEcon.fossilBaselineLcoeUSDPerMWh.toFixed(0)}/MWh</span>
                    </div>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px] tabular-nums">
                    <div className="rounded border border-slate-200 bg-white px-2 py-1 flex items-center justify-between">
                      <span className="font-sans text-[9px] text-slate-500">Min DSCR</span>
                      <span
                        className={`font-semibold ${
                          networkEcon.cashflow20Yr.minDscr === null
                            ? 'text-slate-500'
                            : networkEcon.cashflow20Yr.minDscr >= 1.3
                              ? 'text-teal-700'
                              : networkEcon.cashflow20Yr.minDscr >= 1.0
                                ? 'text-amber-700'
                                : 'text-red-700'
                        }`}
                      >
                        {networkEcon.cashflow20Yr.minDscr === null
                          ? '—'
                          : `${networkEcon.cashflow20Yr.minDscr.toFixed(2)}×`}
                      </span>
                    </div>
                    <div className="rounded border border-slate-200 bg-white px-2 py-1 flex items-center justify-between">
                      <span className="font-sans text-[9px] text-slate-500">20y NPV</span>
                      <span
                        className={`font-semibold ${
                          networkEcon.cashflow20Yr.equityNpv20YrMUSD >= 0
                            ? 'text-teal-700'
                            : 'text-orange-700'
                        }`}
                      >
                        {networkEcon.cashflow20Yr.equityNpv20YrMUSD >= 0 ? '+' : ''}$
                        {networkEcon.cashflow20Yr.equityNpv20YrMUSD.toFixed(0)}M
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEconModal('cashflow')}
                      className="rounded border border-blue-200 bg-white px-2 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                    >
                      20y Cashflow
                    </button>
                    <button
                      type="button"
                      onClick={() => openEconModal('montecarlo')}
                      className="rounded border border-orange-200 bg-white px-2 py-1 text-[10px] font-semibold text-orange-700 hover:bg-orange-50 cursor-pointer"
                    >
                      Monte Carlo
                    </button>
                    <button
                      type="button"
                      onClick={() => openEconModal('sensitivity')}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-teal-500 hover:text-teal-700 cursor-pointer"
                    >
                      2D Heatmap
                    </button>
                    <button
                      type="button"
                      onClick={() => openEconModal('weather')}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-blue-500 hover:text-blue-700 cursor-pointer"
                    >
                      Custom Day
                    </button>
                  </div>
                </div>

                {/* Carrier Totals */}
                <div className="border-t border-slate-200 pt-3">
                  <div className="mb-2 text-xs font-semibold text-slate-800">Flow by Port Type</div>
                  <div className="space-y-2">
                    {(Object.keys(PORT_TYPE_META) as PortType[]).map((pt) => {
                      const val = network.carrierTotals[pt];
                      if (val <= 0) return null;
                      const meta = PORT_TYPE_META[pt];
                      return (
                        <div key={pt} className="space-y-1 text-[11px]">
                          <div className="flex justify-between">
                            <span className="font-medium text-slate-700">{meta.label}</span>
                            <span className="font-mono text-slate-900">{val.toFixed(1)}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full"
                              style={{
                                width: `${Math.max(4, Math.round((val / maxCarrierVal) * 100))}%`,
                                backgroundColor: meta.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    {Object.values(network.carrierTotals).every((v) => v <= 0) && (
                      <div className="text-[11px] text-slate-400">No active flows yet.</div>
                    )}
                  </div>
                </div>

                {/* Zero-Unserved-Load 24h Capacity Auto-Sizer */}
                <div ref={zeroDeficitPanelRef} className="border-t border-slate-200 pt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                      <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                      Zero-Unserved-Load Sizing
                    </span>
                    <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500">
                      {weatherProfile.shortLabel}
                    </span>
                  </div>

                  {zeroDeficitPlan.alreadyZeroDeficit ? (
                    <div className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-2 text-[10.5px] text-teal-900">
                      24-hour unserved load is <strong className="font-mono">0.0 MWh</strong> ({zeroDeficitPlan.beforeSim.reliabilityPct.toFixed(0)}% reliability).
                    </div>
                  ) : (
                    <div className="rounded-md border border-slate-200 bg-slate-50/75 p-2.5 space-y-2 text-[10.5px]">
                      <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
                        <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                          <div className="font-sans text-[9px] text-slate-500">Unserved Load</div>
                          <div className="font-semibold text-slate-900">
                            <span className="text-amber-700">{zeroDeficitPlan.beforeSim.gridImportMWh.toFixed(1)}</span>
                            <span className="mx-1 text-slate-400">→</span>
                            <span className={zeroDeficitPlan.achievable ? 'text-teal-700' : 'text-orange-700'}>
                              {zeroDeficitPlan.afterSim.gridImportMWh.toFixed(1)} MWh
                            </span>
                          </div>
                        </div>
                        <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                          <div className="font-sans text-[9px] text-slate-500">Reliability</div>
                          <div className="font-semibold text-slate-900">
                            <span>{zeroDeficitPlan.beforeSim.reliabilityPct.toFixed(0)}%</span>
                            <span className="mx-1 text-slate-400">→</span>
                            <span className={zeroDeficitPlan.achievable ? 'text-teal-700' : 'text-blue-700'}>
                              {zeroDeficitPlan.afterSim.reliabilityPct.toFixed(0)}%
                            </span>
                          </div>
                        </div>
                        <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                          <div className="font-sans text-[9px] text-slate-500">CapEx Impact</div>
                          <div className="font-semibold text-slate-900">
                            ${networkEcon.totalCapexMUSD.toFixed(1)}M → ${zeroDeficitAfterEcon.totalCapexMUSD.toFixed(1)}M
                          </div>
                        </div>
                        <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                          <div className="font-sans text-[9px] text-slate-500">LCOE Shift</div>
                          <div className="font-semibold text-blue-700">
                            ${networkEcon.lcoeWithCarbonUSDPerMWh.toFixed(0)} → ${zeroDeficitAfterEcon.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh
                          </div>
                        </div>
                      </div>

                      <div className="text-[10px] leading-snug text-slate-600">
                        {zeroDeficitPlan.recommendationNote}
                      </div>

                      {zeroDeficitPlan.adjustments.length > 0 && (
                        <div className="space-y-1">
                          {zeroDeficitPlan.adjustments.map((adj) => (
                            <div
                              key={adj.id}
                              className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[10px]"
                            >
                              <span className="font-sans truncate text-slate-700">
                                {adj.nodeLabel} · {adj.paramLabel}
                              </span>
                              <span className="shrink-0 font-semibold text-blue-700">
                                {adj.currentValue} → {adj.suggestedValue} {adj.unit}
                              </span>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={handleApplyZeroDeficitSizing}
                            className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-teal-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-teal-800 cursor-pointer"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {zeroDeficitPlan.achievable
                              ? `Size Fleet for 0.0 MWh Deficit (${zeroDeficitPlan.adjustments.length})`
                              : `Apply Best Reduction (${zeroDeficitPlan.adjustments.length})`}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Link Bottleneck Auto-Sizing Advisor */}
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                      <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                      Link Bottleneck Advisor
                    </span>
                    {autoSizeSuggestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleApplyAutoSizing()}
                        className="rounded bg-blue-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        Fix All ({autoSizeSuggestions.length})
                      </button>
                    )}
                  </div>
                  {autoSizeSuggestions.length === 0 ? (
                    <div className="rounded border border-teal-200 bg-teal-50 px-2.5 py-2 text-[10.5px] text-teal-900">
                      Every connected block is well sized for current flows.
                    </div>
                  ) : (
                    autoSizeSuggestions.map((s) => (
                      <div
                        key={s.id}
                        className="rounded border border-blue-200 bg-blue-50/50 px-2.5 py-2 text-[10.5px] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{s.nodeLabel}</span>
                          <button
                            type="button"
                            onClick={() => handleApplyAutoSizing(s.id)}
                            className="rounded border border-blue-300 bg-white px-1.5 py-0.5 text-[9.5px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>
                        <div className="font-mono text-[10px] text-blue-900">
                          {s.paramLabel}: {s.currentValue} → <strong>{s.suggestedValue} {s.unit}</strong>
                        </div>
                        <div className="text-[10px] leading-snug text-slate-600">{s.reason}</div>
                      </div>
                    ))
                  )}
                </div>

                {/* Diagnostics & Warnings */}
                <div className="border-t border-slate-200 pt-3 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800">
                    Topology Diagnostics ({network.warnings.length})
                  </div>
                  {network.warnings.length === 0 ? (
                    <div className="rounded border border-teal-200 bg-teal-50 px-2.5 py-2 text-[11px] text-teal-900">
                      All links balanced with zero outages or isolated blocks.
                    </div>
                  ) : (
                    network.warnings.map((w, i) => (
                      <div
                        key={i}
                        className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10.5px] leading-snug text-amber-900"
                      >
                        {w}
                      </div>
                    ))
                  )}
                </div>

                {/* Connected Links Table */}
                {edges.length > 0 && (
                  <div className="border-t border-slate-200 pt-3">
                    <div className="mb-1.5 text-xs font-semibold text-slate-800">
                      Active Links ({edges.length})
                    </div>
                    <div className="space-y-1">
                      {edges.map((e) => {
                        const er = network.edgeResults[e.id];
                        const src = nodes.find((n) => n.id === e.fromNodeId)?.label ?? e.fromNodeId;
                        const dst = nodes.find((n) => n.id === e.toNodeId)?.label ?? e.toNodeId;
                        return (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => {
                              setSelectedEdgeId(e.id);
                              setSelectedNodeId(null);
                              setInspectorTab('selection');
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-left text-[10.5px] hover:border-blue-400 cursor-pointer"
                          >
                            <span className="truncate font-medium text-slate-800">
                              {src} → {dst}
                            </span>
                            <span className="shrink-0 font-mono text-slate-600">
                              {er ? `${er.transferMagnitude.toFixed(1)}` : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Import / Export Actions */}
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">Import & Export</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" /> Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Upload className="h-3 w-3" /> Import JSON
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportJson(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex w-full items-center justify-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> Export Network CSV
                  </button>
                </div>
              </div>
            )}

            {/* GLOBAL NETWORK PARAMETERS & AUTO-SCALING SOLVERS */}
            {inspectorTab === 'global' && (
              <BuilderGlobalTab
                nodes={nodes}
                edges={edges}
                weatherProfile={weatherProfile}
                customProfiles={customProfiles}
                onSelectProfile={setProfileId}
                onApplyNodes={(nextNodes, note) => {
                  pushHistory(nodes, edges);
                  setNodes(nextNodes);
                  showNotice('info', note);
                }}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Side-by-Side Split Comparison Inspector Drawer */}
      {splitDrawerOpen && (
        <BuilderSplitInspectorDrawer
          nodes={nodes}
          network={network}
          economics={networkEcon}
          onUpdateParam={(nodeId, paramId, val) => {
            setNodes((prev) =>
              prev.map((n) =>
                n.id === nodeId ? { ...n, params: { ...n.params, [paramId]: val } } : n,
              ),
            );
          }}
          onClose={() => setSplitDrawerOpen(false)}
        />
      )}

      {/* Drag-and-Drop Wiring Dock with Instant 24h Sparkline Preview */}
      <BuilderWiringDock
        weatherProfile={weatherProfile}
        onAddSystem={handleAddBlock}
      />

      {/* Collapsible 24-Hour Weather & Demand Dispatch Dock */}
      <BuilderDispatchDock
        open={dispatchDockOpen}
        onToggleOpen={() => setDispatchDockOpen((o) => !o)}
        profileId={profileId}
        onProfileChange={setProfileId}
        customProfiles={customProfiles}
        onOpenCurveEditor={() => openEconModal('weather')}
        simulation={dispatchSim}
        hour={dispatchHour}
        onHourChange={setDispatchHour}
        playing={dispatchPlaying}
        onTogglePlay={() => setDispatchPlaying((p) => !p)}
        speed={dispatchSpeed}
        onSpeedChange={setDispatchSpeed}
        onAutoSizeZeroDeficit={() => {
          setInspectorTab('network');
          window.requestAnimationFrame(() => {
            zeroDeficitPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
        }}
      />

      {/* Side-by-Side Build Comparison Modal */}
      {compareOpen && (
        <BuilderCompareModal
          currentTopology={{
            id: '__current__',
            name: topologyName,
            description: `${nodes.length} blocks · ${edges.length} links`,
            updatedAt: 'Current',
            nodes,
            edges,
          }}
          availableTopologies={[...STARTER_BLUEPRINTS, ...savedTopologies]}
          initialProfileId={profileId}
          assumptions={econAssumptions}
          customProfiles={customProfiles}
          onLoadTopology={handleLoadTopology}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* Techno-Economics, 2D Sensitivity Heatmap & Custom 24h Curve Modal */}
      {econModalOpen && (
        <BuilderEconomicsModal
          initialTab={econModalTab}
          nodes={nodes}
          edges={edges}
          economics={networkEcon}
          assumptions={econAssumptions}
          onAssumptionsChange={handleUpdateEconAssumptions}
          activeProfile={weatherProfile}
          customProfiles={customProfiles}
          onSaveCustomProfile={handleSaveCustomProfile}
          onDeleteCustomProfile={handleDeleteCustomProfile}
          onSelectProfile={setProfileId}
          onApplyParams={(xNodeId, xParamId, xVal, yNodeId, yParamId, yVal) => {
            pushHistory(nodes, edges);
            setNodes((prev) =>
              prev.map((n) => {
                if (n.id !== xNodeId && n.id !== yNodeId) return n;
                const np = { ...n.params };
                if (n.id === xNodeId) np[xParamId] = xVal;
                if (n.id === yNodeId) np[yParamId] = yVal;
                return { ...n, params: np };
              }),
            );
            showNotice('info', 'Applied optimal 2D sweep parameters to blocks');
          }}
          onClose={() => setEconModalOpen(false)}
        />
      )}

      {/* Printable Engineering Summary Report Modal */}
      {reportOpen && (
        <BuilderReportModal
          name={topologyName}
          nodes={nodes}
          edges={edges}
          network={network}
          simulation={dispatchSim}
          economics={networkEcon}
          assumptions={econAssumptions}
          suggestions={autoSizeSuggestions}
          onClose={() => setReportOpen(false)}
        />
      )}

      {/* 8,760h Annual, AC Power Flow / N-1, & Degradation / Tax Credits Modal */}
      {gridStudyOpen && (
        <Suspense fallback={null}>
          <BuilderGridStudyModal
            nodes={nodes}
            edges={edges}
            economics={networkEcon}
            assumptions={econAssumptions}
            onClose={() => setGridStudyOpen(false)}
          />
        </Suspense>
      )}

      {/* Stress-Test Scenarios & Fault Cascade Drawer */}
      {stressOpen && (
        <BuilderStressDrawer
          nodes={nodes}
          edges={edges}
          hasActiveStress={Boolean(stressBaseline)}
          onHighlightCascade={(res) => setStressHighlight(res)}
          onApplyScenario={(res) => {
            if (!stressBaseline) {
              setStressBaseline({
                nodes: nodes.map((n) => ({ ...n, params: { ...n.params } })),
                edges: edges.map((e) => ({ ...e })),
              });
            }
            pushHistory(nodes, edges);
            setNodes(res.stressedNodes);
            setEdges(res.stressedEdges);
            setStressHighlight(res);
            showNotice('warn', `Applied stress scenario: ${res.findings[0] ?? res.status}`);
          }}
          onApplyFix={(fix) => {
            pushHistory(nodes, edges);
            setNodes(fix.nextNodes);
            setEdges(fix.nextEdges);
            setStressHighlight(null);
            showNotice('info', `Applied fix: ${fix.title}`);
          }}
          onRestoreBaseline={() => {
            if (stressBaseline) {
              setNodes(stressBaseline.nodes);
              setEdges(stressBaseline.edges);
              setStressBaseline(null);
            }
            setStressHighlight(null);
            showNotice('info', 'Restored pre-stress baseline network');
          }}
          onClose={() => {
            setStressOpen(false);
            setStressHighlight(null);
          }}
        />
      )}

      {/* Automated Lowest-LCOE Mix Optimizer Modal */}
      {optimizerOpen && (
        <BuilderOptimizerModal
          nodes={nodes}
          edges={edges}
          profile={weatherProfile}
          assumptions={econAssumptions}
          onApply={(optimizedNodes, summary) => {
            pushHistory(nodes, edges);
            setNodes(optimizedNodes);
            showNotice('info', summary);
          }}
          onClose={() => setOptimizerOpen(false)}
        />
      )}
    </div>
  );
}
