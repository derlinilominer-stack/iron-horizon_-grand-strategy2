import * as THREE from 'three';
import { UnitSpec } from './types';

export interface UnitVisualRig {
  root: THREE.Group;
  turretPivot?: THREE.Group;
  barrelPivot?: THREE.Group;
  rotorPivot?: THREE.Group;
  tailRotorPivot?: THREE.Group;
  selectionRing: THREE.Mesh;
  proxyMesh: THREE.Mesh;
}

const _matCache = new Map<string, THREE.Material>();
const _geoCache = new Map<string, THREE.BufferGeometry>();

function getMat(key: string, factory: () => THREE.Material): THREE.Material {
  let m = _matCache.get(key);
  if (!m) {
    m = factory();
    _matCache.set(key, m);
  }
  return m;
}

function getGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = _geoCache.get(key);
  if (!g) {
    g = factory();
    _geoCache.set(key, g);
  }
  return g;
}

function createExtrudedTankHullGeo(length: number, width: number, height: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hl = length * 0.5;
  // Side profile in X-Y (X = Z forward, Y = Up)
  shape.moveTo(-hl * 0.92, 0.28);
  shape.lineTo(hl * 0.82, 0.28); // bottom hull
  shape.lineTo(hl, 0.62); // lower glacis
  shape.lineTo(hl * 0.56, height); // sloped upper glacis
  shape.lineTo(-hl * 0.72, height); // turret deck
  shape.lineTo(-hl * 0.98, height * 0.82); // rear engine louver slope
  shape.lineTo(-hl * 0.98, 0.42);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  // Extrude is along +Z; rotate so profile X -> +Z (forward), extrusion Z -> X (width)
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function createNatoTurretGeo(w: number, h: number, l: number): THREE.BufferGeometry {
  // Angular wedge composite turret (M1A1 / Leopard 2A4)
  const shape = new THREE.Shape();
  const hw = w * 0.5;
  const hl = l * 0.5;
  shape.moveTo(-hw * 0.78, -hl); // rear bustle left
  shape.lineTo(hw * 0.78, -hl); // rear bustle right
  shape.lineTo(hw, -hl * 0.15); // mid cheek right
  shape.lineTo(hw * 0.65, hl * 0.85); // sloped cheek right
  shape.lineTo(hw * 0.26, hl); // mantlet right
  shape.lineTo(-hw * 0.26, hl); // mantlet left
  shape.lineTo(-hw * 0.65, hl * 0.85); // sloped cheek left
  shape.lineTo(-hw, -hl * 0.15); // mid cheek left
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.09,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHeliFuselageGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-3.2, 0.25);
  shape.lineTo(2.4, 0.0);
  shape.lineTo(3.6, 0.48); // chin
  shape.lineTo(2.9, 1.05); // nose
  shape.lineTo(1.2, 1.65); // upper canopy brow
  shape.lineTo(-1.4, 1.55); // engine cowling
  shape.lineTo(-3.2, 0.85);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.35,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.675, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createUnitVisual(spec: UnitSpec, castShadow: boolean): UnitVisualRig {
  const root = new THREE.Group();
  const isNato = spec.faction === 'NATO';

  const armorHex = isNato
    ? spec.nationCode === 'FRG'
      ? 0x525d42
      : 0x62674c
    : 0x3f4e33;
  const darkTrimHex = isNato ? 0x383e31 : 0x2c3624;
  const factionHex = isNato ? 0x38bdf8 : 0xef4444;

  const armorMat = getMat(`armor_${spec.faction}_${spec.nationCode}`, () =>
    new THREE.MeshStandardMaterial({
      color: armorHex,
      roughness: 0.62,
      metalness: 0.26,
    }),
  );
  const trimMat = getMat(`trim_${spec.faction}`, () =>
    new THREE.MeshStandardMaterial({
      color: darkTrimHex,
      roughness: 0.74,
      metalness: 0.2,
    }),
  );
  const trackMat = getMat('tracks_rubber', () =>
    new THREE.MeshStandardMaterial({
      color: 0x1e2022,
      roughness: 0.94,
      metalness: 0.08,
    }),
  );
  const gunSteelMat = getMat('gun_steel', () =>
    new THREE.MeshStandardMaterial({
      color: 0x2e343b,
      roughness: 0.26,
      metalness: 0.88,
    }),
  );
  const wheelRimMat = getMat('wheel_rim', () =>
    new THREE.MeshStandardMaterial({
      color: darkTrimHex,
      roughness: 0.45,
      metalness: 0.55,
    }),
  );
  const canvasMat = getMat(`canvas_${spec.faction}`, () =>
    new THREE.MeshStandardMaterial({
      color: isNato ? 0x8f8569 : 0x6c6e53,
      roughness: 0.92,
      metalness: 0.03,
    }),
  );
  const glassMat = getMat('canopy_glass', () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x162a38,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );
  const headlightMat = getMat('headlights', () =>
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  );
  const accentMat = getMat(`accent_${spec.faction}`, () =>
    new THREE.MeshStandardMaterial({
      color: factionHex,
      roughness: 0.35,
      metalness: 0.3,
      emissive: factionHex,
      emissiveIntensity: 0.35,
    }),
  );

  let turretPivot: THREE.Group | undefined;
  let barrelPivot: THREE.Group | undefined;
  let rotorPivot: THREE.Group | undefined;
  let tailRotorPivot: THREE.Group | undefined;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  if (spec.isHelicopter) {
    // Helicopter hovers cleanly above terrain
    bodyGroup.position.y = 14.2;

    const fuseGeo = getGeo('heli_fuse', createHeliFuselageGeo);
    const fuse = new THREE.Mesh(fuseGeo, armorMat);
    fuse.castShadow = castShadow;
    bodyGroup.add(fuse);

    // Tandem cockpit canopy + armored side cheeks
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.72, 2.75), glassMat);
    canopy.rotation.x = 0.14;
    canopy.position.set(0, 1.38, 1.35);
    bodyGroup.add(canopy);

    // Nose TADS / FLIR sensor ball
    const tads = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), gunSteelMat);
    tads.position.set(0, 0.75, 3.65);
    bodyGroup.add(tads);

    // Chin 30mm Chain Gun / YakB turret
    const chinGun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 6), gunSteelMat);
    chinGun.rotation.x = Math.PI / 2;
    chinGun.position.set(0, 0.12, 2.7);
    bodyGroup.add(chinGun);

    // Dual Turbine Engine Nacelles
    for (const side of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 2.3, 10), trimMat);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(side * 0.78, 1.35, -0.5);
      eng.castShadow = castShadow;
      bodyGroup.add(eng);
    }

    // Swept Stub Wings + Rocket Pods + Quad Missile Rails
    const wings = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 1.15), trimMat);
    wings.position.set(0, 0.65, 0.15);
    wings.castShadow = castShadow;
    bodyGroup.add(wings);

    for (const side of [-1, 1]) {
      const rPod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.55, 10), gunSteelMat);
      rPod.rotation.x = Math.PI / 2;
      rPod.position.set(side * 1.75, 0.4, 0.2);
      bodyGroup.add(rPod);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 1.5), accentMat);
      rail.position.set(side * 2.45, 0.44, 0.2);
      bodyGroup.add(rail);
    }

    // Tail Boom + Horizontal Stabilizer + Swept Vertical Fin
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.4, 8), armorMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 0.75, -5.0);
    bodyGroup.add(boom);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.65), trimMat);
    hStab.position.set(0, 0.78, -6.8);
    bodyGroup.add(hStab);

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.65, 0.95), armorMat);
    vFin.rotation.x = -0.25;
    vFin.position.set(0, 1.5, -6.95);
    bodyGroup.add(vFin);

    // Main Rotor Assembly + Translucent Rotor Blur Disc
    rotorPivot = new THREE.Group();
    rotorPivot.position.set(0, 1.95, 0.05);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.55, 8), gunSteelMat);
    rotorPivot.add(mast);

    const bladeCount = isNato ? 4 : 5;
    for (let i = 0; i < bladeCount; i++) {
      const holder = new THREE.Group();
      holder.rotation.y = (i / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 5.1), trackMat);
      blade.position.z = 2.55;
      holder.add(blade);
      rotorPivot.add(holder);
    }
    const blurDisc = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 5.1, 32),
      getMat('rotor_blur', () =>
        new THREE.MeshBasicMaterial({
          color: 0x94a3b8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        }),
      ),
    );
    blurDisc.rotation.x = -Math.PI / 2;
    rotorPivot.add(blurDisc);
    bodyGroup.add(rotorPivot);

    tailRotorPivot = new THREE.Group();
    tailRotorPivot.position.set(0.28, 1.95, -7.2);
    for (let i = 0; i < 2; i++) {
      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.45, 0.16), trackMat);
      tb.rotation.x = (i * Math.PI) / 2;
      tailRotorPivot.add(tb);
    }
    bodyGroup.add(tailRotorPivot);
  } else if (spec.isInfantry) {
    // 4-man Tactical Rifle/AT Squad with webbing, rucksacks, curved helmets, and distinct weapons
    const offsets: [number, number, boolean][] = [
      [0, 1.15, false],
      [-1.05, -0.25, true], // AT gunner
      [1.05, -0.25, false],
      [0, -1.25, false],
    ];
    offsets.forEach(([ox, oz, hasLauncher]) => {
      const soldier = new THREE.Group();
      soldier.position.set(ox, 0, oz);

      for (const legSide of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.72, 6), trimMat);
        leg.position.set(legSide, 0.36, 0);
        soldier.add(leg);
      }

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.3), armorMat);
      torso.position.y = 0.98;
      torso.castShadow = castShadow;
      soldier.add(torso);

      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.2), canvasMat);
      pack.position.set(0, 1.0, -0.24);
      soldier.add(pack);

      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65),
        trimMat,
      );
      helmet.position.y = 1.44;
      soldier.add(helmet);

      const weapon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, hasLauncher ? 1.35 : 0.88, 6),
        gunSteelMat,
      );
      weapon.rotation.x = Math.PI / 2;
      weapon.position.set(0.24, hasLauncher ? 1.24 : 1.02, 0.28);
      soldier.add(weapon);

      bodyGroup.add(soldier);
    });
  } else if (spec.isSupply) {
    // High-detail 6x6 Logistics Truck / Carrier
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 5.4), trackMat);
    chassis.position.y = 0.68;
    chassis.castShadow = castShadow;
    bodyGroup.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.28, 1.65), armorMat);
    cab.position.set(0, 1.52, 1.75);
    cab.castShadow = castShadow;
    bodyGroup.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 0.12), glassMat);
    windshield.position.set(0, 1.75, 2.55);
    bodyGroup.add(windshield);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.48, 3.25), canvasMat);
    bed.position.set(0, 1.7, -0.95);
    bed.castShadow = castShadow;
    bodyGroup.add(bed);

    for (const wz of [1.9, -0.4, -1.85]) {
      for (const side of [-1, 1]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 12), trackMat);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(side * 1.14, 0.5, wz);
        bodyGroup.add(tire);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 8), wheelRimMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(side * 1.14, 0.5, wz);
        bodyGroup.add(hub);
      }
    }

    for (const side of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), headlightMat);
      hl.position.set(side, 1.05, 2.6);
      bodyGroup.add(hl);
    }
  } else if (spec.isCommand) {
    // High-detail Command APC (M577A2 / BTR-60PU)
    const hullGeo = getGeo('cmd_hull', () => createExtrudedTankHullGeo(5.3, 2.55, 1.2));
    const hull = new THREE.Mesh(hullGeo, armorMat);
    hull.castShadow = castShadow;
    hull.receiveShadow = true;
    bodyGroup.add(hull);

    const cmdHousing = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.72, 2.9), trimMat);
    cmdHousing.position.set(0, 1.54, -0.55);
    cmdHousing.castShadow = castShadow;
    bodyGroup.add(cmdHousing);

    for (const side of [-1, 1]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 4.9), trackMat);
      track.position.set(side * 1.24, 0.39, 0);
      bodyGroup.add(track);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 4.8), trimMat);
      skirt.position.set(side * 1.48, 0.66, 0);
      bodyGroup.add(skirt);
    }

    for (const side of [-0.82, 0.82]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 3.0, 5), gunSteelMat);
      ant.position.set(side, 3.1, -1.75);
      bodyGroup.add(ant);
    }

    const starBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 8), accentMat);
    starBeacon.position.set(0, 1.98, -0.55);
    bodyGroup.add(starBeacon);
  } else {
    // ================= SCULPTED MBT / IFV / RECON / ARTILLERY =================
    const isTank = spec.category === 'TNK';
    const isArt = Boolean(spec.isArtillery);
    const isWheeledRecon = spec.category === 'REC' && spec.faction === 'PACT';

    const hullW = isTank ? 3.2 : isArt ? 2.95 : 2.55;
    const hullH = isTank ? 1.08 : isArt ? 1.15 : 0.96;
    const hullL = isTank ? 6.4 : isArt ? 6.0 : 5.1;

    const hullKey = `hull_${spec.category}_${spec.faction}`;
    const hullGeo = getGeo(hullKey, () => createExtrudedTankHullGeo(hullL, hullW * 0.82, hullH));
    const hull = new THREE.Mesh(hullGeo, armorMat);
    hull.castShadow = castShadow;
    hull.receiveShadow = true;
    bodyGroup.add(hull);

    // Soviet Hull Kontakt-1 ERA Bricks / NATO Front Tow Shackles
    if (!isNato && isTank) {
      for (let i = -2; i <= 2; i++) {
        const era = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.32), trimMat);
        era.rotation.x = 0.48;
        era.position.set(i * 0.48, 0.92, hullL * 0.36);
        bodyGroup.add(era);
      }
    }

    // Headlights
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), headlightMat);
      hl.position.set(side * (hullW * 0.36), hullH * 0.85, hullL * 0.44);
      bodyGroup.add(hl);
    }

    // Track Runs + 6 Roadwheel Pairs (or 4x4 tires for BRDM-2)
    if (isWheeledRecon) {
      for (const wz of [1.65, -1.65]) {
        for (const side of [-1, 1]) {
          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.36, 12), trackMat);
          tire.rotation.z = Math.PI / 2;
          tire.position.set(side * (hullW * 0.48), 0.54, wz);
          bodyGroup.add(tire);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 8), wheelRimMat);
          hub.rotation.z = Math.PI / 2;
          hub.position.set(side * (hullW * 0.48), 0.54, wz);
          bodyGroup.add(hub);
        }
      }
    } else {
      const wheelCount = isTank ? 6 : 5;
      for (const side of [-1, 1]) {
        // Track belt loop
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.82, hullL * 0.94), trackMat);
        belt.position.set(side * (hullW * 0.45), 0.41, 0);
        bodyGroup.add(belt);

        // Armored Side Skirts (leave bottom roadwheels visible!)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, hullL * 0.92), trimMat);
        skirt.position.set(side * (hullW * 0.52), 0.72, 0);
        skirt.castShadow = castShadow;
        bodyGroup.add(skirt);

        // Individual Roadwheels protruding below skirt
        for (let wIdx = 0; wIdx < wheelCount; wIdx++) {
          const wz = THREE.MathUtils.lerp(-hullL * 0.38, hullL * 0.38, wIdx / (wheelCount - 1));
          const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.56, 10), wheelRimMat);
          rw.rotation.z = Math.PI / 2;
          rw.position.set(side * (hullW * 0.45), 0.33, wz);
          bodyGroup.add(rw);
        }
      }
    }

    // Rear Artillery Stabilizer Spades or Tank Fuel Drums
    if (isArt) {
      for (const side of [-0.95, 0.95]) {
        const spade = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.35), gunSteelMat);
        spade.position.set(side, 0.5, -hullL * 0.52);
        bodyGroup.add(spade);
      }
    } else if (!isNato && isTank) {
      for (const side of [-0.65, 0.65]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.85, 10), trimMat);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(side, 1.18, -hullL * 0.46);
        bodyGroup.add(drum);
      }
    }

    // ================= SCULPTED TURRET PIVOT =================
    turretPivot = new THREE.Group();
    turretPivot.position.set(0, hullH + 0.02, isArt ? -0.85 : 0.18);
    bodyGroup.add(turretPivot);

    const turW = isTank ? 2.55 : isArt ? 2.45 : 1.65;
    const turH = isTank ? 0.86 : isArt ? 1.25 : 0.72;
    const turL = isTank ? 3.55 : isArt ? 3.1 : 2.25;

    if (!isNato && isTank) {
      // Cast hemispherical Soviet turret + Kontakt-1 ERA wedge bricks + bustle rack
      const dome = new THREE.Mesh(
        new THREE.CylinderGeometry(turW * 0.44, turW * 0.54, turH, 12),
        armorMat,
      );
      dome.scale.set(1, 1, 1.18);
      dome.position.y = turH * 0.5;
      dome.castShadow = castShadow;
      dome.receiveShadow = true;
      turretPivot.add(dome);

      for (const ang of [-0.65, -0.32, 0.32, 0.65]) {
        const era = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.24), trimMat);
        era.position.set(Math.sin(ang) * turW * 0.52, turH * 0.48, Math.cos(ang) * turL * 0.44);
        era.rotation.y = ang;
        turretPivot.add(era);
      }
    } else {
      // Faceted Beveled NATO Turret / IFV / SPG Turret
      const tGeo = getGeo(`turret_${spec.category}_${spec.faction}`, () =>
        createNatoTurretGeo(turW, turH, turL),
      );
      const turMesh = new THREE.Mesh(tGeo, armorMat);
      turMesh.castShadow = castShadow;
      turMesh.receiveShadow = true;
      turretPivot.add(turMesh);
    }

    // Commander Cupola + Pintle MG + Gunner Thermal Sight
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.28, 10), trimMat);
    cupola.position.set(-turW * 0.24, turH + 0.14, -0.2);
    turretPivot.add(cupola);

    const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.42), gunSteelMat);
    sightBox.position.set(turW * 0.26, turH + 0.16, turL * 0.18);
    turretPivot.add(sightBox);

    // Smoke Discharger Banks
    if (spec.hasSmoke) {
      for (const side of [-1, 1]) {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.38), gunSteelMat);
        bank.position.set(side * (turW * 0.52), turH * 0.55, turL * 0.18);
        bank.rotation.y = side * 0.35;
        turretPivot.add(bank);
      }
    }

    // ATGM Pod on IFVs & Recon
    if (spec.category === 'IFV' || spec.category === 'REC') {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 1.25), gunSteelMat);
      pod.position.set(turW * 0.64, turH * 0.62, 0.1);
      turretPivot.add(pod);
    }

    // ================= GUN BARREL PIVOT (with Fume Extractor & Muzzle Brake) =================
    barrelPivot = new THREE.Group();
    barrelPivot.position.set(0, turH * 0.52, turL * 0.48);
    if (isArt) barrelPivot.rotation.x = -0.44;
    turretPivot.add(barrelPivot);

    const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.45), trimMat);
    barrelPivot.add(mantlet);

    const barrelLen = isTank ? 4.45 : isArt ? 4.8 : 2.35;
    const barrelRad = isTank ? 0.115 : isArt ? 0.135 : 0.06;

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelRad * 0.86, barrelRad * 1.05, barrelLen, 10),
      gunSteelMat,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = barrelLen * 0.5;
    barrel.castShadow = castShadow;
    barrelPivot.add(barrel);

    if (isTank || isArt) {
      const fume = new THREE.Mesh(
        new THREE.CylinderGeometry(barrelRad * 1.5, barrelRad * 1.5, 0.72, 10),
        armorMat,
      );
      fume.rotation.x = Math.PI / 2;
      fume.position.z = barrelLen * 0.46;
      barrelPivot.add(fume);

      const muzzle = new THREE.Mesh(
        new THREE.CylinderGeometry(barrelRad * 1.4, barrelRad * 1.2, 0.34, 10),
        gunSteelMat,
      );
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.z = barrelLen - 0.12;
      barrelPivot.add(muzzle);
    }
  }

  // Crisp Ground Selection Ring
  const ringRad = spec.isHelicopter ? 3.8 : spec.isInfantry ? 2.6 : 3.5;
  const ringGeo = new THREE.RingGeometry(ringRad - 0.34, ringRad, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: factionHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.position.y = 0.22;
  selectionRing.visible = false;
  root.add(selectionRing);

  // Invisible Layer-1 Raycast Proxy
  const proxyGeo = new THREE.BoxGeometry(
    spec.isInfantry ? 3.8 : 4.6,
    spec.isHelicopter ? 3.4 : 3.2,
    spec.isInfantry ? 3.8 : 6.4,
  );
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxyMesh = new THREE.Mesh(proxyGeo, proxyMat);
  proxyMesh.position.y = spec.isHelicopter ? 14.2 : 1.6;
  proxyMesh.layers.set(1);
  root.add(proxyMesh);

  return {
    root,
    turretPivot,
    barrelPivot,
    rotorPivot,
    tailRotorPivot,
    selectionRing,
    proxyMesh,
  };
}
