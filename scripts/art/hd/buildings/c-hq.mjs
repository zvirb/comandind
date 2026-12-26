/**
 * Faction C Construction Yard / HQ (GC-B01, sprite id `c-hq`, 5x5 tiles).
 * DS02 Voltaic / GEC aesthetic: grand Art-Deco domed central laboratory in
 * ivory/parchment, burnished copper ribs, and white porcelain insulators,
 * crowned with a glowing electric-cyan Tesla finial and orbiting fabrication
 * gantry ring. Twin flanked wing halls frame a wide southern deployment apron
 * visibly sized for 3x MCV.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
  const pal = palette || materials.PALETTES.voltaic;
  const { markTeam } = materials;

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 601, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 602, seamCount: 3, rivetDensity: 0.4 });
  const ivoryMid = materials.createArmorMaterial(pal.armorMid || "#B8B09B", { seed: 603, seamCount: 3, rivetDensity: 0.4 });
  const stoneDark = materials.createArmorMaterial(pal.armorShadow || "#6E6A5E", { seed: 604, seamCount: 2, rivetDensity: 0.35 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 605, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 606, roughness: 0.34, metalness: 0.78 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 607, roughness: 0.5, metalness: 0.65 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.5);
  const arcBright = materials.createEmissiveMaterial("#B5EEFF", 2.0);
  const emissiveMats = [arcCyan, arcBright];
  const baseEmissiveIntensities = [1.5, 2.0];

  const root = new THREE.Group();

  // Exact 5x5 warm stone/parchment ground plate (240x240 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 600,
    dockStrip: { width: 2.8, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // North raised rotunda terrace
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.86, 2.65), ivory);
  terrace.position.set(0, 0.52, -1.65);
  body.add(terrace);

  const terraceTrim = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.14, 2.72), copper);
  terraceTrim.position.set(0, 0.96, -1.65);
  body.add(terraceTrim);

  // Circular laboratory drum supporting the grand dome
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.66, 1.05, 16), ivoryHi);
  drum.position.set(0, 1.46, -1.52);
  body.add(drum);

  const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.58, 0.20, 16), ivoryMid);
  drumBand.position.set(0, 1.78, -1.52);
  markTeam(drumBand);
  body.add(drumBand);

  // Grand domed central laboratory (porcelain hemisphere + copper meridian ribs)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    porcelain
  );
  dome.position.set(0, 1.94, -1.52);
  body.add(dome);

  // Copper meridian arches spanning the dome
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.075, 6, 18, Math.PI), copper);
    rib.position.set(0, 1.94, -1.52);
    rib.rotation.y = (i / 4) * Math.PI;
    body.add(rib);
  }

  // Porcelain apex insulator stack + glowing electric-cyan Tesla finial orb
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.28, 10), copper);
  collar.position.set(0, 3.32, -1.52);
  body.add(collar);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), arcCyan);
  orb.position.set(0, 3.68, -1.52);
  body.add(orb);

  // Orbiting copper/arc fabrication gantry ring around the rotunda
  const orbitPivot = new THREE.Group();
  orbitPivot.position.set(0, 2.02, -1.52);
  body.add(orbitPivot);
  const gantryRing = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.08, 6, 20), copper);
  gantryRing.rotation.x = Math.PI / 2;
  orbitPivot.add(gantryRing);
  const arcNodes = [];
  for (let n = 0; n < 3; n++) {
    const a = (n / 3) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.34), darkSteel);
    arm.position.set(Math.cos(a) * 1.78, 0.14, Math.sin(a) * 1.78);
    arm.rotation.y = -a;
    orbitPivot.add(arm);
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), arcBright);
    node.position.set(Math.cos(a) * 1.78, 0.36, Math.sin(a) * 1.78);
    orbitPivot.add(node);
    arcNodes.push(node);
  }

  // Twin flanking Art-Deco laboratory wing halls framing southern deployment bay
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.18, 3.35), ivory);
    wing.position.set(sx * 1.66, 0.68, 0.82);
    body.add(wing);

    const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.18, 3.05), ivoryHi);
    wingRoof.position.set(sx * 1.66, 1.34, 0.82);
    body.add(wingRoof);

    // Prominent team-colored wing roof banner panels (clearly legible blue/red!)
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 2.48), copper);
    banner.position.set(sx * 1.66, 1.46, 0.82);
    markTeam(banner);
    body.add(banner);

    // Flanking south porcelain insulator arc pylon
    const pylonBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.68, 10), stoneDark);
    pylonBase.position.set(sx * 1.64, 1.76, 1.98);
    body.add(pylonBase);
    for (const ry of [1.96, 2.18]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 12), copper);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(sx * 1.64, ry, 1.98);
      body.add(coil);
    }
    const pylonTip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), arcCyan);
    pylonTip.position.set(sx * 1.64, 2.38, 1.98);
    body.add(pylonTip);
  }

  // Wide recessed southern deployment apron & portal (fits 3x MCV)
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 3.35), darkSteel);
  bayFloor.position.set(0, 0.14, 1.06);
  body.add(bayFloor);

  // Subtle glowing blue portal threshold strip inside bay
  const bayStrip = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.04, 0.22), arcCyan);
  bayStrip.position.set(0, 0.19, 0.08);
  body.add(bayStrip);

  for (const rx of [-0.96, 0.96]) {
    const guide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 2.85), hazardMat);
    guide.position.set(rx, 0.19, 1.18);
    body.add(guide);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.85, 608);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.75, 2.45, -1.25, 0.44, false],
    [1.15, 1.55, 0.85, 0.42, false],
    [0.0, 3.25, -1.52, 0.48, true],
    [-1.66, 1.55, 0.85, 0.44, true],
    [0.0, 0.22, 1.25, 0.56, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 609);
  root.add(rubble);

  return {
    root,
    applyPose(anim, frameIdx, totalFrames) {
      applyStandardBuildingState(
        {
          body,
          scaffold,
          rubble,
          lightScorch,
          heavyScorch,
          emissiveMats,
          baseEmissiveIntensities,
          animateMotion(mode, f, total) {
            if (mode === "idle") {
              const p = f / Math.max(1, total);
              orbitPivot.rotation.y = p * Math.PI * 0.5;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.6 : 1.1;
              for (const n of arcNodes) n.visible = false;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              orbitPivot.rotation.y = p * Math.PI * 1.5;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.3;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.6 : 1.2;
              for (let i = 0; i < arcNodes.length; i++) {
                arcNodes[i].visible = (f + i) % 2 === 0;
              }
            } else {
              for (const n of arcNodes) n.visible = false;
            }
          }
        },
        anim,
        frameIdx,
        totalFrames
      );
    }
  };
}
