/**
 * Faction B Main Battle Tank (Nod-style Scorpion/stealth-faceted charcoal & crimson MBT).
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 241, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 242, seamCount: 3, rivetDensity: 0.5 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 243, seamCount: 2, rivetDensity: 0.3 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 244, seamCount: 2, rivetDensity: 0.4 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 245 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 246, roughness: 0.48 });
  const optic = materials.createEmissiveMaterial(pal.accent, 1.45);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Elongated low-slung wedge hull
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.48, 4.35), armorDark);
  lower.position.set(0, 0.40, 0.1);
  hull.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.38, 4.05), armorPrimary);
  upper.position.set(0, 0.74, 0.14);
  hull.add(upper);

  // Sharp swept front glacis prow
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.28, 1.25), armorHighlight);
  glacis.position.set(0, 0.64, -1.96);
  glacis.rotation.x = 0.54;
  hull.add(glacis);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.10, 0.14), optic);
  visor.position.set(0, 0.86, -1.52);
  hull.add(visor);

  // Angled side skirts with crimson trim
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const tx = side * 1.28;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 4.55), treadMatA);
    belt.position.set(tx, 0.35, 0.05);
    hull.add(belt);
    treadMeshes.push(belt);

    for (const ez of [-2.22, 2.32]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.56, 12), treadMatA);
      sp.rotation.z = Math.PI / 2;
      sp.position.set(tx, 0.38, ez);
      hull.add(sp);
      treadMeshes.push(sp);
    }

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 4.65), armorPrimary);
    skirt.position.set(side * 1.56, 0.60, 0.05);
    hull.add(skirt);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 3.05), crimson);
    stripe.position.set(side * 1.57, 0.62, -0.15);
    markTeam(stripe);
    hull.add(stripe);

    // Swept rear fender fins
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.46, 0.95), armorHighlight);
    fin.position.set(side * 1.32, 0.98, 2.02);
    fin.rotation.x = 0.25;
    hull.add(fin);
  }

  // Low aerodynamic faceted turret
  const turret = new THREE.Group();
  turret.position.set(0, 0.96, -0.04);
  root.add(turret);

  const tCore = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.50, 6), armorPrimary);
  tCore.rotation.y = Math.PI / 6;
  tCore.position.set(0, 0.26, 0.05);
  turret.add(tCore);

  const tRoof = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.65), crimson);
  tRoof.position.set(0, 0.54, 0.12);
  markTeam(tRoof);
  turret.add(tRoof);

  // Swept bustle fin
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.36, 0.85), armorDark);
  bustle.position.set(0, 0.30, 1.05);
  turret.add(bustle);

  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), optic);
  eye.position.set(0.32, 0.40, -0.78);
  turret.add(eye);

  // Long sleek 110mm cannon
  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.30, 0.38), metal);
  mantlet.position.set(0, 0.28, -0.96);
  turret.add(mantlet);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.11, 2.02, 12), darkSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.28, -2.02);
  turret.add(barrel);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.22, 10), metal);
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0.28, -2.98);
  turret.add(brake);

  return {
    root,
    turret,
    treadMeshes,
    treadMatA,
    treadMatB,
    muzzles: [new THREE.Vector3(0, 1.24, -3.12)]
  };
}
