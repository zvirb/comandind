/**
 * Faction A Tech Center / Research Lab (GA-B09, sprite id `a-tech`, 2x2 tiles).
 * DS02 UNCC aesthetic: fortified sandy-gold laboratory block crowned by a
 * panoramic cyan glass observation atrium dome with glowing internal research
 * core, rotating rooftop telemetry dish, cyan lab window slits, and
 * team-colored upper armored wing roofs.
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
  const pal = palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 491, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 492, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 493, seamCount: 3, rivetDensity: 0.8 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 494, seamCount: 2, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 495, roughness: 0.44, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 496, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");
  const glass = materials.createGlassMaterial(pal.accent || "#3BA4E8");

  const coreCyan = materials.createEmissiveMaterial("#5CC8FF", 1.55);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [coreCyan, beaconMat];
  const baseEmissiveIntensities = [1.55, 1.35];

  const root = new THREE.Group();

  // Exact 2x2 concrete ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 490
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main fortified laboratory block
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.96, 2.02), armorPrimary);
  hall.position.set(0, 0.58, 0.0);
  body.add(hall);

  // Flanking team-colored armored wing roofs
  for (const sx of [-0.62, 0.62]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 1.72), armorHighlight);
    wing.position.set(sx, 1.14, 0.02);
    markTeam(wing);
    body.add(wing);
  }
  const frontTab = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.36), armorHighlight);
  frontTab.position.set(0, 1.12, 0.72);
  markTeam(frontTab);
  body.add(frontTab);

  // Corner reinforced buttresses
  for (const sx of [-0.76, 0.76]) {
    for (const sz of [-0.92, 0.92]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.00, 0.22), armorDark);
      pil.position.set(sx, 0.60, sz);
      body.add(pil);
    }
  }

  // Central panoramic cyan glass atrium dome & inner research core
  const domeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.24, 14), darkSteel);
  domeRim.position.set(-0.08, 1.18, -0.10);
  body.add(domeRim);

  const coreCol = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.68, 10), coreCyan);
  coreCol.position.set(-0.08, 1.54, -0.10);
  body.add(coreCol);

  const domeGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    glass
  );
  domeGlass.position.set(-0.08, 1.28, -0.10);
  body.add(domeGlass);

  // Geodesic steel structural arch ribs over glass dome
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.04, 6, 16, Math.PI), metal);
    rib.position.set(-0.08, 1.28, -0.10);
    rib.rotation.y = (i / 3) * Math.PI;
    body.add(rib);
  }

  // Rotating rooftop telemetry ring encircling atrium base
  const scanPivot = new THREE.Group();
  scanPivot.position.set(-0.08, 1.38, -0.10);
  body.add(scanPivot);
  const scanBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.14), metal);
  scanPivot.add(scanBar);
  for (const sx of [-0.70, 0.70]) {
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), coreCyan);
    node.position.set(sx, 0.06, 0);
    scanPivot.add(node);
  }

  // Rooftop uplink dish on NE corner
  const dishBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.34, 8), armorMid);
  dishBase.position.set(0.56, 1.38, -0.66);
  body.add(dishBase);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.08, 0.14, 12), metal);
  dish.position.set(0.56, 1.62, -0.66);
  dish.rotation.x = -0.65;
  dish.rotation.z = -0.25;
  body.add(dish);
  const dishBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), beaconMat);
  dishBeacon.position.set(0.56, 1.80, -0.66);
  body.add(dishBeacon);

  // Glowing cyan server/lab window slits on south facade
  for (const sx of [-0.46, 0.46]) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.10), coreCyan);
    slit.position.set(sx, 0.74, 1.01);
    body.add(slit);
  }

  // South recessed security entry bay & hazard bar
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.12), darkSteel);
  door.position.set(0, 0.40, 1.04);
  body.add(door);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.14), hazardMat);
  stripe.position.set(0, 0.72, 1.04);
  body.add(stripe);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.05, 498);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.34, 1.24, 0.48, 0.28, false],
    [-0.18, 1.76, -0.10, 0.30, true],
    [0.52, 1.48, -0.58, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 499);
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
              scanPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.5;
              coreCyan.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.05;
            } else if (mode === "active") {
              scanPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              coreCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.2;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 2.0 : 0.85;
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
