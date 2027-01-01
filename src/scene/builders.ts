import * as THREE from 'three';
import { SystemId } from '../physics/types';
import {
  buildBiomass,
  buildChpOrc,
  buildCSP,
  buildFusion,
  buildGasTurbine,
  buildGeothermal,
  buildICEngine,
  buildNuclear,
  buildTidal,
  buildWave,
  buildWindFarm,
} from './buildersMoreA';
import {
  buildBuildingEv,
  buildDistrictHeating,
  buildEnergyPlanning,
  buildFlowBattery,
  buildFlywheel,
  buildPumpedHydro,
  buildSupercapacitor,
  buildSynfuels,
  buildThermalStorage,
  buildTransmissionGrid,
} from './buildersMoreB';
import {
  addContactShadow,
  cloneMat,
  createCurveFlowDots,
  makeHighlightHelper,
  SceneHandle,
  tagPart,
  updateCurveFlowDots,
} from './helpers';
import { ProceduralTextureSet } from './textures';

export type { SceneHandle } from './helpers';

const _color = new THREE.Color();
const _tempColor = new THREE.Color();

function createAirfoilBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.05);
  shape.bezierCurveTo(0.18, -0.14, 0.42, -0.09, 0.56, 0.0);
  shape.bezierCurveTo(0.38, 0.14, 0.14, 0.16, 0, 0.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4.5,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 12,
    bevelSize: 0.015,
    bevelThickness: 0.04,
  });

  // Taper blade chord and twist linearly along span (Z -> Y)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const spanT = Math.max(0, Math.min(1, z / 4.5));
    const taper = 1.0 - 0.68 * Math.pow(spanT, 0.85);
    const rootTransition = spanT < 0.12 ? 0.5 + 0.5 * (spanT / 0.12) : 1;
    const twist = (1 - spanT) * 0.24;
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);
    const cx = (x - 0.18) * taper * rootTransition;
    const cy = y * taper * (spanT < 0.12 ? 1.4 : 0.72);
    const rx = cx * cosT - cy * sinT;
    const ry = cx * sinT + cy * cosT;
    pos.setXYZ(i, rx, z + 0.35, ry);
  }
  geo.computeVertexNormals();
  return geo;
}

// =========================================================================
// 1. WIND TURBINE (Composite NREL 5 MW / IEA 15 MW)
// =========================================================================
function buildWindTurbine(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 6.2, 6.2);

  // Foundation plinth + pad-mount transformer
  const foundGroup = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.88, metalness: 0.04 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.95, 0.55, 24), concreteMat);
  plinth.position.y = 0.275;
  foundGroup.add(plinth);
  const boltRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.06, 10, 28),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.82, roughness: 0.32 }),
  );
  boltRing.rotation.x = Math.PI / 2;
  boltRing.position.y = 0.56;
  foundGroup.add(boltRing);

  const xfmrMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.6 });
  const xfmr = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.68), xfmrMat);
  xfmr.position.set(1.9, 0.45, 0.4);
  foundGroup.add(xfmr);
  const cable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
  );
  cable.rotation.z = Math.PI / 2;
  cable.position.set(1.2, 0.32, 0.4);
  foundGroup.add(cable);
  tagPart(foundGroup, 'foundation', pickables);
  group.add(foundGroup);

  // Tapered Tubular Steel Tower with Flange Rings
  const towerGroup = new THREE.Group();
  const towerWhite = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.38, metalness: 0.18 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.64, 7.6, 32), cloneMat(towerWhite));
  tower.position.y = 4.35;
  towerGroup.add(tower);

  const flangeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.65 });
  for (const fy of [2.6, 5.1, 7.9]) {
    const t = (fy - 0.55) / 7.6;
    const rad = THREE.MathUtils.lerp(0.64, 0.32, t) + 0.03;
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.08, 28), flangeMat);
    flange.position.y = fy;
    towerGroup.add(flange);
  }
  // Access door
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.62, 0.12),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.5 }),
  );
  door.position.set(0, 0.9, 0.58);
  towerGroup.add(door);
  tagPart(towerGroup, 'tower', pickables);
  group.add(towerGroup);

  // Yaw assembly holding nacelle, internals, hub, blades
  const yawGroup = new THREE.Group();
  yawGroup.position.set(0, 8.2, 0);
  group.add(yawGroup);

  // Outer nacelle shell (fades/opens in cutaway)
  const nacelleMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.32,
    metalness: 0.15,
    clearcoat: 0.35,
    transparent: true,
    opacity: 1,
  });
  const nacelleShell = new THREE.Group();
  const nacBody = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.18, 2.75), nacelleMat);
  nacBody.position.set(0, 0.1, -0.35);
  nacelleShell.add(nacBody);
  const nacTopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.75, 24, 1, false, 0, Math.PI), nacelleMat);
  nacTopCap.rotation.z = Math.PI / 2;
  nacTopCap.rotation.y = Math.PI / 2;
  nacTopCap.position.set(0, 0.68, -0.35);
  nacTopCap.scale.set(1, 0.32, 1);
  nacelleShell.add(nacTopCap);
  // Subtle cobalt stripe
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.39, 0.12, 2.5),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35, metalness: 0.2, transparent: true, opacity: 1 }),
  );
  stripe.position.set(0, 0.18, -0.35);
  nacelleShell.add(stripe);
  // Anemometer mast
  const anemMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.025, 0.65, 8),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.8, roughness: 0.3 }),
  );
  anemMast.position.set(0, 1.05, -1.25);
  nacelleShell.add(anemMast);
  const anemBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.04, 0.04),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }),
  );
  anemBar.position.set(0, 1.35, -1.25);
  nacelleShell.add(anemBar);
  tagPart(nacelleShell, 'nacelle', pickables);
  yawGroup.add(nacelleShell);

  // Internal Drivetrain (revealed cleanly during cutaway!)
  const drivetrainGroup = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.2 });
  const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.65, 20), shaftMat);
  mainShaft.rotation.x = Math.PI / 2;
  mainShaft.position.set(0, 0.1, 0.35);
  drivetrainGroup.add(mainShaft);

  const gearbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.44, 0.72, 16),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.78, roughness: 0.36 }),
  );
  gearbox.rotation.x = Math.PI / 2;
  gearbox.position.set(0, 0.1, -0.3);
  drivetrainGroup.add(gearbox);

  const hsShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.65, 16), shaftMat);
  hsShaft.rotation.x = Math.PI / 2;
  hsShaft.position.set(0, 0.1, -0.78);
  drivetrainGroup.add(hsShaft);

  // Interior planetary gear ring (visible inside cutaway)
  const planetCarrier = new THREE.Group();
  planetCarrier.position.set(0, 0.1, -0.3);
  const gearMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.82, roughness: 0.28 });
  for (let g = 0; g < 3; g++) {
    const a = (g / 3) * Math.PI * 2;
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.78, 12), gearMat);
    gear.rotation.x = Math.PI / 2;
    gear.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0);
    planetCarrier.add(gear);
  }
  drivetrainGroup.add(planetCarrier);

  // Rear cooling fan & converter rack glow
  const rearFan = new THREE.Group();
  rearFan.position.set(0, 0.35, -1.68);
  for (let f = 0; f < 4; f++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
    );
    blade.rotation.z = (f * Math.PI) / 2;
    rearFan.add(blade);
  }
  drivetrainGroup.add(rearFan);

  const convRack = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.45, 0.28),
    new THREE.MeshStandardMaterial({ color: '#0d9488', emissive: '#0d9488', emissiveIntensity: 0.45 }),
  );
  convRack.position.set(0.38, -0.18, -1.25);
  convRack.userData.preserveEmissive = true;
  drivetrainGroup.add(convRack);

  tagPart(drivetrainGroup, 'nacelle', pickables);
  yawGroup.add(drivetrainGroup);

  // Internal Generator (copper windings + stator)
  const genGroup = new THREE.Group();
  const stator = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.68, 24),
    new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.4 }),
  );
  stator.rotation.x = Math.PI / 2;
  stator.position.set(0, 0.1, -1.25);
  genGroup.add(stator);
  const copperMat = new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.88, roughness: 0.24 });
  const coilRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 12, 24), copperMat);
  coilRing.position.set(0, 0.1, -0.92);
  genGroup.add(coilRing);
  const coilRingBack = coilRing.clone();
  coilRingBack.position.set(0, 0.1, -1.58);
  genGroup.add(coilRingBack);
  tagPart(genGroup, 'generator', pickables);
  yawGroup.add(genGroup);

  // Rotor Assembly (Hub + 3 pitched airfoil blades)
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 0.1, 1.25);
  yawGroup.add(rotorPivot);

  const hubGroup = new THREE.Group();
  const spinnerPoints = [
    new THREE.Vector2(0.01, 0.92),
    new THREE.Vector2(0.24, 0.76),
    new THREE.Vector2(0.46, 0.44),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.54, -0.35),
    new THREE.Vector2(0.01, -0.35),
  ];
  const spinner = new THREE.Mesh(
    new THREE.LatheGeometry(spinnerPoints, 28),
    new THREE.MeshPhysicalMaterial({ color: '#f1f5f9', roughness: 0.28, metalness: 0.12, clearcoat: 0.45 }),
  );
  spinner.rotation.x = Math.PI / 2;
  hubGroup.add(spinner);
  const hubRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35, metalness: 0.3 }),
  );
  hubRing.rotation.x = Math.PI / 2;
  hubRing.position.z = -0.3;
  hubGroup.add(hubRing);
  tagPart(hubGroup, 'hub', pickables);
  rotorPivot.add(hubGroup);

  // Blades with individual pitch pivot groups
  const bladeGeo = createAirfoilBladeGeometry();
  const bladeMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.26, metalness: 0.08, clearcoat: 0.5 });
  const bladeTipMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 });
  const pitchPivots: THREE.Group[] = [];
  for (let b = 0; b < 3; b++) {
    const spoke = new THREE.Group();
    spoke.rotation.z = (b * Math.PI * 2) / 3;

    const pitchGroup = new THREE.Group();
    const bladeMesh = new THREE.Mesh(bladeGeo, cloneMat(bladeMat));
    bladeMesh.rotation.y = Math.PI / 2;
    pitchGroup.add(bladeMesh);

    // Aviation safety red tip band
    const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.08), cloneMat(bladeTipMat));
    tipBand.position.set(0, 4.45, 0.03);
    pitchGroup.add(tipBand);

    tagPart(pitchGroup, 'blades', pickables);
    spoke.add(pitchGroup);
    rotorPivot.add(spoke);
    pitchPivots.push(pitchGroup);
  }

  // Animated Wind Streamlines (InstancedMesh arrows/ribbons)
  const streamCount = 42;
  const streamGeo = new THREE.BoxGeometry(0.05, 0.05, 1.35);
  const streamMat = new THREE.MeshBasicMaterial({ color: '#0d9488', transparent: true, opacity: 0.42 });
  const streams = new THREE.InstancedMesh(streamGeo, streamMat, streamCount);
  streams.frustumCulled = false;
  streams.userData.noHighlight = true;
  group.add(streams);

  const streamSeeds = Array.from({ length: streamCount }, (_, i) => ({
    x: (((i * 37) % 100) / 100 - 0.5) * 9.5,
    y: 3.4 + (((i * 53) % 100) / 100) * 8.2,
    zOffset: ((i * 71) % 100) / 100 * 14,
  }));
  const dummy = new THREE.Object3D();

  const setHighlight = makeHighlightHelper(group);
  let targetCutOpacity = 1;
  let visualAngle = 0;
  let lastElapsed = 0;
  let lastSignalAngle = -1;

  return {
    group,
    defaultCameraPos: [10.5, 9.2, 13.5],
    defaultTarget: [0, 6.4, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const targetAngle = signals.rotorAngle ?? 0;
      const pitchDeg = signals.pitchDeg ?? 0;
      const windSpeed = signals.windSpeed ?? 10;
      const yawDeg = signals.yawErrorDeg ?? 0;
      const scale = THREE.MathUtils.clamp(signals.rotorScale ?? 1, 0.72, 1.48);

      const simDt = Math.max(0, elapsedSec - lastElapsed);
      lastElapsed = elapsedSec;
      if (simDt > 0) {
        const rpm = signals.rpm ?? Math.max(0.4, windSpeed * 1.05);
        const omega = (Math.max(0, rpm) * 2 * Math.PI) / 60;
        visualAngle = (visualAngle + omega * simDt) % (Math.PI * 2);
      } else if (Math.abs(targetAngle - lastSignalAngle) > 1e-4) {
        visualAngle = targetAngle;
      }
      lastSignalAngle = targetAngle;

      rotorPivot.rotation.z = -visualAngle;
      rotorPivot.scale.setScalar(scale);
      planetCarrier.rotation.z = -visualAngle * 3.5;
      rearFan.rotation.z += dt * (2.5 + windSpeed * 0.4);

      const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
      for (const pp of pitchPivots) {
        pp.rotation.y = THREE.MathUtils.damp(pp.rotation.y, pitchRad, 6, dt);
      }

      yawGroup.rotation.y = THREE.MathUtils.damp(yawGroup.rotation.y, THREE.MathUtils.degToRad(yawDeg), 4, dt);

      // Smooth cutaway fade
      targetCutOpacity = cutaway ? 0.22 : 1.0;
      nacelleMat.opacity = THREE.MathUtils.damp(nacelleMat.opacity, targetCutOpacity, 6, dt);
      nacelleMat.depthWrite = nacelleMat.opacity > 0.75;
      (stripe.material as THREE.MeshStandardMaterial).opacity = nacelleMat.opacity;

      // Update wind streamlines
      streams.visible = showFlows && windSpeed > 0.5;
      if (streams.visible) {
        const gust = (signals.gustActive ?? 0) > 0.5;
        streamMat.color.set(gust ? '#d97706' : '#0d9488');
        streamMat.opacity = gust ? 0.65 : 0.36;
        const speed = Math.max(0.8, windSpeed * 0.48);
        for (let i = 0; i < streamCount; i++) {
          const s = streamSeeds[i];
          const z = 7 - ((s.zOffset + elapsedSec * speed) % 14);
          dummy.position.set(s.x, s.y, z);
          dummy.scale.set(1, 1, 0.7 + windSpeed * 0.05);
          dummy.updateMatrix();
          streams.setMatrixAt(i, dummy.matrix);
        }
        streams.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// =========================================================================
// 2. SOLAR PV ARRAY (Composite Racking + Wafer Grid + Combiner + Inverter)
// =========================================================================
function buildSolarPV(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 10.5, 6.2);

  // Concrete mounting footings
  const rackGroup = new THREE.Group();
  const alumMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.3 });
  const concMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 });
  for (const x of [-3.2, -1.1, 1.0]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 2.2), concMat);
    base.position.set(x, 0.12, 0);
    rackGroup.add(base);
    const postF = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), alumMat);
    postF.position.set(x, 0.65, 0.68);
    rackGroup.add(postF);
    const postB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.95, 0.12), alumMat);
    postB.position.set(x, 1.15, -0.68);
    rackGroup.add(postB);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.05), alumMat);
    beam.position.set(x, 1.45, 0);
    beam.rotation.x = 0.45;
    rackGroup.add(beam);
  }
  tagPart(rackGroup, 'racking', pickables);
  group.add(rackGroup);

  // Tilting Solar Panel Table
  const tablePivot = new THREE.Group();
  tablePivot.position.set(-1.1, 1.45, 0);
  group.add(tablePivot);

  const frameMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    map: tex.solarCell,
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const panelGroup = new THREE.Group();
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const px = (col - 1.5) * 1.46;
      const pz = (row - 0.5) * 1.78;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 1.7), cloneMat(frameMat));
      frame.position.set(px, 0, pz);
      panelGroup.add(frame);

      const cell = new THREE.Mesh(new THREE.BoxGeometry(1.31, 0.02, 1.61), glassMat);
      cell.position.set(px, 0.036, pz);
      panelGroup.add(cell);

      // Underside junction box (revealed when looking underneath or in cutaway)
      const jBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.06, 0.2),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 }),
      );
      jBox.position.set(px, -0.055, pz - 0.35);
      panelGroup.add(jBox);
    }
  }
  tagPart(panelGroup, 'pv-modules', pickables);
  tablePivot.add(panelGroup);

  // Combiner Box
  const combinerGroup = new THREE.Group();
  const combStand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 12), alumMat);
  combStand.position.set(2.9, 0.5, -1.4);
  combinerGroup.add(combStand);
  const combBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.72, 0.32),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.45 }),
  );
  combBox.position.set(2.9, 1.12, -1.4);
  combinerGroup.add(combBox);
  tagPart(combinerGroup, 'combiner', pickables);
  group.add(combinerGroup);

  // String Inverter with Heatsink Fins
  const invGroup = new THREE.Group();
  const invPedestal = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 0.7), concMat);
  invPedestal.position.set(4.15, 0.1, -1.4);
  invGroup.add(invPedestal);
  const invBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 1.25, 0.48),
    new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.2, clearcoat: 0.3 }),
  );
  invBody.position.set(4.15, 0.92, -1.4);
  invGroup.add(invBody);
  const invCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.24, 0.5),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35 }),
  );
  invCap.position.set(4.15, 1.46, -1.4);
  invGroup.add(invCap);
  const invStatusMat = new THREE.MeshStandardMaterial({ color: '#0d9488', emissive: '#0d9488', emissiveIntensity: 0.6 });
  const invLed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.04), invStatusMat);
  invLed.position.set(4.15, 1.12, -1.14);
  invLed.userData.preserveEmissive = true;
  invGroup.add(invLed);

  // DC Conduit between combiner and inverter
  const conduit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.95, 10),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45 }),
  );
  conduit.rotation.z = Math.PI / 2;
  conduit.position.set(3.48, 0.98, -1.4);
  invGroup.add(conduit);
  tagPart(invGroup, 'inverter', pickables);
  group.add(invGroup);

  // Sun marker & solar ray lines (hidden when showFlows=false)
  const sunSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 24, 24),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
  );
  sunSphere.userData.noHighlight = true;
  group.add(sunSphere);

  const rayCount = 12;
  const rayGeo = new THREE.CylinderGeometry(0.025, 0.025, 4.5, 8);
  const rayMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.32 });
  const rays = new THREE.InstancedMesh(rayGeo, rayMat, rayCount);
  rays.frustumCulled = false;
  rays.userData.noHighlight = true;
  group.add(rays);

  // Cloud shade veil for Cloud Transient fault
  const cloudVeil = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5.5),
    new THREE.MeshBasicMaterial({ color: '#475569', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  cloudVeil.rotation.x = -Math.PI / 2;
  cloudVeil.position.set(-1.1, 4.2, 0);
  cloudVeil.userData.noHighlight = true;
  group.add(cloudVeil);

  // DC Harness & Animated Electron Flow Pulses (panels -> combiner -> inverter -> AC)
  const dcHarnessCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, 1.15, -1.4),
    new THREE.Vector3(0.4, 1.15, -1.4),
    new THREE.Vector3(2.9, 1.05, -1.4),
    new THREE.Vector3(4.15, 0.98, -1.4),
  ]);
  const harnessPipe = new THREE.Mesh(
    new THREE.TubeGeometry(dcHarnessCurve, 24, 0.038, 8, false),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }),
  );
  harnessPipe.userData.noHighlight = true;
  group.add(harnessPipe);
  const dcPulses = createCurveFlowDots(group, dcHarnessCurve, 7, '#f59e0b', 0.075);

  const dummy = new THREE.Object3D();
  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [7.8, 5.2, 8.6],
    defaultTarget: [0.4, 1.4, -0.2],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const tiltRad = THREE.MathUtils.degToRad(signals.tiltDeg ?? 28);
      tablePivot.rotation.x = THREE.MathUtils.damp(tablePivot.rotation.x, tiltRad, 6, dt);

      const sunRad = THREE.MathUtils.degToRad(signals.sunElevDeg ?? 58);
      const radius = 6.2;
      sunSphere.position.set(-1.1, Math.sin(sunRad) * radius + 0.8, Math.cos(sunRad) * radius);
      sunSphere.visible = showFlows && (signals.poaNorm ?? 0) > 0.05;

      const cloud = (signals.cloudActive ?? 0) > 0.5;
      cloudVeil.material.opacity = THREE.MathUtils.damp(cloudVeil.material.opacity, cloud ? 0.45 : 0, 5, dt);

      const clipped = (signals.isClipped ?? 0) > 0.5;
      invStatusMat.color.set(cloud ? '#dc2626' : clipped ? '#d97706' : '#0d9488');
      invStatusMat.emissive.copy(invStatusMat.color);

      // Cutaway exposes underside framing clearly
      glassMat.opacity = cutaway ? 0.45 : 1.0;
      glassMat.transparent = cutaway;

      rays.visible = showFlows && (signals.poaNorm ?? 0) > 0.05;
      if (rays.visible) {
        rayMat.opacity = Math.max(0.08, (signals.poaNorm ?? 0.5) * 0.34);
        const dir = new THREE.Vector3(0, Math.sin(sunRad), Math.cos(sunRad)).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        for (let i = 0; i < rayCount; i++) {
          const rx = ((i % 4) - 1.5) * 1.4 - 1.1;
          const rz = (Math.floor(i / 4) - 1) * 1.0;
          const phase = ((elapsedSec * 1.4 + i * 0.25) % 1) * 1.2;
          dummy.position.set(rx, 1.8 + dir.y * (1.8 - phase), rz + dir.z * (1.8 - phase));
          dummy.quaternion.copy(quat);
          dummy.scale.set(1, 0.35, 1);
          dummy.updateMatrix();
          rays.setMatrixAt(i, dummy.matrix);
        }
        rays.instanceMatrix.needsUpdate = true;
      }

      const poaNorm = signals.poaNorm ?? 0.5;
      updateCurveFlowDots(dcPulses, elapsedSec, 0.25 + poaNorm * 0.65, showFlows && poaNorm > 0.06);
    },
  };
}

// =========================================================================
// 3. LITHIUM-ION BATTERY PACK (Cutaway Rack, 8 Modules, Cold Plate, BMS)
// =========================================================================
function buildBattery(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 7.6, 4.4);

  // Liquid cooling plate base
  const coolGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.26, 2.7),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.78, roughness: 0.32 }),
  );
  basePlate.position.y = 0.13;
  coolGroup.add(basePlate);

  const pipeMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.3, metalness: 0.35, emissive: '#0284c7', emissiveIntensity: 0.15 });
  for (const z of [-1.42, 1.42]) {
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.4, 16), cloneMat(pipeMat));
    manifold.rotation.z = Math.PI / 2;
    manifold.position.set(0, 0.32, z);
    coolGroup.add(manifold);
  }
  tagPart(coolGroup, 'cooling-plate', pickables);
  group.add(coolGroup);

  // 8 NMC Cell Modules (2x4 stack) with dynamic SOC bars & thermal tint
  const modGroup = new THREE.Group();
  const cellMats: THREE.MeshStandardMaterial[] = [];
  const socBarMeshes: THREE.Mesh[] = [];
  const busbarMat = new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.88, roughness: 0.24 });

  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const x = -2.0 + col * 1.12;
    const y = 0.78 + row * 1.05;

    const cMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.55, roughness: 0.42 });
    cellMats.push(cMat);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.84, 2.1), cMat);
    box.position.set(x, y, 0);
    modGroup.add(box);

    // Copper busbar terminals
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 1.75), busbarMat);
    bus.position.set(x, y + 0.44, 0);
    modGroup.add(bus);

    // Live SOC strip on front face
    const socMat = new THREE.MeshStandardMaterial({ color: '#0d9488', emissive: '#0d9488', emissiveIntensity: 0.35 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.04), socMat);
    bar.position.set(x, y, 1.06);
    bar.userData.preserveEmissive = true;
    modGroup.add(bar);
    socBarMeshes.push(bar);

    // Internal electrode plates (visible when cell casing turns cutaway)
    for (let p = -1; p <= 1; p++) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.68, 1.65),
        new THREE.MeshStandardMaterial({ color: p === 0 ? '#0ea5e9' : '#c2692a', metalness: 0.8, roughness: 0.25 }),
      );
      plate.position.set(x + p * 0.24, y, 0);
      modGroup.add(plate);
    }
  }
  tagPart(modGroup, 'cell-modules', pickables);
  group.add(modGroup);

  // Outer Enclosure Shroud (fades transparently during Cutaway!)
  const shroudMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    roughness: 0.35,
    metalness: 0.25,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(4.95, 2.38, 2.6), shroudMat);
  shroud.position.set(-0.32, 1.46, 0);
  shroud.userData.noHighlight = true;
  group.add(shroud);

  // BMS & High-Voltage Contactor Cabinet
  const bmsGroup = new THREE.Group();
  const bmsCab = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 2.35, 2.4),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.5 }),
  );
  bmsCab.position.set(2.55, 1.44, 0);
  bmsGroup.add(bmsCab);

  const bmsScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.42, 0.05),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', emissive: '#1d4ed8', emissiveIntensity: 0.5 }),
  );
  bmsScreen.position.set(2.55, 1.9, 1.22);
  bmsScreen.userData.preserveEmissive = true;
  bmsGroup.add(bmsScreen);

  const hvTermP = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.28, 16),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
  );
  hvTermP.position.set(2.35, 2.75, 0.35);
  bmsGroup.add(hvTermP);
  const hvTermN = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.28, 16),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35 }),
  );
  hvTermN.position.set(2.75, 2.75, 0.35);
  bmsGroup.add(hvTermN);
  tagPart(bmsGroup, 'bms', pickables);
  group.add(bmsGroup);

  const busFlowCurve = new THREE.LineCurve3(new THREE.Vector3(-2.1, 2.34, 0), new THREE.Vector3(2.55, 2.34, 0));
  const busPulses = createCurveFlowDots(group, busFlowCurve, 6, '#2563eb', 0.085);
  const coolFront = new THREE.LineCurve3(new THREE.Vector3(-2.6, 0.32, 1.42), new THREE.Vector3(2.6, 0.32, 1.42));
  const coolBack = new THREE.LineCurve3(new THREE.Vector3(2.6, 0.32, -1.42), new THREE.Vector3(-2.6, 0.32, -1.42));
  const coolDotsF = createCurveFlowDots(group, coolFront, 5, '#38bdf8', 0.07);
  const coolDotsB = createCurveFlowDots(group, coolBack, 5, '#38bdf8', 0.07);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [5.8, 4.2, 6.8],
    defaultTarget: [0.3, 1.25, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const soc = THREE.MathUtils.clamp(signals.soc ?? 0.6, 0, 1);
      const tempC = signals.tempC ?? 25;
      const coolFault = (signals.coolFault ?? 0) > 0.5;
      const charging = (signals.isCharging ?? 0) > 0.5;

      // Thermal color blend: cool slate -> warm amber -> hot red
      const heatT = THREE.MathUtils.clamp((tempC - 22) / 36, 0, 1);
      _color.set('#334155').lerp(_tempColor.set(heatT > 0.55 ? '#b91c1c' : '#d97706'), heatT * 0.72);
      for (const cm of cellMats) {
        cm.color.lerp(_color, Math.min(1, dt * 4));
        cm.transparent = cutaway;
        cm.opacity = cutaway ? 0.25 : 1.0;
        cm.depthWrite = !cutaway;
      }

      // SOC level bar width + color
      for (const bar of socBarMeshes) {
        bar.scale.x = Math.max(0.06, soc);
        const bm = bar.material as THREE.MeshStandardMaterial;
        bm.color.set(soc < 0.2 ? '#dc2626' : charging ? '#2563eb' : '#0d9488');
        bm.emissive.copy(bm.color);
      }

      // Outer shroud solid when NOT cutaway, translucent glass when cutaway
      shroudMat.opacity = THREE.MathUtils.damp(shroudMat.opacity, cutaway ? 0.12 : 0.72, 6, dt);
      shroudMat.depthWrite = !cutaway;

      coolGroup.children.forEach((c) => {
        const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m && c.position.y > 0.2) {
          m.color.set(coolFault ? '#dc2626' : '#0ea5e9');
        }
      });

      busPulses.forEach((d) => (d.mesh.material as THREE.MeshBasicMaterial).color.set(charging ? '#2563eb' : '#0d9488'));
      updateCurveFlowDots(busPulses, elapsedSec, 0.45, showFlows, charging ? -1 : 1);
      updateCurveFlowDots(coolDotsF, elapsedSec, coolFault ? 0.08 : 0.42, showFlows);
      updateCurveFlowDots(coolDotsB, elapsedSec, coolFault ? 0.08 : 0.42, showFlows);
    },
  };
}

// =========================================================================
// 4. HYBRID MICROGRID (Linked Wind + PV + Battery + Load + Grid Tie)
// =========================================================================
function buildMicrogrid(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 12, 9);

  // Ground pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.14, 7.6),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92 }),
  );
  pad.position.y = 0.07;
  pad.userData.noHighlight = true;
  group.add(pad);

  // 1. Mini Wind Turbine
  const windGroup = new THREE.Group();
  windGroup.position.set(-3.8, 0.14, -2.0);
  const wTower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.26, 4.2, 20),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35 }),
  );
  wTower.position.y = 2.1;
  windGroup.add(wTower);
  const wNac = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.45, 1.05),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
  );
  wNac.position.set(0, 4.25, -0.1);
  windGroup.add(wNac);
  const miniRotor = new THREE.Group();
  miniRotor.position.set(0, 4.25, 0.48);
  for (let b = 0; b < 3; b++) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.85, 0.04),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 }),
    );
    bl.position.y = 0.92;
    const pivot = new THREE.Group();
    pivot.rotation.z = (b * Math.PI * 2) / 3;
    pivot.add(bl);
    miniRotor.add(pivot);
  }
  windGroup.add(miniRotor);
  tagPart(windGroup, 'mg-wind', pickables);
  group.add(windGroup);

  // 2. Solar PV Canopy
  const pvGroup = new THREE.Group();
  pvGroup.position.set(-1.1, 0.14, 1.9);
  for (let r = 0; r < 2; r++) {
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.5, 0.12),
      new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.7, roughness: 0.35 }),
    );
    stand.position.set(0, 0.25, r * 1.15 - 0.55);
    pvGroup.add(stand);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.08, 0.95),
      new THREE.MeshPhysicalMaterial({ map: tex.solarCell, roughness: 0.18, clearcoat: 0.7 }),
    );
    panel.position.set(0, 0.68 + r * 0.22, r * 1.15 - 0.55);
    panel.rotation.x = 0.34;
    pvGroup.add(panel);
  }
  tagPart(pvGroup, 'mg-solar', pickables);
  group.add(pvGroup);

  // 3. Battery Storage Container
  const bessGroup = new THREE.Group();
  bessGroup.position.set(2.0, 0.14, -1.8);
  const cont = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.45, 1.3),
    new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.42, metalness: 0.35 }),
  );
  cont.position.y = 0.725;
  bessGroup.add(cont);
  const socStripMat = new THREE.MeshStandardMaterial({ color: '#2dd4bf', emissive: '#0d9488', emissiveIntensity: 0.5 });
  const socStrip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 0.06), socStripMat);
  socStrip.position.set(0, 0.88, 0.66);
  socStrip.userData.preserveEmissive = true;
  bessGroup.add(socStrip);
  tagPart(bessGroup, 'mg-bess', pickables);
  group.add(bessGroup);

  // 4. Campus Load Building
  const loadGroup = new THREE.Group();
  loadGroup.position.set(3.2, 0.14, 1.6);
  const bldg = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.0, 1.9),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 }),
  );
  bldg.position.y = 1.0;
  loadGroup.add(bldg);
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(2.58, 0.18, 2.08),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
  );
  roof.position.y = 2.08;
  loadGroup.add(roof);
  const winMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.35 });
  for (let wy = 0; wy < 2; wy++) {
    for (let wx = -1; wx <= 1; wx++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 0.05), winMat);
      w.position.set(wx * 0.68, 0.65 + wy * 0.72, 0.96);
      w.userData.preserveEmissive = true;
      loadGroup.add(w);
    }
  }
  tagPart(loadGroup, 'mg-load', pickables);
  group.add(loadGroup);

  // 5. Utility Substation & Tie Breaker
  const subGroup = new THREE.Group();
  subGroup.position.set(-3.9, 0.14, 2.1);
  const xfmr = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.05, 0.95),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.4 }),
  );
  xfmr.position.y = 0.525;
  subGroup.add(xfmr);
  const breakerMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', emissive: '#1d4ed8', emissiveIntensity: 0.45 });
  const breakerLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), breakerMat);
  breakerLamp.position.set(0, 1.25, 0);
  breakerLamp.userData.preserveEmissive = true;
  subGroup.add(breakerLamp);
  tagPart(subGroup, 'mg-substation', pickables);
  group.add(subGroup);

  // Central AC Bus Hub & Animated Energy Conduit Pulses
  const busHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.62, 0.25, 24),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.3, metalness: 0.5 }),
  );
  busHub.position.set(0, 0.26, 0);
  busHub.userData.noHighlight = true;
  group.add(busHub);

  const conduitPaths = [
    { from: [-3.8, 0.24, -2.0], to: [0, 0.24, 0], color: '#0d9488', key: 'wind' },
    { from: [-1.1, 0.24, 1.9], to: [0, 0.24, 0], color: '#d97706', key: 'pv' },
    { from: [2.0, 0.24, -1.8], to: [0, 0.24, 0], color: '#0284c7', key: 'batt' },
    { from: [0, 0.24, 0], to: [3.2, 0.24, 1.6], color: '#1e293b', key: 'load' },
    { from: [-3.9, 0.24, 2.1], to: [0, 0.24, 0], color: '#64748b', key: 'grid' },
  ];

  const pulseSpheres: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; key: string; offset: number }[] = [];
  for (const cp of conduitPaths) {
    const f = new THREE.Vector3(...(cp.from as [number, number, number]));
    const t = new THREE.Vector3(...(cp.to as [number, number, number]));
    const curve = new THREE.LineCurve3(f, t);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 1, 0.055, 8, false),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5, metalness: 0.5 }),
    );
    tube.userData.noHighlight = true;
    group.add(tube);

    for (let k = 0; k < 3; k++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 12),
        new THREE.MeshBasicMaterial({ color: cp.color }),
      );
      p.userData.noHighlight = true;
      group.add(p);
      pulseSpheres.push({ mesh: p, from: f, to: t, key: cp.key, offset: k / 3 });
    }
  }

  const setHighlight = makeHighlightHelper(group);
  const _p = new THREE.Vector3();

  return {
    group,
    defaultCameraPos: [8.8, 7.6, 10.6],
    defaultTarget: [0, 0.9, 0.1],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, _cutaway, showFlows) => {
      const wPow = signals.windKW ?? 100;
      miniRotor.rotation.z -= dt * (0.4 + (wPow / 350) * 5.2);

      const soc = THREE.MathUtils.clamp(signals.soc ?? 0.5, 0, 1);
      socStrip.scale.x = Math.max(0.08, soc);
      socStripMat.color.set(soc < 0.2 ? '#dc2626' : '#2dd4bf');

      const tripped = (signals.gridTripped ?? 0) > 0.5;
      breakerMat.color.set(tripped ? '#dc2626' : '#1d4ed8');
      breakerMat.emissive.copy(breakerMat.color);

      for (const ps of pulseSpheres) {
        let active = showFlows;
        let dir = 1;
        let spd = 0.5;
        if (ps.key === 'wind') {
          active = showFlows && wPow > 2;
          spd = 0.3 + wPow / 450;
        } else if (ps.key === 'pv') {
          active = showFlows && (signals.pvKW ?? 0) > 2;
          spd = 0.3 + (signals.pvKW ?? 0) / 400;
        } else if (ps.key === 'batt') {
          const bp = signals.battPowerKW ?? 0;
          active = showFlows && Math.abs(bp) > 2;
          dir = bp >= 0 ? 1 : -1;
          spd = 0.25 + Math.abs(bp) / 350;
        } else if (ps.key === 'grid') {
          const gp = signals.gridPowerKW ?? 0;
          active = showFlows && !tripped && Math.abs(gp) > 2;
          dir = gp >= 0 ? 1 : -1;
          spd = 0.25 + Math.abs(gp) / 450;
        } else if (ps.key === 'load') {
          active = showFlows;
          spd = 0.3 + (signals.loadKW ?? 200) / 700;
        }
        ps.mesh.visible = active;
        if (active) {
          let u = (ps.offset + elapsedSec * spd) % 1;
          if (dir < 0) u = 1 - u;
          _p.lerpVectors(ps.from, ps.to, u);
          ps.mesh.position.copy(_p);
          ps.mesh.position.y = 0.34;
        }
      }
    },
  };
}

// =========================================================================
// 5. HYDROELECTRIC STATION (Dam + Reservoir + Penstock + Cutaway Powerhouse)
// =========================================================================
function buildHydro(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 11.5, 5.8);

  // Concrete Gravity Dam & Reservoir
  const damGroup = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 });
  const damWall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.4, 4.8), concMat);
  damWall.position.set(-3.4, 2.2, 0);
  damGroup.add(damWall);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 4.85), concMat);
  crest.position.set(-2.65, 4.55, 0);
  damGroup.add(crest);

  // Reservoir Water Volume
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#0284c7',
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.72,
    clearcoat: 0.6,
  });
  const water = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, 4.55), waterMat);
  water.position.set(-4.95, 1.8, 0);
  damGroup.add(water);
  tagPart(damGroup, 'dam-reservoir', pickables);
  group.add(damGroup);

  // Sloped Steel Penstock
  const pipeGroup = new THREE.Group();
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.1, 3.1, 0),
    new THREE.Vector3(-1.3, 2.8, 0),
    new THREE.Vector3(1.6, 0.95, 0),
    new THREE.Vector3(2.8, 0.95, 0),
  ]);
  const pipeMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.82, roughness: 0.28 });
  const penstock = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 32, 0.42, 20, false), pipeMat);
  pipeGroup.add(penstock);
  // Concrete saddle supports
  for (const sx of [-0.6, 0.7]) {
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.45, sx < 0 ? 2.1 : 1.15, 0.95), concMat);
    saddle.position.set(sx, sx < 0 ? 1.05 : 0.57, 0);
    pipeGroup.add(saddle);
  }
  tagPart(pipeGroup, 'penstock', pickables);
  group.add(pipeGroup);

  // Powerhouse & Cutaway Francis Turbine
  const houseGroup = new THREE.Group();
  const houseShellMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    roughness: 0.4,
    metalness: 0.15,
    transparent: true,
    opacity: 1,
  });
  const houseBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 3.1), concMat);
  houseBase.position.set(3.4, 0.25, 0);
  houseGroup.add(houseBase);
  const houseWalls = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.8), houseShellMat);
  houseWalls.position.set(3.4, 1.6, 0);
  houseGroup.add(houseWalls);
  const runnerPivot = new THREE.Group();
  runnerPivot.position.set(3.4, 1.0, 0);
  const runnerHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.42, 0.48, 20),
    new THREE.MeshStandardMaterial({ color: '#0d9488', metalness: 0.78, roughness: 0.26 }),
  );
  runnerPivot.add(runnerHub);
  for (let i = 0; i < 8; i++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.4, 0.08),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }),
    );
    const ang = (i / 8) * Math.PI * 2;
    blade.position.set(Math.cos(ang) * 0.58, 0, Math.sin(ang) * 0.58);
    blade.rotation.y = -ang + 0.4;
    runnerPivot.add(blade);
  }
  const genStator = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.65, 0.72, 24),
    new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.85, roughness: 0.25 }),
  );
  genStator.position.set(0, 1.0, 0);
  runnerPivot.add(genStator);
  // Spiral scroll case & torque shaft coupler inside powerhouse
  const scrollCase = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.2, 12, 28),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.34, transparent: true, opacity: 0.55 }),
  );
  scrollCase.rotation.x = Math.PI / 2;
  scrollCase.position.set(3.4, 0.96, 0);
  houseGroup.add(scrollCase);
  houseGroup.add(runnerPivot);
  tagPart(houseGroup, 'turbine-house', pickables);
  group.add(houseGroup);

  // Tailrace channel
  const tailrace = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.25, 2.2),
    new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.16, transparent: true, opacity: 0.75 }),
  );
  tailrace.position.set(5.4, 0.125, 0);
  tailrace.userData.noHighlight = true;
  group.add(tailrace);

  // Animated flow spheres along penstock & tailrace discharge
  const flowDots: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    d.userData.noHighlight = true;
    group.add(d);
    flowDots.push(d);
  }
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.4, 0.82, 0),
    new THREE.Vector3(3.85, 0.26, 0),
    new THREE.Vector3(6.2, 0.24, 0),
  ]);
  const tailDots = createCurveFlowDots(group, tailCurve, 5, '#7dd3fc', 0.11);

  const setHighlight = makeHighlightHelper(group);
  let visualRunnerAngle = 0;
  let lastRunnerElapsed = 0;
  let lastRunnerSig = -1;

  return {
    group,
    defaultCameraPos: [7.4, 5.4, 10.6],
    defaultTarget: [0.3, 1.8, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const sigAngle = signals.runnerAngle ?? 0;
      const simDt = Math.max(0, elapsedSec - lastRunnerElapsed);
      lastRunnerElapsed = elapsedSec;
      if (simDt > 0) {
        const rate = 0.6 + (signals.flowNorm ?? 0.6) * 4.2;
        visualRunnerAngle = (visualRunnerAngle + rate * simDt) % (Math.PI * 2);
      } else if (Math.abs(sigAngle - lastRunnerSig) > 1e-4) {
        visualRunnerAngle = sigAngle;
      }
      lastRunnerSig = sigAngle;
      runnerPivot.rotation.y = visualRunnerAngle;

      const hammer = (signals.hammerActive ?? 0) > 0.5;
      const blocked = (signals.blockageActive ?? 0) > 0.5;
      pipeMat.color.set(hammer ? '#dc2626' : blocked ? '#d97706' : '#475569');
      penstock.position.x = hammer ? Math.sin(elapsedSec * 40) * 0.04 : 0;

      // Head level visual scaling
      const hScale = THREE.MathUtils.clamp(signals.headScale ?? 1, 0.45, 1.25);
      water.scale.y = THREE.MathUtils.damp(water.scale.y, hScale * 0.85, 4, dt);
      water.position.y = (3.6 * water.scale.y) / 2;

      houseShellMat.opacity = THREE.MathUtils.damp(houseShellMat.opacity, cutaway ? 0.18 : 1.0, 6, dt);
      houseShellMat.depthWrite = !cutaway;

      const flowSpeed = Math.max(0.1, (signals.flowNorm ?? 0.6) * 0.65);
      for (let i = 0; i < flowDots.length; i++) {
        const d = flowDots[i];
        d.visible = showFlows;
        if (showFlows) {
          const u = (elapsedSec * flowSpeed + i / flowDots.length) % 1;
          pipeCurve.getPointAt(u, d.position);
          d.position.y += 0.48;
          (d.material as THREE.MeshBasicMaterial).color.set(hammer ? '#ef4444' : blocked ? '#f59e0b' : '#38bdf8');
        }
      }
      updateCurveFlowDots(tailDots, elapsedSec, flowSpeed * 1.1, showFlows);
    },
  };
}

// =========================================================================
// 6. HEAT PUMP (Evaporator + Fan + Compressor + Condenser + TXV Loop)
// =========================================================================
function buildHeatPump(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 8.6, 4.4);

  const skid = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 0.18, 2.8),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6, metalness: 0.5 }),
  );
  skid.position.y = 0.09;
  skid.userData.noHighlight = true;
  group.add(skid);

  // Evaporator Coil + Axial Fan
  const evapGroup = new THREE.Group();
  const evapMat = new THREE.MeshStandardMaterial({ color: '#0d9488', metalness: 0.65, roughness: 0.35 });
  const evapBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 1.8), evapMat);
  evapBody.position.set(-2.3, 1.18, 0);
  evapGroup.add(evapBody);
  const fanPivot = new THREE.Group();
  fanPivot.position.set(-3.1, 1.25, 0);
  for (let i = 0; i < 5; i++) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.62, 0.18),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }),
    );
    bl.position.y = 0.36;
    const sp = new THREE.Group();
    sp.rotation.x = (i / 5) * Math.PI * 2;
    sp.add(bl);
    fanPivot.add(sp);
  }
  evapGroup.add(fanPivot);
  tagPart(evapGroup, 'evaporator', pickables);
  group.add(evapGroup);

  // Scroll Compressor
  const compGroup = new THREE.Group();
  const compShellMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.78, roughness: 0.28, transparent: true, opacity: 1 });
  const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.28, 24), compShellMat);
  comp.position.set(0, 0.82, 0.55);
  compGroup.add(comp);
  const compTop = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), compShellMat);
  compTop.position.set(0, 1.46, 0.55);
  compGroup.add(compTop);
  const motorCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.8, 16),
    new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.88, roughness: 0.24 }),
  );
  motorCore.position.set(0, 0.8, 0.55);
  compGroup.add(motorCore);
  // Orbiting internal scroll vane visible during cutaway
  const scrollRotor = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.06, 10, 18),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.2 }),
  );
  scrollRotor.rotation.x = Math.PI / 2;
  scrollRotor.position.set(0, 1.32, 0.55);
  compGroup.add(scrollRotor);
  tagPart(compGroup, 'compressor', pickables);
  group.add(compGroup);

  // Plate Condenser + Insulated Buffer Tank
  const condGroup = new THREE.Group();
  const condBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.0, 1.8),
    new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.55, roughness: 0.35 }),
  );
  condBody.position.set(2.3, 1.18, 0);
  condGroup.add(condBody);
  const pipeOut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.8, 14),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
  );
  pipeOut.position.set(2.3, 2.55, 0.4);
  condGroup.add(pipeOut);
  const pipeRet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.8, 14),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.35 }),
  );
  pipeRet.position.set(2.3, 2.55, -0.4);
  condGroup.add(pipeRet);
  tagPart(condGroup, 'condenser', pickables);
  group.add(condGroup);

  // Expansion Valve (TXV)
  const txvGroup = new THREE.Group();
  const txvBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.46, 16),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.22 }),
  );
  txvBody.position.set(0, 1.9, -0.58);
  txvGroup.add(txvBody);
  const txvWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.04, 10, 20),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }),
  );
  txvWheel.rotation.x = Math.PI / 2;
  txvWheel.position.set(0, 2.22, -0.58);
  txvGroup.add(txvWheel);
  tagPart(txvGroup, 'txv', pickables);
  group.add(txvGroup);

  // Copper Refrigerant Loop Piping
  const loopCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-1.55, 0.72, 0.55),
      new THREE.Vector3(-0.55, 0.72, 0.55),
      new THREE.Vector3(0.55, 0.9, 0.55),
      new THREE.Vector3(1.55, 1.45, 0.55),
      new THREE.Vector3(1.55, 1.85, -0.58),
      new THREE.Vector3(0, 1.85, -0.58),
      new THREE.Vector3(-1.55, 1.85, -0.58),
    ],
    true,
  );
  const copperPipe = new THREE.Mesh(
    new THREE.TubeGeometry(loopCurve, 64, 0.075, 12, true),
    new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.85, roughness: 0.26 }),
  );
  copperPipe.userData.noHighlight = true;
  group.add(copperPipe);

  // Animated Refrigerant Flow Spheres (Cool teal low-pressure -> Hot orange high-pressure!)
  const flowCount = 14;
  const flowSpheres: THREE.Mesh[] = [];
  for (let i = 0; i < flowCount; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    sp.userData.noHighlight = true;
    group.add(sp);
    flowSpheres.push(sp);
  }

  // Hydronic supply/return & outdoor air inlet flow dots
  const airInCurve = new THREE.LineCurve3(new THREE.Vector3(-4.6, 1.25, 0), new THREE.Vector3(-3.15, 1.25, 0));
  const hydroOutCurve = new THREE.LineCurve3(new THREE.Vector3(2.3, 2.2, 0.4), new THREE.Vector3(2.3, 3.6, 0.4));
  const hydroRetCurve = new THREE.LineCurve3(new THREE.Vector3(2.3, 3.6, -0.4), new THREE.Vector3(2.3, 2.2, -0.4));
  const airDots = createCurveFlowDots(group, airInCurve, 4, '#2dd4bf', 0.07);
  const hydroOutDots = createCurveFlowDots(group, hydroOutCurve, 3, '#ef4444', 0.075);
  const hydroRetDots = createCurveFlowDots(group, hydroRetCurve, 3, '#2563eb', 0.075);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [5.4, 3.8, 7.6],
    defaultTarget: [0, 1.25, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      fanPivot.rotation.x += dt * 4.5;
      scrollRotor.position.x = Math.cos(elapsedSec * 14) * 0.08;
      scrollRotor.position.z = 0.55 + Math.sin(elapsedSec * 14) * 0.08;
      const frost = (signals.frostActive ?? 0) > 0.5;
      evapMat.color.lerp(_color.set(frost ? '#e2e8f0' : '#0d9488'), Math.min(1, dt * 4));

      compShellMat.opacity = THREE.MathUtils.damp(compShellMat.opacity, cutaway ? 0.25 : 1.0, 6, dt);
      compShellMat.depthWrite = !cutaway;

      const phase = signals.flowPhase ?? elapsedSec * 0.3;
      for (let i = 0; i < flowCount; i++) {
        const sp = flowSpheres[i];
        sp.visible = showFlows;
        if (showFlows) {
          const u = (phase + i / flowCount) % 1;
          loopCurve.getPointAt(u, sp.position);
          // High pressure hot side between compressor (0.18) and TXV (0.68)
          const isHot = u > 0.16 && u < 0.72;
          (sp.material as THREE.MeshBasicMaterial).color.set(isHot ? '#ef4444' : '#0ea5e9');
        }
      }
      updateCurveFlowDots(airDots, elapsedSec, 0.75, showFlows);
      updateCurveFlowDots(hydroOutDots, elapsedSec, 0.55, showFlows);
      updateCurveFlowDots(hydroRetDots, elapsedSec, 0.55, showFlows);
    },
  };
}

// =========================================================================
// 7. PEM ELECTROLYSER (Rectifier + DI Water Skid + Bipolar Stack + Gas Sep)
// =========================================================================
function buildElectrolyser(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 10.6, 5.4);

  const concMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 4.0), concMat);
  pad.position.y = 0.08;
  pad.userData.noHighlight = true;
  group.add(pad);

  // 1. AC/DC Power Rectifier Cabinet
  const rectGroup = new THREE.Group();
  const rectCab = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.35, 1.55),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.55 }),
  );
  rectCab.position.set(-3.2, 1.34, 0);
  rectGroup.add(rectCab);
  const rectTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.18, 1.6),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35 }),
  );
  rectTop.position.set(-3.2, 2.55, 0);
  rectGroup.add(rectTop);
  const rectLedMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.65 });
  const rectLed = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.05), rectLedMat);
  rectLed.position.set(-3.2, 1.92, 0.79);
  rectLed.userData.preserveEmissive = true;
  rectGroup.add(rectLed);
  // Twin DC busbars feeding the PEM stack
  const copperMat = new THREE.MeshStandardMaterial({ color: '#c2692a', metalness: 0.88, roughness: 0.24 });
  for (const bz of [-0.22, 0.22]) {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.09, 0.11), copperMat);
    bus.position.set(-1.68, 1.68, bz);
    rectGroup.add(bus);
  }
  tagPart(rectGroup, 'rectifier', pickables);
  group.add(rectGroup);

  // 2. DI Water Feed & Polishing Skid
  const waterGroup = new THREE.Group();
  const diTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 1.45, 24),
    new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.22, transparent: true, opacity: 0.78, clearcoat: 0.6 }),
  );
  diTank.position.set(-1.55, 0.9, 1.38);
  waterGroup.add(diTank);
  const diCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.58, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.28 }),
  );
  diCap.position.set(-1.55, 1.66, 1.38);
  waterGroup.add(diCap);
  const pump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.52, 16),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.72, roughness: 0.34 }),
  );
  pump.rotation.z = Math.PI / 2;
  pump.position.set(-0.75, 0.48, 1.38);
  waterGroup.add(pump);
  tagPart(waterGroup, 'water-prep', pickables);
  group.add(waterGroup);

  // 3. Cutaway PEM Bipolar Cell Stack
  const stackGroup = new THREE.Group();
  const endPlateMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.32 });
  for (const ex of [-0.95, 0.95]) {
    const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.78, 1.62), endPlateMat);
    endPlate.position.set(ex, 1.3, 0);
    stackGroup.add(endPlate);
  }
  // Tie rods spanning end plates
  const rodMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.22 });
  for (const ry of [0.62, 1.98]) {
    for (const rz of [-0.66, 0.66]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.25, 12), rodMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, ry, rz);
      stackGroup.add(rod);
    }
  }
  // Internal bipolar cells glowing subtly with current density
  const cellMats: THREE.MeshStandardMaterial[] = [];
  const plateCount = 12;
  for (let i = 0; i < plateCount; i++) {
    const cx = -0.77 + (i / (plateCount - 1)) * 1.54;
    const isMembrane = i % 2 === 1;
    const cMat = new THREE.MeshStandardMaterial({
      color: isMembrane ? '#0d9488' : '#cbd5e1',
      metalness: isMembrane ? 0.25 : 0.82,
      roughness: isMembrane ? 0.4 : 0.26,
      emissive: isMembrane ? '#0d9488' : '#000000',
      emissiveIntensity: isMembrane ? 0.25 : 0,
    });
    if (isMembrane) cellMats.push(cMat);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.48, 1.28), cMat);
    plate.position.set(cx, 1.3, 0);
    if (isMembrane) plate.userData.preserveEmissive = true;
    stackGroup.add(plate);
  }
  // Translucent protective shroud (opens during Cutaway)
  const shroudMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    roughness: 0.25,
    metalness: 0.12,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.66, 1.48), shroudMat);
  shroud.position.set(0, 1.3, 0);
  shroud.userData.noHighlight = true;
  stackGroup.add(shroud);
  // Stack steel base cradle
  const cradle = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.3, 1.75),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.4 }),
  );
  cradle.position.set(0, 0.31, 0);
  stackGroup.add(cradle);
  tagPart(stackGroup, 'pem-stack', pickables);
  group.add(stackGroup);

  // 4. H2 / O2 Phase Separators & Pressurized H2 Buffer Tank
  const sepGroup = new THREE.Group();
  const h2Sep = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 1.75, 22),
    new THREE.MeshStandardMaterial({ color: '#0d9488', metalness: 0.65, roughness: 0.3 }),
  );
  h2Sep.position.set(2.25, 1.18, 0.52);
  sepGroup.add(h2Sep);
  const o2Sep = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 1.45, 22),
    new THREE.MeshStandardMaterial({ color: '#2563eb', metalness: 0.65, roughness: 0.3 }),
  );
  o2Sep.position.set(2.25, 1.03, -0.62);
  sepGroup.add(o2Sep);
  // Pressurized horizontal H2 buffer vessel
  const bufferMat = new THREE.MeshPhysicalMaterial({ color: '#f1f5f9', roughness: 0.28, metalness: 0.35, clearcoat: 0.5 });
  const h2Tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.35, 10, 22), bufferMat);
  h2Tank.position.set(3.45, 1.35, 0.25);
  sepGroup.add(h2Tank);
  const tankBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 0.18, 22),
    new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.35 }),
  );
  tankBand.position.set(3.45, 1.35, 0.25);
  sepGroup.add(tankBand);
  tagPart(sepGroup, 'gas-sep', pickables);
  group.add(sepGroup);

  // Piping curves & animated H2O / H2 / O2 flow spheres
  const h2oCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.55, 0.55, 1.38),
    new THREE.Vector3(-0.35, 0.52, 1.2),
    new THREE.Vector3(-0.35, 0.9, 0.65),
  ]);
  const h2Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 1.68, 0.35),
    new THREE.Vector3(1.65, 1.85, 0.52),
    new THREE.Vector3(2.25, 1.98, 0.52),
    new THREE.Vector3(3.45, 1.92, 0.25),
  ]);
  const o2Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 1.55, -0.35),
    new THREE.Vector3(1.65, 1.62, -0.62),
    new THREE.Vector3(2.25, 1.72, -0.62),
  ]);

  const pipeMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.28 });
  for (const c of [h2oCurve, h2Curve, o2Curve]) {
    const p = new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.055, 10, false), pipeMat);
    p.userData.noHighlight = true;
    group.add(p);
  }

  const flowItems: { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number; baseSpeed: number }[] = [];
  const mkDots = (curve: THREE.CatmullRomCurve3, color: string, count: number, baseSpeed: number) => {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), new THREE.MeshBasicMaterial({ color }));
      m.userData.noHighlight = true;
      group.add(m);
      flowItems.push({ mesh: m, curve, offset: i / count, baseSpeed });
    }
  };
  mkDots(h2oCurve, '#0ea5e9', 4, 0.45);
  mkDots(h2Curve, '#14b8a6', 5, 0.6);
  mkDots(o2Curve, '#3b82f6', 4, 0.5);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.8, 4.4, 8.6],
    defaultTarget: [0.1, 1.2, 0.1],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const curNorm = THREE.MathUtils.clamp(signals.currentNorm ?? 0.6, 0, 1);
      const h2Norm = THREE.MathUtils.clamp(signals.h2FlowNorm ?? 0.5, 0.05, 1);
      const starve = (signals.starve ?? 0) > 0.5;
      const aged = (signals.aged ?? 0) > 0.5;

      // Stack glow intensifies with current density, shifts amber/red on faults
      _color.set(starve ? '#dc2626' : aged ? '#d97706' : '#0d9488');
      for (const cm of cellMats) {
        cm.color.lerp(_color, Math.min(1, dt * 5));
        cm.emissive.copy(cm.color);
        cm.emissiveIntensity = starve ? 0.65 + 0.35 * Math.sin(elapsedSec * 8) : 0.18 + curNorm * 0.62;
      }

      rectLedMat.color.set(starve ? '#dc2626' : aged ? '#d97706' : '#38bdf8');
      rectLedMat.emissive.copy(rectLedMat.color);

      shroudMat.opacity = THREE.MathUtils.damp(shroudMat.opacity, cutaway ? 0.1 : 0.55, 6, dt);

      const speedMult = starve ? 0.25 : 0.45 + h2Norm * 1.1;
      for (const fi of flowItems) {
        fi.mesh.visible = showFlows;
        if (showFlows) {
          const u = (fi.offset + elapsedSec * fi.baseSpeed * speedMult) % 1;
          fi.curve.getPointAt(u, fi.mesh.position);
        }
      }
    },
  };
}

// =========================================================================
// 8. STEAM RANKINE POWER PLANT (Boiler + HP/LP Turbine + Cooling Tower)
// =========================================================================
function buildSteamPlant(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 12.2, 6.2);

  const concMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.18, 4.6), concMat);
  pad.position.y = 0.09;
  pad.userData.noHighlight = true;
  group.add(pad);

  // 1. Steam Generator / Boiler (shows supercritical glow when P > 220.64 bar)
  const boilerGroup = new THREE.Group();
  const boilerShellMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.55,
    roughness: 0.45,
    transparent: true,
    opacity: 1,
  });
  const boilerBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, 2.3), boilerShellMat);
  boilerBody.position.set(-3.2, 1.98, 0);
  boilerGroup.add(boilerBody);
  // Furnace glow core (visible through cutaway or window)
  const furnaceMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#ea580c',
    emissiveIntensity: 0.8,
  });
  const furnaceCore = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 1.5), furnaceMat);
  furnaceCore.position.set(-3.2, 1.55, 0);
  furnaceCore.userData.preserveEmissive = true;
  boilerGroup.add(furnaceCore);
  // Front inspection band
  const boilerWindow = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.55, 0.08), furnaceMat);
  boilerWindow.position.set(-3.2, 1.45, 1.15);
  boilerWindow.userData.preserveEmissive = true;
  boilerGroup.add(boilerWindow);
  // Steam drum on top (hidden/muted visually when supercritical once-through)
  const steamDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 2.2, 20),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.28 }),
  );
  steamDrum.rotation.z = Math.PI / 2;
  steamDrum.position.set(-3.2, 3.95, 0);
  boilerGroup.add(steamDrum);
  // Flue exhaust stack
  const stack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.44, 2.8, 18),
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55 }),
  );
  stack.position.set(-4.35, 3.1, -0.85);
  boilerGroup.add(stack);
  tagPart(boilerGroup, 'boiler', pickables);
  group.add(boilerGroup);

  // 2. Multi-Stage Steam Turbine & Synchronous Generator
  const turbGroup = new THREE.Group();
  const turbPedestal = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 2.2), concMat);
  turbPedestal.position.set(0.25, 0.6, 0);
  turbGroup.add(turbPedestal);

  const turbShellMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    roughness: 0.3,
    metalness: 0.35,
    transparent: true,
    opacity: 0.88,
  });
  const hpShell = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 1.05, 24), turbShellMat);
  hpShell.rotation.z = Math.PI / 2;
  hpShell.position.set(-0.65, 1.48, 0);
  turbGroup.add(hpShell);
  const lpShell = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.84, 1.25, 24), turbShellMat);
  lpShell.rotation.z = Math.PI / 2;
  lpShell.position.set(0.58, 1.48, 0);
  turbGroup.add(lpShell);

  // Spinning rotor shaft & staged blade discs (revealed in Cutaway!)
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(-0.05, 1.48, 0);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 3.05, 16),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.92, roughness: 0.18 }),
  );
  shaft.rotation.z = Math.PI / 2;
  rotorPivot.add(shaft);
  const bladeDiscMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.22 });
  for (const [dx, r] of [[-0.9, 0.36], [-0.55, 0.42], [0.15, 0.54], [0.6, 0.66], [1.0, 0.72]] as [number, number][]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 16), bladeDiscMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = dx;
    rotorPivot.add(disc);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, r * 1.95, 0.08), bladeDiscMat);
    fin.position.x = dx;
    rotorPivot.add(fin);
  }
  turbGroup.add(rotorPivot);

  // Copper synchronous generator housing at end of shaft
  const genBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.52, 0.85, 22),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.5, roughness: 0.34 }),
  );
  genBody.rotation.z = Math.PI / 2;
  genBody.position.set(1.62, 1.48, 0);
  turbGroup.add(genBody);
  tagPart(turbGroup, 'steam-turbine', pickables);
  group.add(turbGroup);

  // 3. Condenser & Hyperbolic Cooling Tower (LatheGeometry)
  const towerGroup = new THREE.Group();
  const condenser = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.92, 1.65),
    new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.45, roughness: 0.38 }),
  );
  condenser.position.set(2.5, 0.64, 0);
  towerGroup.add(condenser);

  const hyperPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18; // 0 bottom -> 1 top
    const y = t * 4.2;
    const r = 0.95 + Math.pow(t - 0.72, 2) * 1.45;
    hyperPts.push(new THREE.Vector2(r, y));
  }
  const towerMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const coolingTower = new THREE.Mesh(new THREE.LatheGeometry(hyperPts, 32), towerMat);
  coolingTower.position.set(3.85, 0.25, 0);
  towerGroup.add(coolingTower);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.06, 8, 32),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(3.85, 4.45, 0);
  towerGroup.add(rim);
  tagPart(towerGroup, 'cooling-tower', pickables);
  group.add(towerGroup);

  // Closed Rankine Steam -> Condensate Loop piping
  const steamLoop = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-2.0, 3.25, 0),
      new THREE.Vector3(-1.1, 3.25, 0),
      new THREE.Vector3(-0.7, 2.05, 0),
      new THREE.Vector3(0.6, 2.15, 0),
      new THREE.Vector3(2.2, 1.05, 0.7),
      new THREE.Vector3(2.2, 0.45, 1.25),
      new THREE.Vector3(-2.0, 0.45, 1.25),
    ],
    true,
  );
  const loopPipe = new THREE.Mesh(
    new THREE.TubeGeometry(steamLoop, 48, 0.085, 12, true),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.78, roughness: 0.28 }),
  );
  loopPipe.userData.noHighlight = true;
  group.add(loopPipe);

  const flowDots: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
    sp.userData.noHighlight = true;
    group.add(sp);
    flowDots.push(sp);
  }

  // Subtle rising steam plume spheres above cooling tower
  const plumeSpheres: THREE.Mesh[] = [];
  const plumeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.45, depthWrite: false });
  for (let i = 0; i < 5; i++) {
    const pl = new THREE.Mesh(new THREE.SphereGeometry(0.42 + i * 0.14, 14, 12), plumeMat);
    pl.userData.noHighlight = true;
    group.add(pl);
    plumeSpheres.push(pl);
  }

  const setHighlight = makeHighlightHelper(group);
  let visualSteamAngle = 0;
  let lastSteamElapsed = 0;
  let lastSteamSig = -1;

  return {
    group,
    defaultCameraPos: [8.4, 5.6, 10.6],
    defaultTarget: [0.3, 1.8, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const sigAngle = signals.rotorAngle ?? 0;
      const simDt = Math.max(0, elapsedSec - lastSteamElapsed);
      lastSteamElapsed = elapsedSec;
      if (simDt > 0) {
        const rate = 1.8 + (signals.flowSpeed ?? 0.5) * 6.0;
        visualSteamAngle = (visualSteamAngle + rate * simDt) % (Math.PI * 2);
      } else if (Math.abs(sigAngle - lastSteamSig) > 1e-4) {
        visualSteamAngle = sigAngle;
      }
      lastSteamSig = sigAngle;
      rotorPivot.rotation.x = visualSteamAngle;

      const superCrit = (signals.supercritical ?? 0) > 0.5;
      const fouled = (signals.fouled ?? 0) > 0.5;
      const tempNorm = THREE.MathUtils.clamp(signals.tempNorm ?? 0.5, 0, 1);

      steamDrum.visible = !superCrit;
      furnaceMat.color.set(superCrit ? '#fbbf24' : '#f97316');
      furnaceMat.emissive.set(superCrit ? '#f59e0b' : '#ea580c');
      furnaceMat.emissiveIntensity = 0.45 + tempNorm * 0.85;

      boilerShellMat.opacity = THREE.MathUtils.damp(boilerShellMat.opacity, cutaway ? 0.24 : 1.0, 6, dt);
      boilerShellMat.depthWrite = !cutaway;
      turbShellMat.opacity = THREE.MathUtils.damp(turbShellMat.opacity, cutaway ? 0.2 : 0.9, 6, dt);
      turbShellMat.depthWrite = !cutaway;

      const flowSpeed = 0.22 + (signals.flowSpeed ?? 0.5) * 0.45;
      for (let i = 0; i < flowDots.length; i++) {
        const sp = flowDots[i];
        sp.visible = showFlows;
        if (showFlows) {
          const u = (elapsedSec * flowSpeed + i / flowDots.length) % 1;
          steamLoop.getPointAt(u, sp.position);
          const isHot = u < 0.52;
          (sp.material as THREE.MeshBasicMaterial).color.set(isHot ? (superCrit ? '#f59e0b' : '#ef4444') : '#0ea5e9');
        }
      }

      plumeMat.color.set(fouled ? '#fde68a' : '#f8fafc');
      for (let i = 0; i < plumeSpheres.length; i++) {
        const pl = plumeSpheres[i];
        pl.visible = showFlows;
        if (showFlows) {
          const u = (elapsedSec * 0.28 + i / plumeSpheres.length) % 1;
          pl.position.set(3.85 + Math.sin(elapsedSec + i) * 0.18, 4.6 + u * 2.2, Math.cos(elapsedSec * 0.7 + i) * 0.14);
          pl.scale.setScalar(0.65 + u * 0.9);
        }
      }
    },
  };
}

// =========================================================================
// 9. PEM FUEL CELL (Type IV H2 Tanks + Cutaway Stack + Liquid Radiator)
// =========================================================================
function buildFuelCell(tex: ProceduralTextureSet): SceneHandle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  addContactShadow(group, tex.contactShadow, 9.8, 4.8);

  const skid = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 0.18, 3.3),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55, metalness: 0.5 }),
  );
  skid.position.y = 0.09;
  skid.userData.noHighlight = true;
  group.add(skid);

  // 1. Composite Type IV Hydrogen Cylinder Bank
  const tankGroup = new THREE.Group();
  const carbonMat = new THREE.MeshPhysicalMaterial({ color: '#1e293b', roughness: 0.34, metalness: 0.25, clearcoat: 0.4 });
  const tealBandMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.35 });
  for (const tz of [-0.62, 0.0, 0.62]) {
    const cyl = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.55, 10, 20), carbonMat);
    cyl.position.set(-2.85, 1.25, tz);
    tankGroup.add(cyl);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.16, 20), tealBandMat);
    band.position.set(-2.85, 1.48, tz);
    tankGroup.add(band);
  }
  const manifold = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.18, 1.55),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.24 }),
  );
  manifold.position.set(-2.85, 2.38, 0);
  tankGroup.add(manifold);
  tagPart(tankGroup, 'h2-tanks', pickables);
  group.add(tankGroup);

  // 2. Cutaway PEM Fuel Cell Stack
  const stackGroup = new THREE.Group();
  const cradle = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.32, 1.75),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.72, roughness: 0.35 }),
  );
  cradle.position.set(0, 0.34, 0);
  stackGroup.add(cradle);

  const endMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.78, roughness: 0.3 });
  for (const ex of [-1.06, 1.06]) {
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.72, 1.52), endMat);
    ep.position.set(ex, 1.32, 0);
    stackGroup.add(ep);
  }

  const membraneMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 14; i++) {
    const x = -0.84 + (i / 13) * 1.68;
    const isCell = i % 2 === 0;
    const mat = new THREE.MeshStandardMaterial({
      color: isCell ? '#1d4ed8' : '#cbd5e1',
      metalness: isCell ? 0.3 : 0.85,
      roughness: isCell ? 0.38 : 0.22,
      emissive: isCell ? '#1d4ed8' : '#000000',
      emissiveIntensity: isCell ? 0.25 : 0,
    });
    if (isCell) membraneMats.push(mat);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.44, 1.24), mat);
    plate.position.set(x, 1.32, 0);
    if (isCell) plate.userData.preserveEmissive = true;
    stackGroup.add(plate);
  }

  const stackShroudMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    roughness: 0.26,
    metalness: 0.14,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const stackShroud = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.6, 1.42), stackShroudMat);
  stackShroud.position.set(0, 1.32, 0);
  stackShroud.userData.noHighlight = true;
  stackGroup.add(stackShroud);
  tagPart(stackGroup, 'fc-stack', pickables);
  group.add(stackGroup);

  // 3. Liquid Radiator & Cooling Fan Skid
  const radGroup = new THREE.Group();
  const radBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.85, 1.85),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.35 }),
  );
  radBody.position.set(2.75, 1.12, 0);
  radGroup.add(radBody);
  const fanPivot = new THREE.Group();
  fanPivot.position.set(3.38, 1.18, 0);
  for (let i = 0; i < 6; i++) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.56, 0.16),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
    );
    bl.position.y = 0.32;
    const sp = new THREE.Group();
    sp.rotation.x = (i / 6) * Math.PI * 2;
    sp.add(bl);
    fanPivot.add(sp);
  }
  radGroup.add(fanPivot);
  tagPart(radGroup, 'radiator', pickables);
  group.add(radGroup);

  // H2 Supply & Coolant Rejection Piping
  const h2Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.85, 2.38, 0),
    new THREE.Vector3(-1.85, 2.38, 0),
    new THREE.Vector3(-1.05, 1.72, 0),
  ]);
  const heatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.05, 1.62, 0.45),
    new THREE.Vector3(1.85, 1.62, 0.45),
    new THREE.Vector3(2.2, 1.48, 0.45),
  ]);
  const retCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.2, 0.85, -0.45),
    new THREE.Vector3(1.65, 0.85, -0.45),
    new THREE.Vector3(1.05, 0.85, -0.45),
  ]);

  const pipeMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.82, roughness: 0.25 });
  for (const c of [h2Curve, heatCurve, retCurve]) {
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.055, 10, false), pipeMat);
    pipe.userData.noHighlight = true;
    group.add(pipe);
  }

  const flowItems: { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }[] = [];
  const mkFlow = (curve: THREE.CatmullRomCurve3, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), new THREE.MeshBasicMaterial({ color }));
      m.userData.noHighlight = true;
      group.add(m);
      flowItems.push({ mesh: m, curve, offset: i / count });
    }
  };
  mkFlow(h2Curve, '#14b8a6', 4);
  mkFlow(heatCurve, '#ef4444', 4);
  mkFlow(retCurve, '#38bdf8', 3);

  const setHighlight = makeHighlightHelper(group);

  return {
    group,
    defaultCameraPos: [6.4, 4.1, 8.2],
    defaultTarget: [0, 1.15, 0],
    pickables,
    setHighlight,
    update: (signals, elapsedSec, dt, cutaway, showFlows) => {
      const curNorm = THREE.MathUtils.clamp(signals.currentNorm ?? 0.5, 0, 1);
      const flooded = (signals.flooded ?? 0) > 0.5;
      fanPivot.rotation.x += dt * (2.5 + curNorm * 6.5);

      _color.set(flooded ? '#dc2626' : curNorm > 0.78 ? '#d97706' : '#1d4ed8');
      for (const mm of membraneMats) {
        mm.color.lerp(_color, Math.min(1, dt * 5));
        mm.emissive.copy(mm.color);
        mm.emissiveIntensity = flooded ? 0.55 + 0.35 * Math.sin(elapsedSec * 9) : 0.2 + curNorm * 0.55;
      }

      stackShroudMat.opacity = THREE.MathUtils.damp(stackShroudMat.opacity, cutaway ? 0.1 : 0.5, 6, dt);

      const flowSpeed = 0.28 + curNorm * 0.65;
      for (const fi of flowItems) {
        fi.mesh.visible = showFlows;
        if (showFlows) {
          const u = (fi.offset + elapsedSec * flowSpeed) % 1;
          fi.curve.getPointAt(u, fi.mesh.position);
        }
      }
    },
  };
}

export function buildEnergySystemScene(id: SystemId, tex: ProceduralTextureSet): SceneHandle {
  switch (id) {
    case 'wind':
      return buildWindTurbine(tex);
    case 'solar-pv':
      return buildSolarPV(tex);
    case 'battery':
      return buildBattery(tex);
    case 'microgrid':
      return buildMicrogrid(tex);
    case 'hydro':
      return buildHydro(tex);
    case 'heat-pump':
      return buildHeatPump(tex);
    case 'electrolyser':
      return buildElectrolyser(tex);
    case 'steam-plant':
      return buildSteamPlant(tex);
    case 'fuel-cell':
      return buildFuelCell(tex);
    // Renewables (Phases 3–4)
    case 'wind-farm':
      return buildWindFarm(tex);
    case 'csp':
      return buildCSP(tex);
    case 'geothermal':
      return buildGeothermal(tex);
    case 'tidal':
      return buildTidal(tex);
    case 'wave':
      return buildWave(tex);
    case 'biomass':
      return buildBiomass(tex);
    // Thermal & Nuclear (Phases 3–5)
    case 'gas-turbine':
      return buildGasTurbine(tex);
    case 'ic-engine':
      return buildICEngine(tex);
    case 'chp-orc':
      return buildChpOrc(tex);
    case 'nuclear':
      return buildNuclear(tex);
    case 'fusion':
      return buildFusion(tex);
    // Storage & Fuels (Phases 2–4)
    case 'pumped-hydro':
      return buildPumpedHydro(tex);
    case 'flywheel':
      return buildFlywheel(tex);
    case 'supercapacitor':
      return buildSupercapacitor(tex);
    case 'thermal-storage':
      return buildThermalStorage(tex);
    case 'flow-battery':
      return buildFlowBattery(tex);
    case 'synfuels':
      return buildSynfuels(tex);
    // Networks, Conversion & Demand (Phases 3–5)
    case 'transmission-grid':
      return buildTransmissionGrid(tex);
    case 'building-ev':
      return buildBuildingEv(tex);
    case 'district-heating':
      return buildDistrictHeating(tex);
    case 'energy-planning':
      return buildEnergyPlanning(tex);
  }
}
