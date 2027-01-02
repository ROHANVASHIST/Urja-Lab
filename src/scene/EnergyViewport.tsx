import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { WeatherCondition } from '../physics/cityPresets';
import { getPartFlowStages } from '../physics/flowStages';
import { ActiveFault, OutputMetric, PartDoc, SystemId, WarningItem } from '../physics/types';
import { buildEnergySystemScene, SceneHandle } from './builders';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  computeOverlaySummary,
  computePartBaseField,
  computePartOverlayValue,
  computeSystemCondition,
  formatFieldReading,
  OverlayMode,
  sampleOverlayColor,
  STRESS_LEGEND_CSS,
  THERMAL_LEGEND_CSS,
} from './thermalMap';

// Reusable scratch objects at module scope (zero GC in render loop)
const _tmpColor = new THREE.Color();
const _tmpFaultColor = new THREE.Color('#dc2626');
const _tmpPeakColor = new THREE.Color('#f59e0b');
const _tmpSkyGoal = new THREE.Color();
const _tmpKeyGoal = new THREE.Color();
const _tmpHemiSkyGoal = new THREE.Color();
const _tmpRimGoal = new THREE.Color();
const _tmpGroundGoal = new THREE.Color();
const _cSkyNight = new THREE.Color('#131d2e');
const _cSkyDawn = new THREE.Color('#d8b498');
const _cSkyDay = new THREE.Color('#eaeff4');
const _cSkyOvercast = new THREE.Color('#c8d2dc');
const _cSkyStorm = new THREE.Color('#64748b');
const _cKeyNight = new THREE.Color('#8fb6ff');
const _cKeyDawn = new THREE.Color('#ffb87a');
const _cKeyDay = new THREE.Color('#fff5e4');
const _cKeyOvercast = new THREE.Color('#dce6f2');
const _cHemiNight = new THREE.Color('#2c4268');
const _cHemiDay = new THREE.Color('#f0f6ff');
const _cHemiDawn = new THREE.Color('#e8d4c5');
const _cRimDay = new THREE.Color('#cfe2ff');
const _cRimNight = new THREE.Color('#5a86c8');
const _cGroundDay = new THREE.Color('#ffffff');
const _cGroundNight = new THREE.Color('#64748b');
const _meshBox = new THREE.Box3();
const _projVec = new THREE.Vector3();
const _parentQuat = new THREE.Quaternion();
const _tmpLocal = new THREE.Vector3();

export type CameraPresetId = 'iso' | 'front' | 'top' | 'close';

export interface SceneAtmosphere {
  timeOfDay: number; // 0..24
  weather: WeatherCondition;
}

interface ExplodePartEntry {
  obj: THREE.Object3D;
  worldOffset: THREE.Vector3;
  lastAppliedLocal: THREE.Vector3;
  restWorldCenter: THREE.Vector3;
  partId?: string;
}

interface PinAnchor {
  partId: string;
  label: string;
  worldPos: THREE.Vector3;
}

interface CachedMeshEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  spatialNorm: number;
  seed: number;
}

interface OriginalMatState {
  color: THREE.Color;
  emissive: THREE.Color;
  ei: number;
  roughness: number;
}

interface EnergyViewportProps {
  systemId: SystemId;
  parts: PartDoc[];
  signals: Record<string, number>;
  selectedPartId: string | null;
  cutaway: boolean;
  showFlows: boolean;
  showFlowArrows?: boolean;
  explodeFactor?: number;
  showPins?: boolean;
  cameraPreset?: { id: CameraPresetId; token: number } | null;
  atmosphere?: SceneAtmosphere;
  layoutKey?: string;
  weatherParticleMode?: 'none' | 'rain' | 'dust' | 'snow';
  snapshotToken?: number;
  onSnapshotDataUrl?: (dataUrl: string) => void;
  playing: boolean;
  overlayMode?: OverlayMode;
  /** @deprecated Prefer overlayMode */
  thermalOverlay?: boolean;
  activeFaults?: ActiveFault[];
  warnings?: WarningItem[];
  operatingTone?: 'nominal' | 'limited' | 'warning' | 'fault';
  showHudGauges?: boolean;
  headlineMetrics?: OutputMetric[];
  resetToken: number;
  focusTarget: [number, number, number] | null;
  onSelectPart: (partId: string | null) => void;
  onOpenCutout?: (partId: string) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function EnergyViewport({
  systemId,
  parts,
  signals,
  selectedPartId,
  cutaway,
  showFlows,
  showFlowArrows = false,
  explodeFactor = 0,
  showPins = false,
  cameraPreset = null,
  atmosphere,
  layoutKey = 'single',
  weatherParticleMode = 'none',
  snapshotToken = 0,
  onSnapshotDataUrl,
  playing,
  overlayMode,
  thermalOverlay = false,
  activeFaults = [],
  warnings = [],
  operatingTone,
  showHudGauges = false,
  headlineMetrics,
  resetToken,
  focusTarget,
  onSelectPart,
  onOpenCutout,
}: EnergyViewportProps) {
  const effectiveOverlayMode: OverlayMode = overlayMode ?? (thermalOverlay ? 'thermal' : 'off');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tipNameRef = useRef<HTMLDivElement | null>(null);
  const tipRoleRef = useRef<HTMLDivElement | null>(null);
  const tipFlowRef = useRef<HTMLDivElement | null>(null);
  const tipStressRef = useRef<HTMLDivElement | null>(null);
  const pinRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [contextLost, setContextLost] = useState(false);

  // Store latest mutable props in refs so React updates never rebuild the WebGL scene
  const systemIdRef = useRef(systemId);
  const partsRef = useRef(parts);
  const signalsRef = useRef(signals);
  const cutawayRef = useRef(cutaway);
  const showFlowsRef = useRef(showFlows);
  const showFlowArrowsRef = useRef(showFlowArrows);
  const explodeFactorRef = useRef(explodeFactor);
  const showPinsRef = useRef(showPins);
  const atmosphereRef = useRef<SceneAtmosphere | undefined>(atmosphere);
  const weatherParticleModeRef = useRef<'none' | 'rain' | 'dust' | 'snow'>(weatherParticleMode);
  const onSnapshotDataUrlRef = useRef(onSnapshotDataUrl);
  const capturePngRef = useRef<(() => string | null) | null>(null);
  const playingRef = useRef(playing);
  const overlayModeRef = useRef<OverlayMode>(effectiveOverlayMode);
  const activeFaultsRef = useRef<ActiveFault[]>(activeFaults);
  const warningsRef = useRef<WarningItem[]>(warnings);
  const operatingToneRef = useRef(operatingTone);
  const selectedPartRef = useRef(selectedPartId);
  const onSelectPartRef = useRef(onSelectPart);
  const onOpenCutoutRef = useRef(onOpenCutout);

  const originalColorsRef = useRef<Map<THREE.MeshStandardMaterial, OriginalMatState>>(new Map());
  const cachedMeshesRef = useRef<CachedMeshEntry[]>([]);
  const explodeEntriesRef = useRef<ExplodePartEntry[]>([]);
  const explodeLeaderLinesRef = useRef<THREE.LineSegments | null>(null);
  const explodeLeaderAttrRef = useRef<THREE.BufferAttribute | null>(null);
  const explodeRadiusRef = useRef(4);
  const explodeCurrentRef = useRef(0);
  const syncViewportRef = useRef<((reframe: boolean) => void) | null>(null);
  const arrowGroupRef = useRef<THREE.Group | null>(null);
  const arrowBoundsRef = useRef<{ min: THREE.Vector3; max: THREE.Vector3; tall: boolean }>({
    min: new THREE.Vector3(-4, 1, 0),
    max: new THREE.Vector3(4, 3, 0),
    tall: false,
  });
  const pinAnchorsRef = useRef<PinAnchor[]>([]);
  const pinRestPositionsRef = useRef<THREE.Vector3[]>([]);
  const pinPartMapRef = useRef<Map<string, ExplodePartEntry[]>>(new Map());
  const overlayBlendRef = useRef(0);
  const lastOverlayModeRef = useRef<OverlayMode>(effectiveOverlayMode);

  systemIdRef.current = systemId;
  partsRef.current = parts;
  signalsRef.current = signals;
  cutawayRef.current = cutaway;
  showFlowsRef.current = showFlows;
  showFlowArrowsRef.current = showFlowArrows;
  explodeFactorRef.current = explodeFactor;
  showPinsRef.current = showPins;
  atmosphereRef.current = atmosphere;
  weatherParticleModeRef.current = weatherParticleMode;
  onSnapshotDataUrlRef.current = onSnapshotDataUrl;
  playingRef.current = playing;
  overlayModeRef.current = effectiveOverlayMode;
  activeFaultsRef.current = activeFaults;
  warningsRef.current = warnings;
  operatingToneRef.current = operatingTone;
  selectedPartRef.current = selectedPartId;
  onSelectPartRef.current = onSelectPart;
  onOpenCutoutRef.current = onOpenCutout;

  useEffect(() => {
    if (!snapshotToken || snapshotToken <= 0) return;
    const url = capturePngRef.current?.();
    if (url && onSnapshotDataUrlRef.current) {
      onSnapshotDataUrlRef.current(url);
    }
  }, [snapshotToken]);

  // Re-sync canvas size, aspect ratio, and framing when switching single <-> Compare 3D
  useEffect(() => {
    const id1 = requestAnimationFrame(() => {
      syncViewportRef.current?.(true);
    });
    const id2 = window.setTimeout(() => {
      syncViewportRef.current?.(true);
    }, 120);
    return () => {
      cancelAnimationFrame(id1);
      window.clearTimeout(id2);
    };
  }, [layoutKey]);

  // Gently frame the assembly when expanding or collapsing exploded view
  const prevExplodeBucketRef = useRef(0);
  useEffect(() => {
    const bucket = explodeFactor > 0.65 ? 2 : explodeFactor > 0.15 ? 1 : 0;
    if (bucket !== prevExplodeBucketRef.current) {
      prevExplodeBucketRef.current = bucket;
      syncViewportRef.current?.(true);
    }
  }, [explodeFactor]);

  const sceneHandleRef = useRef<SceneHandle | null>(null);
  const rootSceneRef = useRef<THREE.Scene | null>(null);
  const texturesRef = useRef<ProceduralTextureSet | null>(null);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const pinParts = useMemo(() => parts.slice(0, 6), [parts]);

  const overlaySummary = useMemo(
    () =>
      computeOverlaySummary(
        parts,
        systemId,
        signals,
        warnings,
        activeFaults,
        effectiveOverlayMode,
        operatingTone,
      ),
    [activeFaults, effectiveOverlayMode, operatingTone, parts, signals, systemId, warnings],
  );

  // Build cached mesh metadata list + explode directions + pin anchors + flow bounds
  const cacheSceneMeshes = (group: THREE.Group) => {
    const origMap = originalColorsRef.current;
    origMap.clear();
    const list: CachedMeshEntry[] = [];
    group.updateMatrixWorld(true);
    const fullBox = new THREE.Box3().setFromObject(group);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    fullBox.getCenter(center);
    fullBox.getSize(size);
    const spanY = Math.max(0.5, size.y);
    const maxDim = Math.max(2.5, size.x, size.y, size.z);
    explodeRadiusRef.current = maxDim;
    explodeCurrentRef.current = 0;

    arrowBoundsRef.current = {
      min: fullBox.min.clone(),
      max: fullBox.max.clone(),
      tall: size.y > size.x * 1.15,
    };

    // Recursively unpack nested container groups into coherent engineering sub-assemblies
    // Skip contact shadow planes, flow dots, and thin flat helper slabs
    const isHelperOrFlat = (obj: THREE.Object3D): boolean => {
      if (!obj.visible) return true;
      if (obj.userData.noHighlight && !obj.userData.partId) return true;
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.userData.noHighlight) return true;
        const b = new THREE.Box3().setFromObject(m);
        if (b.isEmpty()) return true;
        const s = new THREE.Vector3();
        b.getSize(s);
        // Skip ultra-thin ground contact planes
        if (s.y < 0.08 && Math.max(s.x, s.z) > 3.5) return true;
      }
      return false;
    };

    const hasDistinctPartChildren = (g: THREE.Object3D): boolean => {
      const subGroups = g.children.filter((c) => !isHelperOrFlat(c) && (c as THREE.Group).isGroup);
      if (subGroups.length >= 2) return true;
      const partIds = new Set<string>();
      for (const c of g.children) {
        if (isHelperOrFlat(c)) continue;
        if (typeof c.userData.partId === 'string') partIds.add(c.userData.partId);
      }
      return partIds.size >= 2;
    };

    const rawSubAssemblies: THREE.Object3D[] = [];
    const gatherSubAssemblies = (parent: THREE.Object3D, depth: number) => {
      for (const child of parent.children) {
        if (isHelperOrFlat(child)) continue;
        const isGroup = child.children.length > 0 && !(child as THREE.Mesh).isMesh;
        if (isGroup && depth < 2 && hasDistinctPartChildren(child)) {
          gatherSubAssemblies(child, depth + 1);
        } else {
          const b = new THREE.Box3().setFromObject(child);
          if (!b.isEmpty()) {
            const s = new THREE.Vector3();
            b.getSize(s);
            if (Math.max(s.x, s.y, s.z) > 0.08) {
              rawSubAssemblies.push(child);
            }
          }
        }
      }
    };
    gatherSubAssemblies(group, 0);

    // Fallback if a scene has only 1 wrapped object
    const candidates = rawSubAssemblies.length >= 2 ? rawSubAssemblies : group.children.filter((c) => !isHelperOrFlat(c));

    // Compute real bounding box center (excluding helper planes)
    const assemblyBox = new THREE.Box3();
    for (const c of candidates) {
      const cb = new THREE.Box3().setFromObject(c);
      if (!cb.isEmpty()) assemblyBox.union(cb);
    }
    const asmCenter = new THREE.Vector3();
    const asmSize = new THREE.Vector3();
    if (!assemblyBox.isEmpty()) {
      assemblyBox.getCenter(asmCenter);
      assemblyBox.getSize(asmSize);
    } else {
      asmCenter.copy(center);
      asmSize.copy(size);
    }
    const refSpan = Math.max(2.5, Math.min(11, Math.max(asmSize.x, asmSize.y, asmSize.z)));
    explodeRadiusRef.current = refSpan;
    explodeCurrentRef.current = 0;

    // Identify lowest/base item so it remains anchored on the grid floor
    const entriesWithBox = candidates.map((child, idx) => {
      const box = new THREE.Box3().setFromObject(child);
      const cc = new THREE.Vector3();
      const cs = new THREE.Vector3();
      box.getCenter(cc);
      box.getSize(cs);
      const pid = typeof child.userData.partId === 'string' ? child.userData.partId : undefined;
      return { child, box, cc, cs, pid, idx };
    });

    const minAsmY = assemblyBox.isEmpty() ? 0 : assemblyBox.min.y;
    const dominantAxis: 'x' | 'y' | 'z' =
      asmSize.y > asmSize.x * 1.15 && asmSize.y > asmSize.z * 1.15
        ? 'y'
        : asmSize.x >= asmSize.z
          ? 'x'
          : 'z';

    // Detect transparent outer shell / casing / nacelle groups so they lift cleanly upward
    const isOuterShell = (obj: THREE.Object3D, pid?: string): boolean => {
      if (pid && /shell|casing|nacelle|housing|enclosure|canopy|vessel|dome/i.test(pid)) return true;
      let hasTrans = false;
      obj.traverse((ch) => {
        const mesh = ch as THREE.Mesh;
        if (mesh.isMesh) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && mat.transparent) hasTrans = true;
        }
      });
      return hasTrans;
    };

    const partMap = new Map<string, ExplodePartEntry[]>();
    const explodeList: ExplodePartEntry[] = entriesWithBox.map((item) => {
      const isBase =
        item.box.min.y <= minAsmY + 0.15 &&
        item.cs.y < asmSize.y * 0.35 &&
        Boolean(item.pid && /base|found|plinth|pad|ground|frame|skid|rail|concrete/i.test(item.pid) || item.cc.y < asmCenter.y - asmSize.y * 0.25);

      const rel = item.cc.clone().sub(asmCenter);
      const offset = new THREE.Vector3();

      if (isBase) {
        // Keep foundations grounded on the CAD grid floor
        offset.set(0, 0, 0);
      } else if (isOuterShell(item.child, item.pid)) {
        // Lift cutaway outer shell/nacelle cleanly up and slightly back to expose internals
        const radialX = Math.abs(rel.x) > 0.2 ? Math.sign(rel.x) * refSpan * 0.12 : 0;
        offset.set(radialX, refSpan * 0.34, -refSpan * 0.18);
      } else if (dominantAxis === 'y') {
        // Vertical stack (e.g., wind turbine, reactor, tower): stagger upward + radial along shaft
        const heightFrac = asmSize.y > 0.2 ? (item.cc.y - minAsmY) / asmSize.y : 0.5;
        const liftY = Math.max(0, heightFrac * refSpan * 0.28);
        const horizLen = Math.hypot(rel.x, rel.z);
        if (horizLen > 0.25) {
          offset.set(
            (rel.x / horizLen) * refSpan * 0.26,
            liftY,
            (rel.z / horizLen) * refSpan * 0.32,
          );
        } else {
          // Axial internals sitting on centerline (shaft/rotor/gearbox/generator)
          const ang = (item.idx / Math.max(1, entriesWithBox.length)) * Math.PI * 2;
          offset.set(Math.cos(ang) * refSpan * 0.14, liftY, Math.sin(ang) * refSpan * 0.14);
        }
      } else {
        // Horizontal plant / array: clean radial + axial expansion, never going below floor
        const radial = rel.clone();
        if (radial.lengthSq() < 0.08) {
          const ang = (item.idx / Math.max(1, entriesWithBox.length)) * Math.PI * 2;
          radial.set(Math.cos(ang), 0.35, Math.sin(ang));
        }
        radial.normalize();
        offset.set(
          radial.x * refSpan * 0.36,
          Math.max(0, radial.y * refSpan * 0.28 + refSpan * 0.08),
          radial.z * refSpan * 0.32,
        );
      }

      // Clamp so no exploded part plunges below the CAD floor (y = 0)
      if (item.box.min.y + offset.y < 0.02) {
        offset.y = Math.max(0, 0.02 - item.box.min.y);
      }

      const entry: ExplodePartEntry = {
        obj: item.child,
        worldOffset: offset,
        lastAppliedLocal: new THREE.Vector3(),
        restWorldCenter: item.cc.clone(),
        partId: item.pid,
      };
      if (item.pid) {
        const list = partMap.get(item.pid) ?? [];
        list.push(entry);
        partMap.set(item.pid, list);
      }
      return entry;
    });
    explodeEntriesRef.current = explodeList;
    pinPartMapRef.current = partMap;

    // Reset leader line geometry size cleanly
    const leaderLines = explodeLeaderLinesRef.current;
    if (leaderLines) {
      const MAX_SEG_VERTS = Math.max(2, explodeList.length * 2);
      const posArr = new Float32Array(MAX_SEG_VERTS * 3);
      const newGeo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(posArr, 3);
      newGeo.setAttribute('position', attr);
      newGeo.setDrawRange(0, 0);
      leaderLines.geometry.dispose();
      leaderLines.geometry = newGeo;
      explodeLeaderAttrRef.current = attr;
    }

    // Build pin anchors using part focusTarget or distributed bounding-box sample points
    const pList = partsRef.current.slice(0, 6);
    const partCenters = new Map<string, THREE.Vector3>();
    let seedIdx = 0;

    group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh || m.userData.noHighlight) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!mat || !('color' in mat)) return;
      if (!origMap.has(mat)) {
        origMap.set(mat, {
          color: mat.color.clone(),
          emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
          ei: mat.emissiveIntensity ?? 0,
          roughness: mat.roughness ?? 0.5,
        });
      }
      _meshBox.setFromObject(m);
      const midY = (_meshBox.min.y + _meshBox.max.y) * 0.5;
      const spatialNorm = Math.max(0, Math.min(1, (midY - fullBox.min.y) / spanY));
      list.push({ mesh: m, mat, spatialNorm, seed: seedIdx++ });

      const pid = m.userData.partId as string | undefined;
      if (pid && !partCenters.has(pid) && !_meshBox.isEmpty()) {
        const pc = new THREE.Vector3();
        _meshBox.getCenter(pc);
        partCenters.set(pid, pc);
      }
    });
    cachedMeshesRef.current = list;

    pinAnchorsRef.current = pList.map((p, i) => {
      if (partCenters.has(p.id)) {
        return { partId: p.id, label: p.name, worldPos: partCenters.get(p.id)! };
      }
      if (p.focusTarget) {
        return { partId: p.id, label: p.name, worldPos: new THREE.Vector3(...p.focusTarget) };
      }
      const frac = pList.length > 1 ? i / (pList.length - 1) : 0.5;
      return {
        partId: p.id,
        label: p.name,
        worldPos: new THREE.Vector3(
          THREE.MathUtils.lerp(fullBox.min.x + size.x * 0.15, fullBox.max.x - size.x * 0.15, frac),
          fullBox.min.y + size.y * (0.35 + (i % 2) * 0.3),
          center.z,
        ),
      };
    });
    pinRestPositionsRef.current = pinAnchorsRef.current.map((a) => a.worldPos.clone());
  };

  // Reset camera when requested
  useEffect(() => {
    const handle = sceneHandleRef.current;
    if (!handle) return;
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...handle.defaultCameraPos),
      target: new THREE.Vector3(...handle.defaultTarget),
    };
  }, [resetToken]);

  // Apply real-time camera preset views (iso, front, top, close)
  useEffect(() => {
    if (!cameraPreset) return;
    const handle = sceneHandleRef.current;
    if (!handle) return;
    const tgt = new THREE.Vector3(...handle.defaultTarget);
    const baseDist = Math.max(
      4.5,
      new THREE.Vector3(...handle.defaultCameraPos).distanceTo(tgt),
    );
    const pos = new THREE.Vector3();
    if (cameraPreset.id === 'iso') {
      pos.set(...handle.defaultCameraPos);
    } else if (cameraPreset.id === 'front') {
      pos.set(tgt.x, tgt.y + baseDist * 0.12, tgt.z + baseDist * 1.05);
    } else if (cameraPreset.id === 'top') {
      pos.set(tgt.x, tgt.y + baseDist * 1.32, tgt.z + 0.6);
    } else {
      const dir = new THREE.Vector3(...handle.defaultCameraPos).sub(tgt).normalize();
      pos.copy(tgt).addScaledVector(dir, baseDist * 0.58);
    }
    cameraGoalRef.current = { pos, target: tgt };
  }, [cameraPreset]);

  // Smoothly focus camera target when user selects a part from the Explain list
  useEffect(() => {
    if (!focusTarget) return;
    const current = cameraGoalRef.current;
    if (current) {
      current.target.set(...focusTarget);
    } else {
      cameraGoalRef.current = {
        pos: new THREE.Vector3(...(sceneHandleRef.current?.defaultCameraPos ?? [8, 6, 10])),
        target: new THREE.Vector3(...focusTarget),
      };
    }
  }, [focusTarget]);

  // Sync highlight when selectedPartId changes
  useEffect(() => {
    sceneHandleRef.current?.setHighlight(selectedPartId);
  }, [selectedPartId]);

  // Swap 3D system model cleanly when systemId changes
  useEffect(() => {
    const scene = rootSceneRef.current;
    const tex = texturesRef.current;
    if (!scene || !tex) return;

    if (sceneHandleRef.current) {
      const oldGroup = sceneHandleRef.current.group;
      scene.remove(oldGroup);
      oldGroup.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    }

    const handle = buildEnergySystemScene(systemId, tex);
    scene.add(handle.group);
    sceneHandleRef.current = handle;
    cacheSceneMeshes(handle.group);
    overlayBlendRef.current = 0;
    handle.setHighlight(selectedPartRef.current);

    if (tooltipRef.current) tooltipRef.current.style.opacity = '0';

    cameraGoalRef.current = {
      pos: new THREE.Vector3(...handle.defaultCameraPos),
      target: new THREE.Vector3(...handle.defaultTarget),
    };
  }, [systemId]);

  // One-time WebGLRenderer & Scene initialization
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;
    let sceneFog: THREE.Fog;
    let groundMat: THREE.MeshStandardMaterial;
    let hemi: THREE.HemisphereLight;
    let keyLight: THREE.DirectionalLight;
    let rimLight: THREE.DirectionalLight;
    const PARTICLE_COUNT = 260;
    let weatherGeo: THREE.BufferGeometry;
    let weatherPosAttr: THREE.BufferAttribute;
    let weatherMat: THREE.PointsMaterial;
    let weatherPoints: THREE.Points;
    let envTex: THREE.Texture;
    let textures: ProceduralTextureSet;
    let camera: THREE.PerspectiveCamera;
    let controls: OrbitControls;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.domElement.style.position = 'absolute';
      renderer.domElement.style.inset = '0';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.setSize(width, height, false);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      container.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#eaeff4');
      sceneFog = new THREE.Fog('#eaeff4', 28, 76);
      scene.fog = sceneFog;
      rootSceneRef.current = scene;

      // Studio procedural environment map (RoomEnvironment) on EVERY device
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      textures = createProceduralTextures(maxAniso);
      texturesRef.current = textures;

      // Ground CAD Grid Floor extending smoothly into horizon fog
      groundMat = new THREE.MeshStandardMaterial({
        map: textures.groundGrid,
        roughness: 0.92,
        metalness: 0.02,
      });
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        groundMat,
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = 0;
      ground.receiveShadow = true;
      scene.add(ground);

      // Warm/cool balanced 3-point studio lighting rig
      hemi = new THREE.HemisphereLight('#f0f6ff', '#cbd5e1', 1.15);
      hemi.position.set(0, 30, 0);
      scene.add(hemi);

      keyLight = new THREE.DirectionalLight('#fff5e4', 2.05);
      keyLight.position.set(14, 22, 16);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 60;
      keyLight.shadow.camera.left = -16;
      keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 16;
      keyLight.shadow.camera.bottom = -16;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      rimLight = new THREE.DirectionalLight('#cfe2ff', 0.85);
      rimLight.position.set(-14, 10, -14);
      scene.add(rimLight);

      // Zero-GC Weather Particle System (rain / dust / snow)
      const pPositions = new Float32Array(PARTICLE_COUNT * 3);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        pPositions[i * 3] = (Math.random() - 0.5) * 34;
        pPositions[i * 3 + 1] = Math.random() * 18;
        pPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
      }
      weatherGeo = new THREE.BufferGeometry();
      weatherPosAttr = new THREE.BufferAttribute(pPositions, 3);
      weatherGeo.setAttribute('position', weatherPosAttr);
      weatherMat = new THREE.PointsMaterial({
        color: '#93c5fd',
        size: 0.18,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        sizeAttenuation: true,
      });
      weatherPoints = new THREE.Points(weatherGeo, weatherMat);
      weatherPoints.visible = false;
      weatherPoints.frustumCulled = false;
      scene.add(weatherPoints);

      // Subtle CAD Explosion Leader Lines connecting assembled anchor to exploded centroid
      const leaderGeo = new THREE.BufferGeometry();
      const leaderAttr = new THREE.BufferAttribute(new Float32Array(6), 3);
      leaderGeo.setAttribute('position', leaderAttr);
      leaderGeo.setDrawRange(0, 0);
      const leaderMat = new THREE.LineBasicMaterial({
        color: '#475569',
        transparent: true,
        opacity: 0.48,
        depthTest: true,
      });
      const leaderLines = new THREE.LineSegments(leaderGeo, leaderMat);
      leaderLines.frustumCulled = false;
      scene.add(leaderLines);
      explodeLeaderLinesRef.current = leaderLines;
      explodeLeaderAttrRef.current = leaderAttr;

      // Instant guaranteed crisp PNG capture (renders directly before readback, zero overhead otherwise)
      capturePngRef.current = () => {
        if (disposed) return null;
        try {
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      };

      // Lightweight reusable 3D directional flow chevron stream
      const arrowGroup = new THREE.Group();
      const arrowGeo = new THREE.ConeGeometry(0.16, 0.44, 8);
      arrowGeo.rotateZ(-Math.PI / 2);
      const arrowMat = new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#38bdf8',
        emissiveIntensity: 0.75,
        roughness: 0.3,
        metalness: 0.1,
        transparent: true,
        opacity: 0.88,
      });
      for (let i = 0; i < 7; i++) {
        const cone = new THREE.Mesh(arrowGeo, arrowMat);
        cone.userData.noHighlight = true;
        arrowGroup.add(cone);
      }
      arrowGroup.visible = false;
      scene.add(arrowGroup);
      arrowGroupRef.current = arrowGroup;

      camera = new THREE.PerspectiveCamera(38, width / height, 0.2, 160);
      camera.position.set(10.5, 9.2, 13.5);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.minDistance = 2.8;
      controls.maxDistance = 38;
      controls.target.set(0, 4.5, 0);
      controls.update();

      // Mount initial scene
      const initHandle = buildEnergySystemScene(systemId, textures);
      scene.add(initHandle.group);
      sceneHandleRef.current = initHandle;
      cacheSceneMeshes(initHandle.group);
      camera.position.set(...initHandle.defaultCameraPos);
      controls.target.set(...initHandle.defaultTarget);
      controls.update();

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    } catch {
      setContextLost(true);
      return;
    }

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    const cancelGoal = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener('start', cancelGoal);

    // Raycasting for click-to-explain, double-click cutout, and cursor-following hover naming
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isDragging = false;
    let lastHover = 0;

    const updatePointer = (ev: PointerEvent | MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const hideTooltip = () => {
      if (tooltipRef.current) tooltipRef.current.style.opacity = '0';
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      isDragging = true;
      hideTooltip();
    };

    const onPointerUp = (ev: PointerEvent) => {
      isDragging = false;
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 25) return;
      const handle = sceneHandleRef.current;
      if (!handle) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(handle.pickables, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as string | undefined;
        onSelectPartRef.current(partId ?? null);
      } else {
        onSelectPartRef.current(null);
      }
    };

    const onDoubleClick = (ev: MouseEvent) => {
      const handle = sceneHandleRef.current;
      if (!handle) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(handle.pickables, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as string | undefined;
        if (partId) {
          onSelectPartRef.current(partId);
          onOpenCutoutRef.current?.(partId);
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isDragging) {
        hideTooltip();
        return;
      }
      const rect = updatePointer(ev);
      const tip = tooltipRef.current;
      if (tip) {
        const x = Math.min(rect.width - 270, Math.max(12, ev.clientX - rect.left + 14));
        const y = Math.min(rect.height - 96, Math.max(12, ev.clientY - rect.top + 14));
        tip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }

      const now = performance.now();
      if (now - lastHover < 35) return;
      lastHover = now;
      const handle = sceneHandleRef.current;
      if (!handle) return;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(handle.pickables, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as string | undefined;
        const partDoc = partId ? partsRef.current.find((p) => p.id === partId) : undefined;
        renderer.domElement.style.cursor = 'pointer';
        if (tip && tipNameRef.current && tipRoleRef.current && partDoc) {
          tipNameRef.current.textContent = partDoc.name;
          tipRoleRef.current.textContent = `${partDoc.role} · Double-click for cutout`;
          if (tipFlowRef.current) {
            const st = getPartFlowStages(systemIdRef.current, partDoc.id)[0];
            if (st) {
              tipFlowRef.current.textContent = `Flow: ${st.medium} (${st.state})${st.transitionToNext ? ` → ${st.transitionToNext}` : ''}`;
              tipFlowRef.current.style.display = 'block';
            } else {
              tipFlowRef.current.style.display = 'none';
            }
          }
          if (tipStressRef.current) {
            const oMode = overlayModeRef.current;
            const cond = computeSystemCondition(
              signalsRef.current,
              warningsRef.current,
              activeFaultsRef.current,
              operatingToneRef.current,
            );
            if (oMode !== 'off' || cond.hasFault || cond.isPeak) {
              const effMode: OverlayMode = oMode === 'off' ? 'thermal' : oMode;
              const pIdx = Math.max(0, partsRef.current.findIndex((p) => p.id === partDoc.id));
              const fieldVal = computePartBaseField(
                partDoc,
                systemIdRef.current,
                pIdx,
                partsRef.current.length,
                signalsRef.current,
                warningsRef.current,
                activeFaultsRef.current,
                effMode,
                operatingToneRef.current,
              );
              const reading = formatFieldReading(fieldVal, effMode, systemIdRef.current);
              const tag = cond.hasFault && fieldVal >= 0.72 ? ' · Fault Hotspot' : cond.isPeak && fieldVal >= 0.7 ? ' · Peak Load' : '';
              tipStressRef.current.textContent = `${effMode === 'stress' ? 'Stress' : 'Thermal'}: ${reading}${tag}`;
              tipStressRef.current.style.color = fieldVal >= 0.78 ? '#b91c1c' : fieldVal >= 0.56 ? '#b45309' : '#0f766e';
              tipStressRef.current.style.display = 'block';
            } else {
              tipStressRef.current.style.display = 'none';
            }
          }
          tip.style.opacity = '1';
        }
        handle.setHighlight(partId ?? selectedPartRef.current);
      } else {
        renderer.domElement.style.cursor = 'grab';
        hideTooltip();
        handle.setHighlight(selectedPartRef.current);
      }
    };

    const onPointerLeave = () => {
      hideTooltip();
      sceneHandleRef.current?.setHighlight(selectedPartRef.current);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    let resizeRafId = 0;
    let lastW = width;
    let lastH = height;
    const applyResizeAndFrame = (reframe: boolean) => {
      if (disposed) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (w < 8 || h < 8) return;
      if (w !== lastW || h !== lastH) {
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
      if (reframe && sceneHandleRef.current) {
        const handle = sceneHandleRef.current;
        const expBoost = 1 + explodeFactorRef.current * 0.42;
        const tgt = new THREE.Vector3(...handle.defaultTarget);
        const basePos = new THREE.Vector3(...handle.defaultCameraPos);
        const dir = basePos.clone().sub(tgt);
        const aspectBoost = camera.aspect < 0.95 ? 1.18 : 1.0;
        const nextPos = tgt.clone().addScaledVector(dir, expBoost * aspectBoost);
        cameraGoalRef.current = { pos: nextPos, target: tgt };
      }
    };
    syncViewportRef.current = applyResizeAndFrame;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const w = Math.max(0, Math.round(entry.contentRect.width));
      const h = Math.max(0, Math.round(entry.contentRect.height));
      if (w < 8 || h < 8) return;
      if (w === lastW && h === lastH) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        applyResizeAndFrame(false);
      });
    });
    ro.observe(container);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedSim = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        timerId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (playingRef.current) {
        elapsedSim += dt;
      }

      const goal = cameraGoalRef.current;
      if (goal) {
        const k = 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, k, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, k, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, k, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, k, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, k, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, k, dt);
        if (
          camera.position.distanceToSquared(goal.pos) < 0.004 &&
          controls.target.distanceToSquared(goal.target) < 0.004
        ) {
          cameraGoalRef.current = null;
        }
      }

      controls.update();

      // Dynamic Time-of-Day Solar Arc & Weather Atmosphere (zero GC)
      const atm = atmosphereRef.current;
      const tod = atm ? ((atm.timeOfDay % 24) + 24) % 24 : 12.5;
      const wth = atm?.weather ?? 'clear';
      // Normalized solar elevation: -1 (midnight) .. 0 (sunrise/sunset at 6h/18h) .. +1 (noon)
      const sunAngle = ((tod - 6) / 12) * Math.PI;
      const elev = Math.sin(sunAngle);
      const dayAmt = Math.max(0, Math.min(1, (elev + 0.12) / 0.55));
      const goldenAmt = Math.max(0, 1 - Math.abs(elev - 0.12) / 0.32) * (elev > -0.22 ? 1 : 0);

      const weatherDim = wth === 'storm' ? 0.58 : wth === 'overcast' ? 0.78 : wth === 'partly-cloudy' ? 0.92 : 1.0;

      // Sky & fog color blend
      _tmpSkyGoal.copy(_cSkyNight).lerp(_cSkyDay, dayAmt);
      if (goldenAmt > 0.01) _tmpSkyGoal.lerp(_cSkyDawn, goldenAmt * 0.58);
      if (wth === 'overcast') _tmpSkyGoal.lerp(_cSkyOvercast, 0.65 * dayAmt);
      else if (wth === 'partly-cloudy') _tmpSkyGoal.lerp(_cSkyOvercast, 0.25 * dayAmt);
      else if (wth === 'storm') _tmpSkyGoal.lerp(_cSkyStorm, 0.72);

      const dampK = Math.min(1, dt * 4.5);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(_tmpSkyGoal, dampK);
      }
      sceneFog.color.lerp(_tmpSkyGoal, dampK);
      const fogNearGoal = wth === 'storm' ? 18 : wth === 'overcast' ? 23 : 28;
      const fogFarGoal = wth === 'storm' ? 52 : wth === 'overcast' ? 62 : 76;
      sceneFog.near = THREE.MathUtils.lerp(sceneFog.near, fogNearGoal, dampK);
      sceneFog.far = THREE.MathUtils.lerp(sceneFog.far, fogFarGoal, dampK);

      // Sun / Moon arc position
      const sunX = Math.cos(sunAngle) * -22;
      const sunY = Math.max(6, Math.abs(elev) * 24 + 5);
      const sunZ = elev >= 0 ? 15 : -12;
      keyLight.position.x = THREE.MathUtils.lerp(keyLight.position.x, sunX, dampK);
      keyLight.position.y = THREE.MathUtils.lerp(keyLight.position.y, sunY, dampK);
      keyLight.position.z = THREE.MathUtils.lerp(keyLight.position.z, sunZ, dampK);

      // Key, hemisphere, rim, and ground tints (keep night cool & legible for engineering clarity)
      _tmpKeyGoal.copy(_cKeyNight).lerp(_cKeyDay, dayAmt);
      if (goldenAmt > 0.01) _tmpKeyGoal.lerp(_cKeyDawn, goldenAmt * 0.72);
      if (wth === 'overcast' || wth === 'storm') _tmpKeyGoal.lerp(_cKeyOvercast, 0.55);
      keyLight.color.lerp(_tmpKeyGoal, dampK);
      const keyIntGoal = (0.95 + dayAmt * 1.15) * weatherDim;
      keyLight.intensity = THREE.MathUtils.lerp(keyLight.intensity, keyIntGoal, dampK);

      _tmpHemiSkyGoal.copy(_cHemiNight).lerp(_cHemiDay, dayAmt);
      if (goldenAmt > 0.01) _tmpHemiSkyGoal.lerp(_cHemiDawn, goldenAmt * 0.4);
      hemi.color.lerp(_tmpHemiSkyGoal, dampK);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, 0.78 + dayAmt * 0.42, dampK);

      _tmpRimGoal.copy(_cRimNight).lerp(_cRimDay, dayAmt);
      rimLight.color.lerp(_tmpRimGoal, dampK);
      rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, 0.72 + (1 - dayAmt) * 0.45, dampK);

      _tmpGroundGoal.copy(_cGroundNight).lerp(_cGroundDay, 0.35 + dayAmt * 0.65);
      if (wth === 'storm') _tmpGroundGoal.multiplyScalar(0.84);
      groundMat.color.lerp(_tmpGroundGoal, dampK);

      if (sceneHandleRef.current) {
        // 1) Remove previous frame's explode offset BEFORE scene.update() so animations never drift
        const entries = explodeEntriesRef.current;
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (e.lastAppliedLocal.lengthSq() > 1e-8) {
            e.obj.position.sub(e.lastAppliedLocal);
            e.lastAppliedLocal.set(0, 0, 0);
          }
        }

        // 2) Run native system physics/animation update cleanly in assembled local space
        sceneHandleRef.current.update(
          signalsRef.current,
          elapsedSim,
          dt,
          cutawayRef.current,
          showFlowsRef.current,
        );

        // 3) Smoothly damp explode factor & reapply offset in each part's parent-local frame
        const targetExplode = Math.max(0, Math.min(1, explodeFactorRef.current));
        const prevExplode = explodeCurrentRef.current;
        const nextExplode =
          Math.abs(targetExplode - prevExplode) < 0.0008
            ? targetExplode
            : THREE.MathUtils.damp(prevExplode, targetExplode, 7.0, dt);
        explodeCurrentRef.current = nextExplode;

        const leaderLines = explodeLeaderLinesRef.current;
        const leaderAttr = explodeLeaderAttrRef.current;

        if (nextExplode > 0.001) {
          const arr = leaderAttr ? (leaderAttr.array as Float32Array) : null;
          let segVerts = 0;

          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (e.worldOffset.lengthSq() < 1e-5) continue;
            // Convert world explode vector into parent's local frame (handles yawing/rotated groups!)
            _tmpLocal.copy(e.worldOffset).multiplyScalar(nextExplode);
            if (e.obj.parent) {
              e.obj.parent.getWorldQuaternion(_parentQuat).invert();
              _tmpLocal.applyQuaternion(_parentQuat);
            }
            e.obj.position.add(_tmpLocal);
            e.lastAppliedLocal.copy(_tmpLocal);

            // Populate CAD leader line segment: assembled anchor -> exploded centroid
            if (arr && segVerts + 2 <= arr.length / 3) {
              const vi = segVerts * 3;
              arr[vi] = e.restWorldCenter.x;
              arr[vi + 1] = e.restWorldCenter.y;
              arr[vi + 2] = e.restWorldCenter.z;
              arr[vi + 3] = e.restWorldCenter.x + e.worldOffset.x * nextExplode;
              arr[vi + 4] = e.restWorldCenter.y + e.worldOffset.y * nextExplode;
              arr[vi + 5] = e.restWorldCenter.z + e.worldOffset.z * nextExplode;
              segVerts += 2;
            }
          }

          if (leaderLines && leaderAttr) {
            leaderLines.geometry.setDrawRange(0, segVerts);
            leaderAttr.needsUpdate = true;
            leaderLines.visible = segVerts > 0;
          }
        } else if (leaderLines) {
          leaderLines.visible = false;
        }

        // Keep annotation pins locked onto exploded sub-assemblies
        if (pinAnchorsRef.current.length === pinRestPositionsRef.current.length) {
          for (let i = 0; i < pinAnchorsRef.current.length; i++) {
            const a = pinAnchorsRef.current[i];
            const rest = pinRestPositionsRef.current[i];
            a.worldPos.copy(rest);
            if (nextExplode > 0.001) {
              const matches = pinPartMapRef.current.get(a.partId);
              if (matches && matches.length > 0) {
                a.worldPos.addScaledVector(matches[0].worldOffset, nextExplode);
              }
            }
          }
        }

        // Animated 3D directional flow arrows
        const ag = arrowGroupRef.current;
        if (ag) {
          const visible = showFlowsRef.current && showFlowArrowsRef.current;
          ag.visible = visible;
          if (visible) {
            const b = arrowBoundsRef.current;
            const count = ag.children.length;
            const spanX = Math.max(3, b.max.x - b.min.x + 1.8);
            const spanY = Math.max(3, b.max.y - b.min.y);
            const midZ = (b.min.z + b.max.z) * 0.5 + 1.1;
            const midY = b.min.y + spanY * 0.52;
            const speed = 0.28;
            for (let i = 0; i < count; i++) {
              const cone = ag.children[i];
              const phase = ((elapsedSim * speed + i / count) % 1 + 1) % 1;
              if (b.tall) {
                cone.rotation.set(0, 0, 0);
                cone.position.set(
                  THREE.MathUtils.lerp(b.min.x - 1.2, b.max.x + 1.2, phase),
                  b.min.y + spanY * 0.72,
                  midZ + 0.6,
                );
              } else {
                cone.rotation.set(0, 0, 0);
                cone.position.set(
                  b.min.x - 0.9 + phase * spanX,
                  midY + Math.sin(phase * Math.PI * 2) * 0.16,
                  midZ,
                );
              }
            }
          }
        }

        // Apply live Thermal / Mechanical Stress & automatic Peak/Fault color overlays
        const origMap = originalColorsRef.current;
        const cachedMeshes = cachedMeshesRef.current;
        const reqMode = overlayModeRef.current;
        const cond = computeSystemCondition(
          signalsRef.current,
          warningsRef.current,
          activeFaultsRef.current,
          operatingToneRef.current,
        );

        const targetBlend = reqMode !== 'off' ? 1 : 0;
        if (reqMode !== lastOverlayModeRef.current && reqMode !== 'off') {
          lastOverlayModeRef.current = reqMode;
        }
        overlayBlendRef.current = THREE.MathUtils.damp(overlayBlendRef.current, targetBlend, 7.5, dt);
        const blend = overlayBlendRef.current;
        const activeOverlay: OverlayMode = reqMode !== 'off' ? reqMode : lastOverlayModeRef.current;

        const hasPassiveAlert = reqMode === 'off' && (cond.hasFault || cond.isPeak);
        if (blend > 0.004 || hasPassiveAlert) {
          const partList = partsRef.current;
          const sysId = systemIdRef.current;
          const warns = warningsRef.current;
          const faults = activeFaultsRef.current;
          const tone = operatingToneRef.current;
          const totalParts = partList.length;

          // First compute base field once per part for speed & zero redundant regex work
          const partFieldCache = new Map<string, number>();
          for (let i = 0; i < totalParts; i++) {
            const p = partList[i];
            partFieldCache.set(
              p.id,
              computePartBaseField(
                p,
                sysId,
                i,
                totalParts,
                signalsRef.current,
                warns,
                faults,
                activeOverlay === 'off' ? 'thermal' : activeOverlay,
                tone,
              ),
            );
          }

          for (let i = 0; i < cachedMeshes.length; i++) {
            const entry = cachedMeshes[i];
            const saved = origMap.get(entry.mat);
            if (!saved) continue;
            const pid = entry.mesh.userData.partId as string | undefined;
            const baseVal = pid && partFieldCache.has(pid) ? partFieldCache.get(pid)! : 0.25 + cond.loadFactor * 0.35;
            const fieldVal = computePartOverlayValue(
              baseVal,
              entry.spatialNorm,
              elapsedSim,
              cond.hasFault,
              cond.isPeak,
              entry.seed,
            );

            if (blend > 0.004) {
              sampleOverlayColor(activeOverlay, fieldVal, _tmpColor);
              entry.mat.color.copy(saved.color).lerp(_tmpColor, blend * 0.88);
              if (entry.mat.emissive) {
                const emBoost = cond.hasFault && fieldVal > 0.7 ? 0.42 : cond.isPeak && fieldVal > 0.68 ? 0.28 : 0.16;
                entry.mat.emissive.copy(saved.emissive).lerp(_tmpColor, blend);
                entry.mat.emissiveIntensity = saved.ei * (1 - blend) + fieldVal * emBoost * blend;
              }
              entry.mat.roughness = THREE.MathUtils.lerp(saved.roughness, Math.max(0.24, saved.roughness * 0.78), blend);
            } else if (hasPassiveAlert) {
              // Subtle automatic fault/peak hotspot glow even when full overlay is Off
              const threshold = cond.hasFault ? 0.62 : 0.76;
              if (fieldVal > threshold) {
                const normAlert = Math.min(1, (fieldVal - threshold) / (1 - threshold));
                const pulse = cond.hasFault
                  ? 0.55 + 0.45 * Math.sin(elapsedSim * 5.8 + entry.seed * 0.9)
                  : 0.35 + 0.25 * Math.sin(elapsedSim * 2.5 + entry.seed * 0.6);
                const alertColor = cond.hasFault ? _tmpFaultColor : _tmpPeakColor;
                const amt = normAlert * (cond.hasFault ? 0.5 : 0.24) * pulse;
                entry.mat.color.copy(saved.color).lerp(alertColor, amt * 0.45);
                if (entry.mat.emissive) {
                  entry.mat.emissive.copy(saved.emissive).lerp(alertColor, Math.min(1, amt * 1.4));
                  entry.mat.emissiveIntensity = Math.max(saved.ei, amt * (cond.hasFault ? 0.72 : 0.38));
                }
              } else {
                entry.mat.color.copy(saved.color);
                if (entry.mat.emissive) {
                  entry.mat.emissive.copy(saved.emissive);
                  entry.mat.emissiveIntensity = saved.ei;
                }
                entry.mat.roughness = saved.roughness;
              }
            }
          }
        } else {
          // Fully restore PBR material state when idle & overlay Off
          for (let i = 0; i < cachedMeshes.length; i++) {
            const entry = cachedMeshes[i];
            const saved = origMap.get(entry.mat);
            if (!saved) continue;
            entry.mat.color.copy(saved.color);
            if (entry.mat.emissive) {
              entry.mat.emissive.copy(saved.emissive);
              entry.mat.emissiveIntensity = saved.ei;
            }
            entry.mat.roughness = saved.roughness;
          }
        }
      }

      // Update live weather particles (zero GC, hidden when clear studio mode)
      const pMode = weatherParticleModeRef.current;
      if (pMode === 'none') {
        weatherPoints.visible = false;
      } else {
        weatherPoints.visible = true;
        if (pMode === 'rain') {
          weatherMat.color.set('#93c5fd');
          weatherMat.size = 0.18;
          weatherMat.opacity = 0.62;
        } else if (pMode === 'dust') {
          weatherMat.color.set('#eab308');
          weatherMat.size = 0.14;
          weatherMat.opacity = 0.42;
        } else {
          weatherMat.color.set('#f8fafc');
          weatherMat.size = 0.2;
          weatherMat.opacity = 0.78;
        }
        const arr = weatherPosAttr.array as Float32Array;
        const speedY = pMode === 'rain' ? 14.5 : pMode === 'snow' ? 1.8 : 0.25;
        const speedX = pMode === 'dust' ? 3.2 : pMode === 'rain' ? 1.9 : 0.6;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const ix = i * 3;
          arr[ix] += speedX * dt + (pMode === 'snow' || pMode === 'dust' ? Math.sin(elapsedSim * 1.4 + i) * 0.45 * dt : 0);
          arr[ix + 1] -= speedY * dt;
          arr[ix + 2] += (pMode === 'dust' ? Math.cos(elapsedSim * 0.9 + i) * 0.6 * dt : 0.2 * dt);
          if (arr[ix + 1] < 0.05) arr[ix + 1] = 17.5 + (i % 7) * 0.2;
          if (arr[ix] > 17) arr[ix] = -17;
          else if (arr[ix] < -17) arr[ix] = 17;
          if (arr[ix + 2] > 17) arr[ix + 2] = -17;
          else if (arr[ix + 2] < -17) arr[ix + 2] = 17;
        }
        weatherPosAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);

      // Project world-space annotation pins directly via DOM refs (zero React re-renders)
      if (showPinsRef.current) {
        const anchors = pinAnchorsRef.current;
        const cw = renderer.domElement.clientWidth;
        const ch = renderer.domElement.clientHeight;
        for (let i = 0; i < pinRefs.current.length; i++) {
          const el = pinRefs.current[i];
          const anchor = anchors[i];
          if (!el || !anchor) continue;
          _projVec.copy(anchor.worldPos).project(camera);
          const inFront = _projVec.z >= -1 && _projVec.z <= 1;
          const sx = (_projVec.x * 0.5 + 0.5) * cw;
          const sy = (-_projVec.y * 0.5 + 0.5) * ch;
          if (!inFront || sx < 16 || sx > cw - 16 || sy < 16 || sy > ch - 16) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      controls.removeEventListener('start', cancelGoal);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      syncViewportRef.current = null;
      capturePngRef.current = null;
      explodeLeaderLinesRef.current?.geometry.dispose();
      (explodeLeaderLinesRef.current?.material as THREE.Material | undefined)?.dispose();
      weatherGeo.dispose();
      weatherMat.dispose();
      envTex.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#eaeff4] text-center p-8">
        <div>
          <p className="text-sm font-semibold text-slate-800">WebGL context interrupted</p>
          <p className="mt-1 text-xs text-slate-500">
            The physics simulation continues running in the inspector panel. Reload or restore graphics context to resume 3D rendering.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={mountRef}
        className="h-full w-full select-none outline-none"
        aria-label="Interactive 3D energy system viewport. Hover any component to see its name, click to inspect, double-click to open zoomed cutaway."
      />
      {/* Live Thermal / Mechanical Stress Colormap Legend & Telemetry */}
      {(effectiveOverlayMode !== 'off' || overlaySummary.condition.hasFault) && (
        <div className="pointer-events-none absolute bottom-28 left-4 z-10 w-[212px] rounded-md border border-slate-200/95 bg-white/95 px-3 py-2 shadow-sm text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-800">
              {effectiveOverlayMode === 'stress'
                ? 'Mechanical Stress'
                : effectiveOverlayMode === 'thermal'
                  ? 'Thermal Field'
                  : 'Fault Hotspot Alert'}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-wide ${
                overlaySummary.condition.hasFault
                  ? 'bg-red-100 text-red-800'
                  : overlaySummary.condition.isPeak
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {overlaySummary.condition.hasFault
                ? 'Fault'
                : overlaySummary.condition.isPeak
                  ? 'Peak'
                  : 'Nominal'}
            </span>
          </div>
          <div
            className="mt-1.5 h-2.5 w-full rounded-xs border border-slate-200/70"
            style={{
              background:
                effectiveOverlayMode === 'stress' ? STRESS_LEGEND_CSS : THERMAL_LEGEND_CSS,
            }}
          />
          <div className="mt-0.5 flex justify-between font-mono text-[9px] text-slate-500">
            <span>{overlaySummary.minDisplay}</span>
            <span>{overlaySummary.midDisplay}</span>
            <span className="font-semibold text-slate-800">{overlaySummary.peakDisplay}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-1 text-[9.5px] text-slate-600">
            <span className="truncate">
              {effectiveOverlayMode === 'stress' ? 'Peak:' : 'Hotspot:'}{' '}
              <strong className="font-semibold text-slate-900">
                {overlaySummary.hottestPartName}
              </strong>
            </span>
            <span className="font-mono text-[9px] text-slate-500 shrink-0">
              {Math.round(overlaySummary.peakField * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Optional On-Canvas Live Numeric Gauges */}
      {showHudGauges && headlineMetrics && headlineMetrics.length > 0 && (
        <div className="pointer-events-none absolute top-20 left-4 z-10 grid grid-cols-2 gap-1.5 rounded-md border border-slate-200/90 bg-white/92 p-2 shadow-sm">
          {headlineMetrics.slice(0, 4).map((m) => (
            <div key={m.id} className="min-w-[88px] rounded bg-slate-50/90 px-2 py-1">
              <div className="truncate text-[9.5px] font-medium text-slate-500">{m.label}</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                {m.value.toFixed(m.precision ?? 1)}{' '}
                <span className="text-[9.5px] font-normal text-slate-500">
                  {m.unit === '—' ? '' : m.unit}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* World-space Annotation Pins (DOM-ref projected, zero React re-renders) */}
      {showPins && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {pinParts.map((part, idx) => {
            const active = selectedPartId === part.id;
            return (
              <button
                key={part.id}
                ref={(el) => {
                  pinRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => onSelectPart(part.id)}
                style={{ opacity: 0, left: 0, top: 0 }}
                className={`absolute flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold shadow-sm whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 bg-white/95 text-slate-800 hover:border-blue-500 hover:text-blue-700'
                }`}
              >
                <span className="font-mono text-[9px] opacity-75">{idx + 1}</span>
                <span>{part.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Zero-lag cursor-following component name tooltip */}
      <div
        ref={tooltipRef}
        style={{ opacity: 0, transition: 'opacity 120ms ease' }}
        className="pointer-events-none fixed-none absolute top-0 left-0 z-20 max-w-[275px] rounded-md border border-slate-300 bg-white/95 px-2.5 py-2 shadow-md"
      >
        <div ref={tipNameRef} className="text-xs font-semibold leading-tight text-slate-900" />
        <div ref={tipRoleRef} className="mt-0.5 text-[10px] leading-tight text-slate-500" />
        <div
          ref={tipFlowRef}
          className="mt-1 border-t border-slate-100 pt-1 text-[10px] font-medium leading-snug text-blue-700"
        />
        <div
          ref={tipStressRef}
          className="mt-0.5 font-mono text-[9.5px] font-semibold leading-snug"
          style={{ display: 'none' }}
        />
      </div>
    </div>
  );
}
