import { ArrowLeft, BookOpen, Eye, Layers, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getPartFlowStages } from '../physics/flowStages';
import { PartDoc, SimulationOutput, SystemModule } from '../physics/types';
import { buildEnergySystemScene } from '../scene/builders';
import { createProceduralTextures } from '../scene/textures';

interface ComponentCutoutModalProps {
  module: SystemModule;
  part: PartDoc;
  params: Record<string, number>;
  output: SimulationOutput;
  onParamChange: (id: string, value: number) => void;
  onClose: () => void;
}

/**
 * Interactive zoomed-in cutaway window layered on top of the active system.
 * Lets the user orbit, toggle Solo vs Context Cutaway, inspect the exact
 * fuel/medium/state passing through this component, tweak its parameters live,
 * and return cleanly to the parent system via the Exit button or Esc.
 */
export function ComponentCutoutModal({
  module,
  part,
  params,
  output,
  onParamChange,
  onClose,
}: ComponentCutoutModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [soloMode, setSoloMode] = useState(false);
  const soloRef = useRef(soloMode);
  const signalsRef = useRef(output.signals);
  soloRef.current = soloMode;
  signalsRef.current = output.signals;

  const flowStages = getPartFlowStages(module.id, part.id);
  const relatedParams = part.relatedParamIds?.length
    ? module.parameters.filter((p) => part.relatedParamIds!.includes(p.id))
    : module.parameters.slice(0, 4);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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

    // Subtle light CAD floor grid underneath zoomed cutout
    const grid = new THREE.GridHelper(24, 24, '#cbd5e1', '#e2e8f0');
    grid.position.y = 0;
    scene.add(grid);

    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff8eb', 2.0);
    key.position.set(10, 14, 12);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#bfdbfe', 0.9);
    rim.position.set(-10, 8, -10);
    scene.add(rim);

    // Compute tight bounding box strictly around meshes belonging to this component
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
    const dist = maxDim * 1.95;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);
    camera.position.set(center.x + dist * 0.72, center.y + dist * 0.45, center.z + dist * 0.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.9;
    controls.maxDistance = 26;
    controls.target.copy(center);
    controls.update();

    // Cache original material visibility/opacity so Solo vs Context Cutaway toggles cleanly
    const savedMats = new Map<THREE.Material, { opacity: number; transparent: boolean }>();
    const otherMeshes: THREE.Mesh[] = [];
    handle.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const isTarget = m.userData.partId === part.id;
      const isFlowOrHelper = Boolean(m.userData.noHighlight);
      if (!isTarget && !isFlowOrHelper) {
        otherMeshes.push(m);
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat && !savedMats.has(mat)) {
          savedMats.set(mat, { opacity: mat.opacity ?? 1, transparent: Boolean(mat.transparent) });
        }
      }
    });

    handle.setHighlight(part.id);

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
      elapsed += dt;

      // Always run forced cutaway + animated flows inside the cutout window
      handle.update(signalsRef.current, elapsed, dt, true, true);

      // Apply Solo vs Ghosted Context on non-selected parts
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

      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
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
  }, [module.id, part.id, part.focusTarget]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Component cutout inspector for ${part.name}`}
    >
      <div className="flex h-full max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        {/* Top Header with explicit Exit button */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-blue-700">
              {module.name} · Cutout Detail · {part.role}
            </div>
            <h2 className="truncate text-base font-semibold text-slate-900">{part.name}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit to System
            <X className="ml-0.5 h-3.5 w-3.5 opacity-80" />
          </button>
        </header>

        {/* Main Split Body */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left: Interactive Zoomed Cutaway 3D Stage */}
          <div className="relative min-h-[280px] flex-1 bg-[#eef2f7]">
            <div ref={mountRef} className="h-full w-full cursor-grab" />

            {/* Corner View Toggle: Context Cutaway vs Solo Part */}
            <div className="absolute top-3 left-3 flex items-center gap-1.5">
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
                Context Cutaway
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
            </div>

            <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-white/90 px-2.5 py-1 text-[10.5px] text-slate-600 shadow-xs">
              Drag to rotate · Scroll to zoom · Forced Cutaway + Active Flows · Esc to exit
            </div>
          </div>

          {/* Right: Medium/State Flow, Live Controls & Governing Equations */}
          <aside className="lab-scroll w-full overflow-y-auto border-t border-slate-200 bg-white p-5 lg:w-[400px] lg:border-t-0 lg:border-l">
            <p className="text-xs leading-relaxed text-slate-600">{part.summary}</p>

            {/* Stage Medium / Fuel / State */}
            <section className="mt-4 border-t border-slate-200 pt-3.5">
              <h3 className="text-xs font-semibold text-slate-900">Fuel, Fluid & State Flow</h3>
              <div className="mt-2 space-y-1.5">
                {flowStages.map((fs, i) => (
                  <div
                    key={`${fs.stage}-${i}`}
                    className="flex items-start justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: fs.color }}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800">{fs.medium}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {fs.stage} · {fs.kind === 'in' ? 'Inlet' : fs.kind === 'out' ? 'Outlet / Exhaust' : 'Internal Process'}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] font-medium text-slate-700 text-right">
                      {fs.state}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Interactive Live Parameters Linked to This Component */}
            <section className="mt-4 border-t border-slate-200 pt-3.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                Interact With Component Parameters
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
        </div>
      </div>
    </div>
  );
}
