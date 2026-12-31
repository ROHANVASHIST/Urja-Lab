import * as THREE from 'three';
import {
  addContactShadow,
  createCurveFlowDots,
  makeHighlightHelper,
  SceneHandle,
  tagPart,
  updateCurveFlowDots,
} from './helpers';
import { ProceduralTextureSet } from './textures';

// =========================================================================
// 1. PUMPED HYDRO STORAGE (Upper/Lower Reservoirs + Bidirectional Turbine)
// =========================================================================
export function buildPumpedHydro(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 11.4, 5.4);

  const concMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92 });
  // Upper Reservoir
  const upperGroup = new THREE.Group();
  const hill = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.3, 3.8), concMat);
  hill.position.set(-3.4, 1.65, 0);
  upperGroup.add(hill);
  const waterMat = new THREE.MeshPhysicalMaterial({ color: '#0284c7', transparent: true, opacity: 0.72, roughness: 0.16, clearcoat: 0.6 });
  const upperWater = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.4, 3.1), waterMat);
  upperWater.position.set(-3.4, 3.7, 0);
  upperGroup.add(upperWater);
  tagPart(upperGroup, 'ph-upper', pickables);
  group.add(upperGroup);

  // Lower Reservoir
  const lowerBasin = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 3.6), concMat);
  lowerBasin.position.set(3.5, 0.275, 0);
  lowerBasin.userData.noHighlight = true;
  group.add(lowerBasin);
  const lowerWater = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 3.1), waterMat.clone());
  lowerWater.position.set(3.5, 0.65, 0);
  lowerWater.userData.noHighlight = true;
  group.add(lowerWater);

  // Reversible Pump-Turbine Unit + Penstock
  const unitGroup = new THREE.Group();
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.1, 3.4, 0),
    new THREE.Vector3(-0.7, 2.3, 0),
    new THREE.Vector3(1.1, 0.9, 0),
    new THREE.Vector3(2.3, 0.72, 0),
  ]);
  const penstock = new THREE.Mesh(
    new THREE.TubeGeometry(pipeCurve, 28, 0.34, 16, false),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.8, roughness: 0.28 }),
  );
  unitGroup.add(penstock);
  const runnerPivot = new THREE.Group();
  runnerPivot.position.set(1.15, 0.9, 0);
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 0.88, 22),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.5, roughness: 0.32 }),
  );
  housing.rotation.x = Math.PI / 2;
  runnerPivot.add(housing);
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.48, 0.14), new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 }));
    fin.rotation.z = (i / 6) * Math.PI;
    fin.position.z = 0.5;
    runnerPivot.add(fin);
  }
  unitGroup.add(runnerPivot);
  tagPart(unitGroup, 'ph-unit', pickables);
  group.add(unitGroup);

  const dots = createCurveFlowDots(group, pipeCurve, 8, '#38bdf8', 0.14);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [7.6, 5.4, 10.4],
    defaultTarget: [0, 1.8, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, _cutaway, showFlows) => {
      const soc = THREE.MathUtils.clamp(signals.soc ?? 0.65, 0.1, 1);
      const q = signals.q ?? 40;
      upperWater.scale.y = THREE.MathUtils.damp(upperWater.scale.y, 0.25 + soc * 0.9, 4, dt);
      lowerWater.scale.y = THREE.MathUtils.damp(lowerWater.scale.y, 1.15 - soc * 0.7, 4, dt);
      runnerPivot.rotation.z = signals.ang ?? 0;
      const dir = q >= 0 ? 1 : -1;
      dots.forEach((d) => (d.mesh.material as THREE.MeshBasicMaterial).color.set(dir > 0 ? '#38bdf8' : '#2563eb'));
      updateCurveFlowDots(dots, elapsedSec, Math.max(0.15, Math.abs(q) / 110), showFlows && Math.abs(q) > 0.5, dir);
    },
  };
}

// =========================================================================
// 2. FLYWHEEL ENERGY STORAGE (Vacuum Bell + Carbon Rotor + Mag Bearings)
// =========================================================================
export function buildFlywheel(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 5.6, 5.6);

  const housingGroup = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 2.05, 0.36, 32),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.88 }),
  );
  base.position.y = 0.18;
  housingGroup.add(base);

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.55,
    roughness: 0.24,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.68, 2.45, 32), shellMat);
  bell.position.y = 1.58;
  housingGroup.add(bell);

  const bearingMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.7 });
  for (const by of [0.75, 2.4]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 12, 28), bearingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = by;
    ring.userData.preserveEmissive = true;
    housingGroup.add(ring);
  }
  tagPart(housingGroup, 'fw-housing', pickables);
  group.add(housingGroup);

  // Spinning Carbon-Composite Rim Rotor
  const rotorGroup = new THREE.Group();
  rotorGroup.position.y = 1.58;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(1.22, 1.22, 1.25, 32, 1, false),
    new THREE.MeshPhysicalMaterial({ color: '#1e293b', roughness: 0.28, metalness: 0.45, clearcoat: 0.6 }),
  );
  rotorGroup.add(rim);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.14, 0.14),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', emissive: '#2563eb', emissiveIntensity: 0.35 }),
  );
  stripe.position.y = 0.66;
  rotorGroup.add(stripe);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 2.6, 18),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.2 }),
  );
  rotorGroup.add(shaft);
  tagPart(rotorGroup, 'fw-rotor', pickables);
  group.add(rotorGroup);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [5.4, 3.8, 6.4],
    defaultTarget: [0, 1.45, 0],
    pickables,
    setHighlight,
    update: (signals, _elapsedSec, dt, cutaway) => {
      rotorGroup.rotation.y = signals.ang ?? 0;
      const leak = (signals.leak ?? 0) > 0.5;
      bearingMat.color.set(leak ? '#dc2626' : '#0ea5e9');
      bearingMat.emissive.copy(bearingMat.color);
      shellMat.opacity = THREE.MathUtils.damp(shellMat.opacity, cutaway ? 0.14 : 0.48, 6, dt);
    },
  };
}

// =========================================================================
// 3. SUPERCAPACITOR BANK (8 Cylindrical EDLC Cells + Copper Busbars)
// =========================================================================
export function buildSupercapacitor(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 8.2, 4.8);

  const rack = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.24, 3.2),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.38 }),
  );
  rack.position.y = 0.12;
  rack.userData.noHighlight = true;
  group.add(rack);

  const cellsGroup = new THREE.Group();
  const glowMats: THREE.MeshStandardMaterial[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const x = -2.25 + col * 1.5;
      const z = row === 0 ? -0.78 : 0.78;
      const cell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 1.75, 24),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.68, roughness: 0.32 }),
      );
      cell.position.set(x, 1.12, z);
      cellsGroup.add(cell);

      const gMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.45 });
      glowMats.push(gMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.055, 10, 24), gMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 1.72, z);
      ring.userData.preserveEmissive = true;
      cellsGroup.add(ring);
    }
  }
  const busMat = new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.88, roughness: 0.24 });
  for (const z of [-0.78, 0.78]) {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 0.18), busMat);
    bus.position.set(0, 2.05, z);
    cellsGroup.add(bus);
  }
  tagPart(cellsGroup, 'sc-cells', pickables);
  group.add(cellsGroup);

  const busCurve = new THREE.LineCurve3(new THREE.Vector3(-2.6, 2.15, 0.78), new THREE.Vector3(2.6, 2.15, 0.78));
  const surgeDots = createCurveFlowDots(group, busCurve, 8, '#38bdf8', 0.1);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.4, 4.4, 7.6],
    defaultTarget: [0, 1.15, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, _dt, _cutaway, showFlows) => {
      const cNorm = THREE.MathUtils.clamp(signals.chargeNorm ?? 0.65, 0, 1);
      const iNorm = Math.abs(signals.iNorm ?? 0.4);
      glowMats.forEach((m) => {
        m.emissiveIntensity = 0.15 + cNorm * 0.95;
        m.color.set(cNorm < 0.2 ? '#d97706' : '#0ea5e9');
        m.emissive.copy(m.color);
      });
      updateCurveFlowDots(surgeDots, elapsedSec, 0.35 + iNorm * 1.4, showFlows && iNorm > 0.05);
    },
  };
}

// =========================================================================
// 4. MOLTEN SALT THERMAL STORAGE (Hot 565 °C & Cold 290 °C Two-Tank Store)
// =========================================================================
export function buildThermalStorage(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.6, 5.2);

  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 0.18, 4.0),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  slab.position.y = 0.09;
  slab.userData.noHighlight = true;
  group.add(slab);

  const shellMat = new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.55, transparent: true, opacity: 0.55, depthWrite: false });
  // Hot Tank
  const hotGroup = new THREE.Group();
  const hotShell = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 2.35, 28), shellMat);
  hotShell.position.set(-2.05, 1.35, 0);
  hotGroup.add(hotShell);
  const hotSaltMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.8 });
  const hotSalt = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 2.0, 24), hotSaltMat);
  hotSalt.position.set(-2.05, 1.18, 0);
  hotSalt.userData.preserveEmissive = true;
  hotGroup.add(hotSalt);
  tagPart(hotGroup, 'ts-hot', pickables);
  group.add(hotGroup);

  // Cold Tank
  const coldGroup = new THREE.Group();
  const coldShell = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 2.35, 28), shellMat);
  coldShell.position.set(2.05, 1.35, 0);
  coldGroup.add(coldShell);
  const coldSalt = new THREE.Mesh(
    new THREE.CylinderGeometry(1.26, 1.26, 2.0, 24),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35 }),
  );
  coldSalt.position.set(2.05, 1.18, 0);
  coldGroup.add(coldSalt);
  tagPart(coldGroup, 'ts-cold', pickables);
  group.add(coldGroup);

  const hxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.05, 2.55, 0),
    new THREE.Vector3(0, 2.55, 0),
    new THREE.Vector3(2.05, 2.55, 0),
  ]);
  const hxPipe = new THREE.Mesh(
    new THREE.TubeGeometry(hxCurve, 16, 0.12, 12, false),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.82, roughness: 0.25 }),
  );
  hxPipe.userData.noHighlight = true;
  group.add(hxPipe);
  const saltDots = createCurveFlowDots(group, hxCurve, 6, '#fb923c', 0.13);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 4.8, 8.6],
    defaultTarget: [0, 1.35, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const soc = THREE.MathUtils.clamp(signals.soc ?? 0.65, 0.08, 0.95);
      hotSalt.scale.y = THREE.MathUtils.damp(hotSalt.scale.y, soc, 4, dt);
      hotSalt.position.y = 0.18 + (2.0 * hotSalt.scale.y) / 2;
      coldSalt.scale.y = THREE.MathUtils.damp(coldSalt.scale.y, 1.05 - soc, 4, dt);
      coldSalt.position.y = 0.18 + (2.0 * coldSalt.scale.y) / 2;
      hotSaltMat.emissiveIntensity = 0.4 + THREE.MathUtils.clamp(signals.tempNorm ?? 0.6, 0, 1) * 0.9;
      shellMat.opacity = THREE.MathUtils.damp(shellMat.opacity, cutaway ? 0.16 : 0.62, 6, dt);
      updateCurveFlowDots(saltDots, elapsedSec, 0.35, showFlows);
    },
  };
}

// =========================================================================
// 5. VANADIUM FLOW BATTERY (Dual Electrolyte Tanks + Proton Exchange Stack)
// =========================================================================
export function buildFlowBattery(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.6, 5.2);

  const skid = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 0.18, 3.8),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  skid.position.y = 0.09;
  skid.userData.noHighlight = true;
  group.add(skid);

  // Dual Translucent Electrolyte Tanks
  const tanksGroup = new THREE.Group();
  const tankShellMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', transparent: true, opacity: 0.34, depthWrite: false, roughness: 0.2 });
  const anolyte = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 24), new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.25 }));
  anolyte.position.set(-2.35, 1.15, -0.82);
  const catholyte = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 24), new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.25 }));
  catholyte.position.set(-2.35, 1.15, 0.82);
  tanksGroup.add(anolyte, catholyte);
  for (const z of [-0.82, 0.82]) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 2.05, 24), tankShellMat);
    sh.position.set(-2.35, 1.2, z);
    tanksGroup.add(sh);
  }
  tagPart(tanksGroup, 'fb-tanks', pickables);
  group.add(tanksGroup);

  // Proton Exchange Stack
  const stackGroup = new THREE.Group();
  const stackBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.55, 2.05),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.38, metalness: 0.45 }),
  );
  stackBody.position.set(1.65, 1.18, 0);
  stackGroup.add(stackBody);
  tagPart(stackGroup, 'fb-stack', pickables);
  group.add(stackGroup);

  const aCurve = new THREE.LineCurve3(new THREE.Vector3(-1.35, 1.1, -0.82), new THREE.Vector3(0.65, 1.1, -0.55));
  const cCurve = new THREE.LineCurve3(new THREE.Vector3(-1.35, 1.1, 0.82), new THREE.Vector3(0.65, 1.1, 0.55));
  const pMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.28 });
  [aCurve, cCurve].forEach((c) => {
    const p = new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.08, 10, false), pMat);
    p.userData.noHighlight = true;
    group.add(p);
  });
  const aDots = createCurveFlowDots(group, aCurve, 4, '#a855f7', 0.11);
  const cDots = createCurveFlowDots(group, cCurve, 4, '#38bdf8', 0.11);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 4.6, 8.6],
    defaultTarget: [-0.2, 1.25, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, _cutaway, showFlows) => {
      const soc = THREE.MathUtils.clamp(signals.soc ?? 0.6, 0.1, 1);
      const dir = (signals.dir ?? 1) >= 0 ? 1 : -1;
      const stall = (signals.stall ?? 0) > 0.5;
      anolyte.scale.y = THREE.MathUtils.damp(anolyte.scale.y, 0.3 + soc * 0.65, 4, dt);
      catholyte.scale.y = THREE.MathUtils.damp(catholyte.scale.y, 0.95 - soc * 0.45, 4, dt);
      updateCurveFlowDots(aDots, elapsedSec, stall ? 0 : 0.48, showFlows && !stall, dir);
      updateCurveFlowDots(cDots, elapsedSec, stall ? 0 : 0.48, showFlows && !stall, dir);
    },
  };
}

// =========================================================================
// 6. GREEN AMMONIA & SYNFUELS (Electrolyser/ASU + Haber-Bosch + NH3 Sphere)
// =========================================================================
export function buildSynfuels(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 10.6, 5.2);

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.18, 3.8),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  pad.position.y = 0.09;
  pad.userData.noHighlight = true;
  group.add(pad);

  const elGroup = new THREE.Group();
  const elBlock = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.55, 1.6),
    new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.4, metalness: 0.4 }),
  );
  elBlock.position.set(-2.9, 0.95, 0);
  elGroup.add(elBlock);
  const asuCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 2.75, 20),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 }),
  );
  asuCol.position.set(-1.35, 1.55, -0.55);
  elGroup.add(asuCol);
  tagPart(elGroup, 'sx-el', pickables);
  group.add(elGroup);

  const hbGroup = new THREE.Group();
  const reactor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 2.1, 22),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.72, roughness: 0.3 }),
  );
  reactor.position.set(0.65, 1.25, 0);
  hbGroup.add(reactor);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.12, 28, 24),
    new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.26, metalness: 0.35, clearcoat: 0.6 }),
  );
  sphere.position.set(3.0, 1.48, 0);
  hbGroup.add(sphere);
  tagPart(hbGroup, 'sx-hb', pickables);
  group.add(hbGroup);

  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.85, 1.4, 0),
    new THREE.Vector3(0.65, 1.8, 0),
    new THREE.Vector3(2.8, 1.48, 0),
  ]);
  const pipe = new THREE.Mesh(
    new THREE.TubeGeometry(pipeCurve, 20, 0.08, 10, false),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8, roughness: 0.28 }),
  );
  pipe.userData.noHighlight = true;
  group.add(pipe);
  const dots = createCurveFlowDots(group, pipeCurve, 7, '#14b8a6', 0.11);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [7.6, 4.8, 9.2],
    defaultTarget: [0.2, 1.35, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, _dt, _cutaway, showFlows) => {
      const trip = (signals.trip ?? 0) > 0.5;
      updateCurveFlowDots(dots, elapsedSec, trip ? 0 : 0.25 + (signals.flowNorm ?? 0.6) * 0.55, showFlows && !trip);
    },
  };
}

// =========================================================================
// 7. TRANSMISSION GRID & SWING (Sync Plant + Twin 230 kV Towers + Load)
// =========================================================================
export function buildTransmissionGrid(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 12.6, 5.2);

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.14, 4.0),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.94 }),
  );
  pad.position.y = 0.07;
  pad.userData.noHighlight = true;
  group.add(pad);

  // Bus 1 Synchronous Plant
  const b1Group = new THREE.Group();
  const gen = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.65, 1.8),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4, metalness: 0.35 }),
  );
  gen.position.set(-4.1, 0.96, 0);
  b1Group.add(gen);
  const freqMat = new THREE.MeshStandardMaterial({ color: '#0d9488', emissive: '#0d9488', emissiveIntensity: 0.5 });
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 0.25), freqMat);
  beacon.position.set(-4.1, 2.02, 0);
  beacon.userData.preserveEmissive = true;
  b1Group.add(beacon);
  tagPart(b1Group, 'tg-b1', pickables);
  group.add(b1Group);

  // Twin 230 kV Lattice Towers & Catenary Line
  const lineGroup = new THREE.Group();
  const towerMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8, roughness: 0.3 });
  for (const tx of [-1.45, 1.45]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.38, 3.3, 4), towerMat);
    leg.position.set(tx, 1.8, 0);
    lineGroup.add(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.9), towerMat);
    arm.position.set(tx, 3.1, 0);
    lineGroup.add(arm);
  }
  const catCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.8, 1.85, 0),
    new THREE.Vector3(-1.45, 3.1, 0),
    new THREE.Vector3(0, 2.55, 0),
    new THREE.Vector3(1.45, 3.1, 0),
    new THREE.Vector3(3.8, 1.85, 0),
  ]);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(catCurve, 32, 0.045, 8, false),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }),
  );
  lineGroup.add(wire);
  const city = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.1, 1.8),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 }),
  );
  city.position.set(4.1, 1.2, 0);
  lineGroup.add(city);
  tagPart(lineGroup, 'tg-line', pickables);
  group.add(lineGroup);

  const dots = createCurveFlowDots(group, catCurve, 9, '#f59e0b', 0.12);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [7.6, 5.4, 10.6],
    defaultTarget: [0, 1.5, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, _dt, _cutaway, showFlows) => {
      const trip = (signals.trip ?? 0) > 0.5;
      const f = signals.freqHz ?? 50;
      freqMat.color.set(trip || f < 49.6 ? '#dc2626' : '#0d9488');
      freqMat.emissive.copy(freqMat.color);
      updateCurveFlowDots(dots, elapsedSec, trip ? 0.18 : 0.35 + (signals.loadNorm ?? 0.6) * 0.55, showFlows);
    },
  };
}

// =========================================================================
// 8. BUILDING & EV LOADS (Cutaway Insulated House + Carport + EV Charger)
// =========================================================================
export function buildBuildingEv(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.2, 5.6);

  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.14, 4.4),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92 }),
  );
  ground.position.y = 0.07;
  ground.userData.noHighlight = true;
  group.add(ground);

  // Insulated 2-Zone Cutaway House
  const houseGroup = new THREE.Group();
  const wallMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.65, transparent: true, opacity: 1 });
  const house = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 2.6), wallMat);
  house.position.set(-1.35, 1.14, 0);
  houseGroup.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.1, 4), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 }));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(-1.35, 2.68, 0);
  houseGroup.add(roof);
  const coreHeatMat = new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f97316', emissiveIntensity: 0.45 });
  const hvacCore = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 1.6), coreHeatMat);
  hvacCore.position.set(-1.35, 0.88, 0);
  hvacCore.userData.preserveEmissive = true;
  houseGroup.add(hvacCore);
  tagPart(houseGroup, 'be-house', pickables);
  group.add(houseGroup);

  // EV Carport + Vehicle + Wallbox Charger
  const evGroup = new THREE.Group();
  const car = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.68, 2.4),
    new THREE.MeshPhysicalMaterial({ color: '#1d4ed8', roughness: 0.28, metalness: 0.45, clearcoat: 0.7 }),
  );
  car.position.set(2.35, 0.56, 0);
  evGroup.add(car);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.48, 1.25),
    new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.2, clearcoat: 0.9 }),
  );
  cabin.position.set(2.35, 1.1, -0.15);
  evGroup.add(cabin);
  const charger = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.72, 0.28),
    new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.35 }),
  );
  charger.position.set(0.85, 0.65, 0.9);
  evGroup.add(charger);
  tagPart(evGroup, 'be-ev', pickables);
  group.add(evGroup);

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.85, 0.72, 0.9),
    new THREE.Vector3(1.55, 0.65, 0.75),
    new THREE.Vector3(2.05, 0.68, 0.45),
  ]);
  const evDots = createCurveFlowDots(group, cableCurve, 4, '#2dd4bf', 0.09);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 4.6, 8.2],
    defaultTarget: [0.3, 1.25, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      wallMat.opacity = THREE.MathUtils.damp(wallMat.opacity, cutaway ? 0.24 : 1.0, 6, dt);
      wallMat.depthWrite = !cutaway;
      coreHeatMat.emissiveIntensity = 0.15 + THREE.MathUtils.clamp(signals.heatNorm ?? 0.5, 0, 1) * 0.8;
      updateCurveFlowDots(evDots, elapsedSec, 0.65, showFlows && (signals.evOn ?? 0) > 0.5);
    },
  };
}

// =========================================================================
// 9. DISTRICT HEATING NETWORK (Heat Station + Underground Trench Twin Pipes)
// =========================================================================
export function buildDistrictHeating(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 11.4, 5.0);

  const plantGroup = new THREE.Group();
  const station = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.9, 2.2),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.4 }),
  );
  station.position.set(-3.4, 1.15, 0);
  plantGroup.add(station);
  const stack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.3, 2.4, 16),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.32 }),
  );
  stack.position.set(-3.4, 2.9, -0.5);
  plantGroup.add(stack);
  tagPart(plantGroup, 'dh-plant', pickables);
  group.add(plantGroup);

  // Underground cutaway trench revealing red supply & blue return pipes
  const pipeGroup = new THREE.Group();
  const trenchMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.38, roughness: 0.9, depthWrite: false });
  const trench = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 2.4), trenchMat);
  trench.position.set(0.6, 0.35, 0);
  pipeGroup.add(trench);

  const supCurve = new THREE.LineCurve3(new THREE.Vector3(-2.1, 0.42, 0.42), new THREE.Vector3(3.6, 0.42, 0.42));
  const retCurve = new THREE.LineCurve3(new THREE.Vector3(3.6, 0.42, -0.42), new THREE.Vector3(-2.1, 0.42, -0.42));
  const supPipe = new THREE.Mesh(
    new THREE.TubeGeometry(supCurve, 12, 0.16, 14, false),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
  );
  const retPipe = new THREE.Mesh(
    new THREE.TubeGeometry(retCurve, 12, 0.16, 14, false),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35 }),
  );
  pipeGroup.add(supPipe, retPipe);

  for (const bx of [1.8, 3.6]) {
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, bx > 2.5 ? 2.15 : 1.55, 1.85),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.6 }),
    );
    bldg.position.set(bx, bx > 2.5 ? 1.55 : 1.25, 0);
    pipeGroup.add(bldg);
  }
  tagPart(pipeGroup, 'dh-pipes', pickables);
  group.add(pipeGroup);

  const hotDots = createCurveFlowDots(group, supCurve, 7, '#f97316', 0.11);
  const coldDots = createCurveFlowDots(group, retCurve, 7, '#38bdf8', 0.11);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [7.2, 4.8, 9.2],
    defaultTarget: [0.1, 1.15, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const leak = (signals.leak ?? 0) > 0.5;
      trenchMat.opacity = THREE.MathUtils.damp(trenchMat.opacity, cutaway ? 0.12 : 0.42, 6, dt);
      trenchMat.color.set(leak ? '#f59e0b' : '#cbd5e1');
      const spd = 0.25 + (signals.flowNorm ?? 0.6) * 0.45;
      updateCurveFlowDots(hotDots, elapsedSec, spd, showFlows);
      updateCurveFlowDots(coldDots, elapsedSec, spd, showFlows);
    },
  };
}

// =========================================================================
// 10. NATIONAL ENERGY PLANNING (Live 3D Merit-Order Dispatch Bar Diorama)
// =========================================================================
export function buildEnergyPlanning(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.6, 5.4);

  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 0.22, 4.0),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  slab.position.y = 0.11;
  slab.userData.noHighlight = true;
  group.add(slab);

  const vreGroup = new THREE.Group();
  const vreBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 3.0, 1.45),
    new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.35 }),
  );
  vreBar.position.set(-2.35, 1.72, 0);
  const nucBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 3.0, 1.45),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35 }),
  );
  nucBar.position.set(-0.4, 1.72, 0);
  vreGroup.add(vreBar, nucBar);
  tagPart(vreGroup, 'ep-vre', pickables);
  group.add(vreGroup);

  const gasGroup = new THREE.Group();
  const gasBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 3.0, 1.45),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.38 }),
  );
  gasBar.position.set(1.55, 1.72, 0);
  gasGroup.add(gasBar);
  tagPart(gasGroup, 'ep-gas', pickables);
  group.add(gasGroup);

  const demandBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 3.2, 2.2),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 }),
  );
  demandBar.position.set(3.25, 1.82, 0);
  demandBar.userData.noHighlight = true;
  group.add(demandBar);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [5.8, 5.2, 8.8],
    defaultTarget: [0.1, 1.5, 0],
    pickables,
    setHighlight,
    update: (signals, _elapsedSec, dt) => {
      const vn = THREE.MathUtils.clamp(signals.vreNorm ?? 0.5, 0.04, 1.2);
      const nn = THREE.MathUtils.clamp(signals.nucNorm ?? 0.25, 0.04, 1.2);
      const gn = THREE.MathUtils.clamp(signals.gasNorm ?? 0.25, 0.04, 1.2);
      vreBar.scale.y = THREE.MathUtils.damp(vreBar.scale.y, vn, 5, dt);
      vreBar.position.y = 0.22 + (3.0 * vreBar.scale.y) / 2;
      nucBar.scale.y = THREE.MathUtils.damp(nucBar.scale.y, nn, 5, dt);
      nucBar.position.y = 0.22 + (3.0 * nucBar.scale.y) / 2;
      gasBar.scale.y = THREE.MathUtils.damp(gasBar.scale.y, gn, 5, dt);
      gasBar.position.y = 0.22 + (3.0 * gasBar.scale.y) / 2;
    },
  };
}
