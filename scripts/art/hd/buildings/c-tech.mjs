/**
 * Faction C High-Voltage Research Lab / Tech Center (GC-B09, sprite id `c-tech`, 2x2 tiles).
 * DS02 Voltaic / GEC aesthetic: ivory & copper pavilion supporting twin
 * electric-cyan Tesla discharge towers flanking a central Faraday lab chamber,
 * encircled by an orbiting copper calibration ring with an active plasma arc
 * bridge linking the twin tower orbs.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
  const pal = palette || materials.PALETTES.voltaic;
  const { markTeam } = materials;

  const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 671, seamCount: 3, rivetDensity: 0.45 });
  const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 672, seamCount: 3, rivetDensity: 0.4 });
  const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 674, seamCount: 2, rivetDensity: 0.15 });
  const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 675, roughness: 0.32, metalness: 0.8 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 676, roughness: 0.5, metalness: 0.65 });
  const glass = materials.createGlassMaterial(pal.accent || "#38BDF8");
  const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

  const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.55);
  const arcBright = materials.createEmissiveMaterial("#C4F2FF", 2.2);
  const emissiveMats = [arcCyan, arcBright];
  const baseEmissiveIntensities = [1.55, 2.2];

  const root = new THREE.Group();

  // Exact 2x2 warm stone/parchment ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#7E7B71",
    curbColor: "#45423C",
    seed: 670
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main ivory research pavilion base
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.78, 2.02), ivory);
  hall.position.set(0, 0.48, 0.0);
  body.add(hall);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.16, 1.84), ivoryHi);
  deck.position.set(0, 0.94, 0.0);
  body.add(deck);

  // Prominent team-colored terrace banners
  for (const sx of [-0.62, 0.62]) {
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 1.62), copper);
    banner.position.set(sx, 1.06, 0.0);
    markTeam(banner);
    body.add(banner);
  }
  const southTab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.30), copper);
  southTab.position.set(0, 1.06, 0.72);
  markTeam(southTab);
  body.add(southTab);

  // Central Faraday glass lab chamber with copper cage arch
  const chamberBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 12), darkSteel);
  chamberBase.position.set(0, 1.12, -0.02);
  body.add(chamberBase);
  const chamber = new THREE.Mesh(new THREE.SphereGeometry(0.40, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  chamber.position.set(0, 1.24, -0.02);
  body.add(chamber);
  const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), arcCyan);
  innerCore.position.set(0, 1.38, -0.02);
  body.add(innerCore);

  // Orbiting copper calibration ring around the central Faraday chamber
  const orbitPivot = new THREE.Group();
  orbitPivot.position.set(0, 1.44, -0.02);
  body.add(orbitPivot);
  const calRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 6, 18), copper);
  calRing.rotation.x = Math.PI / 2;
  orbitPivot.add(calRing);
  for (const sx of [-0.56, 0.56]) {
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), arcCyan);
    node.position.set(sx, 0, 0);
    orbitPivot.add(node);
  }

  // Twin tall copper & porcelain Tesla discharge towers flanking chamber
  for (const sx of [-0.62, 0.62]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 1.28, 10), copper);
    tower.position.set(sx, 1.66, -0.46);
    body.add(tower);
    for (const cy of [1.44, 1.72, 1.98]) {
      const ins = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.04, 6, 12), porcelain);
      ins.rotation.x = Math.PI / 2;
      ins.position.set(sx, cy, -0.46);
      body.add(ins);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), arcBright);
    orb.position.set(sx, 2.40, -0.46);
    body.add(orb);
  }

  // Active high-voltage spark bridge linking both Tesla orbs
  const arcBridge = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.075, 0.075), arcBright);
  arcBridge.position.set(0, 2.40, -0.46);
  arcBridge.visible = false;
  body.add(arcBridge);

  // South access hatch & hazard bar
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.14), darkSteel);
  hatch.position.set(0, 0.32, 1.02);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.08, 0.16), hazardMat);
  hatchBar.position.set(0, 0.56, 1.02);
  body.add(hatchBar);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.35, 678);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.24, 1.12, 0.44, 0.28, false],
    [-0.18, 1.56, -0.02, 0.28, true],
    [0.54, 1.98, -0.44, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 679);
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
              arcBridge.visible = false;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.05;
              arcBright.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.3;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              orbitPivot.rotation.y = p * Math.PI * 2;
              arcBridge.visible = f % 2 === 1;
              arcCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.25;
              arcBright.emissiveIntensity = f % 2 === 0 ? 3.0 : 1.4;
            } else {
              arcBridge.visible = false;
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
