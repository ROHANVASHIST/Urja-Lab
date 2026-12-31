import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getPartFlowStages, SYSTEM_FLOW_STAGES } from '../physics/flowStages';
import { PartDoc, SimulationOutput, SystemModule } from '../physics/types';
import { buildEnergySystemScene } from '../scene/builders';
import { createProceduralTextures } from '../scene/textures';

interface ComponentCutoutModalProps {
  module: SystemModule;
  part: PartDoc;
  params: Record<string, number>;
  output: SimulationOutput;
  onParamChange: (id: string, value: number) => void;
  onSelectPart?: (partId: string) => void;
  onClose: () => void;
}

/**
 * Derive a readable interior engineering label when hovering individual meshes
 * inside the zoomed cutaway viewport.
 */
function inferSubPartLabel(mesh: THREE.Mesh, partDoc: PartDoc | undefined): { name: string; detail: string } {
  if (mesh.userData.subPartName) {
    return {
      name: String(mesh.userData.subPartName),
      detail: partDoc ? partDoc.name : 'Internal Assembly',
    };
  }
  const geoType = mesh.geometry?.type ?? '';
  const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
  const col = mat && 'color' in mat && mat.color ? `#${mat.color.getHexString()}` : '';
  const hex = col.toLowerCase();
  const isTransparent = Boolean(mat && mat.transparent && mat.opacity < 0.7);
  const isGlow = Boolean(mat && mat.emissiveIntensity > 0.25 && mat.emissive && mat.emissive.getHex() !== 0);

  let geomLabel = 'Structural Element';
  if (geoType.includes('Torus')) geomLabel = isGlow ? 'Magnetic / Coil Ring' : 'Seal / Ring Flange';
  else if (geoType.includes('Cylinder')) geomLabel = isTransparent ? 'Cutaway Outer Vessel' : 'Cylindrical Core / Rotor / Pipe';
  else if (geoType.includes('Sphere')) geomLabel = isGlow ? 'Active Flow / Energy Node' : 'Spherical Vessel / Dome';
  else if (geoType.includes('Capsule')) geomLabel = 'Pressurized Storage Vessel';
  else if (geoType.includes('Lathe')) geomLabel = 'Contoured Shell / Shroud';
  else if (geoType.includes('Extrude')) geomLabel = 'Profiled Airfoil / Fin';
  else if (geoType.includes('Cone')) geomLabel = 'Nozzle / Valve Cone';
  else if (geoType.includes('Box')) {
    if (isTransparent) geomLabel = 'Outer Enclosure Cutaway';
    else if (isGlow) geomLabel = 'Active Core / Status Interface';
    else if (hex === '#c2692a') geomLabel = 'Copper Busbar / Winding';
    else geomLabel = 'Plate / Structural Module';
  }

  if (partDoc) {
    return {
      name: `${partDoc.name}`,
      detail: `${geomLabel} · ${partDoc.role}`,
    };
  }
  return { name: geomLabel, detail: 'Connected system context' };
}

/**
 * Large near-fullscreen zoomed cutaway window layered on top of the main system.
 * Includes cursor-following hover naming for EVERY part/sub-part inside the
 * zoomed view, Solo vs Context Cutaway, Cutaway Shell, Flows, Play/Pause,
 * Auto-Rotate, Reset Zoom, Prev/Next Part switching, collapsible side panel,
 * live parameter sliders, and explicit Exit to System button.
 */
export function ComponentCutoutModal({
  module,
  part,
  params,
  output,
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

  const soloRef = useRef(soloMode);
  const cutawayRef = useRef(cutawayShell);
  const showFlowsRef = useRef(showFlows);
  const playingRef = useRef(playing);
  const autoRotateRef = useRef(autoRotate);
  const signalsRef = useRef(output.signals);
  const onSelectPartRef = useRef(onSelectPart);
  const resetTriggerRef = useRef<(() => void) | null>(null);

  soloRef.current = soloMode;
  cutawayRef.current = cutawayShell;
  showFlowsRef.current = showFlows;
  playingRef.current = playing;
  autoRotateRef.current = autoRotate;
  signalsRef.current = output.signals;
  onSelectPartRef.current = onSelectPart;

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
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

    // Tight framing around selected component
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

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 140);
    camera.position.copy(defaultPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 1.6;
    controls.minDistance = 0.75;
    controls.maxDistance = 30;
    controls.target.copy(center);
    controls.update();

    resetTriggerRef.current = () => {
      camera.position.copy(defaultPos);
      controls.target.copy(center);
      controls.update();
    };

    // Collect non-target meshes for Solo vs Context Cutaway
    const otherMeshes: THREE.Mesh[] = [];
    const savedOpacities = new Map<THREE.MeshStandardMaterial, { opacity: number; transparent: boolean; depthWrite: boolean }>();
    const allHoverables: THREE.Object3D[] = [];
    handle.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const isTarget = m.userData.partId === part.id;
      const isFlowOrHelper = Boolean(m.userData.noHighlight);
      if (!isFlowOrHelper) allHoverables.push(m);
      if (!isTarget && !isFlowOrHelper) {
        otherMeshes.push(m);
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat && !savedOpacities.has(mat)) {
          savedOpacities.set(mat, {
            opacity: mat.opacity ?? 1,
            transparent: Boolean(mat.transparent),
            depthWrite: mat.depthWrite ?? true,
          });
        }
      }
    });

    handle.setHighlight(part.id);

    // Cursor-following hover naming for EVERY part and sub-mesh inside the zoomed cutaway!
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
        const tx = Math.min(rect.width - 250, Math.max(12, ev.clientX - rect.left + 16));
        const ty = Math.min(rect.height - 80, Math.max(12, ev.clientY - rect.top + 16));
        tip.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      }

      raycaster.setFromCamera(pointer, camera);
      const visibleCandidates = allHoverables.filter((o) => o.visible);
      const hits = raycaster.intersectObjects(visibleCandidates, false);
      if (hits.length > 0) {
        const mesh = hits[0].object as THREE.Mesh;
        const hitPartId = mesh.userData.partId as string | undefined;
        const pDoc = hitPartId ? module.parts.find((p) => p.id === hitPartId) : undefined;
        const info = inferSubPartLabel(mesh, pDoc);
        const stage = hitPartId ? allSystemStages.find((s) => s.partId === hitPartId) : undefined;
        renderer.domElement.style.cursor = 'pointer';
        if (tip && tipTitleRef.current && tipSubRef.current && tipMediumRef.current) {
          tipTitleRef.current.textContent = info.name;
          tipSubRef.current.textContent =
            hitPartId && hitPartId !== part.id
              ? `${info.detail} · Click to focus here`
              : info.detail;
          tipMediumRef.current.textContent = stage
            ? `Flow: ${stage.medium} (${stage.state})`
            : 'Internal cutaway geometry';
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

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const w = Math.max(1, e.contentRect.width);
        const h = Math.max(1, e.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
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

      const solo = soloRef.current;
      for (const om of otherMeshes) {
        om.visible = !solo;
        if (!solo) {
          const mat = om.material as THREE.MeshStandardMaterial;
          if (mat) {
            mat.transparent = true;
            mat.opacity = 0.14;
            mat.depthWrite = false;
          }
        }
      }

      controls.autoRotate = autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      resetTriggerRef.current = null;
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', hideTip);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Zoomed cutaway inspector for ${part.name}`}
    >
      <div className="flex h-[94vh] w-[96vw] max-w-[1600px] flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        {/* Top Header with Prev/Next Component Switcher, Panel Toggle, and Exit */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-blue-700 truncate">
                {module.name} · Cutout Detail · {part.role}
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
              title={panelOpen ? 'Expand 3D cutaway to full width' : 'Show component details panel'}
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
          {/* Left: Enlarged Interactive Zoomed Cutaway 3D Stage */}
          <div className="relative min-h-[320px] flex-1 bg-[#eef2f7] overflow-hidden">
            <div ref={mountRef} className="h-full w-full cursor-grab" />

            {/* Cursor-Following Hover Tooltip Inside Zoomed Cutout */}
            <div
              ref={tooltipRef}
              style={{ opacity: 0, transition: 'opacity 110ms ease' }}
              className="pointer-events-none absolute top-0 left-0 z-20 max-w-[260px] rounded-md border border-slate-300 bg-white/95 px-3 py-2 shadow-lg"
            >
              <div ref={tipTitleRef} className="text-xs font-semibold leading-tight text-slate-900" />
              <div ref={tipSubRef} className="mt-0.5 text-[10.5px] leading-tight text-slate-600" />
              <div ref={tipMediumRef} className="mt-1 border-t border-slate-100 pt-1 text-[10px] font-medium text-blue-700" />
            </div>

            {/* Expanded Viewport Control Bar (Top Left) */}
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
                  Cutaway Shell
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

            <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-white/92 px-2.5 py-1 text-[10.5px] text-slate-600 shadow-xs">
              Hover any part or sub-mesh to see its name & medium · Click connected part to jump · Esc to exit
            </div>
          </div>

          {/* Right: Collapsible Component Detail & Live Controls Panel */}
          {panelOpen && (
            <aside className="lab-scroll w-full overflow-y-auto border-t border-slate-200 bg-white p-5 lg:w-[372px] lg:shrink-0 lg:border-t-0 lg:border-l">
              <p className="text-xs leading-relaxed text-slate-600">{part.summary}</p>

              {/* Stage Medium / Fuel / Phase Transformation */}
              <section className="mt-4 border-t border-slate-200 pt-3.5">
                <h3 className="text-xs font-semibold text-slate-900">Fuel, Flow & What Changed</h3>

                {/* Clickable Full System Phase Chain */}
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

              {/* Interactive Live Parameters Linked to This Component */}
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
