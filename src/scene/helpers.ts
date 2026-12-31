import * as THREE from 'three';

export interface SceneHandle {
  group: THREE.Group;
  defaultCameraPos: [number, number, number];
  defaultTarget: [number, number, number];
  update: (
    signals: Record<string, number>,
    elapsedSec: number,
    dt: number,
    cutaway: boolean,
    showFlows: boolean,
  ) => void;
  setHighlight: (partId: string | null) => void;
  pickables: THREE.Object3D[];
}

const HIGHLIGHT_EMISSIVE = new THREE.Color('#2563eb');
const ZERO_EMISSIVE = new THREE.Color('#000000');

export function tagPart(obj: THREE.Object3D, partId: string, pickables: THREE.Object3D[]) {
  obj.userData.partId = partId;
  if ((obj as THREE.Mesh).isMesh) {
    pickables.push(obj);
    obj.castShadow = true;
    obj.receiveShadow = true;
  }
  obj.traverse((child) => {
    child.userData.partId = partId;
    if ((child as THREE.Mesh).isMesh) {
      if (!pickables.includes(child)) pickables.push(child);
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export function makeHighlightHelper(group: THREE.Group) {
  const originals = new Map<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial, { color: THREE.Color; intensity: number }>();
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && 'emissive' in mat && !originals.has(mat)) {
        originals.set(mat, { color: mat.emissive.clone(), intensity: mat.emissiveIntensity });
      }
    }
  });

  return (partId: string | null) => {
    group.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.noHighlight) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || !('emissive' in mat)) return;
      if (partId && mesh.userData.partId === partId) {
        mat.emissive.copy(HIGHLIGHT_EMISSIVE);
        mat.emissiveIntensity = 0.28;
      } else {
        const orig = originals.get(mat);
        if (orig) mat.emissive.copy(orig.color);
        else mat.emissive.copy(ZERO_EMISSIVE);
        if (!mesh.userData.preserveEmissive) mat.emissiveIntensity = 0;
      }
    });
  };
}

export function cloneMat(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  return mat.clone();
}

export function addContactShadow(
  parent: THREE.Group,
  tex: THREE.CanvasTexture,
  width: number,
  depth: number,
  y = 0.015,
) {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  shadow.userData.noHighlight = true;
  parent.add(shadow);
  return shadow;
}

export interface FlowDot {
  mesh: THREE.Mesh;
  curve: THREE.Curve<THREE.Vector3>;
  offset: number;
  speedMult?: number;
}

export function createCurveFlowDots(
  parent: THREE.Group,
  curve: THREE.Curve<THREE.Vector3>,
  count: number,
  color: string,
  radius = 0.095,
  speedMult = 1,
): FlowDot[] {
  const list: FlowDot[] = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 10, 10),
      new THREE.MeshBasicMaterial({ color }),
    );
    m.userData.noHighlight = true;
    parent.add(m);
    list.push({ mesh: m, curve, offset: i / count, speedMult });
  }
  return list;
}

export function updateCurveFlowDots(
  dots: FlowDot[],
  elapsedSec: number,
  baseSpeed: number,
  visible: boolean,
  direction = 1,
) {
  for (const d of dots) {
    d.mesh.visible = visible;
    if (!visible) continue;
    let u = (d.offset + elapsedSec * baseSpeed * (d.speedMult ?? 1)) % 1;
    if (u < 0) u += 1;
    if (direction < 0) u = 1 - u;
    d.curve.getPointAt(u, d.mesh.position);
  }
}
