/**
 * Faction B Barracks (GB-B05, sprite id `b-barracks`, 2x2 tiles).
 * DS02 NALF aesthetic: iconic angular stealth garrison hall with swept
 * obsidian blade-wings flanking a faceted sloped bunker, prominent
 * team-colored chevron roof plates, recessed illuminated southern troop bay,
 * and a rotating north scanner dish beacon.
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
  const pal = palette || materials.PALETTES.nod;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 531, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 532, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 533, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 534, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 535, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 536, roughness: 0.52, metalness: 0.6 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");

  const entryLight = materials.createEmissiveMaterial("#FFB066", 1.35);
  const beaconMat = materials.createEmissiveMaterial("#FF3322", 1.45);
  const emissiveMats = [entryLight, beaconMat];
  const baseEmissiveIntensities = [1.35, 1.45];

  const root = new THREE.Group();

  // Exact 2x2 obsidian ground plate (96x96 px) with southern troop exit strip
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 530,
    dockStrip: { width: 1.05, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main low stealth garrison hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.76, 1.88), armorPrimary);
  hull.position.set(0, 0.48, 0.02);
  body.add(hull);

  // Faceted angular upper roof ridge (swept triangular wedge silhouette)
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.96, 0.56, 4), armorHighlight);
  ridge.rotation.y = Math.PI / 4;
  ridge.scale.set(1.08, 1.0, 1.32);
  ridge.position.set(0, 1.12, -0.10);
  body.add(ridge);

  // Prominent team-colored chevron roof plates on north/south flanks
  const topPanel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.14, 0.88), crimson);
  topPanel.position.set(0, 1.40, -0.12);
  markTeam(topPanel);
  body.add(topPanel);

  // Twin swept oblique obelisk blade-wings ("Hand" flanking talons)
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.18, 1.66), armorDark);
    wing.position.set(sx * 0.76, 0.72, -0.02);
    wing.rotation.z = sx * 0.22;
    body.add(wing);

    // Angled prow fin rising at north corner
    const talon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 1.36, 4), armorPrimary);
    talon.rotation.y = Math.PI / 4;
    talon.rotation.z = sx * 0.14;
    talon.position.set(sx * 0.66, 1.24, -0.58);
    body.add(talon);

    // Team-colored side stripe along each swept wing
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.22), crimson);
    stripe.position.set(sx * 0.64, 1.18, 0.18);
    stripe.rotation.z = sx * 0.22;
    markTeam(stripe);
    body.add(stripe);

    // Slanted south armor cheek slit
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), beaconMat);
    slit.position.set(sx * 0.54, 0.64, 0.96);
    body.add(slit);
  }

  // Recessed southern infantry exit bay & armored lintel
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 0.34), armorHighlight);
  brow.position.set(0, 0.86, 1.00);
  body.add(brow);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.64, 0.16), darkSteel);
  doorFrame.position.set(0, 0.42, 0.94);
  body.add(doorFrame);
  const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.12, 0.08), entryLight);
  doorGlow.position.set(0, 0.72, 1.00);
  body.add(doorGlow);
  const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.18), hazardMat);
  hazardBar.position.set(0, 0.80, 0.98);
  body.add(hazardBar);

  // North peak rotating angular scanner dish / beacon
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.24, 6), darkSteel);
  pedestal.position.set(0, 1.56, -0.44);
  body.add(pedestal);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 1.72, -0.44);
  body.add(dishPivot);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.26, 6), metal);
  dishPivot.add(mast);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.10), metal);
  dish.position.set(0, 0.16, 0.06);
  dish.rotation.x = -0.35;
  dishPivot.add(dish);
  const dishTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), beaconMat);
  dishTip.position.set(0, 0.18, 0.18);
  dishPivot.add(dishTip);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.85, 538);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.16, 1.48, -0.05, 0.28, false],
    [-0.48, 1.32, -0.52, 0.28, true],
    [0.0, 0.22, 0.94, 0.28, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 539);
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
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 0.6 - 0.3;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.5 : 0.8;
            } else if (mode === "active") {
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              entryLight.emissiveIntensity = f % 2 === 0 ? 1.9 : 1.05;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 2.0 : 1.0;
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
