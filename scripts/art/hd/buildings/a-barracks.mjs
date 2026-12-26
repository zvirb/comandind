/**
 * Faction A Barracks (GA-B05, sprite id `a-barracks`, 2x2 tiles).
 * DS02 UNCC aesthetic: fortified low armored bunker hall with angled parapet,
 * wide recessed south infantry exit door with warm entry lighting, comms mast,
 * rotating roof spotlight/beacon, and team-colored roof armor plating.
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

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 451, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 452, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 453, seamCount: 3, rivetDensity: 0.8 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 454, seamCount: 2, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 455, roughness: 0.44, metalness: 0.66 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 456, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");
  const opticGlass = materials.createGlassMaterial(pal.accent || "#3BA4E8");

  const entryLight = materials.createEmissiveMaterial("#FFE194", 1.3);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [entryLight, beaconMat];
  const baseEmissiveIntensities = [1.3, 1.35];

  const root = new THREE.Group();

  // Exact 2x2 ground plate (96x96 px) with southern exit strip
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 450,
    dockStrip: { width: 1.0, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main fortified bunker hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.94, 2.02), armorPrimary);
  hall.position.set(0, 0.57, -0.04);
  body.add(hall);

  // Angled upper parapet bunker cap
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 1.88), armorMid);
  parapet.position.set(0, 1.14, -0.04);
  body.add(parapet);

  // Team-colored armored roof plates
  const roofCenter = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 1.24), armorHighlight);
  roofCenter.position.set(0, 1.31, -0.08);
  markTeam(roofCenter);
  body.add(roofCenter);

  // Front armored overhang brow above southern exit door
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.38), armorHighlight);
  brow.position.set(0, 0.96, 1.06);
  body.add(brow);

  // Recessed southern infantry blast door
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.16), darkSteel);
  doorFrame.position.set(0, 0.46, 0.98);
  body.add(doorFrame);
  const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.08), entryLight);
  doorGlow.position.set(0, 0.80, 1.04);
  body.add(doorGlow);
  const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.18), hazardMat);
  hazardBar.position.set(0, 0.88, 1.02);
  body.add(hazardBar);

  // Observation slit windows on south corners
  for (const sx of [-0.56, 0.56]) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.10), opticGlass);
    slit.position.set(sx, 0.68, 0.99);
    body.add(slit);
  }

  // Reinforced corner buttress pillars
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-0.96, 0.88]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.98, 0.22), armorDark);
      pil.position.set(sx, 0.58, sz);
      body.add(pil);
    }
  }

  // Roof comms bunker & short antenna mast (NW corner, much lower than power stacks)
  const commsBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.56), armorDark);
  commsBox.position.set(-0.38, 1.54, -0.58);
  body.add(commsBox);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.88, 6), metal);
  mast.position.set(-0.52, 2.04, -0.68);
  body.add(mast);

  // Rotating roof spotlight / beacon bar (idle/active animation)
  const lightPivot = new THREE.Group();
  lightPivot.position.set(0.36, 1.48, -0.42);
  body.add(lightPivot);
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.18, 8), darkSteel);
  lightPivot.add(mount);
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.18), metal);
  lampHead.position.set(0, 0.14, 0.08);
  lightPivot.add(lampHead);
  const lampLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.08), beaconMat);
  lampLens.position.set(0, 0.14, 0.18);
  lightPivot.add(lampLens);

  // Side HVAC louver unit
  const hvac = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.72), metal);
  hvac.position.set(0.84, 0.56, -0.04);
  body.add(hvac);

  // Scaffold, scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.75, 458);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.18, 1.40, 0.12, 0.30, false],
    [-0.36, 1.74, -0.52, 0.26, true],
    [0.0, 0.24, 0.96, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 459);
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
              lightPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.6 - 0.3;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.4 : 0.75;
            } else if (mode === "active") {
              lightPivot.rotation.y = Math.sin((f / Math.max(1, total)) * Math.PI * 2) * 0.9;
              entryLight.emissiveIntensity = f % 2 === 0 ? 1.8 : 1.05;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.0;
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
