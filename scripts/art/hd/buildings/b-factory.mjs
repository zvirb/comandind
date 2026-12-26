/**
 * Faction B Airstrip / Vehicle Factory (GB-B06, sprite id `b-factory`, 5x5 tiles).
 * DS02 NALF aesthetic: open-deck tactical obsidian airstrip (distinct from
 * UNCC enclosed hangar) with dark tarmac runway, dashed centerline & threshold
 * chevrons, animated chasing runway approach lights, east-flank control tower
 * with rotating radar dish, west service bunker, and wide recessed southern
 * roll-off / cargo lift bay visibly sized for 3x MCV & heavy tanks.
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
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 541, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 542, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 543, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 544, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 545, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 546, roughness: 0.52, metalness: 0.6 });
  const tarmac = materials.createArmorMaterial("#292C32", { seed: 547, seamCount: 2, rivetDensity: 0.25 });
  const markingMat = materials.createArmorMaterial("#CFD4DC", { seed: 548, seamCount: 1, rivetDensity: 0.0 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");
  const opticGlass = materials.createGlassMaterial("#FF6644");

  const runwayLights = [];
  const emissiveMats = [];
  const baseEmissiveIntensities = [];
  for (let i = 0; i < 5; i++) {
    const lm = materials.createEmissiveMaterial("#FFAA22", 1.15);
    runwayLights.push(lm);
    emissiveMats.push(lm);
    baseEmissiveIntensities.push(1.15);
  }
  const beaconMat = materials.createEmissiveMaterial("#FF3322", 1.45);
  emissiveMats.push(beaconMat);
  baseEmissiveIntensities.push(1.45);

  const root = new THREE.Group();

  // Exact 5x5 obsidian ground plate (240x240 px) with wide southern roll-off strip
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 540,
    dockStrip: { width: 3.1, offsetX: -0.25 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // --- Main Open-Deck Tactical Tarmac Runway (Z runs north -> south, scaled by Z_DEPTH_SCALE = SQRT2) ---
  const runway = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.08, 6.25), tarmac);
  runway.position.set(-0.25, 0.14, -0.05);
  body.add(runway);

  // Runway shoulder curbs
  for (const sx of [-1.72, 1.22]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 6.18), armorDark);
    curb.position.set(sx, 0.17, -0.05);
    body.add(curb);
  }

  // North & south threshold piano-key markings
  for (const endZ of [-2.78, 2.66]) {
    for (let k = -2; k <= 2; k++) {
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.44), markingMat);
      key.position.set(-0.25 + k * 0.44, 0.19, endZ);
      body.add(key);
    }
  }

  // Dashed centerline markings running down the strip
  for (let d = 0; d < 5; d++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.56), markingMat);
    dash.position.set(-0.25, 0.19, -1.92 + d * 0.96);
    body.add(dash);
  }

  // Side hazard roll-off borders on south cargo delivery apron
  for (const sx of [-1.52, 1.02]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.45), hazardMat);
    rail.position.set(sx, 0.20, 2.32);
    body.add(rail);
  }

  // Recessed central vehicle delivery / underground lift hatch inside strip (fits 3x MCV)
  const liftFrame = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.04, 1.72), darkSteel);
  liftFrame.position.set(-0.25, 0.185, 0.65);
  body.add(liftFrame);
  const liftSeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.66), hazardMat);
  liftSeam.position.set(-0.25, 0.19, 0.65);
  body.add(liftSeam);

  // 5 pairs of runway approach & edge lights (animate chase sequence on active!)
  for (let i = 0; i < 5; i++) {
    const lz = -2.15 + i * 1.08;
    for (const sx of [-1.56, 1.06]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.14, 8), darkSteel);
      pod.position.set(sx, 0.23, lz);
      body.add(pod);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 8), runwayLights[i]);
      lens.position.set(sx, 0.30, lz);
      body.add(lens);
    }
  }

  // --- East-Flank Obsidian Stealth Control Tower & Operations Wing ---
  const opsBase = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.88, 3.85), armorPrimary);
  opsBase.position.set(1.88, 0.54, -0.78);
  body.add(opsBase);

  const opsTeamPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 1.65), crimson);
  opsTeamPanel.position.set(1.88, 1.04, 0.18);
  markTeam(opsTeamPanel);
  body.add(opsTeamPanel);

  // Elevated Control Tower Cab (NW end of east ops wing)
  const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.12, 1.24), armorDark);
  towerShaft.position.set(1.88, 1.48, -1.68);
  body.add(towerShaft);

  const towerCab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.52, 1.38), armorHighlight);
  towerCab.position.set(1.84, 2.18, -1.68);
  body.add(towerCab);

  // Wrap-around dark tinted observation glazing
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 1.18), opticGlass);
  cabGlass.position.set(1.82, 2.20, -1.68);
  body.add(cabGlass);

  // Team-colored roof plate on control tower
  const towerRoof = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.22), crimson);
  towerRoof.position.set(1.84, 2.50, -1.68);
  markTeam(towerRoof);
  body.add(towerRoof);

  // Rotating angular radar dish atop control tower
  const radarPivot = new THREE.Group();
  radarPivot.position.set(1.84, 2.66, -1.68);
  body.add(radarPivot);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.28, 6), metal);
  radarPivot.add(mast);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.12), metal);
  dish.position.set(0, 0.20, 0.06);
  dish.rotation.x = -0.25;
  radarPivot.add(dish);
  const dishTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), beaconMat);
  dishTip.position.set(0, 0.34, 0.06);
  radarPivot.add(dishTip);

  // East fuel tank pod (distinct airstrip detail)
  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 1.25, 10), metal);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(1.88, 0.42, 2.02);
  body.add(fuelTank);
  const fuelBand = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10), hazardMat);
  fuelBand.rotation.x = Math.PI / 2;
  fuelBand.position.set(1.88, 0.42, 2.02);
  body.add(fuelBand);

  // --- West-Flank Low Armored Service & Ordinance Curb Wing ---
  const westBunker = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 3.65), armorPrimary);
  westBunker.position.set(-2.12, 0.46, -0.58);
  body.add(westBunker);

  const westStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 2.85), crimson);
  westStripe.position.set(-2.12, 0.88, -0.58);
  markTeam(westStripe);
  body.add(westStripe);

  // West warning mast beacons
  for (const bz of [-2.05, 0.92]) {
    const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), beaconMat);
    b.position.set(-2.12, 1.12, bz);
    body.add(b);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.35, 549);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.45, 0.22, -0.85, 0.62, false],
    [1.84, 2.58, -1.68, 0.42, false],
    [0.05, 0.22, 0.95, 0.68, true],
    [-2.12, 0.96, -0.55, 0.42, true],
    [1.88, 1.12, 0.20, 0.48, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 550);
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
              radarPivot.rotation.y = p * Math.PI;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.55 : 0.85;
              for (let i = 0; i < runwayLights.length; i++) {
                runwayLights[i].emissiveIntensity = (i + f) % 2 === 0 ? 1.35 : 0.55;
              }
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              radarPivot.rotation.y = p * Math.PI * 2;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.0;
              // Running approach light chase south -> north
              for (let i = 0; i < runwayLights.length; i++) {
                const wave = (f + i) % runwayLights.length;
                runwayLights[i].emissiveIntensity = wave === 0 ? 2.5 : wave === 1 ? 1.55 : 0.4;
              }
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
