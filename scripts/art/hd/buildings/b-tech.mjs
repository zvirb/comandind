/**
 * Faction B Cybernetics Lab / Tech Center (GB-B09, sprite id `b-tech`, 2x2 tiles).
 * DS02 NALF aesthetic: ominous obsidian stealth cybernetics chamber with
 * twin angled neural pylons flanking a glowing green bio-stasis containment
 * cylinder encircled by a rotating neural scanner ring, and team-colored
 * shoulder armor plates.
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

  const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 571, seamCount: 3, rivetDensity: 0.7 });
  const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 572, seamCount: 3, rivetDensity: 0.6 });
  const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 573, seamCount: 2, rivetDensity: 0.4 });
  const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 574, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 575, roughness: 0.4, metalness: 0.72 });
  const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 576, roughness: 0.52, metalness: 0.6 });
  const hazardMat = createHazardStripeMaterial(THREE, "#D99220", "#1C1E22");

  const bioGlow = materials.createEmissiveMaterial("#39FF14", 1.5);
  const redNode = materials.createEmissiveMaterial("#FF3322", 1.45);
  const emissiveMats = [bioGlow, redNode];
  const baseEmissiveIntensities = [1.5, 1.45];

  const root = new THREE.Group();

  // Exact 2x2 obsidian ground plate (96x96 px)
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#3E4147",
    curbColor: "#1A1C21",
    seed: 570
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // Main fortified stealth chamber base
  const hall = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.86, 2.00), armorPrimary);
  hall.position.set(0, 0.52, 0.0);
  body.add(hall);

  // Prominent team-colored faceted shoulder armor plates
  for (const sx of [-0.62, 0.62]) {
    const plateSide = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 1.62), crimson);
    plateSide.position.set(sx, 1.02, 0.0);
    markTeam(plateSide);
    body.add(plateSide);
  }
  const frontTab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.30), crimson);
  frontTab.position.set(0, 1.00, 0.72);
  markTeam(frontTab);
  body.add(frontTab);

  // Central glowing green bio-stasis containment vat cylinder
  const vatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.58, 0.28, 12), darkSteel);
  vatBase.position.set(0, 1.08, -0.06);
  body.add(vatBase);

  const vatCore = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.96, 12), bioGlow);
  vatCore.position.set(0, 1.66, -0.06);
  body.add(vatCore);

  // Dark steel vertical cage ribs framing bio-stasis vat
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.02, 0.10), metal);
    rib.position.set(Math.cos(a) * 0.40, 1.66, -0.06 + Math.sin(a) * 0.40);
    rib.rotation.y = -a;
    body.add(rib);
  }

  const vatCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 0.30, 8), armorHighlight);
  vatCap.position.set(0, 2.26, -0.06);
  body.add(vatCap);

  // Rotating neural scanner ring encircling the bio-stasis vat
  const scanPivot = new THREE.Group();
  scanPivot.position.set(0, 1.72, -0.06);
  body.add(scanPivot);
  const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 6, 18), metal);
  scanRing.rotation.x = Math.PI / 2;
  scanPivot.add(scanRing);
  for (const sx of [-0.56, 0.56]) {
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), redNode);
    tip.position.set(sx, 0, 0);
    scanPivot.add(tip);
  }

  // Twin angled obsidian neural pylons flanking the central vat
  for (const sx of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.48, 0.46), armorDark);
    pylon.position.set(sx * 0.68, 1.56, -0.44);
    pylon.rotation.z = sx * 0.14;
    body.add(pylon);

    const pTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), redNode);
    pTip.position.set(sx * 0.58, 2.34, -0.44);
    body.add(pTip);
  }

  // South blast door & hazard bar
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.46, 0.14), darkSteel);
  hatch.position.set(0, 0.34, 1.02);
  body.add(hatch);
  const hatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.16), hazardMat);
  hatchBar.position.set(0, 0.62, 1.02);
  body.add(hatchBar);

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.35, 578);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [0.24, 1.14, 0.44, 0.28, false],
    [-0.18, 2.38, -0.06, 0.30, true],
    [0.54, 1.78, -0.40, 0.26, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 579);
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
              scanPivot.rotation.y = p * Math.PI * 0.5;
              bioGlow.emissiveIntensity = f % 2 === 0 ? 1.65 : 1.05;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              scanPivot.rotation.y = p * Math.PI * 2;
              scanPivot.position.y = 1.72 + Math.sin(p * Math.PI * 2) * 0.18;
              bioGlow.emissiveIntensity = f % 2 === 0 ? 2.3 : 1.25;
              redNode.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.9;
            } else {
              scanPivot.position.y = 1.72;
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
