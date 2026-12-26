/**
 * Faction B Bomber (Nod-style swept stealth flying-wing bomber).
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 271, seamCount: 3, rivetDensity: 0.5 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 272, seamCount: 2, rivetDensity: 0.4 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 273, seamCount: 2, rivetDensity: 0.3 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 274, seamCount: 2, rivetDensity: 0.3 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 275 });
  const canopy = materials.createEmissiveMaterial(pal.accent, 1.35);
  const exhaust = materials.createEmissiveMaterial("#FF5522", 1.85);

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 1.32, 0);
  root.add(body);

  // Sleek central delta fuselage
  const center = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.58, 4.4), armorPrimary);
  center.position.set(0, 0.05, 0.15);
  body.add(center);

  // Faceted stealth needle nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.55, 4), armorHighlight);
  nose.rotation.x = -Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.position.set(0, 0.02, -3.15);
  nose.scale.set(1.0, 1.0, 0.45);
  body.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 1.15), canopy);
  cockpit.position.set(0, 0.36, -1.65);
  cockpit.rotation.x = 0.18;
  body.add(cockpit);

  // Wide swept stealth flying wings
  for (const side of [-1, 1]) {
    const inner = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.22, 2.85), armorPrimary);
    inner.position.set(side * 1.95, 0.0, 0.55);
    inner.rotation.y = side * -0.46;
    body.add(inner);

    const outer = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, 1.65), armorDark);
    outer.position.set(side * 3.45, -0.04, 1.48);
    outer.rotation.y = side * -0.58;
    body.add(outer);

    // Crimson wing chevrons (team-colour tagged)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.24, 0.62), crimson);
    stripe.position.set(side * 2.15, 0.04, 0.25);
    stripe.rotation.y = side * -0.46;
    markTeam(stripe);
    body.add(stripe);

    // Twin angled vertical tail fins
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 1.28), crimson);
    fin.position.set(side * 1.25, 0.55, 2.05);
    fin.rotation.z = side * -0.32;
    fin.rotation.x = 0.24;
    markTeam(fin);
    body.add(fin);

    // Jet engine pods + glowing exhausts
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 1.85, 10), metal);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 0.92, -0.10, 1.78);
    body.add(engine);

    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.26, 10), exhaust);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(side * 0.92, -0.10, 2.75);
    body.add(glow);
  }

  return {
    root,
    muzzles: [
      new THREE.Vector3(-0.65, 0.85, -1.8),
      new THREE.Vector3(0.65, 0.85, -1.8)
    ]
  };
}
