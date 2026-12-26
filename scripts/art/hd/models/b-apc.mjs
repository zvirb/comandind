/**
 * Faction B APC (Nod-style sleek 6-wheeled angular charcoal/crimson transport).
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 231, seamCount: 3, rivetDensity: 0.6 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 232, seamCount: 2, rivetDensity: 0.5 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 233, seamCount: 2, rivetDensity: 0.3 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 234, seamCount: 2, rivetDensity: 0.3 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 235 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 236, roughness: 0.5 });
  const glass = materials.createGlassMaterial(pal.accent);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.44, 3.85), armorDark);
  lower.position.set(0, 0.40, 0.05);
  hull.add(lower);

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.72, 3.55), armorPrimary);
  body.position.set(0, 0.88, 0.16);
  hull.add(body);

  // Sloped wedge nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.44, 1.08), armorHighlight);
  nose.position.set(0, 0.76, -1.78);
  nose.rotation.x = 0.52;
  hull.add(nose);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.14), glass);
  slit.position.set(0, 1.08, -1.52);
  hull.add(slit);

  // Rear angled troop ramp + fins
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 2.35), crimson);
  roof.position.set(0, 1.28, 0.56);
  markTeam(roof);
  hull.add(roof);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 1.15), crimson);
    fin.position.set(side * 1.06, 1.16, 1.48);
    fin.rotation.x = 0.25;
    markTeam(fin);
    hull.add(fin);
  }

  // 6 armored wheels
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    for (const wz of [-1.25, 0.05, 1.35]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 14), treadMatA);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.08, 0.42, wz);
      hull.add(wheel);
      treadMeshes.push(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.40, 8), metal);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 1.08, 0.42, wz);
      hull.add(hub);
    }
  }

  // Roof-mounted autocannon turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.36, -0.35);
  root.add(turret);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.32, 8), armorHighlight);
  cup.position.set(0, 0.16, 0);
  turret.add(cup);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 8), darkSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.20, -0.92);
  turret.add(barrel);

  return {
    root,
    turret,
    treadMeshes,
    treadMatA,
    treadMatB,
    muzzles: [new THREE.Vector3(0, 1.56, -1.98)]
  };
}
