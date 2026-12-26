/**
 * Faction A Light Tank (GDI desert-gold riveted PBR).
 * Compact, agile single-barrel skirmisher tank with crisp silhouette distinct
 * from the heavier Main Battle Tank. Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 21, seamCount: 3, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 22, seamCount: 2, rivetDensity: 0.7 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 23, seamCount: 2, rivetDensity: 0.4 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 24 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 25, roughness: 0.55 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.1);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Narrow agile chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.46, 3.25), armorDark);
  lower.position.set(0, 0.36, 0.05);
  hull.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.36, 3.05), armorPrimary);
  upper.position.set(0, 0.68, 0.1);
  hull.add(upper);

  // Sloped glacis plate
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.24, 0.88), armorHighlight);
  glacis.position.set(0, 0.58, -1.42);
  glacis.rotation.x = 0.42;
  hull.add(glacis);

  // Headlights + driver visor
  for (const sx of [-0.62, 0.62]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.10), headlightMat);
    lamp.position.set(sx, 0.56, -1.82);
    hull.add(lamp);
  }
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.14), opticGlass);
  visor.position.set(0, 0.78, -1.16);
  hull.add(visor);

  // Engine grill
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.14), darkSteel);
    slat.position.set(0, 0.89, 0.90 + i * 0.26);
    hull.add(slat);
  }

  // Tracks & light skirts
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const tx = side * 1.12;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.60, 3.55), treadMatA);
    belt.position.set(tx, 0.31, 0);
    hull.add(belt);
    treadMeshes.push(belt);

    for (const ez of [-1.72, 1.72]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.50, 10), treadMatA);
      sp.rotation.z = Math.PI / 2;
      sp.position.set(tx, 0.34, ez);
      hull.add(sp);
      treadMeshes.push(sp);
    }

    for (let w = 0; w < 4; w++) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.56, 10), metal);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(tx, 0.21, -1.12 + w * 0.75);
      hull.add(wheel);
    }

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.30, 3.60), armorPrimary);
    skirt.position.set(side * 1.38, 0.52, 0);
    hull.add(skirt);

    const teamBand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.4), armorHighlight);
    teamBand.position.set(side * 1.39, 0.54, -0.35);
    markTeam(teamBand);
    hull.add(teamBand);
  }

  // Turret
  const turret = new THREE.Group();
  turret.position.set(0, 0.88, -0.08);
  root.add(turret);

  const turretBase = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 1.66), armorPrimary);
  turretBase.position.set(0, 0.22, 0.08);
  turret.add(turretBase);

  const turretRoof = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 1.42), armorHighlight);
  turretRoof.position.set(0, 0.46, 0.08);
  markTeam(turretRoof);
  turret.add(turretRoof);

  const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.34, 0.52), armorDark);
  bustle.position.set(0, 0.26, 0.98);
  turret.add(bustle);

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 10), metal);
  cupola.position.set(0.32, 0.56, 0.26);
  turret.add(cupola);

  // Antenna whip
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.05, 6), darkSteel);
  ant.position.set(-0.46, 0.94, 0.82);
  turret.add(ant);

  // 75mm gun barrel
  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.30), metal);
  mantlet.position.set(0, 0.24, -0.82);
  turret.add(mantlet);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 1.75, 10), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.24, -1.72);
  turret.add(barrel);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.18, 10), darkSteel);
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0.24, -2.56);
  turret.add(brake);

  return {
    root,
    turret,
    treadMeshes,
    treadMatA,
    treadMatB,
    muzzles: [new THREE.Vector3(0, 1.12, -2.74)]
  };
}
