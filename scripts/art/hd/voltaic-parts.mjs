/**
 * Shared procedural geometry helpers for Faction C (Voltaic) Three.js HD PBR units.
 * Enforces cohesive weathered enamel ivory, cast-iron walker legs, burnished
 * copper Tesla coils, glazed porcelain insulators, and glowing ozone-blue cores.
 */

export function makeVoltaicMaterials(THREE, materials, pal, seed = 300) {
  return {
    ivory: materials.createArmorMaterial(pal.armorPrimary, { seed, seamCount: 3, rivetDensity: 0.9 }),
    ivoryHi: materials.createArmorMaterial(pal.armorHighlight, { seed: seed + 1, seamCount: 3, rivetDensity: 0.6 }),
    ivoryMid: materials.createArmorMaterial(pal.armorMid, { seed: seed + 2, seamCount: 2, rivetDensity: 0.7 }),
    iron: materials.createMetalMaterial(pal.darkSteel, { seed: seed + 3, roughness: 0.56, metalness: 0.58 }),
    steel: materials.createMetalMaterial(pal.metal, { seed: seed + 4, roughness: 0.44, metalness: 0.65 }),
    copper: materials.createMetalMaterial(pal.copper, { seed: seed + 5, roughness: 0.34, metalness: 0.78 }),
    copperHi: materials.createMetalMaterial(pal.copperHighlight, { seed: seed + 6, roughness: 0.30, metalness: 0.80 }),
    porcelain: materials.createArmorMaterial(pal.porcelain, { seed: seed + 7, seamCount: 2, rivetDensity: 0, roughness: 0.24, metalness: 0.12 }),
    ozone: materials.createEmissiveMaterial(pal.accent, 1.55),
    crystal: materials.createEmissiveMaterial(pal.crystal, 1.45),
    glass: materials.createGlassMaterial(pal.accent)
  };
}

/**
 * Add articulated cast-iron walker legs arranged around `root`.
 * Returns an array of `{ pivot, side, baseAngle, z }` for walk-cycle animation.
 */
export function addWalkerLegs(THREE, parent, vm, legConfigs) {
  const legs = [];
  for (const cfg of legConfigs) {
    const { x, y, z, hipOut = 0.55, upperLen = 0.75, lowerLen = 0.95, thickness = 0.22, footR = 0.28 } = cfg;
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    parent.add(pivot);

    const side = x >= 0 ? 1 : -1;
    // Brass hip joint drum
    const hipDrum = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 0.95, thickness * 0.95, thickness * 1.4, 10), vm.copper);
    hipDrum.rotation.z = Math.PI / 2;
    pivot.add(hipDrum);

    // Upper angled femur
    const femur = new THREE.Mesh(new THREE.BoxGeometry(hipOut, thickness * 0.85, thickness * 0.95), vm.ivoryMid);
    femur.position.set(side * hipOut * 0.5, 0.08, 0);
    femur.rotation.z = side * 0.22;
    pivot.add(femur);

    // Knee cap + lower tibia strut down to ground
    const knee = new THREE.Mesh(new THREE.SphereGeometry(thickness * 0.78, 8, 6), vm.iron);
    knee.position.set(side * hipOut, 0.14, 0);
    pivot.add(knee);

    const tibia = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 0.45, thickness * 0.62, lowerLen, 8), vm.iron);
    tibia.position.set(side * (hipOut + 0.12), 0.14 - lowerLen * 0.5, 0);
    tibia.rotation.z = side * 0.16;
    pivot.add(tibia);

    // Heavy splayed footpad sitting on y = 0
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(footR * 0.72, footR, 0.18, 8), vm.steel);
    foot.position.set(side * (hipOut + 0.22), -y + 0.09, 0);
    pivot.add(foot);

    void upperLen;
    legs.push({ pivot, side, baseX: x, baseY: y, baseZ: z });
  }
  return legs;
}

/** Animate walker legs during `move` frames. */
export function animateWalkerLegs(legs, anim, frameIdx) {
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (anim === "move") {
      const phase = ((i % 2 === 0 ? 0 : 1) + frameIdx) % 2 === 0 ? 1 : -1;
      leg.pivot.rotation.y = phase * 0.18;
      leg.pivot.position.y = leg.baseY + (phase > 0 ? 0.08 : -0.02);
    } else {
      leg.pivot.rotation.y = 0;
      leg.pivot.position.y = leg.baseY;
    }
  }
}

/** Build a copper Tesla coil spire with porcelain rings and glowing ozone orb. */
export function createTeslaCoil(THREE, vm, { height = 1.6, radius = 0.24, rings = 3 } = {}) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.88, height, 10), vm.copper);
  core.position.set(0, height * 0.5, 0);
  g.add(core);

  for (let i = 0; i < rings; i++) {
    const t = (i + 1) / (rings + 1);
    const rr = radius * (1.28 - t * 0.22);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(rr, radius * 0.24, 8, 14), vm.porcelain);
    torus.rotation.x = Math.PI / 2;
    torus.position.set(0, height * t, 0);
    g.add(torus);
  }

  const orb = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.95, 10, 8), vm.ozone);
  orb.position.set(0, height + radius * 0.55, 0);
  g.add(orb);

  return { group: g, orb };
}

/** Build a horizontal porcelain-ringed arc projector barrel pointing North (-Z). */
export function createArcBarrel(THREE, vm, { length = 2.0, radius = 0.14, rings = 3 } = {}) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius, length, 10), vm.copper);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, -length * 0.5);
  g.add(shaft);

  for (let i = 0; i < rings; i++) {
    const z = -length * (0.28 + (i / Math.max(1, rings)) * 0.56);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.45, radius * 0.28, 7, 12), vm.porcelain);
    ring.position.set(0, 0, z);
    g.add(ring);
  }

  const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.05, 8, 8), vm.ozone);
  tip.position.set(0, 0, -length - radius * 0.35);
  g.add(tip);

  return { group: g, tip };
}
