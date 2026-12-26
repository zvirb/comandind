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
 * Add a reusable Voltaic raised-pod track base replacing walker legs (NW01 / Q54).
 * Two narrow rounded-end track pods with dark iron link cleats, exposed copper
 * road wheels, and ivory upper fenders joined by a solid dark iron chassis up
 * to the hull underside so nothing floats. Never team-coloured (DS13).
 */
export function addTrackBase(THREE, parent, vm, {
  halfWidth = 1.24,
  halfLength = 1.72,
  height = 0.78,
  podWidth = 0.44,
  wheelCount = 4
} = {}) {
  const group = new THREE.Group();
  parent.add(group);

  const podRadius = Math.max(0.24, Math.min(0.42, height * 0.46));
  const straightHalf = Math.max(0.4, halfLength - podRadius);
  const trackCenterY = podRadius;

  // Solid dark iron central chassis tying both pods firmly into the hull underside
  const chassisH = Math.max(0.32, height - podRadius * 0.35 + 0.14);
  const chassisW = Math.max(0.6, (halfWidth - podWidth * 0.35) * 2);
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(chassisW, chassisH, straightHalf * 1.92),
    vm.iron
  );
  chassis.position.set(0, podRadius * 0.55 + chassisH * 0.5, 0);
  group.add(chassis);

  // Cross-axle beams linking the chassis solidly to both track pods
  for (const az of [-straightHalf * 0.62, 0, straightHalf * 0.62]) {
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, halfWidth * 2.04, 8),
      vm.steel
    );
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, trackCenterY, az);
    group.add(axle);
  }

  const pods = [];
  const wheels = [];
  const linkGroups = [];
  const beltLen = straightHalf * 2;
  const cleatCount = 7;

  for (const side of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(side * halfWidth, 0, 0);
    group.add(pod);

    // Narrow dark iron tread belt core
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(podWidth, podRadius * 2, beltLen),
      vm.iron
    );
    core.position.set(0, trackCenterY, 0);
    pod.add(core);

    // Rounded front and rear sprocket ends
    for (const endZ of [-straightHalf, straightHalf]) {
      const endDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(podRadius, podRadius, podWidth, 12),
        vm.iron
      );
      endDrum.rotation.z = Math.PI / 2;
      endDrum.position.set(0, trackCenterY, endZ);
      pod.add(endDrum);

      // Exposed burnished copper drive/idler hubs
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(podRadius * 0.58, podRadius * 0.58, podWidth + 0.08, 10),
        vm.copper
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.set(0, trackCenterY, endZ);
      pod.add(hub);
    }

    // Exposed copper road wheels along the side of the raised pod
    const count = Math.max(2, wheelCount);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const wz = t * straightHalf * 0.72;
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(podRadius * 0.62, podRadius * 0.62, podWidth + 0.09, 10),
        vm.copper
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, trackCenterY * 0.88, wz);
      pod.add(wheel);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(podRadius * 0.28, podRadius * 0.28, podWidth + 0.13, 8),
        vm.iron
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(0, trackCenterY * 0.88, wz);
      pod.add(cap);

      wheels.push(wheel);
    }

    // Animated dark-iron track link cleats stepping along the top and bottom runs
    const cleats = [];
    const stepZ = beltLen / cleatCount;
    for (let i = 0; i < cleatCount; i++) {
      const z0 = -straightHalf + (i + 0.5) * stepZ;
      const topCleat = new THREE.Mesh(
        new THREE.BoxGeometry(podWidth + 0.05, 0.06, 0.12),
        vm.steel
      );
      topCleat.position.set(0, trackCenterY + podRadius + 0.02, z0);
      pod.add(topCleat);

      const botCleat = new THREE.Mesh(
        new THREE.BoxGeometry(podWidth + 0.05, 0.05, 0.12),
        vm.iron
      );
      botCleat.position.set(0, 0.025, z0);
      pod.add(botCleat);

      cleats.push({ top: topCleat, bottom: botCleat, baseZ: z0, minZ: -straightHalf, maxZ: straightHalf, span: beltLen });
    }
    linkGroups.push(...cleats);

    // Narrow enamel-ivory fender arching cleanly above the raised pod (not a slab skirt!)
    const fenderY = trackCenterY + podRadius + 0.12;
    const fenderTop = new THREE.Mesh(
      new THREE.BoxGeometry(podWidth + 0.12, 0.10, beltLen * 0.96),
      vm.ivory
    );
    fenderTop.position.set(0, fenderY, 0);
    pod.add(fenderTop);

    // Tapered front/rear ivory mudguard lips
    for (const endDir of [-1, 1]) {
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(podWidth + 0.10, 0.09, podRadius * 1.08),
        vm.ivoryHi
      );
      lip.position.set(0, fenderY - 0.10, endDir * (straightHalf + podRadius * 0.30));
      lip.rotation.x = endDir * 0.55;
      pod.add(lip);
    }

    // Small structural struts tying the fender into the chassis (keeps pod feeling raised & distinct)
    for (const sz of [-straightHalf * 0.48, straightHalf * 0.48]) {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.22, 0.18),
        vm.iron
      );
      strut.position.set(-side * podWidth * 0.32, fenderY - 0.10, sz);
      pod.add(strut);
    }

    pods.push(pod);
  }

  return { group, pods, wheels, links: linkGroups, height, podRadius };
}

/** Step track link cleats and road wheels during `move` frames; hold still on `idle`. */
export function animateTrackBase(base, anim, frameIdx) {
  if (!base || !Array.isArray(base.links)) return;
  const isMoving = anim === "move";
  const phase = isMoving ? ((frameIdx % 4) / 4) : 0;

  for (const cleat of base.links) {
    const step = cleat.span / 7;
    if (!isMoving) {
      cleat.top.position.z = cleat.baseZ;
      cleat.bottom.position.z = cleat.baseZ;
    } else {
      let tz = cleat.baseZ + phase * step;
      if (tz > cleat.maxZ) tz -= cleat.span;
      let bz = cleat.baseZ - phase * step;
      if (bz < cleat.minZ) bz += cleat.span;
      cleat.top.position.z = tz;
      cleat.bottom.position.z = bz;
    }
  }

  if (Array.isArray(base.wheels)) {
    const angle = isMoving ? -phase * Math.PI * 0.5 : 0;
    for (const w of base.wheels) {
      w.rotation.x = angle;
    }
  }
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
