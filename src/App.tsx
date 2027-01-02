/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Activity,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  Compass,
  Eye,
  Flame,
  Gauge,
  Keyboard,
  Layers,
  MapPin,
  MoveRight,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Search,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FaultEventRecord, ReplayFrame } from './components/FaultTransientReplay';
import type { InspectorTab } from './components/InspectorPanel';
import { LandingPage } from './components/LandingPage';
import { LabCutawayLessonOverlay } from './components/LabCutawayLessonOverlay';
import { UrjaLabLogo } from './components/UrjaLabLogo';
import { SYSTEM_LIST, SYSTEM_MODULES } from './physics/catalogue';
import {
  CITY_PRESETS,
  getCityLabParamOverrides,
  getCityPreset,
  WeatherCondition,
} from './physics/cityPresets';
import { PhysicsEngineClient, PhysicsSnapshot } from './physics/engineClient';
import { SYSTEM_FLOW_STAGES } from './physics/flowStages';
import {
  hasCompletedTour,
  loadSavedRuns,
  loadStoredBaseline,
  markTourCompleted,
  persistBaseline,
  persistSavedRuns,
} from './physics/storage';
import { decodeTopologyHash } from './physics/topologyHash';
import {
  ActiveFault,
  SavedRunSnapshot,
  SimulationOutput,
  SystemId,
  TimeSeriesSample,
} from './physics/types';
import type { CameraPresetId } from './scene/EnergyViewport';
import type { OverlayMode } from './scene/thermalMap';
import { lazyRetry } from './utils/lazyRetry';

const BuilderView = lazyRetry(() =>
  import('./components/BuilderView').then((m) => ({ default: m.BuilderView })),
);
const CommandPaletteModal = lazyRetry(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })),
);
const CompareView = lazyRetry(() =>
  import('./components/CompareView').then((m) => ({ default: m.CompareView })),
);
const ComponentCutoutModal = lazyRetry(() =>
  import('./components/ComponentCutoutModal').then((m) => ({ default: m.ComponentCutoutModal })),
);
const EnergyViewport = lazyRetry(() =>
  import('./scene/EnergyViewport').then((m) => ({ default: m.EnergyViewport })),
);
const InspectorPanel = lazyRetry(() =>
  import('./components/InspectorPanel').then((m) => ({ default: m.InspectorPanel })),
);
const KeyboardShortcutsModal = lazyRetry(() =>
  import('./components/KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal })),
);
const LibraryView = lazyRetry(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView })),
);
const OnboardingTour = lazyRetry(() =>
  import('./components/OnboardingTour').then((m) => ({ default: m.OnboardingTour })),
);
const ValidationView = lazyRetry(() =>
  import('./components/ValidationView').then((m) => ({ default: m.ValidationView })),
);

type ViewMode = 'landing' | 'lab' | 'builder' | 'library' | 'compare' | 'validation';

function getDefaultParams(systemId: SystemId): Record<string, number> {
  const mod = SYSTEM_MODULES[systemId];
  const out: Record<string, number> = {};
  for (const p of mod.parameters) {
    out[p.id] = p.defaultValue;
  }
  return out;
}

function decodeHashState(): { systemId: SystemId; params?: Record<string, number> } | null {
  try {
    const raw = window.location.hash;
    if (!raw || !raw.startsWith('#s=')) return null;
    const json = atob(decodeURIComponent(raw.slice(3)));
    const parsed = JSON.parse(json) as { systemId?: string; params?: Record<string, number> };
    if (parsed.systemId && parsed.systemId in SYSTEM_MODULES) {
      return { systemId: parsed.systemId as SystemId, params: parsed.params };
    }
  } catch {
    return null;
  }
  return null;
}

export default function App() {
  const initialHash = useMemo(() => decodeHashState(), []);
  const initialBuilderTopo = useMemo(() => decodeTopologyHash(window.location.hash), []);
  const initialSystemId: SystemId = initialHash?.systemId ?? 'wind';
  const initialParams = useMemo(
    () => ({
      ...getDefaultParams(initialSystemId),
      ...(initialHash?.params ?? {}),
    }),
    [initialHash, initialSystemId],
  );

  const [view, setView] = useState<ViewMode>(
    initialBuilderTopo ? 'builder' : initialHash ? 'lab' : 'landing',
  );
  const [systemId, setSystemId] = useState<SystemId>(initialSystemId);
  const [params, setParams] = useState<Record<string, number>>(initialParams);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('controls');
  const [inspectorOpen, setInspectorOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
  );
  const [dockOpen, setDockOpen] = useState(true);

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 5 | 20>(1);
  const [cutaway, setCutaway] = useState(false);
  const [showFlows, setShowFlows] = useState(true);
  const [showFlowArrows, setShowFlowArrows] = useState(false);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [explodeOpen, setExplodeOpen] = useState(false);
  const [showPins, setShowPins] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<{ id: CameraPresetId; token: number } | null>(null);
  const [dualCompare, setDualCompare] = useState(false);
  const [compareSystemId, setCompareSystemId] = useState<SystemId>('solar-pv');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [activeCityId, setActiveCityId] = useState<string>('');
  const [timeOfDay, setTimeOfDay] = useState<number>(12.5);
  const [weatherCond, setWeatherCond] = useState<WeatherCondition>('clear');
  const [atmOpen, setAtmOpen] = useState(false);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('off');
  const [showHudGauges, setShowHudGauges] = useState(false);
  const [resetCamToken, setResetCamToken] = useState(0);
  const [snapshotToken, setSnapshotToken] = useState(0);

  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [cutoutPartId, setCutoutPartId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<[number, number, number] | null>(null);
  const [baselineSnapshot, setBaselineSnapshot] = useState<SavedRunSnapshot | null>(() => loadStoredBaseline());
  const [savedRuns, setSavedRuns] = useState<SavedRunSnapshot[]>(() => loadSavedRuns());
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [hoveredFlowIdx, setHoveredFlowIdx] = useState<number | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [lessonOpen, setLessonOpen] = useState(false);
  const [lessonStep, setLessonStep] = useState(0);
  const tourAutoCheckedRef = useRef(false);

  const activeModule = SYSTEM_MODULES[systemId];

  const groupedSystems = useMemo(() => {
    const order = [
      'Renewable generation',
      'Thermal and nuclear',
      'Storage and fuels',
      'Networks, conversion and demand',
    ] as const;
    return order.map((family) => ({
      family,
      items: SYSTEM_LIST.filter((s) => s.family === family),
    }));
  }, []);

  useEffect(() => {
    if (!switcherOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [switcherOpen]);

  // Global Ctrl+K / Cmd+K palette, ? cheatsheet, and crisp 3D Lab shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }
      if (view !== 'lab' || e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (k === 'c') {
        setCutaway((c) => !c);
      } else if (k === 'e') {
        setExplodeFactor((v) => (v > 0.05 ? 0 : 0.75));
      } else if (k === 'f') {
        setShowFlows((f) => !f);
      } else if (k === 'a') {
        setShowFlows(true);
        setShowFlowArrows((a) => !a);
      } else if (k === 'p') {
        setShowPins((p) => !p);
      } else if (k === 't') {
        setOverlayMode((m) => (m === 'thermal' ? 'off' : 'thermal'));
      } else if (k === 's') {
        setOverlayMode((m) => (m === 'stress' ? 'off' : 'stress'));
      } else if (k === 'd') {
        setDualCompare((d) => !d);
      } else if (k === 'r') {
        setResetCamToken((t) => t + 1);
      } else if (k === 'h') {
        setDockOpen((d) => !d);
      } else if (k === '1') {
        setCameraPreset({ id: 'iso', token: Date.now() });
      } else if (k === '2') {
        setCameraPreset({ id: 'front', token: Date.now() });
      } else if (k === '3') {
        setCameraPreset({ id: 'top', token: Date.now() });
      } else if (k === '4') {
        setCameraPreset({ id: 'close', token: Date.now() });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  const handleApplyCityPreset = useCallback(
    (cityId: string) => {
      setActiveCityId(cityId);
      const city = getCityPreset(cityId);
      if (!city) {
        setTimeOfDay(12.5);
        setWeatherCond('clear');
        return;
      }
      setTimeOfDay(city.defaultTimeOfDay);
      setWeatherCond(city.defaultWeather);
      const available = SYSTEM_MODULES[systemId].parameters.map((p) => p.id);
      const overrides = getCityLabParamOverrides(city, systemId, available);
      if (Object.keys(overrides).length > 0) {
        const next = { ...params, ...overrides };
        setParams(next);
        engineRef.current?.updateParams(next);
      }
    },
    [params, systemId],
  );

  const weatherParticleMode = useMemo<'none' | 'rain' | 'dust' | 'snow'>(() => {
    const isCold =
      activeCityId === 'reykjavik' || activeCityId === 'zurich' || activeCityId === 'edinburgh';
    const isArid =
      activeCityId === 'phoenix' || activeCityId === 'dubai' || activeCityId === 'new-delhi';
    if (isCold && (weatherCond === 'overcast' || weatherCond === 'storm')) return 'snow';
    if (weatherCond === 'storm') return 'rain';
    if (isArid) return 'dust';
    return 'none';
  }, [activeCityId, weatherCond]);

  const handleSnapshotDataUrl = useCallback(
    (dataUrl: string) => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `urja-lab-${systemId}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [systemId],
  );

  // Lightweight synchronous snapshot for optional side-by-side Dual 3D Lab compare (zero extra worker)
  const compareModule = SYSTEM_MODULES[compareSystemId];
  const compareSnapshot = useMemo(() => {
    if (!dualCompare) return null;
    const defParams = getDefaultParams(compareSystemId);
    const st = compareModule.createInitialState(defParams);
    return compareModule.step(st, defParams, 0.05, []).output;
  }, [compareModule, compareSystemId, dualCompare]);

  // Initial synchronous snapshot before first worker message arrives (zero blank frame)
  const initialSnapshot = useMemo<PhysicsSnapshot>(() => {
    const mod = SYSTEM_MODULES[initialSystemId];
    const st = mod.createInitialState(initialParams);
    const res = mod.step(st, initialParams, 0.05, []);
    return {
      systemId: initialSystemId,
      simTime: res.nextState.t,
      output: res.output,
      activeFaults: [],
      samples: [{ t: Number(res.nextState.t.toFixed(2)), values: res.output.channels }],
      solverStepMs: 0,
      mode: 'worker',
    };
  }, [initialParams, initialSystemId]);

  const [snapshot, setSnapshot] = useState<PhysicsSnapshot>(initialSnapshot);
  const [replayHistory, setReplayHistory] = useState<ReplayFrame[]>(() => [
    { t: initialSnapshot.simTime, output: initialSnapshot.output, activeFaults: [] },
  ]);
  const [faultEvents, setFaultEvents] = useState<FaultEventRecord[]>([]);
  const [replayIdx, setReplayIdx] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const engineRef = useRef<PhysicsEngineClient | null>(null);

  // Record incoming physics snapshots and fault start/end intervals for 3D transient replay
  const recordSnapshotForReplay = useCallback((nextSnap: PhysicsSnapshot) => {
    setReplayHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.abs(last.t - nextSnap.simTime) < 1e-4 && prev.length > 0) {
        return [...prev.slice(0, -1), { t: nextSnap.simTime, output: nextSnap.output, activeFaults: nextSnap.activeFaults }];
      }
      const next = [...prev, { t: nextSnap.simTime, output: nextSnap.output, activeFaults: nextSnap.activeFaults }];
      return next.length > 240 ? next.slice(next.length - 240) : next;
    });

    if (nextSnap.activeFaults.length > 0) {
      const mod = SYSTEM_MODULES[nextSnap.systemId];
      setFaultEvents((prev) => {
        let updated = prev;
        for (const af of nextSnap.activeFaults) {
          const uid = `${nextSnap.systemId}:${af.id}:${af.startedAt.toFixed(3)}`;
          if (!updated.some((e) => e.uid === uid)) {
            const def = mod.faults.find((f) => f.id === af.id);
            updated = [
              ...updated.slice(-15),
              {
                uid,
                faultId: af.id,
                label: def?.label ?? af.id,
                startedAt: af.startedAt,
                endsAt: af.endsAt,
              },
            ];
          }
        }
        return updated;
      });
    }
  }, []);

  // Spawn dedicated Web Worker physics engine ONLY when in 3D Lab, disposing immediately when leaving
  useEffect(() => {
    if (view !== 'lab') {
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
      return;
    }

    const client = new PhysicsEngineClient(systemId, params);
    engineRef.current = client;

    const unsubSnap = client.onSnapshot((nextSnap) => {
      setSnapshot(nextSnap);
      setWorkerError(null);
      recordSnapshotForReplay(nextSnap);
    });
    const unsubErr = client.onError((msg) => {
      setWorkerError(msg);
    });

    client.setPlaying(playing && replayIdx === null);
    client.setSpeed(speed);

    return () => {
      unsubSnap();
      unsubErr();
      client.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Smooth transient replay playback loop when user clicks "Replay Trace"
  useEffect(() => {
    if (!replayPlaying || replayHistory.length < 2) return;
    const id = window.setInterval(() => {
      setReplayIdx((cur) => {
        const idx = cur ?? 0;
        if (idx >= replayHistory.length - 1) {
          setReplayPlaying(false);
          return null;
        }
        return idx + 1;
      });
    }, 95);
    return () => window.clearInterval(id);
  }, [replayPlaying, replayHistory.length]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Forward play/pause and speed multiplier to the Web Worker (pause outside lab or during replay scrub)
  useEffect(() => {
    engineRef.current?.setPlaying(playing && view === 'lab' && replayIdx === null);
  }, [playing, view, replayIdx]);

  useEffect(() => {
    engineRef.current?.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
    if (view === 'lab' && !tourAutoCheckedRef.current) {
      tourAutoCheckedRef.current = true;
      if (!hasCompletedTour()) {
        setTourStep(0);
        setTourOpen(true);
      }
    }
  }, [view]);

  // Switch system cleanly
  const handleSelectSystem = useCallback((nextId: SystemId, presetId?: string) => {
    const mod = SYSTEM_MODULES[nextId];
    let nextParams = getDefaultParams(nextId);
    if (presetId) {
      const preset = mod.presets.find((p) => p.id === presetId);
      if (preset) nextParams = { ...nextParams, ...preset.params };
    }
    const st = mod.createInitialState(nextParams);
    const res = mod.step(st, nextParams, 0.05, []);
    setSnapshot({
      systemId: nextId,
      simTime: res.nextState.t,
      output: res.output,
      activeFaults: [],
      samples: [{ t: Number(res.nextState.t.toFixed(2)), values: res.output.channels }],
      solverStepMs: 0,
      mode: engineRef.current?.usingWorker ? 'worker' : 'fallback',
    });
    setReplayHistory([{ t: res.nextState.t, output: res.output, activeFaults: [] }]);
    setFaultEvents([]);
    setReplayIdx(null);
    setReplayPlaying(false);
    setSystemId(nextId);
    setParams(nextParams);
    setSelectedPartId(null);
    setCutoutPartId(null);
    setHoveredFlowIdx(null);
    setFocusTarget(null);
    engineRef.current?.setSystem(nextId, nextParams);
    setView('lab');
  }, []);

  const handleSelectSystemAndParams = useCallback((nextId: SystemId, nextParams: Record<string, number>) => {
    const mod = SYSTEM_MODULES[nextId];
    const st = mod.createInitialState(nextParams);
    const res = mod.step(st, nextParams, 0.05, []);
    setSnapshot({
      systemId: nextId,
      simTime: res.nextState.t,
      output: res.output,
      activeFaults: [],
      samples: [{ t: Number(res.nextState.t.toFixed(2)), values: res.output.channels }],
      solverStepMs: 0,
      mode: engineRef.current?.usingWorker ? 'worker' : 'fallback',
    });
    setReplayHistory([{ t: res.nextState.t, output: res.output, activeFaults: [] }]);
    setFaultEvents([]);
    setReplayIdx(null);
    setReplayPlaying(false);
    setSystemId(nextId);
    setParams(nextParams);
    setSelectedPartId(null);
    setCutoutPartId(null);
    setFocusTarget(null);
    engineRef.current?.setSystem(nextId, nextParams);
    setView('lab');
  }, []);

  // Keyboard shortcuts (Space = Play/Pause, H = Hide/Show Dock, C = Cutaway)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && view === 'lab') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'h' && view === 'lab') {
        setDockOpen((d) => !d);
      } else if (e.key.toLowerCase() === 'c' && view === 'lab') {
        setCutaway((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const handleParamChange = (id: string, value: number) => {
    const next = { ...params, [id]: value };
    setParams(next);
    engineRef.current?.updateParams(next);
  };

  const handlePresetSelect = (presetId: string) => {
    const preset = activeModule.presets.find((p) => p.id === presetId);
    if (!preset) return;
    const next = { ...params, ...preset.params };
    setParams(next);
    engineRef.current?.resetSim(next);
  };

  const handleResetParams = () => {
    const next = getDefaultParams(systemId);
    setParams(next);
    engineRef.current?.resetSim(next);
  };

  const handleResetSim = () => {
    setReplayIdx(null);
    setReplayPlaying(false);
    setReplayHistory([]);
    setFaultEvents([]);
    engineRef.current?.resetSim(params);
  };

  const handleSelectPart = useCallback(
    (partId: string | null) => {
      setSelectedPartId(partId);
      if (partId) {
        const part = SYSTEM_MODULES[systemId].parts.find((p) => p.id === partId);
        if (part?.focusTarget) setFocusTarget(part.focusTarget);
        setInspectorOpen(true);
        setInspectorTab('explain');
      }
    },
    [systemId],
  );

  const handleInjectFault = (faultId: string) => {
    const def = activeModule.faults.find((f) => f.id === faultId);
    if (!def) return;
    setReplayIdx(null);
    setReplayPlaying(false);
    setPlaying(true);
    engineRef.current?.injectFault(faultId, def.durationSec);
  };

  const saveSnapshot = (snap: SavedRunSnapshot) => {
    setBaselineSnapshot(snap);
    persistBaseline(snap);
  };

  const handlePinCurrent = () => {
    const snap: SavedRunSnapshot = {
      id: `run-${Date.now()}`,
      label: `Run A (${activeModule.shortName})`,
      systemId,
      modelVersion: activeModule.version,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      params: { ...params },
      output: snapshot.output,
    };
    saveSnapshot(snap);
  };

  const handleClearBaseline = () => {
    setBaselineSnapshot(null);
    persistBaseline(null);
  };

  const handleSaveRun = (label: string) => {
    const entry: SavedRunSnapshot = {
      id: `run-${Date.now()}`,
      label,
      systemId,
      modelVersion: activeModule.version,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      params: { ...params },
      output: snapshot.output,
    };
    setSavedRuns((prev) => {
      const next = [entry, ...prev].slice(0, 40);
      persistSavedRuns(next);
      return next;
    });
  };

  const handleLoadRun = (run: SavedRunSnapshot) => {
    handleSelectSystemAndParams(run.systemId, {
      ...getDefaultParams(run.systemId),
      ...run.params,
    });
  };

  const handlePinSavedRun = (run: SavedRunSnapshot) => {
    saveSnapshot(run);
  };

  const handleDeleteSavedRun = (id: string) => {
    setSavedRuns((prev) => {
      const next = prev.filter((r) => r.id !== id);
      persistSavedRuns(next);
      return next;
    });
  };

  const handleFinishTour = useCallback(() => {
    setTourOpen(false);
    markTourCompleted();
  }, []);

  const handleShareLink = async () => {
    const payload = encodeURIComponent(btoa(JSON.stringify({ systemId, params })));
    const url = `${window.location.origin}${window.location.pathname}#s=${payload}`;
    window.history.replaceState(null, '', `#s=${payload}`);
    try {
      await navigator.clipboard.writeText(url);
      setShareFeedback('Link Copied');
    } catch {
      setShareFeedback('URL Updated');
    }
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  const handleExportCsv = () => {
    const channelKeys = activeModule.channels.map((c) => c.key);
    const header = [
      'time_s',
      ...channelKeys.map((k) => {
        const ch = activeModule.channels.find((c) => c.key === k)!;
        return `${ch.key}_${ch.unit.replace(/[^a-zA-Z0-9]/g, '')}`;
      }),
    ];
    const metaLines = [
      `# Urja Lab Export`,
      `# System: ${activeModule.name} (${activeModule.id})`,
      `# Model Version: ${activeModule.version}`,
      `# Validation: ${activeModule.validation.statusLabel}`,
      `# Solver: ${snapshot.mode === 'worker' ? 'Web Worker' : 'Local Fallback'}`,
      `# Parameters: ${JSON.stringify(params)}`,
    ];
    const samplesToExport: TimeSeriesSample[] =
      snapshot.samples.length > 0
        ? snapshot.samples
        : [{ t: snapshot.simTime, values: snapshot.output.channels }];
    const rows = samplesToExport.map((s) =>
      [s.t.toFixed(2), ...channelKeys.map((k) => String(s.values[k] ?? ''))].join(','),
    );
    const csv = [...metaLines, header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `urja-lab-${systemId}-v${activeModule.version}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const navItems: { id: ViewMode; label: string }[] = [
    { id: 'library', label: 'Library' },
    { id: 'lab', label: 'Lab' },
    { id: 'builder', label: 'Builder' },
    { id: 'compare', label: 'Compare' },
    { id: 'validation', label: 'Validation' },
  ];

  const replayedFrame =
    replayIdx !== null && replayHistory[replayIdx] ? replayHistory[replayIdx] : null;
  const isReplaying = replayedFrame !== null;
  const currentOutput: SimulationOutput = replayedFrame ? replayedFrame.output : snapshot.output;
  const activeFaults: ActiveFault[] = replayedFrame ? replayedFrame.activeFaults : snapshot.activeFaults;
  const displaySimTime = replayedFrame ? replayedFrame.t : snapshot.simTime;
  const primaryFault = activeModule.faults[0];
  const primaryFaultActive = primaryFault && activeFaults.some((f) => f.id === primaryFault.id);

  if (view === 'landing') {
    return (
      <LandingPage
        onEnterLab={(targetId, initialOverlay, nextParams) => {
          if (initialOverlay) setOverlayMode(initialOverlay);
          if (targetId && nextParams) {
            handleSelectSystemAndParams(targetId, nextParams);
          } else if (targetId && targetId !== systemId) {
            handleSelectSystem(targetId);
          } else {
            setView('lab');
          }
        }}
        onOpenBuilder={() => setView('builder')}
        onOpenLibrary={() => setView('library')}
        onOpenCompare={() => setView('compare')}
        onOpenValidation={() => setView('validation')}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#f4f6f9] text-slate-900">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/90 bg-white/92 px-4 shadow-2xs backdrop-blur-md sm:gap-8 sm:px-6">
        {/* Zone 1: Brand logo mark & wordmark */}
        <button
          type="button"
          onClick={() => setView('landing')}
          className="whitespace-nowrap shrink-0 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
          title="Return to Urja Lab home page"
        >
          <UrjaLabLogo size={28} />
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-4 overflow-x-auto sm:gap-7" aria-label="Primary">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/25 ${
                  active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-t-full bg-blue-700" />}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick command palette, shortcuts cheatsheet, Export CSV */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Command Palette (Ctrl+K / Cmd+K)"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden sm:inline rounded border border-slate-200 bg-white px-1 font-mono text-[9.5px] text-slate-500">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="hidden sm:inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 shrink-0 cursor-pointer"
            title="Keyboard shortcuts (?)"
            aria-label="Open keyboard shortcuts"
          >
            <Keyboard className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="rounded-md bg-slate-900 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25"
          >
            Export CSV
          </button>
        </div>
      </header>

      {workerError && (
        <div className="shrink-0 border-b border-red-200 bg-red-50 px-5 py-1.5 text-xs text-red-800">
          Physics solver notice: {workerError}
        </div>
      )}

      {/* Main Workspace Area */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center bg-[#f4f6f9] text-xs font-medium text-slate-500">
              Loading workspace…
            </div>
          }
        >
        {view === 'library' && (
          <LibraryView activeSystemId={systemId} onOpenSystem={handleSelectSystem} />
        )}

        {view === 'builder' && (
          <BuilderView
            initialTopology={initialBuilderTopo}
            onOpenSystemInLab={(id, nextParams) =>
              handleSelectSystemAndParams(id, nextParams ?? getDefaultParams(id))
            }
          />
        )}

        {view === 'compare' && (
          <CompareView
            activeSystemId={systemId}
            liveParams={params}
            onSelectSystemAndParams={handleSelectSystemAndParams}
          />
        )}

        {view === 'validation' && (
          <ValidationView
            activeSystemId={systemId}
            onSelectSystem={(id) => handleSelectSystem(id)}
          />
        )}

        {view === 'lab' && (
          <div className="flex h-full w-full flex-col lg:flex-row">
            {/* 3D Viewport Stage (Single or Side-by-Side Dual 3D Compare) */}
            <div className="relative min-h-[300px] flex-1 overflow-hidden bg-[#eaeff4]">
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center bg-[#eaeff4] text-xs font-medium text-slate-500">
                    Initializing 3D CAD viewport…
                  </div>
                }
              >
                <div
                  className={`grid h-full w-full min-h-0 min-w-0 overflow-hidden ${
                    dualCompare
                      ? 'grid-cols-1 grid-rows-2 xl:grid-cols-2 xl:grid-rows-1 gap-0.5 bg-slate-300'
                      : 'grid-cols-1 grid-rows-1'
                  }`}
                >
                  <div className="relative h-full w-full min-h-0 min-w-0 overflow-hidden bg-[#eaeff4]">
                    <EnergyViewport
                      systemId={systemId}
                      parts={activeModule.parts}
                      signals={currentOutput.signals}
                      selectedPartId={selectedPartId}
                      cutaway={cutaway}
                      showFlows={showFlows}
                      showFlowArrows={showFlowArrows}
                      explodeFactor={explodeFactor}
                      showPins={showPins}
                      cameraPreset={cameraPreset}
                      atmosphere={{ timeOfDay, weather: weatherCond }}
                      layoutKey={dualCompare ? 'dual' : 'single'}
                      weatherParticleMode={weatherParticleMode}
                      snapshotToken={snapshotToken}
                      onSnapshotDataUrl={handleSnapshotDataUrl}
                      playing={playing && !isReplaying}
                      overlayMode={overlayMode}
                      activeFaults={activeFaults}
                      warnings={currentOutput.warnings}
                      operatingTone={currentOutput.operatingTone}
                      showHudGauges={showHudGauges}
                      headlineMetrics={currentOutput.headline}
                      resetToken={resetCamToken}
                      focusTarget={focusTarget}
                      onSelectPart={handleSelectPart}
                      onOpenCutout={(pid) => {
                        setSelectedPartId(pid);
                        setCutoutPartId(pid);
                      }}
                    />
                  </div>
                  {dualCompare && compareSnapshot && (
                    <div className="relative h-full w-full min-h-0 min-w-0 overflow-hidden bg-[#eaeff4]">
                      <EnergyViewport
                        systemId={compareSystemId}
                        parts={compareModule.parts}
                        signals={compareSnapshot.signals}
                        selectedPartId={null}
                        cutaway={cutaway}
                        showFlows={showFlows}
                        showFlowArrows={showFlowArrows}
                        explodeFactor={explodeFactor}
                        showPins={showPins}
                        cameraPreset={cameraPreset}
                        atmosphere={{ timeOfDay, weather: weatherCond }}
                        weatherParticleMode={weatherParticleMode}
                        playing={playing && !isReplaying}
                        overlayMode={overlayMode}
                        resetToken={resetCamToken}
                        focusTarget={null}
                        onSelectPart={(pid) => {
                          if (pid) {
                            handleSelectSystem(compareSystemId);
                            setDualCompare(false);
                          }
                        }}
                      />
                      <div className="absolute top-16 right-4 z-10 flex items-center gap-1.5 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-sm">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                          System B
                        </span>
                        <select
                          value={compareSystemId}
                          onChange={(e) => setCompareSystemId(e.target.value as SystemId)}
                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                        >
                          {SYSTEM_LIST.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </Suspense>

              {/* Top-left unboxed system readout + quick switcher */}
              <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex flex-wrap items-start justify-between gap-3">
                <div ref={switcherRef} className="pointer-events-auto relative rounded-lg border border-slate-200/95 bg-white/92 px-3 py-2 shadow-sm backdrop-blur-sm">
                  <div className="text-[11px] text-slate-500 whitespace-nowrap">
                    <span>{activeModule.family}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-medium text-slate-700">{currentOutput.operatingState}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSwitcherOpen((o) => !o)}
                      className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                      aria-expanded={switcherOpen}
                      aria-haspopup="listbox"
                    >
                      <span>{activeModule.name}</span>
                      <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform ${switcherOpen ? 'rotate-180' : ''}`} />
                    </button>
                    <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const idx = SYSTEM_LIST.findIndex((s) => s.id === systemId);
                          const prev = SYSTEM_LIST[(idx - 1 + SYSTEM_LIST.length) % SYSTEM_LIST.length];
                          handleSelectSystem(prev.id);
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        title="Previous system"
                        aria-label="Previous system"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono text-[10.5px] tabular-nums text-slate-500">
                        {SYSTEM_LIST.findIndex((s) => s.id === systemId) + 1}/{SYSTEM_LIST.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const idx = SYSTEM_LIST.findIndex((s) => s.id === systemId);
                          const next = SYSTEM_LIST[(idx + 1) % SYSTEM_LIST.length];
                          handleSelectSystem(next.id);
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        title="Next system"
                        aria-label="Next system"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {switcherOpen && (
                    <div
                      role="listbox"
                      className="lab-scroll absolute top-full left-0 mt-1.5 max-h-[68vh] w-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-lg z-30"
                    >
                      {groupedSystems.map((grp) => (
                        <div key={grp.family} className="mb-2.5 last:mb-0">
                          <div className="px-2 py-1 text-[10.5px] font-semibold text-slate-500">
                            {grp.family} · {grp.items.length}
                          </div>
                          <div className="flex flex-col">
                            {grp.items.map((sys) => {
                              const active = sys.id === systemId;
                              return (
                                <button
                                  key={sys.id}
                                  type="button"
                                  role="option"
                                  aria-selected={active}
                                  onClick={() => {
                                    handleSelectSystem(sys.id);
                                    setSwitcherOpen(false);
                                  }}
                                  className={`flex items-center justify-between rounded px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-blue-700 font-semibold text-white'
                                      : 'text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  <span className="truncate">{sys.name}</span>
                                  <span className={`ml-2 font-mono text-[10px] shrink-0 ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                                    {sys.shortName}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top-right viewport view toggles */}
                <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCutaway((c) => !c)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      cutaway
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Toggle cutaway shell (C)"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    Cutaway
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setExplodeOpen((o) => !o)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                        explodeFactor > 0.01
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                      }`}
                      title="Expand subsystem assembly (Exploded View)"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Explode{explodeFactor > 0.01 ? ` ${Math.round(explodeFactor * 100)}%` : ''}
                    </button>
                    {explodeOpen && (
                      <div className="absolute top-full right-0 z-30 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                          <span>Exploded View</span>
                          <span className="font-mono text-blue-700">{Math.round(explodeFactor * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={explodeFactor}
                          onChange={(e) => setExplodeFactor(Number(e.target.value))}
                          className="mt-2 h-1.5 w-full cursor-pointer accent-blue-700"
                        />
                        <div className="mt-2 grid grid-cols-3 gap-1 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setExplodeFactor(0)}
                            className="rounded border border-slate-200 py-0.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            0%
                          </button>
                          <button
                            type="button"
                            onClick={() => setExplodeFactor(0.5)}
                            className="rounded border border-blue-200 bg-blue-50 py-0.5 font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                          >
                            50%
                          </button>
                          <button
                            type="button"
                            onClick={() => setExplodeFactor(1)}
                            className="rounded border border-blue-200 bg-blue-50 py-0.5 font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                          >
                            100%
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFlows((f) => !f)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      showFlows
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Show physical energy/flow streamlines"
                  >
                    {systemId === 'wind' ? <Wind className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    Flows
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!showFlows) setShowFlows(true);
                      setShowFlowArrows((a) => !a);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      showFlowArrows
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Toggle 3D directional flow arrows"
                  >
                    <MoveRight className="h-3.5 w-3.5" />
                    Arrows
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPins((p) => !p)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      showPins
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Toggle world-space annotation pins"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Pins
                  </button>
                  <button
                    type="button"
                    onClick={() => setDualCompare((d) => !d)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      dualCompare
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Compare two 3D energy systems side by side"
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    Compare 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayMode((m) => (m === 'thermal' ? 'off' : 'thermal'))}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      overlayMode === 'thermal'
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Toggle live thermal temperature field overlay"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Thermal
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayMode((m) => (m === 'stress' ? 'off' : 'stress'))}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      overlayMode === 'stress'
                        ? 'border-rose-700 bg-rose-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Toggle live mechanical stress color overlay (S)"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    Stress
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setAtmOpen((o) => !o)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                        atmOpen || activeCityId || weatherCond !== 'clear' || Math.abs(timeOfDay - 12.5) > 2
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                      }`}
                      title="City weather presets, time-of-day sun arc, and sky lighting"
                    >
                      <Sun className="h-3.5 w-3.5" />
                      {activeCityId ? getCityPreset(activeCityId)?.name ?? 'Sky' : 'Sky'}
                    </button>
                    {atmOpen && (
                      <div className="absolute top-full right-0 z-30 mt-1.5 w-64 rounded-lg border border-slate-200 bg-white p-3.5 shadow-xl space-y-3 text-xs">
                        <div>
                          <label className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                            Real-World City Preset
                          </label>
                          <select
                            value={activeCityId}
                            onChange={(e) => handleApplyCityPreset(e.target.value)}
                            className="mt-1 w-full rounded border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="">Default Studio</option>
                            {CITY_PRESETS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}, {c.country} ({c.meanWindMs} m/s · {c.peakIrradianceWm2} W/m²)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-700">Time of Day</span>
                            <span className="font-mono font-semibold text-blue-700">
                              {String(Math.floor(timeOfDay)).padStart(2, '0')}:
                              {String(Math.round((timeOfDay % 1) * 60) % 60).padStart(2, '0')}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={23.9}
                            step={0.25}
                            value={timeOfDay}
                            onChange={(e) => setTimeOfDay(Number(e.target.value))}
                            className="mt-1.5 h-1.5 w-full cursor-pointer accent-amber-600"
                          />
                          <div className="mt-1.5 grid grid-cols-4 gap-1 text-[10px]">
                            {(
                              [
                                ['Dawn', 6.5],
                                ['Noon', 12.5],
                                ['Dusk', 18.2],
                                ['Night', 22.5],
                              ] as const
                            ).map(([lbl, hr]) => (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => setTimeOfDay(hr)}
                                className="rounded border border-slate-200 py-0.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                            Weather Sky
                          </span>
                          <div className="mt-1 grid grid-cols-2 gap-1 text-[10.5px]">
                            {(
                              [
                                ['clear', 'Clear'],
                                ['partly-cloudy', 'Cloudy'],
                                ['overcast', 'Overcast'],
                                ['storm', 'Storm'],
                              ] as const
                            ).map(([id, lbl]) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setWeatherCond(id)}
                                className={`rounded border px-2 py-1 font-medium cursor-pointer ${
                                  weatherCond === id
                                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHudGauges((g) => !g)}
                    className={`hidden sm:inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      showHudGauges
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Pin live numeric gauges onto the 3D canvas"
                  >
                    <Gauge className="h-3.5 w-3.5" />
                    Gauges
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !lessonOpen;
                      setLessonOpen(next);
                      if (next) {
                        setTourOpen(false);
                        setCutaway(true);
                        setLessonStep(0);
                        const first = activeModule.parts[0];
                        if (first) handleSelectPart(first.id);
                      }
                    }}
                    className={`hidden sm:inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      lessonOpen
                        ? 'border-indigo-700 bg-indigo-700 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Launch guided cutaway lesson for this energy system"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Lessons
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLessonOpen(false);
                      setTourStep(0);
                      setTourOpen((o) => !o);
                    }}
                    className={`hidden sm:inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                      tourOpen
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white/92 text-slate-700 hover:bg-white'
                    }`}
                    title="Launch interactive Lab tour"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Tour
                  </button>
                  <div className="hidden md:flex items-center rounded-md border border-slate-200 bg-white/92 shadow-sm overflow-hidden">
                    {(['iso', 'front', 'top', 'close'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCameraPreset({ id: preset, token: Date.now() })}
                        className="px-2 py-1.5 text-[11px] font-medium capitalize text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                        title={`Switch camera to ${preset} view`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSnapshotToken((t) => t + 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white/92 px-2 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-white cursor-pointer whitespace-nowrap"
                    title="Export high-res PNG snapshot of the 3D scene"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetCamToken((t) => t + 1)}
                    className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white/92 px-2 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-white cursor-pointer whitespace-nowrap"
                    title="Reset camera angle"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorOpen((o) => !o)}
                    className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white/92 p-1.5 text-slate-700 shadow-sm hover:bg-white cursor-pointer"
                    title={inspectorOpen ? 'Hide inspector panel' : 'Show inspector panel'}
                    aria-label={inspectorOpen ? 'Hide inspector panel' : 'Show inspector panel'}
                  >
                    {inspectorOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Stage-by-stage Medium / Fuel / State Flow Strip + Bottom Control Dock */}
              <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center max-w-[96vw]">
                {showFlows && dockOpen && (() => {
                  const stages = SYSTEM_FLOW_STAGES[systemId] ?? [];
                  const hoveredStage = hoveredFlowIdx !== null ? stages[hoveredFlowIdx] : null;
                  return (
                    <div
                      className="pointer-events-auto relative mb-1.5 flex max-w-[94vw] flex-col items-center"
                      onMouseLeave={() => setHoveredFlowIdx(null)}
                    >
                      {hoveredStage && hoveredFlowIdx !== null && (
                        <div className="mb-1.5 w-[min(92vw,540px)] rounded-md border border-slate-300 bg-white p-3 shadow-lg text-[11px] leading-snug">
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: hoveredStage.color }}
                              />
                              Step {hoveredFlowIdx + 1}: {hoveredStage.stage} ({hoveredStage.medium})
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">{hoveredStage.state}</span>
                          </div>
                          <div className="mt-2 space-y-1.5">
                            <div className="grid grid-cols-[68px_1fr] gap-2">
                              <span className="font-semibold text-slate-500">Fuel / In:</span>
                              <span className="text-slate-800">{hoveredStage.fuelIn}</span>
                            </div>
                            <div className="grid grid-cols-[68px_1fr] gap-2">
                              <span className="font-semibold text-slate-500">Process:</span>
                              <span className="text-slate-700">{hoveredStage.process}</span>
                            </div>
                            <div className="grid grid-cols-[68px_1fr] gap-2">
                              <span className="font-semibold text-slate-500">Fuel / Out:</span>
                              <span className="font-medium text-slate-900">{hoveredStage.fuelOut}</span>
                            </div>
                            <div className="rounded border border-teal-200/80 bg-teal-50/80 px-2 py-1.5 text-teal-950">
                              <span className="font-semibold text-teal-800">What changed: </span>
                              {hoveredStage.whatChanged}
                            </div>
                            {hoveredStage.transitionToNext && (
                              <div className="text-[10.5px] font-medium text-blue-700">
                                Flowing to next phase → {hoveredStage.transitionToNext}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <div
                        className="flex max-w-[94vw] items-center gap-1 overflow-x-auto rounded-md border border-slate-200/90 bg-white/95 px-2.5 py-1.5 shadow-sm"
                        aria-label="Working fluid, fuel, and phase state at each stage"
                      >
                        {stages.map((fs, i, arr) => (
                          <div key={`${fs.stage}-${i}`} className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onMouseEnter={() => setHoveredFlowIdx(i)}
                              onFocus={() => setHoveredFlowIdx(i)}
                              onClick={() => {
                                setSelectedPartId(fs.partId);
                                setInspectorOpen(true);
                                setInspectorTab('flow');
                                setCutoutPartId(fs.partId);
                              }}
                              title={`Hover for fuel & phase change · Click for cutout (${fs.stage})`}
                              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10.5px] transition-colors cursor-pointer whitespace-nowrap ${
                                hoveredFlowIdx === i
                                  ? 'border-blue-600 bg-blue-50 text-blue-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50'
                              }`}
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: fs.color }}
                              />
                              <span className="font-semibold text-slate-800">{fs.medium}</span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-600">{fs.state}</span>
                            </button>
                            {i < arr.length - 1 && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 whitespace-nowrap"
                                title={fs.transitionToNext ? `Flowing: ${fs.transitionToNext}` : undefined}
                              >
                                →
                              </span>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setInspectorOpen(true);
                            setInspectorTab('flow');
                          }}
                          className="ml-1 shrink-0 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                          title="Open complete step-by-step fuel and phase change panel"
                        >
                          All Steps
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {isReplaying && (
                  <div className="pointer-events-auto mb-1.5 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50/95 px-3 py-1 text-[11px] font-medium text-amber-950 shadow-sm backdrop-blur-sm">
                    <span className="font-mono font-semibold tabular-nums">
                      Replay @ t = {displaySimTime.toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplayPlaying((p) => !p)}
                      className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                    >
                      {replayPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {replayPlaying ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayIdx(null);
                      }}
                      className="rounded bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      Return to Live
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setDockOpen((d) => !d)}
                  className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-md border border-b-0 border-slate-200 bg-white/92 px-2.5 py-0.5 text-[10.5px] font-medium text-slate-600 shadow-sm backdrop-blur-sm hover:text-slate-900 cursor-pointer whitespace-nowrap"
                  title="Collapse/Expand playback dock (H)"
                >
                  {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
                  {dockOpen ? 'Hide Controls' : 'Show Controls'}
                </button>

                {dockOpen && (
                  <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-lg border border-slate-200/95 bg-white/92 px-3 py-2 shadow-sm backdrop-blur-sm max-w-[94vw]">
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      title="Play or pause simulation (Space)"
                    >
                      {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {playing ? 'Pause' : 'Play'}
                    </button>

                    <div className="flex items-center gap-0.5 rounded bg-slate-100 p-0.5" role="group" aria-label="Simulation speed">
                      {([1, 5, 20] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setSpeed(spd)}
                          className={`rounded px-2 py-1 font-mono text-[11px] font-medium tabular-nums cursor-pointer whitespace-nowrap ${
                            speed === spd ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {spd}×
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleResetSim}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      title="Reset simulation clock and dynamic states"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span className="font-mono text-[11px] tabular-nums">{displaySimTime.toFixed(0)}s</span>
                    </button>

                    {primaryFault && (
                      <>
                        <span className="hidden h-4 w-px bg-slate-200 sm:inline-block" aria-hidden="true" />
                        <button
                          type="button"
                          onClick={() => handleInjectFault(primaryFault.id)}
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                            primaryFaultActive
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          }`}
                          title={primaryFault.description}
                        >
                          <Zap className="h-3.5 w-3.5" />
                          {primaryFault.label}
                        </button>
                      </>
                    )}

                    <span className="hidden text-[10.5px] text-slate-400 md:inline-block pl-1 whitespace-nowrap">
                      Hover part for name · Double-click for zoomed cutout
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Collapsible Inspector Panel */}
            {inspectorOpen && (
              <Suspense fallback={null}>
                <InspectorPanel
                  module={activeModule}
                  tab={inspectorTab}
                  onTabChange={setInspectorTab}
                  params={params}
                  onParamChange={handleParamChange}
                  onPresetSelect={handlePresetSelect}
                  onResetParams={handleResetParams}
                  output={currentOutput}
                  samples={snapshot.samples}
                  simTime={displaySimTime}
                  selectedPartId={selectedPartId}
                  onSelectPart={handleSelectPart}
                  onOpenCutout={(pid) => {
                    setSelectedPartId(pid);
                    setCutoutPartId(pid);
                  }}
                  activeFaults={activeFaults}
                  onInjectFault={handleInjectFault}
                  onClearFaults={() => engineRef.current?.clearFaults()}
                  baselineSnapshot={baselineSnapshot}
                  onSaveBaseline={handlePinCurrent}
                  onClearBaseline={handleClearBaseline}
                  savedRuns={savedRuns}
                  onSaveRun={handleSaveRun}
                  onLoadRun={handleLoadRun}
                  onPinSavedRun={handlePinSavedRun}
                  onDeleteSavedRun={handleDeleteSavedRun}
                  onShareLink={handleShareLink}
                  shareFeedback={shareFeedback}
                  solverMode={snapshot.mode}
                  solverStepMs={snapshot.solverStepMs}
                  replayFrames={replayHistory}
                  faultEvents={faultEvents}
                  replayIdx={replayIdx}
                  replayPlaying={replayPlaying}
                  onSelectReplayFrame={(idx) => {
                    setReplayPlaying(false);
                    setReplayIdx(idx);
                  }}
                  onToggleReplayPlay={() => {
                    if (replayHistory.length < 2) return;
                    if (replayIdx === null || replayIdx >= replayHistory.length - 1) {
                      setReplayIdx(0);
                    }
                    setReplayPlaying((p) => !p);
                  }}
                  onReturnToLive={() => {
                    setReplayPlaying(false);
                    setReplayIdx(null);
                  }}
                  onClearReplayHistory={() => {
                    setReplayPlaying(false);
                    setReplayIdx(null);
                    setReplayHistory([{ t: snapshot.simTime, output: snapshot.output, activeFaults: snapshot.activeFaults }]);
                    setFaultEvents([]);
                  }}
                />
              </Suspense>
            )}

            {/* Zoomed Interactive Component Cutout Overlay Window */}
            {cutoutPartId && (() => {
              const part = activeModule.parts.find((p) => p.id === cutoutPartId);
              if (!part) return null;
              return (
                <Suspense fallback={null}>
                  <ComponentCutoutModal
                    module={activeModule}
                    part={part}
                    params={params}
                    output={currentOutput}
                    activeFaults={activeFaults}
                    onParamChange={handleParamChange}
                    onSelectPart={(pid) => {
                      setSelectedPartId(pid);
                      setCutoutPartId(pid);
                    }}
                    onClose={() => setCutoutPartId(null)}
                  />
                </Suspense>
              );
            })()}

            {/* Interactive Lab Onboarding Tour */}
            {tourOpen && (
              <Suspense fallback={null}>
                <OnboardingTour
                  stepIndex={tourStep}
                  onStepChange={setTourStep}
                  onFinish={handleFinishTour}
                />
              </Suspense>
            )}

            {/* Guided System Cutaway Lessons */}
            {lessonOpen && (
              <LabCutawayLessonOverlay
                module={activeModule}
                output={currentOutput}
                stepIndex={lessonStep}
                onStepChange={(idx) => {
                  setLessonStep(idx);
                  const part = activeModule.parts[idx];
                  if (part) handleSelectPart(part.id);
                }}
                onClose={() => setLessonOpen(false)}
              />
            )}
          </div>
        )}
        </Suspense>
      </main>

      {/* Global Ctrl+K / Cmd+K Command Palette */}
      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            onClose={() => setPaletteOpen(false)}
            onNavigate={(nextView) => setView(nextView)}
            onSelectSystem={(id) => {
              handleSelectSystem(id);
              setView('lab');
            }}
            onLabAction={(action) => {
              setView('lab');
              if (action === 'cutaway') setCutaway((c) => !c);
              else if (action === 'explode') setExplodeFactor((v) => (v > 0.05 ? 0 : 0.72));
              else if (action === 'pins') setShowPins((p) => !p);
              else if (action === 'arrows') {
                setShowFlows(true);
                setShowFlowArrows((a) => !a);
              } else if (action === 'dual3d') setDualCompare((d) => !d);
              else if (action === 'thermal') setOverlayMode((m) => (m === 'thermal' ? 'off' : 'thermal'));
              else if (action === 'stress') setOverlayMode((m) => (m === 'stress' ? 'off' : 'stress'));
              else if (action === 'preset-iso') setCameraPreset({ id: 'iso', token: Date.now() });
              else if (action === 'preset-front') setCameraPreset({ id: 'front', token: Date.now() });
              else if (action === 'preset-top') setCameraPreset({ id: 'top', token: Date.now() });
              else if (action === 'preset-close') setCameraPreset({ id: 'close', token: Date.now() });
            }}
          />
        </Suspense>
      )}
      {/* Keyboard Shortcuts Cheatsheet Modal (?) */}
      {shortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
