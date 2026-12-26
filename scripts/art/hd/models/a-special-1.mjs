/**
 * Faction A Special 1: GDI Heavy Siege Rail Tank (Juggernaut-class).
 * Massive armored chassis with rear recoil spades, oversized rail/siege cannon,
 * capacitor ribs, and high-visibility team armor plates.
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 4, rivetDensity: 1.3 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.9 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 4, rivetDensity: 1.0 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 45 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 46, roughness: 0.52 });
  const railGlow = materials.createEmissiveMaterial(pal.accent, 1.45);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Broad reinforced lower tub
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.58, 4.9), armorDark);
  lower.position.set(0, 0.44, 0.1);
  hull.add(lower);

  // Heavy superstructure hull
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.52, 4.45), armorPrimary);
  upper.position.set(0, 0.88, 0.2);
  hull.add(upper);

  // Thick wedge prow
  const prow = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.36, 1.15), armorHighlight);
  prow.position.set(0, 0.72, -2.15);
  prow.rotation.x = 0.45;
  hull.add(prow);

  // Twin headlights & rangefinder slit
  for (const sx of [-0.95, 0.95]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), headlightMat);
    lamp.position.set(sx, 0.68, -2.62);
    hull.add(lamp);
  }
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.18), railGlow);
  visor.position.set(0, 1.02, -1.78);
  hull.add(visor);

  // Rear bracing spades
  for (const sx of [-1.05, 1.05]) {
    const spadeArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.85), darkSteel);
    spadeArm.position.set(sx, 0.42, 2.75);
    spadeArm.rotation.x = 0.28;
    hull.add(spadeArm);
    const spadePad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.46), metal);
    spadePad.position.set(sx, 0.12, 3.05);
    hull.add(spadePad);
  }

  // Heavy wide dual tracks + reactive side skirts
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const tx = side * 1.66;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.86, 5.15), treadMatA);
    belt.position.set(tx, 0.44, 0.05);
    hull.add(belt);
    treadMeshes.push(belt);

    for (const ez of [-2.52, 2.62]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.82, 12), treadMatA);
      sp.rotation.z = Math.PI / 2;
      sp.position.set(tx, 0.46, ez);
      hull.add(sp);
      treadMeshes.push(sp);
    }

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 5.25), armorPrimary);
    skirt.position.set(side * 2.08, 0.72, 0.05);
    hull.add(skirt);

    const skirtTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 5.18), armorHighlight);
    skirtTop.position.set(side * 1.72, 0.98, 0.05);
    markTeam(skirtTop);
    hull.add(skirtTop);

    // Side reactive ERA blocks
    for (let b = 0; b < 4; b++) {
      const era = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.82), armorMid);
      era.position.set(side * 2.24, 0.72, -1.65 + b * 1.15);
      hull.add(era);
    }
  }

  // Heavy siege turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.18, 0.1);
  root.add(turret);

  const tBody = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.72, 2.65), armorPrimary);
  tBody.position.set(0, 0.38, 0.2);
  turret.add(tBody);

  const tCap = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 2.2), armorHighlight);
  tCap.position.set(0, 0.78, 0.2);
  markTeam(tCap);
  turret.add(tCap);

  // Rear capacitor bank housing
  const capBank = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 0.85), armorDark);
  capBank.position.set(0, 0.44, 1.75);
  turret.add(capBank);

  for (const sx of [-0.58, 0, 0.58]) {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 10), railGlow);
    coil.position.set(sx, 0.86, 1.72);
    turret.add(coil);
  }

  // Twin side targeting radar pod
  const radarPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.68), darkSteel);
  radarPod.position.set(1.25, 0.56, 0.22);
  turret.add(radarPod);

  // Heavy twin-rail siege cannon barrel
  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.52, 0.62), metal);
  mantlet.position.set(0, 0.42, -1.25);
  turret.add(mantlet);

  for (const sx of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 3.15), darkSteel);
    rail.position.set(sx, 0.42, -2.75);
    turret.add(rail);
  }
  const coreSlot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 2.85), railGlow);
  coreSlot.position.set(0, 0.42, -2.68);
  turret.add(coreSlot);

  // Cooling fins / stabilizer collars
  for (let i = 0; i < 4; i++) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.40, 0.20), armorHighlight);
    collar.position.set(0, 0.42, -1.75 - i * 0.68);
    turret.add(collar);
  }

  return {
    root,
    turret,
    treadMeshes,
    treadMatA,
    treadMatB,
    muzzles: [new THREE.Vector3(0, 1.60, -4.35)]
  };
}
