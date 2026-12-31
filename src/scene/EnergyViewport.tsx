import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getPartFlowStages } from '../physics/flowStages';
import { PartDoc, SystemId } from '../physics/types';
import { buildEnergySystemScene, SceneHandle } from './builders';
import { createProceduralTextures, ProceduralTextureSet } from './textures';

interface EnergyViewportProps {
  systemId: SystemId;
  parts: PartDoc[];
  signals: Record<string, number>;
  selectedPartId: string | null;
  cutaway: boolean;
  showFlows: boolean;
  playing: boolean;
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
  playing,
  resetToken,
  focusTarget,
  onSelectPart,
  onOpenCutout,
}: EnergyViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tipNameRef = useRef<HTMLDivElement | null>(null);
  const tipRoleRef = useRef<HTMLDivElement | null>(null);
  const tipFlowRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Store latest mutable props in refs so React updates never rebuild the WebGL scene
  const systemIdRef = useRef(systemId);
  const partsRef = useRef(parts);
  const signalsRef = useRef(signals);
  const cutawayRef = useRef(cutaway);
  const showFlowsRef = useRef(showFlows);
  const playingRef = useRef(playing);
  const selectedPartRef = useRef(selectedPartId);
  const onSelectPartRef = useRef(onSelectPart);
  const onOpenCutoutRef = useRef(onOpenCutout);

  systemIdRef.current = systemId;
  partsRef.current = parts;
  signalsRef.current = signals;
  cutawayRef.current = cutaway;
  showFlowsRef.current = showFlows;
  playingRef.current = playing;
  selectedPartRef.current = selectedPartId;
  onSelectPartRef.current = onSelectPart;
  onOpenCutoutRef.current = onOpenCutout;

  const sceneHandleRef = useRef<SceneHandle | null>(null);
  const rootSceneRef = useRef<THREE.Scene | null>(null);
  const texturesRef = useRef<ProceduralTextureSet | null>(null);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  // Reset camera when requested
  useEffect(() => {
    const handle = sceneHandleRef.current;
    if (!handle) return;
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...handle.defaultCameraPos),
      target: new THREE.Vector3(...handle.defaultTarget),
    };
  }, [resetToken]);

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

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eaeff4');
    scene.fog = new THREE.Fog('#eaeff4', 28, 76);
    rootSceneRef.current = scene;

    // Studio procedural environment map (RoomEnvironment) on EVERY device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    texturesRef.current = textures;

    // Ground CAD Grid Floor extending smoothly into horizon fog
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({
        map: textures.groundGrid,
        roughness: 0.92,
        metalness: 0.02,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);

    // Warm/cool balanced 3-point studio lighting rig
    const hemi = new THREE.HemisphereLight('#f0f6ff', '#cbd5e1', 1.15);
    hemi.position.set(0, 30, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff5e4', 2.05);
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

    const rimLight = new THREE.DirectionalLight('#cfe2ff', 0.85);
    rimLight.position.set(-14, 10, -14);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.2, 160);
    camera.position.set(10.5, 9.2, 13.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.8;
    controls.maxDistance = 38;
    controls.target.set(0, 4.5, 0);
    controls.update();

    const cancelGoal = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener('start', cancelGoal);

    // Mount initial scene
    const initHandle = buildEnergySystemScene(systemId, textures);
    scene.add(initHandle.group);
    sceneHandleRef.current = initHandle;
    camera.position.set(...initHandle.defaultCameraPos);
    controls.target.set(...initHandle.defaultTarget);
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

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

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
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

      if (sceneHandleRef.current) {
        sceneHandleRef.current.update(
          signalsRef.current,
          elapsedSim,
          dt,
          cutawayRef.current,
          showFlowsRef.current,
        );
      }

      renderer.render(scene, camera);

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
      </div>
    </div>
  );
}
