import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  Flame,
  Gauge,
  Layers,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ComponentAnatomy, getComponentAnatomy } from '../physics/componentAnatomy';
import { getPartFlowStages, SYSTEM_FLOW_STAGES } from '../physics/flowStages';
import { ActiveFault, PartDoc, SimulationOutput, SystemId, SystemModule } from '../physics/types';
import { buildEnergySystemScene } from '../scene/builders';
import { createProceduralTextures } from '../scene/textures';
import {
  computePartBaseField,
  computePartOverlayValue,
  computeSystemCondition,
  formatFieldReading,
  OverlayMode,
  sampleOverlayColor,
  STRESS_LEGEND_CSS,
  THERMAL_LEGEND_CSS,
} from '../scene/thermalMap';

// Reusable scratch objects (zero GC inside render loop)
const _cutoutColor = new THREE.Color();
const _cutoutProjVec = new THREE.Vector3();
const _cutoutBox = new THREE.Box3();

interface ComponentCutoutModalProps {
  module: SystemModule;
  part: PartDoc;
  params: Record<string, number>;
  output: SimulationOutput;
  activeFaults?: ActiveFault[];
  onParamChange: (id: string, value: number) => void;
  onSelectPart?: (partId: string) => void;
  onClose: () => void;
}

type SliceAxis = 'off' | 'x' | 'y' | 'z';

/**
 * Derive a rich engineering sub-assembly label when hovering individual meshes
 * inside the zoomed cutaway viewport, backed by the real ComponentAnatomy map
 * for ALL 80 components across ALL 30 systems.
 */
function inferSubPartLabel(
  mesh: THREE.Mesh,
  systemId: SystemId,
  partDoc: PartDoc | undefined,
  meshIndex: number,
): { name: string; detail: string; stateLine: string } {
  const anatomy = partDoc ? getComponentAnatomy(systemId, partDoc.id) : undefined;
  const sub =
    anatomy && anatomy.subAssemblies.length > 0
      ? anatomy.subAssemblies[meshIndex % anatomy.subAssemblies.length]
      : undefined;

  if (mesh.userData.subPartName) {
    return {
      name: String(mesh.userData.subPartName),
      detail: partDoc ? `${partDoc.name}${sub ? ` · ${sub.material}` : ''}` : 'Internal Assembly',
      stateLine: sub?.stateHere ?? (anatomy?.operatingEnvelope || 'Internal cutaway element'),
    };
  }

  if (sub && partDoc) {
    return {
      name: sub.name,
      detail: `${sub.material} · ${sub.function}`,
      stateLine: `State: ${sub.stateHere}`,
    };
  }

  if (partDoc) {
    return {
      name: partDoc.name,
      detail: `${partDoc.role} · Cutaway interior`,
      stateLine: anatomy?.operatingEnvelope ?? 'Active system component',
    };
  }

  return {
    name: 'Connected Assembly',
    detail: 'Surrounding system context',
    stateLine: 'Fade or hide with Solo Part',
  };
}

/**
 * Large near-fullscreen zoomed cutaway window layered on top of the main system.
 * Features:
 * - Real-time 3D Cross-Section Slice Plane (Off / X / Y / Z + live position slider)
 * - Context shell opacity slider & Solo Part isolation
 * - Cursor-following hover naming backed by ALL 80 components' real sub-assemblies
 * - Full Cutaway Anatomy, Key Specs, Materials, Envelope, Fuel & Phase Changes,
 *   Live Parameters, Failure Modes, Governing Equations, and Research References.
 */
export function ComponentCutoutModal({
  module,
  part,
  params,
  output,
  activeFaults = [],
  onParamChange,
  onSelectPart,
  onClose,
}: ComponentCutoutModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tipTitleRef = useRef<HTMLDivElement | null>(null);
  const tipSubRef = useRef<HTMLDivElement | null>(null);
  const tipMediumRef = useRef<HTMLDivElement | null>(null);

  const [soloMode, setSoloMode] = useState(false);
  const [cutawayShell, setCutawayShell] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [resetCamCount, setResetCamCount] = useState(0);
  const [showPins, setShowPins] = useState(true);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('off');
  const [explodedAmt, setExplodedAmt] = useState(0);
  const [activeSubIdx, setActiveSubIdx] = useState<number | null>(null);

  // Real-time cross-section slicing controls
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('off');
  const [slicePos, setSlicePos] = useState(0.5);
  const [contextOpacity, setContextOpacity] = useState(0.14);

  const soloRef = useRef(soloMode);
  const cutawayRef = useRef(cutawayShell);
  const showFlowsRef = useRef(showFlows);
  const playingRef = useRef(playing);
  const autoRotateRef = useRef(autoRotate);
  const showPinsRef = useRef(showPins);
  const overlayModeRef = useRef<OverlayMode>(overlayMode);
  const explodedRef = useRef(explodedAmt);
  const sliceAxisRef = useRef<SliceAxis>(sliceAxis);
  const slicePosRef = useRef(slicePos);
  const contextOpacityRef = useRef(contextOpacity);
  const signalsRef = useRef(output.signals);
  const warningsRef = useRef(output.warnings);
  const activeFaultsRef = useRef(activeFaults);
  const operatingToneRef = useRef(output.operatingTone);
  const onSelectPartRef = useRef(onSelectPart);
  const resetTriggerRef = useRef<(() => void) | null>(null);
  const pinRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const subCardRefs = useRef<(HTMLDivElement | null)[]>([]);

  soloRef.current = soloMode;
  cutawayRef.current = cutawayShell;
  showFlowsRef.current = showFlows;
  playingRef.current = playing;
  autoRotateRef.current = autoRotate;
  showPinsRef.current = showPins;
  overlayModeRef.current = overlayMode;
  explodedRef.current = explodedAmt;
  sliceAxisRef.current = sliceAxis;
  slicePosRef.current = slicePos;
  contextOpacityRef.current = contextOpacity;
  signalsRef.current = output.signals;
  warningsRef.current = output.warnings;
  activeFaultsRef.current = activeFaults;
  operatingToneRef.current = output.operatingTone;
  onSelectPartRef.current = onSelectPart;

  useEffect(() => {
    setActiveSubIdx(null);
    setExplodedAmt(0);
  }, [part.id]);

  const anatomy: ComponentAnatomy | undefined = getComponentAnatomy(module.id, part.id);
  const flowStages = getPartFlowStages(module.id, part.id);
  const allSystemStages = SYSTEM_FLOW_STAGES[module.id] ?? [];
  const relatedParams = part.relatedParamIds?.length
    ? module.parameters.filter((p) => part.relatedParamIds!.includes(p.id))
    : module.parameters.slice(0, 5);

  const partIdx = module.parts.findIndex((p) => p.id === part.id);
  const prevPart = module.parts[(partIdx - 1 + module.parts.length) % module.parts.length];
  const nextPart = module.parts[(partIdx + 1) % module.parts.length];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    resetTriggerRef.current?.();
  }, [resetCamCount]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setSize(width, height, false);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eef2f7');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const handle = buildEnergySystemScene(module.id, textures);
    scene.add(handle.group);

    const grid = new THREE.GridHelper(28, 28, '#cbd5e1', '#e2e8f0');
    grid.position.y = 0;
    scene.add(grid);

    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff8eb', 2.05);
    key.position.set(11, 16, 13);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#bfdbfe', 0.95);
    rim.position.set(-10, 8, -10);
    scene.add(rim);

    // Tight bounding box around the focused component
    const box = new THREE.Box3();
    handle.group.updateMatrixWorld(true);
    handle.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && m.userData.partId === part.id) {
        box.expandByObject(m);
      }
    });
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (box.isEmpty()) {
      center.set(...(part.focusTarget ?? handle.defaultTarget));
      size.set(3.2, 2.8, 3.2);
      box.setFromCenterAndSize(center, size);
    } else {
      box.getCenter(center);
      box.getSize(size);
    }
    const maxDim = Math.max(size.x, size.y, size.z, 1.8);
    const dist = maxDim * 1.72;
    const defaultPos = new THREE.Vector3(
      center.x + dist * 0.72,
      center.y + dist * 0.42,
      center.z + dist * 0.85,
    );

    // Live adjustable cross-section clipping plane + visual guide sheet
    const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 999);
    const sliceGuideGeo = new THREE.PlaneGeometry(maxDim * 1.35, maxDim * 1.35);
    const sliceGuideMat = new THREE.MeshBasicMaterial({
      color: '#1d4ed8',
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sliceGuide = new THREE.Mesh(sliceGuideGeo, sliceGuideMat);
    const sliceBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(sliceGuideGeo),
      new THREE.LineBasicMaterial({ color: '#1d4ed8', transparent: true, opacity: 0.7 }),
    );
    sliceGuide.add(sliceBorder);
    sliceGuide.visible = false;
    scene.add(sliceGuide);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 140);
    camera.position.copy(defaultPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 1.6;
    controls.minDistance = 0.65;
    controls.maxDistance = 30;
    controls.target.copy(center);
    controls.update();

    resetTriggerRef.current = () => {
      camera.position.copy(defaultPos);
      controls.target.copy(center);
      controls.update();
    };

    // Separate target meshes (for cross-section slicing & sub-assembly indexing)
    // and context meshes (for smooth opacity fading / solo isolation)
    const targetMeshes: THREE.Mesh[] = [];
    const targetMaterials = new Set<THREE.MeshStandardMaterial>();
    const otherMeshes: THREE.Mesh[] = [];
    const allHoverables: THREE.Object3D[] = [];
    const meshIndexMap = new Map<THREE.Mesh, number>();
    const partCounters = new Map<string, number>();

    handle.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const pId = (m.userData.partId as string | undefined) ?? '__ctx';
      const idx = partCounters.get(pId) ?? 0;
      partCounters.set(pId, idx + 1);
      meshIndexMap.set(m, idx);

      const isTarget = m.userData.partId === part.id;
      const isFlowOrHelper = Boolean(m.userData.noHighlight);
      if (!isFlowOrHelper) allHoverables.push(m);

      if (isTarget) {
        targetMeshes.push(m);
        // Clone materials on target so clipping & double-sided cutaway only affect focused part
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const cloned = mats.map((raw) => {
          const c = raw.clone() as THREE.MeshStandardMaterial;
          c.side = THREE.DoubleSide;
          targetMaterials.add(c);
          return c;
        });
        m.material = Array.isArray(m.material) ? cloned : cloned[0];
      } else if (!isFlowOrHelper) {
        otherMeshes.push(m);
      }
    });

    // Save baseline local positions and radial explode vectors for target meshes
    handle.group.updateMatrixWorld(true);
    const explodeData = targetMeshes.map((m, i) => {
      const worldCenter = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
      const dir = worldCenter.clone().sub(center);
      if (dir.lengthSq() < 0.01) {
        const ang = (i / Math.max(1, targetMeshes.length)) * Math.PI * 2;
        dir.set(Math.cos(ang) * 0.85, (i % 3 - 1) * 0.45, Math.sin(ang) * 0.85);
      } else {
        dir.normalize();
      }
      const baseLocal = m.position.clone();
      const parentQuat = m.parent
        ? m.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
        : new THREE.Quaternion();
      const localDir = dir.clone().applyQuaternion(parentQuat);
      return { mesh: m, baseLocal, localDir };
    });

    // Compute anchor points for up to 4 clickable 3D callout pins
    const pinAnchorTargets = [0, 1, 2, 3].map((pinIdx) => {
      if (targetMeshes.length > 0) {
        const mesh = targetMeshes[pinIdx % targetMeshes.length];
        return { mesh, fallback: center.clone().add(new THREE.Vector3((pinIdx - 1.5) * 0.45, (pinIdx % 2 === 0 ? 0.5 : -0.35), 0)) };
      }
      return { mesh: null as THREE.Mesh | null, fallback: center.clone().add(new THREE.Vector3((pinIdx - 1.5) * 0.45, (pinIdx % 2 === 0 ? 0.5 : -0.35), 0)) };
    });

    const origMatColors = new Map<THREE.MeshStandardMaterial, { color: THREE.Color; emissive: THREE.Color; ei: number }>();
    targetMaterials.forEach((mat) => {
      if ('color' in mat) {
        origMatColors.set(mat, {
          color: mat.color.clone(),
          emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
          ei: mat.emissiveIntensity ?? 0,
        });
      }
    });

    handle.setHighlight(part.id);

    // Cursor-following hover naming backed by real sub-assemblies
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = false;
    let downPos = { x: 0, y: 0 };

    const hideTip = () => {
      if (tooltipRef.current) tooltipRef.current.style.opacity = '0';
    };

    const onDown = (ev: PointerEvent) => {
      dragging = true;
      downPos = { x: ev.clientX, y: ev.clientY };
      hideTip();
    };

    const onUp = (ev: PointerEvent) => {
      dragging = false;
      const dx = ev.clientX - downPos.x;
      const dy = ev.clientY - downPos.y;
      if (dx * dx + dy * dy > 25) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(allHoverables.filter((o) => o.visible), false);
      if (hits.length > 0) {
        const hitPartId = hits[0].object.userData.partId as string | undefined;
        if (hitPartId && hitPartId !== part.id && onSelectPartRef.current) {
          onSelectPartRef.current(hitPartId);
        }
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (dragging) {
        hideTip();
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      const tip = tooltipRef.current;
      if (tip) {
        const tx = Math.min(rect.width - 285, Math.max(12, ev.clientX - rect.left + 16));
        const ty = Math.min(rect.height - 96, Math.max(12, ev.clientY - rect.top + 16));
        tip.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(allHoverables.filter((o) => o.visible), false);
      if (hits.length > 0) {
        const mesh = hits[0].object as THREE.Mesh;
        const hitPartId = mesh.userData.partId as string | undefined;
        const pDoc = hitPartId ? module.parts.find((p) => p.id === hitPartId) : undefined;
        const info = inferSubPartLabel(mesh, module.id, pDoc, meshIndexMap.get(mesh) ?? 0);
        const stage = hitPartId ? allSystemStages.find((s) => s.partId === hitPartId) : undefined;
        renderer.domElement.style.cursor = 'pointer';
        if (tip && tipTitleRef.current && tipSubRef.current && tipMediumRef.current) {
          tipTitleRef.current.textContent = info.name;
          tipSubRef.current.textContent =
            hitPartId && hitPartId !== part.id
              ? `${info.detail} · Click to focus here`
              : info.detail;
          tipMediumRef.current.textContent = stage
            ? `${info.stateLine} · Flow: ${stage.medium}`
            : info.stateLine;
          tip.style.opacity = '1';
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        hideTip();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', hideTip);

    let disposed = false;
    let resizeRafId = 0;
    let lastW = width;
    let lastH = height;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      if (w === lastW && h === lastH) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (playingRef.current) elapsed += dt;

      handle.update(signalsRef.current, elapsed, dt, cutawayRef.current, showFlowsRef.current);

      // Update live cross-section clipping plane on focused component
      const axis = sliceAxisRef.current;
      if (axis === 'off') {
        sliceGuide.visible = false;
        targetMaterials.forEach((mat) => {
          if (mat.clippingPlanes && mat.clippingPlanes.length > 0) {
            mat.clippingPlanes = [];
            mat.needsUpdate = true;
          }
        });
      } else {
        const t = Math.max(0.05, Math.min(0.95, slicePosRef.current));
        sliceGuide.visible = true;
        if (axis === 'x') {
          const xVal = box.min.x + size.x * t;
          clipPlane.set(new THREE.Vector3(-1, 0, 0), xVal);
          sliceGuide.position.set(xVal, center.y, center.z);
          sliceGuide.rotation.set(0, Math.PI / 2, 0);
        } else if (axis === 'y') {
          const yVal = box.min.y + size.y * t;
          clipPlane.set(new THREE.Vector3(0, -1, 0), yVal);
          sliceGuide.position.set(center.x, yVal, center.z);
          sliceGuide.rotation.set(-Math.PI / 2, 0, 0);
        } else {
          const zVal = box.min.z + size.z * t;
          clipPlane.set(new THREE.Vector3(0, 0, -1), zVal);
          sliceGuide.position.set(center.x, center.y, zVal);
          sliceGuide.rotation.set(0, 0, 0);
        }
        targetMaterials.forEach((mat) => {
          if (!mat.clippingPlanes || mat.clippingPlanes.length === 0) {
            mat.clippingPlanes = [clipPlane];
            mat.needsUpdate = true;
          }
        });
      }

      // Fade or hide context neighbors smoothly
      const solo = soloRef.current;
      const ctxOp = contextOpacityRef.current;
      for (const om of otherMeshes) {
        om.visible = !solo && ctxOp > 0.01;
        if (om.visible) {
          const mat = om.material as THREE.MeshStandardMaterial;
          if (mat) {
            mat.transparent = ctxOp < 0.99;
            mat.opacity = ctxOp;
            mat.depthWrite = ctxOp > 0.7;
          }
        }
      }

      // Apply Exploded Assembly displacement smoothly
      const expDist = explodedRef.current * maxDim * 0.48;
      for (const ed of explodeData) {
        ed.mesh.position.copy(ed.baseLocal).addScaledVector(ed.localDir, expDist);
      }

      // Apply live Thermal / Mechanical Stress color overlay inside zoomed cutout
      const curOverlay = overlayModeRef.current;
      const cond = computeSystemCondition(
        signalsRef.current,
        warningsRef.current,
        activeFaultsRef.current,
        operatingToneRef.current,
      );
      if (curOverlay !== 'off') {
        const partBase = computePartBaseField(
          part,
          module.id,
          Math.max(0, partIdx),
          module.parts.length,
          signalsRef.current,
          warningsRef.current,
          activeFaultsRef.current,
          curOverlay,
          operatingToneRef.current,
        );
        let i = 0;
        const matCount = Math.max(1, targetMaterials.size);
        targetMaterials.forEach((mat) => {
          const saved = origMatColors.get(mat);
          const localNorm = matCount > 1 ? i / (matCount - 1) : 0.5;
          const u = computePartOverlayValue(
            partBase,
            localNorm,
            elapsed,
            cond.hasFault,
            cond.isPeak,
            i,
          );
          sampleOverlayColor(curOverlay, u, _cutoutColor);
          if (saved) mat.color.copy(saved.color).lerp(_cutoutColor, 0.88);
          else mat.color.copy(_cutoutColor);
          if (mat.emissive) {
            mat.emissive.copy(_cutoutColor);
            mat.emissiveIntensity = u * (cond.hasFault ? 0.42 : cond.isPeak ? 0.28 : 0.18);
          }
          i++;
        });
      } else {
        origMatColors.forEach((saved, mat) => {
          mat.color.copy(saved.color);
          if (mat.emissive) {
            mat.emissive.copy(saved.emissive);
            mat.emissiveIntensity = saved.ei;
          }
        });
      }

      // Ensure target meshes remain clickable when hidden check runs
      for (const tm of targetMeshes) {
        tm.visible = true;
      }

      controls.autoRotate = autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);

      // Project clickable 3D Callout Pins onto screen space without React re-renders
      const rectW = container.clientWidth;
      const rectH = container.clientHeight;
      const showP = showPinsRef.current;
      for (let i = 0; i < pinAnchorTargets.length; i++) {
        const el = pinRefs.current[i];
        if (!el) continue;
        if (!showP) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        const target = pinAnchorTargets[i];
        if (target.mesh) {
          target.mesh.updateMatrixWorld(true);
          _cutoutBox.setFromObject(target.mesh).getCenter(_cutoutProjVec);
          if (pinAnchorTargets.filter((t) => t.mesh === target.mesh).length > 1) {
            _cutoutProjVec.y += (i - 1.5) * (maxDim * 0.18);
          }
        } else {
          _cutoutProjVec.copy(target.fallback);
        }
        _cutoutProjVec.project(camera);
        if (_cutoutProjVec.z > 1 || _cutoutProjVec.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        } else {
          const px = (_cutoutProjVec.x * 0.5 + 0.5) * rectW;
          const py = (-_cutoutProjVec.y * 0.5 + 0.5) * rectH;
          el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -50%)`;
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
        }
      }

      rafId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resetTriggerRef.current = null;
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', hideTip);
      sliceGuideGeo.dispose();
      sliceGuideMat.dispose();
      handle.group.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      envTex.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [module.id, module.parts, part.id, part.focusTarget, allSystemStages]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Zoomed cutaway inspector for ${part.name}`}
    >
      <div className="flex h-[94vh] w-[96vw] max-w-[1620px] flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        {/* Top Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-blue-700 truncate">
                {module.name} · {anatomy?.category ?? 'Cutout Detail'} · {part.role}
              </div>
              <h2 className="truncate text-base font-semibold text-slate-900">{part.name}</h2>
            </div>

            {onSelectPart && module.parts.length > 1 && (
              <div className="hidden items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5 sm:flex">
                <button
                  type="button"
                  onClick={() => onSelectPart(prevPart.id)}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  title={`Previous: ${prevPart.name}`}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[10.5px] tabular-nums text-slate-500">
                  {partIdx + 1}/{module.parts.length}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectPart(nextPart.id)}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  title={`Next: ${nextPart.name}`}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
              {panelOpen ? 'Expand 3D' : 'Show Details'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Exit to System
              <X className="ml-0.5 h-3.5 w-3.5 opacity-80" />
            </button>
          </div>
        </header>

        {/* Main Split Body */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left: Interactive 3D Cutaway Viewport with Live Cross-Section Slicer */}
          <div className="relative min-h-[340px] flex-1 bg-[#eef2f7] overflow-hidden">
            <div ref={mountRef} className="h-full w-full cursor-grab" />

            {/* Zero-Lag Cursor-Following Sub-Part Hover Tooltip */}
            <div
              ref={tooltipRef}
              style={{ opacity: 0, transition: 'opacity 110ms ease' }}
              className="pointer-events-none absolute top-0 left-0 z-20 max-w-[285px] rounded-md border border-slate-300 bg-white/95 px-3 py-2 shadow-lg"
            >
              <div ref={tipTitleRef} className="text-xs font-semibold leading-tight text-slate-900" />
              <div ref={tipSubRef} className="mt-0.5 text-[10.5px] leading-snug text-slate-600" />
              <div ref={tipMediumRef} className="mt-1 border-t border-slate-100 pt-1 text-[10px] font-medium text-blue-700" />
            </div>

            {/* Clickable Labeled 3D Callout Pins Anchored to Sub-Parts */}
            {anatomy &&
              anatomy.subAssemblies.slice(0, 4).map((sa, idx) => {
                const isSelected = activeSubIdx === idx;
                return (
                  <button
                    key={sa.name}
                    ref={(el) => {
                      pinRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => {
                      setActiveSubIdx(idx);
                      setPanelOpen(true);
                      window.setTimeout(() => {
                        subCardRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 60);
                    }}
                    style={{ opacity: 0 }}
                    className={`absolute top-0 left-0 z-10 inline-flex items-center gap-1.5 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold shadow-md transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'border-blue-800 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white/95 text-slate-900 hover:border-blue-600'
                    }`}
                    title={`Inspect sub-part: ${sa.name}`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full font-mono text-[9.5px] ${
                        isSelected ? 'bg-white text-blue-800' : 'bg-blue-700 text-white'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="max-w-[115px] truncate pr-1">{sa.name}</span>
                  </button>
                );
              })}

            {/* Top Control Bar */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSoloMode(false)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    !soloMode
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  Context
                </button>
                <button
                  type="button"
                  onClick={() => setSoloMode(true)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    soloMode
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  Solo Part
                </button>
                <button
                  type="button"
                  onClick={() => setCutawayShell((c) => !c)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    cutawayShell
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <Scissors className="h-3 w-3" />
                  Shell Cutaway
                </button>
                <button
                  type="button"
                  onClick={() => setShowFlows((f) => !f)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    showFlows
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  Flows
                </button>
                <button
                  type="button"
                  onClick={() => setShowPins((p) => !p)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    showPins
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <MapPin className="h-3 w-3" />
                  Pins
                </button>
                <button
                  type="button"
                  onClick={() => setOverlayMode((m) => (m === 'thermal' ? 'off' : 'thermal'))}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    overlayMode === 'thermal'
                      ? 'border-orange-600 bg-orange-600 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                  title="Overlay live thermal distribution"
                >
                  <Flame className="h-3 w-3" />
                  Thermal
                </button>
                <button
                  type="button"
                  onClick={() => setOverlayMode((m) => (m === 'stress' ? 'off' : 'stress'))}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    overlayMode === 'stress'
                      ? 'border-rose-700 bg-rose-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                  title="Overlay live mechanical stress distribution"
                >
                  <Activity className="h-3 w-3" />
                  Stress
                </button>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs hover:bg-white cursor-pointer"
                >
                  {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoRotate((r) => !r)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium shadow-xs cursor-pointer ${
                    autoRotate
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <RefreshCw className="h-3 w-3" />
                  Auto-Orbit
                </button>
                <button
                  type="button"
                  onClick={() => setResetCamCount((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs hover:bg-white cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Zoom
                </button>
              </div>
            </div>

            {/* Cutout Overlay Scale Bar */}
            {overlayMode !== 'off' && (() => {
              const cond = computeSystemCondition(
                output.signals,
                output.warnings,
                activeFaults,
                output.operatingTone,
              );
              const val = computePartBaseField(
                part,
                module.id,
                Math.max(0, partIdx),
                module.parts.length,
                output.signals,
                output.warnings,
                activeFaults,
                overlayMode,
                output.operatingTone,
              );
              return (
                <div className="pointer-events-none absolute bottom-16 left-3 z-10 w-[196px] rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-sm text-[10px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {overlayMode === 'stress' ? 'Mechanical Stress' : 'Thermal Field'}
                    </span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[8.5px] font-semibold uppercase ${
                        cond.hasFault
                          ? 'bg-red-100 text-red-800'
                          : cond.isPeak
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cond.hasFault ? 'Fault' : cond.isPeak ? 'Peak' : 'Nom.'}
                    </span>
                  </div>
                  <div
                    className="mt-1 h-2 w-full rounded-xs"
                    style={{
                      background: overlayMode === 'stress' ? STRESS_LEGEND_CSS : THERMAL_LEGEND_CSS,
                    }}
                  />
                  <div className="mt-0.5 flex justify-between font-mono text-[9px] text-slate-600">
                    <span>{formatFieldReading(0.12, overlayMode, module.id)}</span>
                    <span className="font-semibold text-slate-900">
                      {formatFieldReading(val, overlayMode, module.id)}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Bottom Live Cross-Section Slice Plane & Context Fade Dock */}
            <div className="pointer-events-auto absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-slate-200/95 bg-white/95 px-3 py-1.5 shadow-sm text-[11px]">
                <span className="font-semibold text-slate-700">Cross-Section Slice:</span>
                <div className="flex items-center gap-0.5 rounded bg-slate-100 p-0.5">
                  {(['off', 'x', 'y', 'z'] as SliceAxis[]).map((ax) => (
                    <button
                      key={ax}
                      type="button"
                      onClick={() => setSliceAxis(ax)}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase cursor-pointer ${
                        sliceAxis === ax
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ax}
                    </button>
                  ))}
                </div>

                {sliceAxis !== 'off' && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="range"
                      min={0.08}
                      max={0.92}
                      step={0.01}
                      value={slicePos}
                      onChange={(e) => setSlicePos(Number(e.target.value))}
                      aria-label="Cross-section slice depth"
                      className="w-24 accent-blue-700 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] tabular-nums text-slate-600">
                      {Math.round(slicePos * 100)}%
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2.5">
                  <span className="font-semibold text-slate-700">Explode:</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodedAmt}
                    onChange={(e) => setExplodedAmt(Number(e.target.value))}
                    aria-label="Exploded assembly separation"
                    className="w-20 accent-blue-700 cursor-pointer"
                  />
                  <span className="w-8 font-mono text-[10px] tabular-nums text-slate-600">
                    {Math.round(explodedAmt * 100)}%
                  </span>
                </div>

                {!soloMode && (
                  <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2.5">
                    <span className="text-slate-500">Neighbors:</span>
                    <input
                      type="range"
                      min={0}
                      max={0.45}
                      step={0.02}
                      value={contextOpacity}
                      onChange={(e) => setContextOpacity(Number(e.target.value))}
                      aria-label="Context neighbor opacity"
                      className="w-16 accent-slate-700 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              <div className="hidden rounded bg-white/90 px-2.5 py-1 text-[10.5px] text-slate-600 shadow-xs sm:block">
                Click numbered pins · Explode & Slice X/Y/Z · Esc to exit
              </div>
            </div>
          </div>

          {/* Right: Deep Cutaway Engineering Details Panel */}
          {panelOpen && (
            <aside className="lab-scroll w-full overflow-y-auto border-t border-slate-200 bg-white p-5 lg:w-[420px] lg:shrink-0 lg:border-t-0 lg:border-l">
              <p className="text-xs leading-relaxed text-slate-700">{part.summary}</p>

              {/* Key Engineering Specs (2x2 crisp grid) */}
              {anatomy && (
                <section className="mt-4 grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                  {anatomy.specs.map((sp) => (
                    <div key={sp.label}>
                      <div className="text-[10px] font-medium text-slate-500">{sp.label}</div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-slate-900 tabular-nums">
                        {sp.value}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Internal Cutaway Sub-Assemblies */}
              {anatomy && (
                <section className="mt-4 border-t border-slate-200 pt-3.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Cpu className="h-3.5 w-3.5 text-blue-700" />
                    Cutaway Internal Anatomy ({anatomy.subAssemblies.length} Sub-Parts)
                  </h3>
                  <div className="mt-2 space-y-2">
                    {anatomy.subAssemblies.map((sa, idx) => {
                      const highlighted = activeSubIdx === idx;
                      return (
                        <div
                          key={sa.name}
                          ref={(el) => {
                            subCardRefs.current[idx] = el;
                          }}
                          onClick={() => setActiveSubIdx(idx)}
                          className={`rounded-md border p-2.5 text-[11px] leading-snug transition-colors cursor-pointer ${
                            highlighted
                              ? 'border-blue-700 bg-blue-50/70 ring-1 ring-blue-600/25'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {idx + 1}. {sa.name}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-blue-700">
                              {sa.material}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-700">{sa.function}</p>
                          <div className="mt-1 text-[10px] font-medium text-teal-800">
                            Active state: {sa.stateHere}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Operating Envelope & Materials */}
              {anatomy && (
                <section className="mt-4 border-t border-slate-200 pt-3.5 space-y-2 text-[11px]">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Gauge className="h-3.5 w-3.5 text-slate-500" />
                    Operating Envelope & Materials
                  </h3>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Envelope
                    </div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-slate-900">
                      {anatomy.operatingEnvelope}
                    </div>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Construction Materials
                    </div>
                    <div className="mt-0.5 text-slate-700 leading-snug">{anatomy.materials}</div>
                  </div>
                </section>
              )}

              {/* Fuel, Flow & What Changed */}
              <section className="mt-4 border-t border-slate-200 pt-3.5">
                <h3 className="text-xs font-semibold text-slate-900">Fuel, Flow & What Changed</h3>

                {allSystemStages.length > 1 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50/70 p-1.5">
                    {allSystemStages.map((st, idx) => {
                      const here = st.partId === part.id;
                      return (
                        <div key={`${st.stage}-nav-${idx}`} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectPart?.(st.partId)}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                              here
                                ? 'bg-blue-700 text-white'
                                : 'bg-white text-slate-600 border border-slate-200 hover:border-blue-400 hover:text-blue-700'
                            }`}
                          >
                            {idx + 1}. {st.stage}
                          </button>
                          {idx < allSystemStages.length - 1 && (
                            <span className="text-[10px] text-slate-400">→</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-2.5 space-y-2.5">
                  {flowStages.map((fs, i) => (
                    <div
                      key={`${fs.stage}-${i}`}
                      className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 text-[11px]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: fs.color }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">{fs.medium}</div>
                            <div className="text-[10px] text-slate-500">
                              {fs.stage} · {fs.kind === 'in' ? 'Inlet' : fs.kind === 'out' ? 'Outlet / Exhaust' : 'Internal Process'}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] font-medium text-slate-700 text-right">
                          {fs.state}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1.5 border-t border-slate-200/80 pt-2 leading-snug">
                        <div>
                          <span className="font-semibold text-slate-500">Fuel / In: </span>
                          <span className="text-slate-800">{fs.fuelIn}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-500">Process: </span>
                          <span className="text-slate-700">{fs.process}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-500">Fuel / Out: </span>
                          <span className="font-medium text-slate-900">{fs.fuelOut}</span>
                        </div>
                        <div className="rounded border border-teal-200/80 bg-teal-50/80 px-2 py-1.5 text-teal-950">
                          <span className="font-semibold text-teal-800">What changed: </span>
                          <span>{fs.whatChanged}</span>
                        </div>
                        {fs.transitionToNext && (
                          <div className="text-[10.5px] font-medium text-blue-700">
                            Flowing next → {fs.transitionToNext}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Live Component Parameters */}
              <section className="mt-4 border-t border-slate-200 pt-3.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                  Live Component Parameters
                </h3>
                <div className="mt-2.5 space-y-3">
                  {relatedParams.map((p) => {
                    const val = params[p.id] ?? p.defaultValue;
                    const out = val < p.validMin || val > p.validMax;
                    return (
                      <div key={p.id} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-[11px]">
                          <label htmlFor={`cutout-${p.id}`} className="font-medium text-slate-800">
                            {p.label} <span className="font-serif italic text-slate-500">({p.symbol})</span>
                          </label>
                          <span className={`font-mono tabular-nums ${out ? 'font-semibold text-amber-800' : 'text-slate-900'}`}>
                            {val} {p.unit}
                          </span>
                        </div>
                        <input
                          id={`cutout-${p.id}`}
                          type="range"
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          value={val}
                          onChange={(e) => onParamChange(p.id, Number(e.target.value))}
                          className="w-full accent-blue-700 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Failure Modes & Diagnostics */}
              {anatomy && (
                <section className="mt-4 border-t border-slate-200 pt-3.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                    Failure Modes & Diagnostics
                  </h3>
                  <div className="mt-2 space-y-1.5">
                    {anatomy.failureModes.map((fm) => (
                      <div key={fm.mode} className="rounded border border-amber-200/80 bg-amber-50/60 px-2.5 py-2 text-[11px]">
                        <div className="font-semibold text-amber-950">{fm.mode}</div>
                        <div className="mt-0.5 text-amber-900/85">{fm.symptom}</div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Active Governing Equations */}
              <section className="mt-4 border-t border-slate-200 pt-3.5">
                <h3 className="text-xs font-semibold text-slate-900">Governing Equations</h3>
                <div className="mt-2 space-y-1.5">
                  {part.equations.map((eq, i) => (
                    <div key={i} className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2">
                      <div className="text-[10px] font-medium text-slate-500">{eq.label}</div>
                      <div className="font-mono text-[11.5px] font-medium text-slate-900">{eq.formula}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  Valid range: <span className="text-slate-700">{part.validRange}</span>
                </p>
              </section>

              {/* Sources */}
              <section className="mt-4 border-t border-slate-200 pt-3.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                  References
                </h3>
                <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600">
                  {part.references.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </section>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
