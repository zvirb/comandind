/**
 * Faction B Artillery (Nod-style mobile sleek charcoal/crimson siege howitzer).
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 251, seamCount: 3, rivetDensity: 0.6 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 252, seamCount: 2, rivetDensity: 0.5 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 253, seamCount: 2, rivetDensity: 0.3 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 254, seamCount: 2, rivetDensity: 0.3 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 255 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 256, roughness: 0.5 });
  const optic = materials.createEmissiveMaterial(pal.accent, 1.3);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.44, 4.35), armorDark);
  lower.position.set(0, 0.38, 0.1);
  hull.add(lower);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.42, 3.85), armorPrimary);
  deck.position.set(0, 0.72, 0.22);
  hull.add(deck);

  // Forward low cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.46, 1.25), armorHighlight);
  cab.position.set(0, 0.86, -1.52);
  cab.rotation.x = 0.22;
  hull.add(cab);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 0.14), optic);
  visor.position.set(0, 0.96, -2.08);
  hull.add(visor);

  // Rear spades
  for (const sx of [-0.88, 0.88]) {
    const spade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.65), darkSteel);
    spade.position.set(sx, 0.34, 2.38);
    spade.rotation.x = 0.32;
    hull.add(spade);
  }

  // Tracks & crimson trim
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const tx = side * 1.24;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.60, 4.45), treadMatA);
    belt.position.set(tx, 0.31, 0.05);
    hull.add(belt);
    treadMeshes.push(belt);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.36, 4.45), crimson);
    skirt.position.set(side * 1.50, 0.56, 0.05);
    markTeam(skirt);
    hull.add(skirt);
  }

  // Elevated rear artillery turret
  const turret = new THREE.Group();
  turret.position.set(0, 0.98, 0.92);
  root.add(turret);

  const mount = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.48), armorHighlight);
  mount.position.set(0, 0.28, 0);
  turret.add(mount);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 1.26), crimson);
  cap.position.set(0, 0.60, 0);
  markTeam(cap);
  turret.add(cap);

  // High-angle long siege cannon
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0, 0.46, -0.35);
  gunPivot.rotation.x = 0.42;
  turret.add(gunPivot);

  const breech = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.85), metal);
  gunPivot.add(breech);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.25, 12), darkSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, -1.78);
  gunPivot.add(barrel);

  const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.32), metal);
  muzzleBrake.position.set(0, 0, -3.38);
  gunPivot.add(muzzleBrake);

  return {
    root,
    turret,
    treadMeshes,
    treadMatA,
    treadMatB,
    muzzles: [new THREE.Vector3(0, 2.75, -2.55)]
  };
}
