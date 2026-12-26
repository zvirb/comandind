/**
 * Faction B Builder (Nod-style angular charcoal/crimson MCV).
 * Stealth-faceted 8-wheel mobile command rig with crimson prow stripes,
 * folded obsidian crane assembly, and animated 4-frame deploy unfold.
 */
export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 201, seamCount: 4, rivetDensity: 1.1 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 202, seamCount: 4, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 203, seamCount: 3, rivetDensity: 0.6 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 204, seamCount: 3, rivetDensity: 0.7 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 205 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 206, roughness: 0.5 });
  const glass = materials.createGlassMaterial(pal.accent);
  const headlight = materials.createEmissiveMaterial("#FF5544", 1.25);
  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  // Lower armored spine
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.56, 5.2), armorDark);
  lower.position.set(0, 0.52, 0);
  hull.add(lower);

  // Main faceted upper deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.68, 4.75), armorPrimary);
  deck.position.set(0, 1.06, 0.12);
  hull.add(deck);

  // Sloped angular prow (-Z North)
  const prow = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.52, 1.32), armorHighlight);
  prow.position.set(0, 0.90, -2.28);
  prow.rotation.x = 0.48;
  hull.add(prow);

  const cabVisor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 0.14), glass);
  cabVisor.position.set(0, 1.24, -2.22);
  cabVisor.rotation.x = 0.35;
  hull.add(cabVisor);

  for (const sx of [-0.95, 0.95]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.12), headlight);
    lamp.position.set(sx, 0.72, -2.74);
    hull.add(lamp);

    const towHook = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), metal);
    towHook.position.set(sx * 0.52, 0.58, -2.76);
    hull.add(towHook);
  }

  // Front armored radiator grille slats
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.10), darkSteel);
  frontGrille.position.set(0, 0.72, -2.72);
  hull.add(frontGrille);
  for (let g = -2; g <= 2; g++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.12), metal);
    slat.position.set(g * 0.22, 0.72, -2.73);
    hull.add(slat);
  }

  // Crimson command stripes (team-colour tagged)
  for (const side of [-1, 1]) {
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 4.1), crimson);
    sideStripe.position.set(side * 1.40, 1.02, 0.15);
    markTeam(sideStripe);
    hull.add(sideStripe);
  }

  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 3.65), crimson);
  topPlate.position.set(0, 1.44, 0.35);
  markTeam(topPlate);
  hull.add(topPlate);

  // Side deck louver vents, bolted hatch plates & twin rear exhaust stacks
  for (const side of [-1, 1]) {
    for (let vz = -1.2; vz <= 1.8; vz += 0.75) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.42), darkSteel);
      vent.position.set(side * 1.18, 1.42, vz);
      hull.add(vent);
    }
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.68, 8), metal);
    exhaust.position.set(side * 1.04, 1.56, 2.22);
    hull.add(exhaust);
  }

  for (const [hx, hz] of [[-0.58, -0.82], [0.58, -0.82]]) {
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.42), armorHighlight);
    hatch.position.set(hx, 1.53, hz);
    hull.add(hatch);
    for (const [bx, bz] of [[-0.17, -0.15], [0.17, -0.15], [-0.17, 0.15], [0.17, 0.15]]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 6), metal);
      bolt.position.set(hx + bx, 1.56, hz + bz);
      hull.add(bolt);
    }
  }

  // 8 heavy angular wheels
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    for (const wz of [-1.95, -0.65, 0.65, 1.95]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.44, 14), treadMatA);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.38, 0.50, wz);
      hull.add(wheel);
      treadMeshes.push(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 8), metal);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 1.38, 0.50, wz);
      hull.add(hub);

      for (let b = 0; b < 6; b++) {
        const ba = (b / 6) * Math.PI * 2;
        const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.51, 6), armorHighlight);
        lug.rotation.z = Math.PI / 2;
        lug.position.set(side * 1.38, 0.50 + Math.cos(ba) * 0.16, wz + Math.sin(ba) * 0.16);
        hull.add(lug);
      }
    }
  }

  // Folded / deployable central gantry crane
  const cranePivot = new THREE.Group();
  cranePivot.position.set(0, 1.48, 1.25);
  root.add(cranePivot);

  const craneMast = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 2.85), darkSteel);
  craneMast.position.set(0, 0.22, -1.25);
  cranePivot.add(craneMast);

  // Crane truss ribs, winch drum & hydraulic cylinder
  for (let cz = -2.25; cz <= -0.25; cz += 0.50) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.50, 0.08), metal);
    rib.position.set(0, 0.22, cz);
    cranePivot.add(rib);
  }
  const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.72, 10), metal);
  winch.rotation.z = Math.PI / 2;
  winch.position.set(0, 0.34, -0.15);
  cranePivot.add(winch);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.35, 8), metal);
  cyl.rotation.x = Math.PI / 2 - 0.14;
  cyl.position.set(0, 0.48, -0.95);
  cranePivot.add(cyl);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), glass);
  beacon.position.set(0, 0.48, -2.55);
  cranePivot.add(beacon);

  // Deployable side stabilizer arms
  const outriggers = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 1.85), armorHighlight);
    arm.position.set(side * 1.22, 0.62, 0.35);
    root.add(arm);
    outriggers.push({ arm, side });
  }

  return {
    root,
    treadMeshes,
    treadMatA,
    treadMatB,
    applyPose(anim, frameIdx) {
      if (anim === "deploy") {
        const t = (frameIdx + 1) / 4;
        cranePivot.rotation.x = t * 1.05;
        for (const o of outriggers) {
          o.arm.position.x = o.side * (1.22 + t * 1.05);
          o.arm.position.y = 0.62 - t * 0.32;
        }
      } else {
        cranePivot.rotation.x = 0;
        for (const o of outriggers) {
          o.arm.position.x = o.side * 1.22;
          o.arm.position.y = 0.62;
        }
      }
    }
  };
}
