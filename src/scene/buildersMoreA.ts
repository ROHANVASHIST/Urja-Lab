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
// 1. WIND FARM WAKES (2x3 Turbines + Dynamic Jensen Wake Cones)
// =========================================================================
export function buildWindFarm(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 15, 9.5);

  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.14, 7.6),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.94, color: '#cbd5e1' }),
  );
  ground.position.y = 0.07;
  ground.userData.noHighlight = true;
  group.add(ground);

  const rowIds = ['wf-row1', 'wf-row2', 'wf-row3'];
  const rowXs = [-4.2, 0.0, 4.2];
  const rotors: THREE.Group[] = [];
  const wakeCones: THREE.Mesh[] = [];
  const towerMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.18 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });
  const hubMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.32 });

  for (let r = 0; r < 3; r++) {
    const rowGroup = new THREE.Group();
    for (const tz of [-1.75, 1.75]) {
      const x = rowXs[r];
      const tGroup = new THREE.Group();
      tGroup.position.set(x, 0.14, tz);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 3.2, 16), towerMat.clone());
      tower.position.y = 1.6;
      tGroup.add(tower);

      const nac = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.38), towerMat.clone());
      nac.position.set(-0.08, 3.26, 0);
      tGroup.add(nac);

      const rotor = new THREE.Group();
      rotor.position.set(-0.46, 3.26, 0);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), hubMat.clone());
      rotor.add(hub);
      for (let b = 0; b < 3; b++) {
        const sp = new THREE.Group();
        sp.rotation.x = (b * Math.PI * 2) / 3;
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.38, 0.12), bladeMat.clone());
        bl.position.y = 0.72;
        sp.add(bl);
        rotor.add(sp);
      }
      tGroup.add(rotor);
      rotors.push(rotor);
      rowGroup.add(tGroup);

      // Jensen Wake Cone extending downstream (+X) behind rows 1 and 2
      if (r < 2) {
        const coneMat = new THREE.MeshBasicMaterial({
          color: r === 0 ? '#0ea5e9' : '#14b8a6',
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.55, 3.9, 20, 1, true), coneMat);
        cone.rotation.z = Math.PI / 2;
        cone.position.set(x + 2.05, 3.4, tz);
        cone.userData.noHighlight = true;
        group.add(cone);
        wakeCones.push(cone);
      }
    }
    tagPart(rowGroup, rowIds[r], pickables);
    group.add(rowGroup);
  }

  // Incoming wind streamlines from -X
  const streamCount = 24;
  const streams = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.95, 0.045, 0.045),
    new THREE.MeshBasicMaterial({ color: '#0d9488', transparent: true, opacity: 0.42 }),
    streamCount,
  );
  streams.userData.noHighlight = true;
  streams.frustumCulled = false;
  group.add(streams);
  const dummy = new THREE.Object3D();
  const setHighlight = makeHighlightHelper(group);
  let wfAngles = [0, 0, 0];
  let wfLastElapsed = 0;
  let wfLastSig = [-1, -1, -1];

  return {
    group,
    defaultCameraPos: [1.5, 7.6, 12.2],
    defaultTarget: [0, 2.0, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, _cutaway, showFlows) => {
      const simDt = Math.max(0, elapsedSec - wfLastElapsed);
      wfLastElapsed = elapsedSec;
      const sigs = [
        signals.ang1 ?? elapsedSec * 2,
        signals.ang2 ?? elapsedSec * 1.5,
        signals.ang3 ?? elapsedSec * 1.2,
      ];
      const v1 = Math.max(0.2, signals.v1 ?? 10);
      if (simDt > 0) {
        wfAngles[0] = (wfAngles[0] + v1 * 0.22 * simDt) % (Math.PI * 2);
        wfAngles[1] = (wfAngles[1] + v1 * 0.17 * simDt) % (Math.PI * 2);
        wfAngles[2] = (wfAngles[2] + v1 * 0.14 * simDt) % (Math.PI * 2);
      } else {
        for (let r = 0; r < 3; r++) {
          if (Math.abs(sigs[r] - wfLastSig[r]) > 1e-4) {
            wfAngles[r] = sigs[r];
          }
        }
      }
      wfLastSig = sigs;

      rotors[0].rotation.x = wfAngles[0];
      rotors[1].rotation.x = wfAngles[0] + 0.5;
      rotors[2].rotation.x = wfAngles[1];
      rotors[3].rotation.x = wfAngles[1] + 0.8;
      rotors[4].rotation.x = wfAngles[2];
      rotors[5].rotation.x = wfAngles[2] + 0.3;

      const ww = THREE.MathUtils.clamp(signals.wakeWidth ?? 1, 0.7, 1.5);
      const veer = (signals.veer ?? 0) > 0.5;
      wakeCones.forEach((c, idx) => {
        c.visible = showFlows;
        c.scale.set(ww, 1, ww);
        c.position.z = THREE.MathUtils.damp(c.position.z, (idx % 2 === 0 ? -1.75 : 1.75) + (veer ? 0.55 : 0), 4, dt);
        (c.material as THREE.MeshBasicMaterial).color.set(veer ? '#f59e0b' : idx < 2 ? '#0ea5e9' : '#14b8a6');
      });

      streams.visible = showFlows;
      if (showFlows) {
        const spd = Math.max(1.2, (signals.v1 ?? 10) * 0.35);
        for (let i = 0; i < streamCount; i++) {
          const x = -6.8 + ((elapsedSec * spd + i * 1.37) % 13.6);
          const y = 1.6 + ((i * 53) % 100) / 100 * 3.1;
          const z = -2.8 + ((i * 37) % 100) / 100 * 5.6;
          dummy.position.set(x, y, z);
          dummy.updateMatrix();
          streams.setMatrixAt(i, dummy.matrix);
        }
        streams.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// =========================================================================
// 2. SOLAR THERMAL & CSP (Heliostat Field + Molten-Salt Tower + Power Block)
// =========================================================================
export function buildCSP(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 12, 11);

  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.8, 0.14, 36),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92, color: '#e5e7eb' }),
  );
  ground.position.y = 0.07;
  ground.userData.noHighlight = true;
  group.add(ground);

  // Radial Heliostat Mirrors aimed toward receiver top (0, 5.1, 0)
  const mirrorsGroup = new THREE.Group();
  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    metalness: 0.85,
    roughness: 0.12,
    clearcoat: 0.9,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.35 });
  const rayTargets: THREE.Vector3[] = [];
  const rayMeshes: THREE.Mesh[] = [];
  const targetPt = new THREE.Vector3(0, 5.0, 0);

  for (const ringR of [2.5, 4.1]) {
    const count = ringR < 3 ? 10 : 14;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (ringR > 3 ? 0.15 : 0);
      const mx = Math.cos(ang) * ringR;
      const mz = Math.sin(ang) * ringR;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.72, 8), postMat);
      post.position.set(mx, 0.45, mz);
      mirrorsGroup.add(post);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.06), mirrorMat);
      panel.position.set(mx, 0.85, mz);
      panel.lookAt(targetPt);
      mirrorsGroup.add(panel);

      // Reflected sun beam ray to tower receiver
      if (i % 2 === 0) {
        const origin = new THREE.Vector3(mx, 0.85, mz);
        const dir = new THREE.Vector3().subVectors(targetPt, origin);
        const len = dir.length();
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.035, len, 6),
          new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.32, depthWrite: false }),
        );
        beam.position.copy(origin).add(dir.multiplyScalar(0.5));
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        beam.userData.noHighlight = true;
        group.add(beam);
        rayMeshes.push(beam);
        rayTargets.push(origin);
      }
    }
  }
  tagPart(mirrorsGroup, 'csp-mirrors', pickables);
  group.add(mirrorsGroup);

  // Central Solar Receiver Tower
  const towerGroup = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.72, 4.4, 24),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 }),
  );
  shaft.position.y = 2.34;
  towerGroup.add(shaft);
  const receiverMat = new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#f97316',
    emissiveIntensity: 1.0,
    roughness: 0.35,
  });
  const receiver = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.05, 24), receiverMat);
  receiver.position.y = 5.0;
  receiver.userData.preserveEmissive = true;
  towerGroup.add(receiver);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.16, 24),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 }),
  );
  crown.position.y = 5.6;
  towerGroup.add(crown);
  tagPart(towerGroup, 'csp-tower', pickables);
  group.add(towerGroup);

  // Steam Power Block + Hot/Cold Salt Tanks at base edge
  const blockGroup = new THREE.Group();
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.95, 1.1),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.55, roughness: 0.4 }),
  );
  block.position.set(1.55, 0.62, 0);
  blockGroup.add(block);
  const hotTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.0, 20),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4, metalness: 0.4 }),
  );
  hotTank.position.set(0.95, 0.64, -1.15);
  blockGroup.add(hotTank);
  const coldTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.0, 20),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4, metalness: 0.4 }),
  );
  coldTank.position.set(1.9, 0.64, -1.15);
  blockGroup.add(coldTank);
  tagPart(blockGroup, 'csp-block', pickables);
  group.add(blockGroup);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [8.8, 6.2, 9.6],
    defaultTarget: [0, 2.2, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, _dt, cutaway, showFlows) => {
      const dniNorm = THREE.MathUtils.clamp(signals.dniNorm ?? 0.85, 0, 1);
      const tempNorm = THREE.MathUtils.clamp(signals.tempNorm ?? 0.7, 0, 1);
      const dusty = (signals.dusty ?? 0) > 0.5;
      mirrorMat.color.set(dusty ? '#d6d3d1' : '#bae6fd');
      receiverMat.emissiveIntensity = (0.35 + dniNorm * 1.1 + tempNorm * 0.5) * (0.94 + 0.06 * Math.sin(elapsedSec * 4));
      receiverMat.color.set(dniNorm < 0.2 ? '#475569' : '#fb923c');
      rayMeshes.forEach((b) => {
        b.visible = showFlows && dniNorm > 0.1;
        (b.material as THREE.MeshBasicMaterial).opacity = dniNorm * (dusty ? 0.14 : 0.34);
      });
      shaft.material = shaft.material as THREE.MeshStandardMaterial;
      (shaft.material as THREE.MeshStandardMaterial).transparent = cutaway;
      (shaft.material as THREE.MeshStandardMaterial).opacity = cutaway ? 0.3 : 1.0;
    },
  };
}

// =========================================================================
// 3. GEOTHERMAL PLANT (Subsurface Cutaway Rock + Dual Wells + Surface ORC)
// =========================================================================
export function buildGeothermal(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 10, 6.2);

  // Subsurface geological cross-section cutaway
  const resGroup = new THREE.Group();
  const rockTopMat = new THREE.MeshPhysicalMaterial({
    color: '#94a3b8',
    roughness: 0.9,
    transparent: true,
    opacity: 0.92,
  });
  const crust = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.45, 3.6), rockTopMat);
  crust.position.y = 2.0;
  resGroup.add(crust);

  const deepMat = new THREE.MeshStandardMaterial({
    color: '#7c2d12',
    emissive: '#c2410c',
    emissiveIntensity: 0.55,
    roughness: 0.85,
  });
  const reservoir = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.15, 3.55), deepMat);
  reservoir.position.y = 0.65;
  reservoir.userData.preserveEmissive = true;
  resGroup.add(reservoir);

  const prodCurve = new THREE.LineCurve3(new THREE.Vector3(-2.1, 0.7, 0), new THREE.Vector3(-2.1, 3.25, 0));
  const injCurve = new THREE.LineCurve3(new THREE.Vector3(2.1, 3.25, 0), new THREE.Vector3(2.1, 0.7, 0));
  const prodWell = new THREE.Mesh(
    new THREE.TubeGeometry(prodCurve, 8, 0.14, 14, false),
    new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.55, roughness: 0.35 }),
  );
  resGroup.add(prodWell);
  const injWell = new THREE.Mesh(
    new THREE.TubeGeometry(injCurve, 8, 0.14, 14, false),
    new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.55, roughness: 0.35 }),
  );
  resGroup.add(injWell);
  tagPart(resGroup, 'geo-res', pickables);
  group.add(resGroup);

  // Surface Binary/Flash Power Plant
  const plantGroup = new THREE.Group();
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.2, 4.0),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  slab.position.y = 2.8;
  plantGroup.add(slab);

  const turbHall = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.45, 2.0),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.2 }),
  );
  turbHall.position.set(-0.3, 3.62, 0);
  plantGroup.add(turbHall);

  const cooler = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.95, 1.8),
    new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.45, metalness: 0.4 }),
  );
  cooler.position.set(2.4, 3.38, 0);
  plantGroup.add(cooler);

  const topPipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.1, 3.25, 0),
    new THREE.Vector3(-1.4, 3.85, 0),
    new THREE.Vector3(0.9, 3.85, 0),
    new THREE.Vector3(2.1, 3.25, 0),
  ]);
  const topPipe = new THREE.Mesh(
    new THREE.TubeGeometry(topPipeCurve, 24, 0.09, 12, false),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.78, roughness: 0.3 }),
  );
  plantGroup.add(topPipe);
  tagPart(plantGroup, 'geo-plant', pickables);
  group.add(plantGroup);

  const hotDots = createCurveFlowDots(group, prodCurve, 6, '#fb923c', 0.14);
  const coldDots = createCurveFlowDots(group, injCurve, 6, '#38bdf8', 0.14);
  const topDots = createCurveFlowDots(group, topPipeCurve, 6, '#f97316', 0.12);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [7.6, 5.2, 9.6],
    defaultTarget: [0, 2.2, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const tempNorm = THREE.MathUtils.clamp(signals.tempNorm ?? 0.6, 0, 1);
      const draw = (signals.draw ?? 0) > 0.5;
      deepMat.emissiveIntensity = draw ? 0.22 : 0.3 + tempNorm * 0.8;
      rockTopMat.opacity = THREE.MathUtils.damp(rockTopMat.opacity, cutaway ? 0.28 : 0.92, 6, dt);
      const spd = 0.28 + (signals.flowNorm ?? 0.6) * 0.55;
      updateCurveFlowDots(hotDots, elapsedSec, spd, showFlows);
      updateCurveFlowDots(coldDots, elapsedSec, spd, showFlows);
      updateCurveFlowDots(topDots, elapsedSec, spd, showFlows);
    },
  };
}

// =========================================================================
// 4. TIDAL STREAM TURBINE (Seabed Monopile + Submerged Rotor + Currents)
// =========================================================================
export function buildTidal(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 8.2, 6.0);

  // Seabed slab
  const seabed = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 0.4, 5.6),
    new THREE.MeshStandardMaterial({ map: tex.concrete, color: '#94a3b8', roughness: 0.95 }),
  );
  seabed.position.y = 0.2;
  seabed.userData.noHighlight = true;
  group.add(seabed);

  // Translucent Seawater Volume
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#0284c7',
    transparent: true,
    opacity: 0.16,
    roughness: 0.15,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const waterVol = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.6, 5.5), waterMat);
  waterVol.position.y = 2.7;
  waterVol.userData.noHighlight = true;
  group.add(waterVol);

  // Monopile & Nacelle
  const pileGroup = new THREE.Group();
  const pile = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.46, 3.0, 24),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42, metalness: 0.35 }),
  );
  pile.position.y = 1.9;
  pileGroup.add(pile);
  const nacelle = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 1.55, 8, 18),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32, metalness: 0.25 }),
  );
  nacelle.rotation.x = Math.PI / 2;
  nacelle.position.set(0, 3.25, -0.1);
  pileGroup.add(nacelle);
  tagPart(pileGroup, 'tid-monopile', pickables);
  group.add(pileGroup);

  // Submerged Rotor
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 3.25, 1.15);
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 18, 18),
    new THREE.MeshStandardMaterial({ color: '#0d9488', metalness: 0.4, roughness: 0.3 }),
  );
  rotorPivot.add(hub);
  for (let b = 0; b < 3; b++) {
    const sp = new THREE.Group();
    sp.rotation.z = (b * Math.PI * 2) / 3;
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.95, 0.08),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.45 }),
    );
    bl.position.y = 1.1;
    sp.add(bl);
    rotorPivot.add(sp);
  }
  tagPart(rotorPivot, 'tid-rotor', pickables);
  group.add(rotorPivot);

  // Seawater flow streaks
  const sCount = 24;
  const streaks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.05, 0.05, 1.15),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55 }),
    sCount,
  );
  streaks.userData.noHighlight = true;
  group.add(streaks);
  const dummy = new THREE.Object3D();
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 4.6, 8.6],
    defaultTarget: [0, 2.4, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, _dt, cutaway, showFlows) => {
      rotorPivot.rotation.z = -(signals.ang ?? elapsedSec * 1.4);
      waterVol.visible = !cutaway;
      streaks.visible = showFlows;
      if (showFlows) {
        const spd = 1.0 + (signals.flowNorm ?? 0.6) * 3.0;
        for (let i = 0; i < sCount; i++) {
          const z = 3.6 - ((elapsedSec * spd + i * 0.91) % 7.2);
          dummy.position.set(-2.9 + ((i * 41) % 100) / 100 * 5.8, 1.0 + ((i * 29) % 100) / 100 * 3.5, z);
          dummy.updateMatrix();
          streaks.setMatrixAt(i, dummy.matrix);
        }
        streaks.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// =========================================================================
// 5. WAVE ENERGY CONVERTER (Undulating Surface + Bobbing Point Absorber)
// =========================================================================
export function buildWave(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.2, 6.8);

  // Undulating water plane
  const waveGeo = new THREE.PlaneGeometry(8.8, 6.2, 28, 18);
  waveGeo.rotateX(-Math.PI / 2);
  const baseY = waveGeo.attributes.position.array.slice();
  const waveMesh = new THREE.Mesh(
    waveGeo,
    new THREE.MeshPhysicalMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.58,
      roughness: 0.14,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  waveMesh.position.y = 2.0;
  waveMesh.userData.noHighlight = true;
  group.add(waveMesh);

  // Spar / Linear PTO Mooring Column
  const ptoGroup = new THREE.Group();
  const anchor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.3, 0.36, 20),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  anchor.position.y = 0.18;
  ptoGroup.add(anchor);
  const sparMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.78, roughness: 0.3 });
  const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.1, 20), sparMat);
  spar.position.y = 2.2;
  ptoGroup.add(spar);
  tagPart(ptoGroup, 'wec-pto', pickables);
  group.add(ptoGroup);

  // Bobbing Point-Absorber Buoy
  const buoyGroup = new THREE.Group();
  buoyGroup.position.y = 2.2;
  const buoyMat = new THREE.MeshPhysicalMaterial({
    color: '#eab308',
    roughness: 0.3,
    metalness: 0.15,
    clearcoat: 0.5,
    transparent: true,
    opacity: 1,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.42, 18, 32), buoyMat);
  torus.rotation.x = Math.PI / 2;
  buoyGroup.add(torus);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.7, 14),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
  );
  beacon.position.y = 0.65;
  buoyGroup.add(beacon);
  tagPart(buoyGroup, 'wec-buoy', pickables);
  group.add(buoyGroup);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 5.2, 8.2],
    defaultTarget: [0, 1.8, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const hAmp = THREE.MathUtils.clamp((signals.waveHeightM ?? 2) * 0.22, 0.1, 0.75);
      const t = signals.t ?? elapsedSec;
      const locked = (signals.locked ?? 0) > 0.5;
      buoyGroup.position.y = THREE.MathUtils.damp(buoyGroup.position.y, 2.0 + (signals.z ?? Math.sin(t * 1.3) * hAmp) * 0.48, 8, dt);
      buoyMat.opacity = cutaway ? 0.4 : 1.0;
      sparMat.color.set(locked ? '#dc2626' : '#475569');

      waveMesh.visible = showFlows;
      if (showFlows) {
        const pos = waveGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = baseY[i * 3];
          const z = baseY[i * 3 + 2];
          pos.setY(i, Math.sin(x * 0.85 - t * 2.1 + z * 0.2) * hAmp);
        }
        pos.needsUpdate = true;
        waveGeo.computeVertexNormals();
      }
    },
  };
}

// =========================================================================
// 6. BIOMASS & ANAEROBIC BIOGAS (Dome Digester + CHP Unit + Gas Flow)
// =========================================================================
export function buildBiomass(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.6, 5.4);

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 0.16, 4.2),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92 }),
  );
  pad.position.y = 0.08;
  pad.userData.noHighlight = true;
  group.add(pad);

  // Anaerobic Digester Tank + Flexible Gas Membrane Dome
  const tankGroup = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.65, metalness: 0.35, transparent: true, opacity: 1 });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 1.65, 28), wallMat);
  cyl.position.set(-1.95, 0.98, 0);
  tankGroup.add(cyl);
  const slurry = new THREE.Mesh(
    new THREE.CylinderGeometry(1.62, 1.62, 1.25, 24),
    new THREE.MeshStandardMaterial({ color: '#713f12', roughness: 0.85 }),
  );
  slurry.position.set(-1.95, 0.78, 0);
  tankGroup.add(slurry);
  const domeMat = new THREE.MeshPhysicalMaterial({ color: '#0f766e', roughness: 0.45, clearcoat: 0.25, transparent: true, opacity: 0.92 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.74, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.set(-1.95, 1.8, 0);
  dome.scale.y = 0.68;
  tankGroup.add(dome);
  tagPart(tankGroup, 'bio-tank', pickables);
  group.add(tankGroup);

  // CHP Biogas Engine + Heat Exchanger
  const chpGroup = new THREE.Group();
  const container = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.45, 1.6),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.38, metalness: 0.35 }),
  );
  container.position.set(2.25, 0.88, 0);
  chpGroup.add(container);
  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 1.8, 14),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 }),
  );
  exhaust.position.set(3.05, 2.15, -0.45);
  chpGroup.add(exhaust);
  tagPart(chpGroup, 'bio-chp', pickables);
  group.add(chpGroup);

  const gasCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.95, 2.95, 0),
    new THREE.Vector3(-0.35, 3.05, 0),
    new THREE.Vector3(0.95, 1.45, 0),
  ]);
  const gasPipe = new THREE.Mesh(
    new THREE.TubeGeometry(gasCurve, 24, 0.08, 10, false),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 }),
  );
  gasPipe.userData.noHighlight = true;
  group.add(gasPipe);

  const gasDots = createCurveFlowDots(group, gasCurve, 6, '#facc15', 0.11);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.4, 4.8, 8.6],
    defaultTarget: [0, 1.35, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const acid = (signals.acid ?? 0) > 0.5;
      wallMat.opacity = THREE.MathUtils.damp(wallMat.opacity, cutaway ? 0.25 : 1.0, 6, dt);
      domeMat.opacity = THREE.MathUtils.damp(domeMat.opacity, cutaway ? 0.35 : 0.92, 6, dt);
      domeMat.color.set(acid ? '#b45309' : '#0f766e');
      updateCurveFlowDots(gasDots, elapsedSec, 0.25 + (signals.flowNorm ?? 0.5) * 0.55, showFlows);
    },
  };
}

// =========================================================================
// 7. GAS TURBINE & COMBINED CYCLE (Compressor + Combustor + Turbine + HRSG)
// =========================================================================
export function buildGasTurbine(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 12.2, 5.2);

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(10.8, 0.24, 3.6),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  base.position.y = 0.12;
  base.userData.noHighlight = true;
  group.add(base);

  // Axial Compressor & Rotor Shaft
  const compGroup = new THREE.Group();
  const compShellMat = new THREE.MeshPhysicalMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.28, transparent: true, opacity: 1 });
  const compShell = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 2.0, 24), compShellMat);
  compShell.rotation.z = Math.PI / 2;
  compShell.position.set(-2.6, 1.38, 0);
  compGroup.add(compShell);
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(-1.3, 1.38, 0);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 4.9, 16),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.92, roughness: 0.2 }),
  );
  shaft.rotation.z = Math.PI / 2;
  rotorPivot.add(shaft);
  for (let i = 0; i < 6; i++) {
    const r = 0.78 - i * 0.06;
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.22 }),
    );
    disc.rotation.z = Math.PI / 2;
    disc.position.x = -2.0 + i * 0.26;
    rotorPivot.add(disc);
  }
  compGroup.add(rotorPivot);
  tagPart(compGroup, 'gt-comp', pickables);
  group.add(compGroup);

  // Annular Combustor + Expansion Turbine
  const combGroup = new THREE.Group();
  const flameMat = new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#f97316',
    emissiveIntensity: 1.1,
  });
  const combustor = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1.25, 24), flameMat);
  combustor.rotation.z = Math.PI / 2;
  combustor.position.set(-0.95, 1.38, 0);
  combustor.userData.preserveEmissive = true;
  combGroup.add(combustor);
  const turbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.65, 1.5, 24), compShellMat);
  turbShell.rotation.z = Math.PI / 2;
  turbShell.position.set(0.42, 1.38, 0);
  combGroup.add(turbShell);
  tagPart(combGroup, 'gt-comb', pickables);
  group.add(combGroup);

  // HRSG Bottoming Steam Generator Stack
  const hrsgGroup = new THREE.Group();
  const hrsgBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 2.55, 2.2),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.42, metalness: 0.45 }),
  );
  hrsgBox.position.set(3.25, 1.52, 0);
  hrsgGroup.add(hrsgBox);
  const stack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.44, 2.2, 20),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.32 }),
  );
  stack.position.set(3.25, 3.8, 0);
  hrsgGroup.add(stack);
  tagPart(hrsgGroup, 'gt-hrsg', pickables);
  group.add(hrsgGroup);

  const flowCurve = new THREE.LineCurve3(new THREE.Vector3(-3.8, 1.38, 0), new THREE.Vector3(2.2, 1.38, 0));
  const hotDots = createCurveFlowDots(group, flowCurve, 8, '#fb923c', 0.13);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 5.2, 10.6],
    defaultTarget: [0.3, 1.55, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      rotorPivot.rotation.x = signals.ang ?? elapsedSec * 6;
      const hrsgOn = (signals.hrsgOn ?? 1) > 0.5;
      const stall = (signals.stall ?? 0) > 0.5;
      hrsgGroup.visible = hrsgOn;
      compShellMat.opacity = THREE.MathUtils.damp(compShellMat.opacity, cutaway ? 0.22 : 1.0, 6, dt);
      compShellMat.depthWrite = !cutaway;
      flameMat.emissiveIntensity = stall ? 0.35 + 0.5 * Math.sin(elapsedSec * 18) : 0.7 + (signals.tempNorm ?? 0.6) * 0.9;
      updateCurveFlowDots(hotDots, elapsedSec, 0.85, showFlows);
    },
  };
}

// =========================================================================
// 8. DIESEL / OTTO IC ENGINE (Cutaway Cylinder + Moving Piston + Crank)
// =========================================================================
export function buildICEngine(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 6.2, 5.2);

  // Cylinder Block Cutaway
  const cylGroup = new THREE.Group();
  const blockMat = new THREE.MeshPhysicalMaterial({
    color: '#475569',
    metalness: 0.72,
    roughness: 0.35,
    transparent: true,
    opacity: 0.78,
  });
  const liner = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.55, 28, 1, true), blockMat);
  liner.position.y = 2.65;
  cylGroup.add(liner);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.42, 2.2),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.78, roughness: 0.3 }),
  );
  head.position.y = 4.12;
  cylGroup.add(head);

  const flashMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#f97316',
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0,
  });
  const flash = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.52, 24), flashMat);
  flash.position.y = 3.65;
  flash.userData.preserveEmissive = true;
  cylGroup.add(flash);
  tagPart(cylGroup, 'ic-cyl', pickables);
  group.add(cylGroup);

  // Crankshaft + Connecting Rod + Piston
  const crankGroup = new THREE.Group();
  const crankCase = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.4, 2.3),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.6 }),
  );
  crankCase.position.y = 0.2;
  crankGroup.add(crankCase);

  const crankPivot = new THREE.Group();
  crankPivot.position.y = 1.05;
  const flywheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.24, 28),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.85, roughness: 0.25 }),
  );
  flywheel.rotation.x = Math.PI / 2;
  flywheel.position.z = -0.78;
  crankPivot.add(flywheel);
  const crankArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.78, 0.22),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.2 }),
  );
  crankArm.position.y = 0.34;
  crankPivot.add(crankArm);
  crankGroup.add(crankPivot);

  const piston = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.92, 0.68, 24),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.86, roughness: 0.2 }),
  );
  piston.position.y = 2.6;
  crankGroup.add(piston);

  const rod = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1.55, 0.18),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.2 }),
  );
  crankGroup.add(rod);
  tagPart(crankGroup, 'ic-crank', pickables);
  group.add(crankGroup);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [5.4, 3.8, 7.2],
    defaultTarget: [0, 2.25, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const ang = signals.crank ?? elapsedSec * 5;
      crankPivot.rotation.z = -ang;
      const r = 0.56;
      const L = 1.55;
      const cx = Math.sin(ang) * r;
      const cy = 1.05 + Math.cos(ang) * r;
      const py = cy + Math.sqrt(Math.max(0.01, L * L - cx * cx));
      piston.position.y = py;
      rod.position.set(cx / 2, (cy + py) / 2, 0);
      rod.rotation.z = Math.atan2(cx, py - cy);

      blockMat.opacity = THREE.MathUtils.damp(blockMat.opacity, cutaway ? 0.22 : 0.72, 6, dt);
      const isDiesel = (signals.isDiesel ?? 0) > 0.5;
      const misfire = (signals.misfire ?? 0) > 0.5;
      const cycle = ((ang % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
      const spark = showFlows && !misfire && cycle < 0.75;
      flashMat.opacity = spark ? (1 - cycle / 0.75) * 0.85 : 0;
      flashMat.emissiveIntensity = spark ? 1.8 : 0;
      flashMat.emissive.set(isDiesel ? '#fbbf24' : '#38bdf8');
    },
  };
}

// =========================================================================
// 9. CHP / ORC UNIT (Evaporator + Expander + District Condenser)
// =========================================================================
export function buildChpOrc(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.2, 4.8);

  const skid = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 0.2, 3.4),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  skid.position.y = 0.1;
  skid.userData.noHighlight = true;
  group.add(skid);

  const evapGroup = new THREE.Group();
  const evap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 2.2, 22),
    new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35, metalness: 0.55 }),
  );
  evap.rotation.z = Math.PI / 2;
  evap.position.set(-2.1, 1.35, 0);
  evapGroup.add(evap);
  const expander = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.42, 1.25, 20),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.65, roughness: 0.3 }),
  );
  expander.rotation.z = Math.PI / 2;
  expander.position.set(0.2, 1.35, 0);
  evapGroup.add(expander);
  tagPart(evapGroup, 'orc-evap', pickables);
  group.add(evapGroup);

  const condGroup = new THREE.Group();
  const condMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.4, metalness: 0.5 });
  const cond = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.55, 1.8), condMat);
  cond.position.set(2.55, 1.0, 0);
  condGroup.add(cond);
  tagPart(condGroup, 'orc-cond', pickables);
  group.add(condGroup);

  const loop = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-2.1, 2.0, 0.4),
      new THREE.Vector3(0.2, 1.9, 0.4),
      new THREE.Vector3(2.3, 1.6, 0.4),
      new THREE.Vector3(2.3, 0.65, -0.65),
      new THREE.Vector3(-2.1, 0.65, -0.65),
    ],
    true,
  );
  const pipe = new THREE.Mesh(
    new THREE.TubeGeometry(loop, 40, 0.08, 12, true),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8, roughness: 0.25 }),
  );
  pipe.userData.noHighlight = true;
  group.add(pipe);
  const dots = createCurveFlowDots(group, loop, 10, '#f59e0b', 0.11);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.4, 4.4, 8.2],
    defaultTarget: [0, 1.25, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, _dt, _cutaway, showFlows) => {
      condMat.color.set((signals.bypass ?? 0) > 0.5 ? '#dc2626' : '#0d9488');
      updateCurveFlowDots(dots, elapsedSec, 0.25 + (signals.flowNorm ?? 0.6) * 0.45, showFlows);
    },
  };
}

// =========================================================================
// 10. NUCLEAR FISSION PWR (Containment Dome + RPV + Control Rods + Cooling)
// =========================================================================
export function buildNuclear(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 12.6, 6.8);

  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.22, 5.2),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92 }),
  );
  slab.position.y = 0.11;
  slab.userData.noHighlight = true;
  group.add(slab);

  // Reactor Pressure Vessel & Core + Control Rods
  const coreGroup = new THREE.Group();
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    roughness: 0.72,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 3.2, 28), domeMat);
  dome.position.set(-2.9, 1.82, 0);
  dome.userData.noHighlight = true;
  group.add(dome);
  const domeCap = new THREE.Mesh(new THREE.SphereGeometry(2.15, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  domeCap.position.set(-2.9, 3.42, 0);
  domeCap.userData.noHighlight = true;
  group.add(domeCap);

  const rpvMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.78, roughness: 0.3, transparent: true, opacity: 0.75 });
  const rpv = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 1.55, 10, 22), rpvMat);
  rpv.position.set(-3.1, 1.75, 0);
  coreGroup.add(rpv);

  const fuelMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.9,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.15, 18), fuelMat);
  core.position.set(-3.1, 1.55, 0);
  core.userData.preserveEmissive = true;
  coreGroup.add(core);

  // Control Rods moving vertically with signals.rodInsertion
  const rodGroup = new THREE.Group();
  for (const [rx, rz] of [[-0.22, 0], [0.22, 0], [0, -0.22], [0, 0.22]] as [number, number][]) {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.25, 10),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.25 }),
    );
    rod.position.set(-3.1 + rx, 2.75, rz);
    rodGroup.add(rod);
  }
  coreGroup.add(rodGroup);
  tagPart(coreGroup, 'nuc-core', pickables);
  group.add(coreGroup);

  // Steam Generator U-tube vessel
  const sgGroup = new THREE.Group();
  const sg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.42, 2.35, 22),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.28 }),
  );
  sg.position.set(-1.55, 1.65, 0);
  sgGroup.add(sg);
  tagPart(sgGroup, 'nuc-sg', pickables);
  group.add(sgGroup);

  // Turbine & Hyperbolic Cooling Tower
  const turbGroup = new THREE.Group();
  const turb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.72, 2.3, 22),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.55, roughness: 0.35 }),
  );
  turb.rotation.z = Math.PI / 2;
  turb.position.set(1.15, 1.25, 0);
  turbGroup.add(turb);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push(new THREE.Vector2(0.85 + Math.pow(t - 0.7, 2) * 1.3, t * 3.8));
  }
  const ct = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 28),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85, side: THREE.DoubleSide }),
  );
  ct.position.set(3.85, 0.22, 0);
  turbGroup.add(ct);
  tagPart(turbGroup, 'nuc-turb', pickables);
  group.add(turbGroup);

  const primaryCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-3.1, 2.1, 0),
      new THREE.Vector3(-1.55, 2.1, 0),
      new THREE.Vector3(-1.55, 1.0, 0),
      new THREE.Vector3(-3.1, 1.0, 0),
    ],
    true,
  );
  const secCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-1.55, 2.75, 0),
      new THREE.Vector3(0.95, 2.4, 0),
      new THREE.Vector3(1.2, 1.25, 0),
      new THREE.Vector3(3.1, 0.7, 0),
    ],
    false,
  );
  const pDots = createCurveFlowDots(group, primaryCurve, 6, '#38bdf8', 0.11);
  const sDots = createCurveFlowDots(group, secCurve, 7, '#ef4444', 0.11);
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [8.4, 5.8, 11.4],
    defaultTarget: [0.1, 1.9, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const pw = THREE.MathUtils.clamp(signals.pw ?? 0.9, 0, 1.3);
      const rodIn = THREE.MathUtils.clamp(signals.rodInsertion ?? 0.4, 0, 1);
      const scram = (signals.scram ?? 0) > 0.5;
      rodGroup.position.y = THREE.MathUtils.damp(rodGroup.position.y, -rodIn * 1.15, 7, dt);
      fuelMat.color.set(scram ? '#ef4444' : '#38bdf8');
      fuelMat.emissive.set(scram ? '#dc2626' : '#0284c7');
      fuelMat.emissiveIntensity = scram ? 0.5 : 0.35 + pw * 0.9;
      domeMat.opacity = THREE.MathUtils.damp(domeMat.opacity, cutaway ? 0.1 : 0.42, 6, dt);
      rpvMat.opacity = THREE.MathUtils.damp(rpvMat.opacity, cutaway ? 0.25 : 0.85, 6, dt);
      updateCurveFlowDots(pDots, elapsedSec, 0.45, showFlows);
      updateCurveFlowDots(sDots, elapsedSec, scram ? 0.12 : 0.42, showFlows);
    },
  };
}

// =========================================================================
// 11. FUSION TOKAMAK CONCEPT (Glowing D-T Plasma Torus + 12 TF Coils)
// =========================================================================
export function buildFusion(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 8.6, 8.6);

  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.5, 0.4, 32),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 }),
  );
  ped.position.y = 0.2;
  ped.userData.noHighlight = true;
  group.add(ped);

  // D-T Plasma Torus
  const plasmaGroup = new THREE.Group();
  plasmaGroup.position.y = 2.2;
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: '#e879f9',
    emissive: '#c026d3',
    emissiveIntensity: 1.25,
    transparent: true,
    opacity: 0.88,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.56, 28, 48), plasmaMat);
  torus.rotation.x = Math.PI / 2;
  torus.userData.preserveEmissive = true;
  plasmaGroup.add(torus);
  const centerSolenoid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 2.7, 24),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.3 }),
  );
  plasmaGroup.add(centerSolenoid);
  tagPart(plasmaGroup, 'fus-plasma', pickables);
  group.add(plasmaGroup);

  // 12 Superconducting Toroidal Field Coils
  const coilsGroup = new THREE.Group();
  coilsGroup.position.y = 2.2;
  const coilMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.82, roughness: 0.28, transparent: true, opacity: 1 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.12, 12, 24), coilMat);
    coil.position.set(Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75);
    coil.rotation.y = -a;
    coilsGroup.add(coil);
  }
  tagPart(coilsGroup, 'fus-coils', pickables);
  group.add(coilsGroup);

  // Swirling plasma particles
  const pDots: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshBasicMaterial({ color: '#fdf4ff' }));
    m.userData.noHighlight = true;
    plasmaGroup.add(m);
    pDots.push(m);
  }

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 5.2, 7.6],
    defaultTarget: [0, 2.0, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const qNorm = THREE.MathUtils.clamp(signals.qNorm ?? 0.4, 0, 1);
      const quench = (signals.quench ?? 0) > 0.5;
      plasmaMat.color.set(quench ? '#475569' : '#e879f9');
      plasmaMat.emissive.set(quench ? '#dc2626' : '#c026d3');
      plasmaMat.emissiveIntensity = quench ? 0.25 + 0.35 * Math.sin(elapsedSec * 16) : 0.65 + qNorm * 1.15;
      coilMat.opacity = THREE.MathUtils.damp(coilMat.opacity, cutaway ? 0.28 : 1.0, 6, dt);
      coilMat.depthWrite = !cutaway;

      const phase = signals.phase ?? elapsedSec * 2.5;
      pDots.forEach((m, i) => {
        m.visible = showFlows && !quench;
        if (m.visible) {
          const ang = phase + (i / pDots.length) * Math.PI * 2;
          m.position.set(Math.cos(ang) * 1.75, Math.sin(ang * 3) * 0.26, Math.sin(ang) * 1.75);
        }
      });
    },
  };
}
