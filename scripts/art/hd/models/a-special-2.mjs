/**
 * Faction A Special 2: GDI Mobile Repair & Command Support Vehicle.
 * Armored desert-gold utility carrier with rotating radar dish, articulated
 * repair crane arm, green beacon strobe, and clear team roof markings.
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 51, seamCount: 3, rivetDensity: 1.1 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 52, seamCount: 3, rivetDensity: 0.7 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 53, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 54 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 55, roughness: 0.5 });
  const glass = materials.createGlassMaterial(pal.accent);
  const beaconMat = materials.createEmissiveMaterial("#4ADE80", 1.5);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Heavy boxy chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.50, 4.15), armorDark);
  lower.position.set(0, 0.42, 0);
  hull.add(lower);

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.88, 3.8), armorPrimary);
  body.position.set(0, 1.02, 0.12);
  hull.add(body);

  // Forward armored cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.48, 1.15), armorHighlight);
  cab.position.set(0, 1.02, -1.68);
  cab.rotation.x = 0.25;
  hull.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.28, 0.12), glass);
  windshield.position.set(0, 1.24, -1.94);
  windshield.rotation.x = 0.28;
  hull.add(windshield);

  for (const sx of [-0.78, 0.78]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.10), headlightMat);
    lamp.position.set(sx, 0.68, -2.20);
    hull.add(lamp);
  }

  // Team-coloured roof plate & side equipment lockers
  const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.14, 2.75), armorHighlight);
  roofPlate.position.set(0, 1.50, 0.45);
  markTeam(roofPlate);
  hull.add(roofPlate);

  // 6 heavy rugged wheels
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    for (const wz of [-1.42, 0.0, 1.42]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.42, 14), treadMatA);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.16, 0.46, wz);
      hull.add(wheel);
      treadMeshes.push(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.46, 8), metal);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 1.16, 0.46, wz);
      hull.add(hub);
    }

    // Side tool bays
    const locker = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 2.2), armorDark);
    locker.position.set(side * 1.24, 1.0, 0.45);
    hull.add(locker);
  }

  // Rotating radar dish mounted on top-left
  const radarPivot = new THREE.Group();
  radarPivot.position.set(-0.56, 1.60, 0.85);
  root.add(radarPivot);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 0.56, 8), darkSteel);
  mast.position.set(0, 0.28, 0);
  radarPivot.add(mast);

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.18, 0.26, 12), armorHighlight);
  dish.rotation.x = Math.PI / 3;
  dish.position.set(0, 0.72, -0.08);
  radarPivot.add(dish);

  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 6), metal);
  feed.rotation.x = -Math.PI / 6;
  feed.position.set(0, 0.80, -0.26);
  radarPivot.add(feed);

  // Repair crane arm on top-right
  const crane = new THREE.Group();
  crane.position.set(0.56, 1.56, 0.15);
  root.add(crane);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.95), armorHighlight);
  boom.rotation.x = -0.35;
  boom.position.set(0, 0.36, -0.78);
  crane.add(boom);

  const welder = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.32, 8), beaconMat);
  welder.position.set(0, 0.58, -1.62);
  crane.add(welder);

  // Support beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), beaconMat);
  beacon.position.set(0.56, 1.88, 1.35);
  root.add(beacon);

  return {
    root,
    treadMeshes,
    treadMatA,
    treadMatB,
    rotors: [radarPivot],
    muzzles: [new THREE.Vector3(0.56, 2.14, -1.48)],
    applyPose(anim, frameIdx) {
      if (anim === "idle" || anim === "move") {
        radarPivot.rotation.y = frameIdx * 0.9;
      }
      if (anim === "fire") {
        crane.rotation.x = frameIdx === 0 ? -0.14 : -0.05;
      } else {
        crane.rotation.x = 0;
      }
    }
  };
}
