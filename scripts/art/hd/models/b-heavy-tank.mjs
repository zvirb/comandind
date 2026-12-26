/**
 * Faction B Heavy Tank (Nod-style Devastator/Avatar heavy twin-cannon charcoal/crimson tank).
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 261, seamCount: 4, rivetDensity: 0.9 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 262, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 263, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 264, seamCount: 2, rivetDensity: 0.4 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 265 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 266, roughness: 0.48 });
  const optic = materials.createEmissiveMaterial(pal.accent, 1.55);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Wide menacing lower tub
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.56, 4.95), armorDark);
  lower.position.set(0, 0.44, 0.08);
  hull.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.48, 4.55), armorPrimary);
  upper.position.set(0, 0.88, 0.14);
  hull.add(upper);

  // Dual spiked prow ram plates
  for (const sx of [-0.72, 0.72]) {
    const prow = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 1.28), armorHighlight);
    prow.position.set(sx, 0.72, -2.28);
    prow.rotation.x = 0.56;
    hull.add(prow);
  }
  const coreGlow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.20), optic);
  coreGlow.position.set(0, 0.94, -2.14);
  hull.add(coreGlow);

  // Quad/wide armored treads with crimson sponsons
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const tx = side * 1.72;
    for (const tz of [-1.42, 1.42]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 2.28), treadMatA);
      pod.position.set(tx, 0.42, tz);
      hull.add(pod);
      treadMeshes.push(pod);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 2.22), crimson);
      cap.position.set(tx, 0.88, tz);
      markTeam(cap);
      hull.add(cap);
    }

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 1.35), armorHighlight);
    fin.position.set(side * 1.98, 1.18, 1.88);
    fin.rotation.x = 0.22;
    hull.add(fin);
  }

  // Broad angular turret with twin heavy cannons & side glow vents
  const turret = new THREE.Group();
  turret.position.set(0, 1.16, -0.05);
  root.add(turret);

  const tMain = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.68, 2.48), armorPrimary);
  tMain.position.set(0, 0.36, 0.16);
  turret.add(tMain);

  const tCap = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 2.02), crimson);
  tCap.position.set(0, 0.76, 0.18);
  markTeam(tCap);
  turret.add(tCap);

  // Twin side vents glowing crimson
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 1.56), darkSteel);
    pod.position.set(side * 1.34, 0.44, 0.22);
    turret.add(pod);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.72), optic);
    vent.position.set(side * 1.34, 0.48, -0.25);
    turret.add(vent);
  }

  // Twin heavy 125mm cannons
  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 0.56), metal);
  mantlet.position.set(0, 0.36, -1.16);
  turret.add(mantlet);

  for (const bx of [-0.40, 0.40]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.14, 2.65, 12), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.36, -2.52);
    turret.add(barrel);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), metal);
    collar.position.set(bx, 0.36, -3.72);
    turret.add(collar);
  }

  return {
    root,
    turret,
    treadMeshes,
    treadMatA,
    treadMatB,
    muzzles: [
      new THREE.Vector3(-0.40, 1.52, -3.92),
      new THREE.Vector3(0.40, 1.52, -3.92)
    ]
  };
}
