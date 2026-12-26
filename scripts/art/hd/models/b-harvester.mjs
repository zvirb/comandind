/**
 * Faction B Harvester (Nod-style charcoal/crimson angular crystal harvester).
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 211, seamCount: 4, rivetDensity: 1.1 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 212, seamCount: 4, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 213, seamCount: 3, rivetDensity: 0.6 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 214, seamCount: 3, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 215 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 216, roughness: 0.52 });
  const glass = materials.createGlassMaterial(pal.accent);
  const crystalBright = materials.createEmissiveMaterial("#39FF14", 1.35);
  const crystalMid = materials.createEmissiveMaterial("#1E9E2A", 0.75);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Chassis base
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.50, 4.3), armorDark);
  lower.position.set(0, 0.45, 0.05);
  hull.add(lower);

  // Forward armored angular cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.88, 1.45), armorPrimary);
  cab.position.set(0, 1.04, -1.25);
  hull.add(cab);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.24, 0.14), glass);
  visor.position.set(0, 1.24, -1.96);
  visor.rotation.x = 0.26;
  hull.add(visor);

  const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.05), crimson);
  cabStripe.position.set(0, 1.52, -1.22);
  markTeam(cabStripe);
  hull.add(cabStripe);

  // Cab roof inspection hatch, front grille slats & rear exhaust stacks
  const roofHatch = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.38), armorHighlight);
  roofHatch.position.set(0, 1.61, -1.12);
  hull.add(roofHatch);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 0.08), darkSteel);
  grille.position.set(0, 0.88, -1.98);
  hull.add(grille);
  for (let g = -2; g <= 2; g++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.10), metal);
    slat.position.set(g * 0.22, 0.88, -1.99);
    hull.add(slat);
  }
  for (const side of [-1, 1]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.82, 8), metal);
    exhaust.position.set(side * 0.96, 1.38, -0.38);
    hull.add(exhaust);
  }

  // Rear crystal hopper bed
  const hopperFloor = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.28, 2.35), armorDark);
  hopperFloor.position.set(0, 0.82, 0.96);
  hull.add(hopperFloor);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 2.45), armorHighlight);
    wall.position.set(side * 1.02, 1.18, 0.96);
    hull.add(wall);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 2.2), crimson);
    trim.position.set(side * 1.04, 1.52, 0.96);
    markTeam(trim);
    hull.add(trim);

    for (let rz = 0.05; rz <= 1.85; rz += 0.60) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 0.14), darkSteel);
      rib.position.set(side * 1.15, 1.14, rz);
      hull.add(rib);
    }
  }
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.78, 0.24), armorPrimary);
  backWall.position.set(0, 1.18, 2.12);
  hull.add(backWall);

  // Glowing green crystal cargo cluster
  const cargo = new THREE.Group();
  cargo.position.set(0, 1.02, 0.96);
  const shardSpecs = [
    [-0.45, 0.35, -0.45, 0.22, 0.75, 0.2, -0.15, crystalBright],
    [0.42, 0.38, -0.35, 0.24, 0.82, -0.18, 0.12, crystalMid],
    [0.0, 0.48, 0.05, 0.28, 0.95, 0.08, -0.08, crystalBright],
    [-0.36, 0.36, 0.48, 0.21, 0.72, -0.22, 0.18, crystalMid],
    [0.46, 0.34, 0.52, 0.20, 0.68, 0.18, 0.2, crystalBright],
    [0.05, 0.28, -0.68, 0.18, 0.58, -0.14, 0.04, crystalBright]
  ];
  for (const [cx, cy, cz, r, h, rx, rz, mat] of shardSpecs) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), mat);
    s.position.set(cx, cy, cz);
    s.rotation.set(rx, 0, rz);
    cargo.add(s);
  }
  hull.add(cargo);

  // 6 heavy tires
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    for (const wz of [-1.45, 0.0, 1.45]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.42, 14), treadMatA);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.18, 0.46, wz);
      hull.add(wheel);
      treadMeshes.push(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.46, 8), metal);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 1.18, 0.46, wz);
      hull.add(hub);

      for (let b = 0; b < 5; b++) {
        const ba = (b / 5) * Math.PI * 2;
        const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.49, 6), armorHighlight);
        lug.rotation.z = Math.PI / 2;
        lug.position.set(side * 1.18, 0.46 + Math.cos(ba) * 0.13, wz + Math.sin(ba) * 0.13);
        hull.add(lug);
      }
    }
  }

  // Front angular crystal scoop auger
  const scoop = new THREE.Group();
  scoop.position.set(0, 0.38, -2.35);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.95, 10), darkSteel);
  drum.rotation.z = Math.PI / 2;
  scoop.add(drum);
  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.06), metal);
    blade.position.set(0, Math.cos(ba) * 0.30, Math.sin(ba) * 0.30);
    blade.rotation.x = -ba;
    scoop.add(blade);
  }
  for (const side of [-1, 1]) {
    const tusk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.65), crimson);
    tusk.position.set(side * 0.96, 0.0, -0.25);
    scoop.add(tusk);
  }
  hull.add(scoop);

  return {
    root,
    treadMeshes,
    treadMatA,
    treadMatB,
    applyPose(anim, frameIdx) {
      if (anim === "harvest") {
        scoop.rotation.x = frameIdx * 0.9;
        cargo.scale.setScalar(0.85 + frameIdx * 0.15);
      } else {
        scoop.rotation.x = 0;
        cargo.scale.setScalar(1.0);
      }
    }
  };
}
