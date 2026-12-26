/**
 * Faction B Cherenkovite Refinery (GB-B04, sprite id `b-refinery`, 4x4 tiles).
 * DS02 NALF aesthetic: sleek faceted obsidian ore processor with twin
 * hexagonal crystal hoppers and green Cherenkovite sight gauges, glowing green
 * centrifuge vat with animated agitator, diagonal ore conveyor chute, and
 * a wide recessed south-facing harvester docking bay (fits 1.5x harvester).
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
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 521, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 522, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 523, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 524, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 525, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 526, roughness: 0.52, metalness: 0.6 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");

  const tibGlow = materials.createEmissiveMaterial("#39FF14", 1.3);
  const beaconMat = materials.createEmissiveMaterial("#FF5522", 1.35);
  const emissiveMats = [tibGlow, beaconMat];
  const baseEmissiveIntensities = [1.3, 1.35];

  const root = new THREE.Group();

  // Exact 4x4 obsidian ground plate (192x192 px) with wide southern harvester dock strip
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 520,
    dockStrip: { width: 2.35, offsetX: -0.35 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // --- North-West Swept Main Refining Hall (mirrored footprint vs a-refinery for distinct faction read) ---
  const hall = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.32, 2.25), armorPrimary);
  hall.position.set(-0.46, 0.74, -1.16);
  body.add(hall);

  const hallBevel = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.34, 1.88), armorHighlight);
  hallBevel.position.set(-0.46, 1.54, -1.18);
  body.add(hallBevel);

  // Prominent team-colored swept armor chevron roof panel
  const hallTeam = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.32), crimson);
  hallTeam.position.set(-0.46, 1.74, -1.20);
  markTeam(hallTeam);
  body.add(hallTeam);

  // --- Twin North-East Faceted Hexagonal Crystal Storage Hoppers ---
  for (const [sx, sz] of [[1.14, -1.66], [1.14, -0.58]]) {
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 2.28, 6), armorDark);
    hopper.position.set(sx, 1.24, sz);
    body.add(hopper);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 6), metal);
    collar.position.set(sx, 1.78, sz);
    body.add(collar);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.50, 0.44, 6), crimson);
    cap.position.set(sx, 2.56, sz);
    markTeam(cap);
    body.add(cap);

    // Tall glowing green crystal sight gauge
    const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.12, 0.12), tibGlow);
    gauge.position.set(sx - 0.04, 1.48, sz + 0.48);
    body.add(gauge);
  }

  // Connecting armored pipe bridge across hoppers
  const hopperBridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.38), metal);
  hopperBridge.position.set(0.66, 2.02, -1.12);
  body.add(hopperBridge);

  // --- Glowing Green Chemical Centrifuge Vat on NW corner of hall ---
  const vatRim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.52, 8), darkSteel);
  vatRim.position.set(-1.02, 1.88, -1.16);
  body.add(vatRim);
  const vatFluid = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.10, 8), tibGlow);
  vatFluid.position.set(-1.02, 2.12, -1.16);
  body.add(vatFluid);
  const agitator = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.12), metal);
  agitator.position.set(-1.02, 2.17, -1.16);
  body.add(agitator);

  // --- East Angular Crusher & Intake Wing ---
  const crusher = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.06, 2.05), armorPrimary);
  crusher.position.set(1.16, 0.62, 1.12);
  body.add(crusher);

  const crusherRoof = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.78), armorHighlight);
  crusherRoof.position.set(1.16, 1.22, 1.12);
  body.add(crusherRoof);

  const crusherStripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.56), crimson);
  crusherStripe.position.set(1.16, 1.32, 1.12);
  markTeam(crusherStripe);
  body.add(crusherStripe);

  // Sloped angular ore conveyor chute from bay up into main hall
  const conveyor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 1.55), metal);
  conveyor.position.set(0.38, 1.14, 0.26);
  conveyor.rotation.x = 0.24;
  body.add(conveyor);
  const oreChunk = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), tibGlow);
  oreChunk.position.set(0.38, 1.30, 0.56);
  body.add(oreChunk);

  // --- Wide South-West Harvester Docking Bay (fits 1.5x harvester) ---
  const bayPad = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.08, 2.36), darkSteel);
  bayPad.position.set(-0.35, 0.14, 1.22);
  body.add(bayPad);

  for (const sx of [-1.42, 0.72]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 2.26), hazardMat);
    curb.position.set(sx, 0.26, 1.22);
    body.add(curb);
  }

  // Bay recessed dump grate
  const grate = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.92), armorDark);
  grate.position.set(-0.35, 0.19, 0.54);
  body.add(grate);
  for (let g = -2; g <= 2; g++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.88), metal);
    bar.position.set(-0.35 + g * 0.28, 0.20, 0.54);
    body.add(bar);
  }

  // Dock warning beacons
  for (const [bx, by, bz] of [[-1.42, 0.48, 2.26], [0.72, 0.48, 2.26], [-1.42, 1.62, -0.18]]) {
    const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), beaconMat);
    b.position.set(bx, by, bz);
    body.add(b);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.55, 528);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.25, 1.82, -1.16, 0.44, false],
    [1.16, 1.40, 1.12, 0.34, false],
    [1.14, 2.74, -1.58, 0.42, true],
    [-1.02, 2.20, -1.16, 0.40, true],
    [-0.35, 0.22, 1.25, 0.54, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 529);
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
              oreChunk.position.z = 0.56 - (f / Math.max(1, total)) * 0.42;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.4 : 0.7;
            } else if (mode === "active") {
              agitator.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              oreChunk.position.z = 0.86 - (f / Math.max(1, total)) * 0.92;
              tibGlow.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.15;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.95 : 0.9;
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
