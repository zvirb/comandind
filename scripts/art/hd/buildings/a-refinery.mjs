/**
 * Faction A Cherenkovite Refinery (GA-B04, sprite id `a-refinery`, 4x4 tiles).
 * DS02 UNCC aesthetic: heavy armored ore processing hall, twin cylindrical
 * storage silos with green crystal level gauges, overhead conveyor gantry,
 * glowing green processing vat, and a wide south-facing docking bay sized to
 * fit the 1.5x crystal harvester.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 4, heightTiles = 4, palette }) {
  const pal = palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 441, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 442, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 443, seamCount: 4, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 444, seamCount: 3, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 445, roughness: 0.44, metalness: 0.66 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 446, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");

  const tibGlow = materials.createEmissiveMaterial("#39FF14", 1.25);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const emissiveMats = [tibGlow, beaconMat];
  const baseEmissiveIntensities = [1.25, 1.35];

  const root = new THREE.Group();

  // Exact 4x4 ground plate (192x192 px) with wide southern harvester dock strip
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#616468",
    curbColor: "#282C31",
    seed: 440,
    dockStrip: { width: 2.3, offsetX: 0.42 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // --- Main North-East Processing Hall ---
  const hall = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.48, 2.35), armorPrimary);
  hall.position.set(0.48, 0.84, -1.18);
  body.add(hall);

  const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.16, 2.20), armorHighlight);
  hallRoof.position.set(0.48, 1.64, -1.18);
  markTeam(hallRoof);
  body.add(hallRoof);

  // --- Twin NW Tall Cylindrical Storage Silos (distinct refinery silhouette) ---
  for (const [sx, sz] of [[-1.12, -1.62], [-1.12, -0.58]]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 2.55, 14), armorMid);
    silo.position.set(sx, 1.38, sz);
    body.add(silo);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.52, 0.24, 14), armorHighlight);
    cap.position.set(sx, 2.74, sz);
    markTeam(cap);
    body.add(cap);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, 0.12, 14), darkSteel);
    ring.position.set(sx, 1.85, sz);
    body.add(ring);

    // Green crystal sight-glass window
    const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.12), tibGlow);
    gauge.position.set(sx + 0.06, 1.55, sz + 0.48);
    body.add(gauge);
  }

  // Silo bridge & vent stacks
  const siloBridge = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.18, 0.44), metal);
  siloBridge.position.set(-0.62, 2.25, -1.10);
  body.add(siloBridge);

  // --- Glowing Open Green Processing Vat on SE corner ---
  const vatRim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.54, 12), darkSteel);
  vatRim.position.set(1.06, 1.94, -1.18);
  body.add(vatRim);
  const vatFluid = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.10, 12), tibGlow);
  vatFluid.position.set(1.06, 2.20, -1.18);
  body.add(vatFluid);
  const agitator = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.10), metal);
  agitator.position.set(1.06, 2.24, -1.18);
  body.add(agitator);

  // --- West Utility & Ore Crusher Wing ---
  const crusher = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.08, 2.15), armorDark);
  crusher.position.set(-1.12, 0.64, 1.15);
  body.add(crusher);
  const crusherRoof = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 1.95), armorHighlight);
  crusherRoof.position.set(-1.12, 1.24, 1.15);
  markTeam(crusherRoof);
  body.add(crusherRoof);

  // Overhead conveyor chute feeding from docking bay to main hall
  const conveyor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 1.55), metal);
  conveyor.position.set(-0.34, 1.15, 0.28);
  conveyor.rotation.x = 0.24;
  body.add(conveyor);
  const oreChunk = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), tibGlow);
  oreChunk.position.set(-0.34, 1.32, 0.55);
  body.add(oreChunk);

  // --- Wide Southern Harvester Docking Bay (fits 1.5x harvester) ---
  const bayPad = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 2.35), darkSteel);
  bayPad.position.set(0.42, 0.14, 1.22);
  body.add(bayPad);

  // Left/right bay bumper curbs
  for (const sx of [-0.62, 1.46]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 2.25), hazardMat);
    curb.position.set(sx, 0.26, 1.22);
    body.add(curb);
  }

  // Bay dump grate
  const grate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 0.92), armorDark);
  grate.position.set(0.42, 0.19, 0.55);
  body.add(grate);
  for (let g = -2; g <= 2; g++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.88), metal);
    bar.position.set(0.42 + g * 0.28, 0.20, 0.55);
    body.add(bar);
  }

  // Dock warning beacons
  for (const [bx, by, bz] of [[-0.62, 0.48, 2.26], [1.46, 0.48, 2.26], [1.46, 1.82, -0.18]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 8), beaconMat);
    b.position.set(bx, by, bz);
    body.add(b);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 448);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.12, 1.72, -1.15, 0.45, false],
    [-1.12, 1.32, 1.15, 0.34, false],
    [-1.12, 2.86, -1.55, 0.42, true],
    [1.06, 2.26, -1.15, 0.40, true],
    [0.42, 0.22, 1.25, 0.52, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 449);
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
              agitator.rotation.y = (f / Math.max(1, total)) * Math.PI;
              oreChunk.position.z = 0.55 - (f / Math.max(1, total)) * 0.4;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.4 : 0.7;
            } else if (mode === "active") {
              agitator.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              oreChunk.position.z = 0.85 - (f / Math.max(1, total)) * 0.9;
              tibGlow.emissiveIntensity = f % 2 === 0 ? 1.55 : 1.15;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 0.9;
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
